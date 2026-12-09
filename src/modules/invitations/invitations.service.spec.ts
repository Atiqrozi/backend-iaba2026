import { InvitationsService } from './invitations.service';
import { Types } from 'mongoose';

type TestInvitation = Record<string, unknown> & { save: jest.Mock };

function makeInvitation(data: Record<string, unknown>): TestInvitation {
  return {
    ...data,
    _id: data._id ?? 'invitation-1',
    id: data.id ?? 'invitation-1',
    save: jest.fn().mockResolvedValue(undefined),
  };
}

function createService(options: {
  latest?: ReturnType<typeof makeInvitation> | null;
  mailError?: Error;
} = {}) {
  const guestId = new Types.ObjectId();
  const eventId = new Types.ObjectId();
  const guest = {
    _id: guestId,
    id: guestId.toString(),
    eventId,
    fullName: 'Test Guest',
    guestCode: 'IABA-JTM-001',
    email: 'guest@example.com',
  };
  const event = {
    _id: 'event-1',
    eventName: 'Test Event',
    eventDate: new Date('2026-12-10T00:00:00.000Z'),
    startTime: '09:00',
    endTime: '17:00',
    location: 'Test Location',
    venue: 'Test Venue',
    organizerContact: '',
    invitationMessage: '',
  };
  const createdInvitations: Array<ReturnType<typeof makeInvitation>> = [];
  const InvitationModel = Object.assign(
    jest.fn().mockImplementation((data: Record<string, unknown>) => {
      const invitation = makeInvitation(data);
      createdInvitations.push(invitation);
      return invitation;
    }),
    {
      findOne: jest.fn().mockReturnValue({
        sort: jest.fn().mockResolvedValue(options.latest ?? null),
      }),
      exists: jest.fn().mockResolvedValue(null),
      findOneAndUpdate: jest.fn(),
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    },
  );
  const guests = {
    findOne: jest.fn().mockResolvedValue(guest),
    exists: jest.fn().mockResolvedValue(null),
    findOneAndUpdate: jest.fn().mockResolvedValue(guest),
    updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
  };
  const events = { findById: jest.fn().mockResolvedValue(event) };
  const qr = {
    issueForGuest: jest.fn().mockResolvedValue({
      imageDataUrl: 'data:image/png;base64,dGVzdA==',
    }),
  };
  const mail = {
    sendInvitation: options.mailError
      ? jest.fn().mockRejectedValue(options.mailError)
      : jest.fn().mockResolvedValue({ messageId: 'smtp-message-1' }),
  };

  const service = new InvitationsService(
    InvitationModel as never,
    guests as never,
    events as never,
    qr as never,
    mail as never,
  );

  return { service, guest, InvitationModel, guests, qr, mail, createdInvitations };
}

describe('InvitationsService', () => {
  it('sends immediately and records SMTP acceptance', async () => {
    const { service, guest, guests, mail, qr, createdInvitations } = createService();

    const invitation = await service.send(guest.id);
    const emailHtml = mail.sendInvitation.mock.calls[0][0].html;

    expect(mail.sendInvitation).toHaveBeenCalledWith(expect.objectContaining({
      to: guest.email,
      subject: 'Invitation: Test Event',
      qrImageDataUrl: 'data:image/png;base64,dGVzdA==',
    }));
    expect(qr.issueForGuest).toHaveBeenCalledWith(guest.id, true);
    expect(emailHtml).toContain('Dear Test Guest,');
    expect(emailHtml).toContain('src="cid:guest-qr"');
    expect(emailHtml).toContain('Registration No.: IABA-JTM-001');
    expect(emailHtml).toContain('Tuesday, 15 December 2026');
    expect(emailHtml).toContain('12:00&ndash;14:00 WIB');
    expect(emailHtml).toContain('+62 822-4741-6337 - Nathania');
    expect(emailHtml).toContain('IABA East Java Committee');
    expect(invitation.status).toBe('SMTP_ACCEPTED');
    expect(invitation.attemptCount).toBe(1);
    expect(createdInvitations[0].save).toHaveBeenCalledTimes(2);
    expect(guests.updateOne).toHaveBeenLastCalledWith(
      { _id: guest._id },
      { invitationStatus: 'SMTP_ACCEPTED' },
    );
  });

  it('records an SMTP failure and propagates the error', async () => {
    const { service, guest, guests, createdInvitations } = createService({
      mailError: new Error('SMTP connection failed'),
    });

    await expect(service.send(guest.id)).rejects.toThrow('SMTP connection failed');

    expect(createdInvitations[0].status).toBe('FAILED');
    expect(createdInvitations[0].lastError).toBe('SMTP connection failed');
    expect(guests.updateOne).toHaveBeenLastCalledWith(
      { _id: guest._id },
      { invitationStatus: 'FAILED' },
    );
  });

  it('resumes a legacy queued invitation without creating a duplicate', async () => {
    const queuedInvitation = makeInvitation({
      _id: 'legacy-invitation',
      id: 'legacy-invitation',
      guestId: 'guest-1',
      status: 'QUEUED',
      attemptCount: 0,
    });
    const { service, guest, InvitationModel, createdInvitations } = createService({
      latest: queuedInvitation,
    });
    InvitationModel.findOneAndUpdate.mockImplementation(async (_filter, update) => {
      queuedInvitation.status = update.$set.status;
      queuedInvitation.attemptCount = Number(queuedInvitation.attemptCount) + update.$inc.attemptCount;
      return queuedInvitation;
    });

    const invitation = await service.send(guest.id);

    expect(InvitationModel).not.toHaveBeenCalled();
    expect(invitation._id).toBe('legacy-invitation');
    expect(invitation.status).toBe('SMTP_ACCEPTED');
    expect(invitation.attemptCount).toBe(1);
    expect(createdInvitations).toHaveLength(0);
  });

  it('treats a guest marked SMTP_ACCEPTED as already invited if the invitation history is missing', async () => {
    const { service, guest, InvitationModel, guests } = createService();
    InvitationModel.exists.mockResolvedValue(null);
    guests.exists.mockResolvedValue({ _id: guest._id });

    await expect(service.hasSentOrPending(guest.id)).resolves.toBe(true);

    expect(InvitationModel.exists).toHaveBeenCalledWith({
      guestId: guest.id,
      status: { $in: ['SMTP_ACCEPTED', 'QUEUED', 'SENDING'] },
    });
    expect(guests.exists).toHaveBeenCalledWith({
      _id: guest.id,
      deletedAt: null,
      invitationStatus: { $in: ['SMTP_ACCEPTED', 'QUEUED', 'SENDING'] },
    });
  });

  it('allows invitation sending when neither guest nor invitation history is active', async () => {
    const { service, guest } = createService();

    await expect(service.hasSentOrPending(guest.id)).resolves.toBe(false);
  });
});
