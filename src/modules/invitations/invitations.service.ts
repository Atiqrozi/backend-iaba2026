import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model, Types } from 'mongoose';
import { Event, Guest, Invitation } from '../../database/schemas';
import { QrCodeService } from '../qr-code/qr-code.service';
import { MailService } from '../mail/mail.service';
import {
  DEFAULT_EMAIL_SUBJECT,
  DEFAULT_EMAIL_TEMPLATE,
  DEFAULT_EMAIL_TEMPLATE_FIELDS,
} from '../mail/email-template.constants';
import { sanitizeEmailTemplate } from '../mail/email-template.util';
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
    const templateFields = event.emailTemplateFields ?? DEFAULT_EMAIL_TEMPLATE_FIELDS;
    const subject = this.renderSubject(
      event.emailSubject ?? DEFAULT_EMAIL_SUBJECT,
      guest,
      event,
      templateFields,
    );
    const html = this.renderInvitation(
      event.emailTemplate ?? DEFAULT_EMAIL_TEMPLATE,
      guest,
      event,
      templateFields,
    );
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

  private renderInvitation(template: string, guest: Guest, event: Event, fields: string[]) {
    const safe = (value: string) => value.replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char] ?? char);
    const values = this.templateValues(guest, event);
    const allowed = new Set(fields);
    const cleanTemplate = sanitizeEmailTemplate(template);
    return cleanTemplate.replace(/\{\{([a-zA-Z.]+)\}\}/g, (_match: string, key: string) => {
      if (key === 'qrCode') {
        return allowed.has(key) ? '<img src="cid:guest-qr" alt="Registration QR code">' : '';
      }
      if (!allowed.has(key) || !(key in values)) return '';
      return safe(values[key as keyof typeof values]);
    });
  }

  private renderSubject(template: string, guest: Guest, event: Event, fields: string[]) {
    const values = this.templateValues(guest, event);
    const allowed = new Set(fields);
    return template.replace(/\{\{([a-zA-Z.]+)\}\}/g, (_match: string, key: string) => {
      if (!allowed.has(key) || !(key in values)) return '';
      return values[key as keyof typeof values].replace(/[\r\n]+/g, ' ');
    }).replace(/[\r\n]+/g, ' ').trim();
  }

  private templateValues(guest: Guest, event: Event) {
    const eventDate = new Date(event.eventDate);
    const formattedEventDate = Number.isNaN(eventDate.getTime())
      ? ''
      : eventDate.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
    return {
      'guest.fullName': guest.fullName ?? '',
      'guest.guestCode': guest.guestCode ?? '',
      'guest.email': guest.email ?? '',
      'guest.phoneNumber': guest.phoneNumber ?? '',
      'guest.institution': guest.institution ?? '',
      'guest.position': guest.position ?? '',
      'guest.guestCategory': guest.guestCategory ?? '',
      'event.eventName': event.eventName ?? '',
      'event.eventDate': formattedEventDate,
      'event.startTime': event.startTime ?? '',
      'event.endTime': event.endTime ?? '',
      'event.location': event.location ?? '',
      'event.venue': event.venue ?? '',
      'event.eventDescription': event.eventDescription ?? '',
      'event.invitationMessage': event.invitationMessage ?? '',
      'event.organizerContact': event.organizerContact ?? '',
    };
  }
}
