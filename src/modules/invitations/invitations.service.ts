import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model, Types } from 'mongoose';
import { Event, Guest, Invitation } from '../../database/schemas';
import { QrCodeService } from '../qr-code/qr-code.service';
import { MailService } from '../mail/mail.service';
import { InvitationListDto } from './dto/invitation.dto';

@Injectable()
export class InvitationsService {
  constructor(
    @InjectModel(Invitation.name) private readonly invitations: Model<Invitation>,
    @InjectModel(Guest.name) private readonly guests: Model<Guest>,
    @InjectModel(Event.name) private readonly events: Model<Event>,
    private readonly qr: QrCodeService,
    private readonly mail: MailService,
  ) {}

  async send(guestId: string) {
    const guest = await this.guests.findOne({ _id: guestId, deletedAt: null });
    if (!guest) throw new NotFoundException('Guest not found');
    const [event, latest] = await Promise.all([
      this.events.findById(guest.eventId),
      this.invitations.findOne({ guestId: guest._id }).sort({ createdAt: -1 }),
    ]);
    if (!event) throw new NotFoundException('Event not found');
    if (latest?.status === 'SENDING') {
      throw new ConflictException('An invitation for this guest is already being sent');
    }
    const claimedGuest = await this.guests.findOneAndUpdate(
      { _id: guest._id, invitationStatus: { $ne: 'SENDING' } },
      { invitationStatus: 'SENDING' },
      { new: true },
    );
    if (!claimedGuest) throw new ConflictException('An invitation for this guest is already being sent');
    let qrData;
    try {
      qrData = await this.qr.issueForGuest(guest.id, true);
      if (!qrData.imageDataUrl) throw new Error('Unable to generate invitation QR code');
    } catch (error) {
      await this.guests.updateOne({ _id: guest._id }, { invitationStatus: 'FAILED' });
      if (latest?.status === 'QUEUED') {
        await this.invitations.updateOne(
          { _id: latest._id, status: 'QUEUED' },
          { status: 'FAILED', lastError: error instanceof Error ? error.message : 'QR generation failed' },
        );
      }
      throw error;
    }
    const subject = `Invitation: ${event.eventName}`;
    const html = this.renderInvitation(guest, event);
    let invitation: HydratedDocument<Invitation>;
    if (latest?.status === 'QUEUED') {
      const resumedInvitation = await this.invitations.findOneAndUpdate(
        { _id: latest._id, status: 'QUEUED' },
        {
          $set: { status: 'SENDING', lastError: '', recipientEmail: guest.email, subject },
          $inc: { attemptCount: 1 },
        },
        { new: true },
      );
      if (!resumedInvitation) {
        await this.guests.updateOne({ _id: guest._id }, { invitationStatus: 'FAILED' });
        throw new ConflictException('The queued invitation is already being processed');
      }
      invitation = resumedInvitation;
    } else {
      invitation = new this.invitations({
        eventId: new Types.ObjectId(guest.eventId.toString()),
        guestId: new Types.ObjectId(guest._id.toString()),
        recipientEmail: guest.email,
        subject,
        status: 'SENDING',
        attemptCount: 1,
        queuedAt: new Date(),
        idempotencyKey: `invitation:${guest.id}:${Date.now()}`,
      });
      try {
        await invitation.save();
      } catch (error) {
        await this.guests.updateOne({ _id: guest._id }, { invitationStatus: 'FAILED' });
        throw error;
      }
    }

    try {
      const result = await this.mail.sendInvitation({
        to: guest.email,
        subject,
        html,
        qrImageDataUrl: qrData.imageDataUrl,
      });
      invitation.status = 'SMTP_ACCEPTED';
      invitation.providerMessageId = result.messageId;
      invitation.sentAt = new Date();
      invitation.lastError = '';
      await invitation.save();
      await this.guests.updateOne({ _id: guest._id }, { invitationStatus: 'SMTP_ACCEPTED' });
      return invitation;
    } catch (error) {
      invitation.status = 'FAILED';
      invitation.lastError = error instanceof Error ? error.message : 'Email delivery failed';
      await invitation.save();
      await this.guests.updateOne({ _id: guest._id }, { invitationStatus: 'FAILED' });
      throw error;
    }
  }

  async retry(id: string) {
    const invitation = await this.invitations.findById(id);
    if (!invitation) throw new NotFoundException('Invitation not found');
    if (invitation.status !== 'FAILED') throw new ConflictException('Only failed invitations can be retried');
    return this.send(invitation.guestId.toString());
  }

  async list(query: InvitationListDto) {
    const filter: Record<string, unknown> = {};
    if (query.eventId) filter.eventId = query.eventId;
    if (query.guestId) filter.guestId = query.guestId;
    if (query.status) filter.status = query.status;
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const [items, total] = await Promise.all([
      this.invitations.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      this.invitations.countDocuments(filter),
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async get(id: string) {
    const invitation = await this.invitations.findById(id);
    if (!invitation) throw new NotFoundException('Invitation not found');
    return invitation;
  }

  async hasSentOrPending(guestId: string) {
    const activeInvitation = await this.invitations.exists({
      guestId,
      status: { $in: ['SMTP_ACCEPTED', 'QUEUED', 'SENDING'] },
    });
    if (activeInvitation) return true;
    return Boolean(await this.guests.exists({
      _id: guestId,
      deletedAt: null,
      invitationStatus: { $in: ['SMTP_ACCEPTED', 'QUEUED', 'SENDING'] },
    }));
  }

  async bulkSend(guestIds: string[]) {
    const results: Array<{ guestId: string; success: boolean; data?: unknown; error?: string }> = [];
    for (const guestId of guestIds) {
      try { results.push({ guestId, success: true, data: await this.send(guestId) }); }
      catch (error) {
        if (!(error instanceof ConflictException) && !(error instanceof NotFoundException)) throw error;
        results.push({ guestId, success: false, error: error.message });
      }
    }
    return results;
  }

  private renderInvitation(guest: Guest, event: Event) {
    const safe = (value: string) => value.replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char] ?? char);
    return `<p>Dear ${safe(guest.fullName)},</p>
      <p>Thank you. You have successfully registered for the Indonesian Association of British Alumni (IABA) event in Surabaya.</p>
      <p>Please save and present the QR code below to our staff to be scanned at the registration desk on the day of the event.</p>
      <p><img src="cid:guest-qr" alt="Registration QR code"></p>
      <p>Registration No.: ${safe(guest.guestCode)}</p>
      <p><strong>Event details:</strong></p>
      <p>Date: Tuesday, 15 December 2026<br>
      Time: 12:00&ndash;14:00 WIB<br>
      Venue: Gedung Grahadi, Surabaya</p>
      <p><strong>Please note:</strong></p>
      <ol>
        <li>Each QR code is valid for one participant and is non-transferable.</li>
        <li>Kindly arrive before the event begins so that registration runs smoothly.</li>
        <li>If your QR code cannot be opened, simply give your Registration No. to our staff.</li>
      </ol>
      <p>For further information, please contact +62 822-4741-6337 - Nathania</p>
      <p>Kind regards,<br>IABA East Java Committee</p>`;
  }
}
