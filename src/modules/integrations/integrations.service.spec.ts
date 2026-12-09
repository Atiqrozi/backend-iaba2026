import { IntegrationsService } from './integrations.service';
import { GoogleWebhookDto } from './dto/google-webhook.dto';

describe('IntegrationsService', () => {
  it('does not reprocess an already completed spreadsheet submission', async () => {
    const submission = {
      id: 'submission-id',
      status: 'COMPLETED',
      guestId: 'guest-id',
    };
    const submissions = {
      findOne: jest.fn().mockResolvedValue(submission),
      create: jest.fn(),
    };
    const guestService = { create: jest.fn() };
    const invitations = {
      hasSentOrPending: jest.fn().mockResolvedValue(true),
      send: jest.fn(),
    };
    const service = new IntegrationsService(
      submissions as never,
      {} as never,
      {} as never,
      {} as never,
      guestService as never,
      invitations as never,
      {} as never,
      {} as never,
    );
    const payload: GoogleWebhookDto = {
      source: 'GOOGLE_FORM',
      spreadsheetId: 'spreadsheet-id',
      sheetName: 'Form Responses 1',
      rowNumber: 12,
      timestamp: '2026-12-07T09:00:00.000Z',
      guest: { fullName: 'Test Guest', email: 'test@example.com' },
    };

    await expect(service.processWebhook(payload)).resolves.toEqual({
      duplicate: true,
      status: 'COMPLETED',
      guestId: 'guest-id',
    });
    expect(submissions.create).not.toHaveBeenCalled();
    expect(guestService.create).not.toHaveBeenCalled();
    expect(invitations.hasSentOrPending).toHaveBeenCalledWith('guest-id');
    expect(invitations.send).not.toHaveBeenCalled();
  });

  it('sends an invitation for an already synchronized guest if none was sent or queued', async () => {
    const submissions = {
      findOne: jest.fn().mockResolvedValue({
        id: 'submission-id',
        status: 'COMPLETED',
        guestId: 'guest-id',
      }),
      create: jest.fn(),
    };
    const invitations = {
      hasSentOrPending: jest.fn().mockResolvedValue(false),
      send: jest.fn().mockResolvedValue(undefined),
    };
    const service = new IntegrationsService(
      submissions as never,
      {} as never,
      {} as never,
      {} as never,
      { create: jest.fn() } as never,
      invitations as never,
      {} as never,
      {} as never,
    );

    await expect(service.processWebhook({
      source: 'GOOGLE_FORM',
      spreadsheetId: 'spreadsheet-id',
      sheetName: 'Form Responses 1',
      rowNumber: 12,
      timestamp: '2026-12-07T09:00:00.000Z',
      guest: { fullName: 'Test Guest', email: 'test@example.com' },
    })).resolves.toEqual({
      duplicate: true,
      status: 'COMPLETED',
      guestId: 'guest-id',
    });
    expect(invitations.send).toHaveBeenCalledWith('guest-id');
  });

  it('creates imported guests in the event saved in spreadsheet configuration', async () => {
    const event = { _id: 'iaba-2026-id', id: 'iaba-2026-id' };
    const guest = {
      _id: 'guest-id',
      id: 'guest-id',
      externalRegistrations: [],
      save: jest.fn().mockResolvedValue(undefined),
    };
    const submission = {
      id: 'submission-id',
      save: jest.fn().mockResolvedValue(undefined),
    };
    const submissions = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue(submission),
    };
    const events = {
      findById: jest.fn().mockResolvedValue(event),
      findOne: jest.fn(),
    };
    const guestService = { create: jest.fn().mockResolvedValue(guest) };
    const invitations = {
      hasSentOrPending: jest.fn().mockResolvedValue(true),
      send: jest.fn(),
    };
    const sheets = {
      configuration: jest.fn().mockResolvedValue({ eventId: event.id }),
    };
    const logs = { create: jest.fn().mockResolvedValue(undefined) };
    const service = new IntegrationsService(
      submissions as never,
      logs as never,
      { findOne: jest.fn() } as never,
      events as never,
      guestService as never,
      invitations as never,
      sheets as never,
      {} as never,
    );

    await service.processWebhook({
      source: 'GOOGLE_FORM',
      spreadsheetId: 'spreadsheet-id',
      sheetName: 'Form Responses 1',
      rowNumber: 13,
      timestamp: '2026-12-07T09:00:00.000Z',
      guest: { fullName: 'New Guest', email: 'new@example.com' },
    });

    expect(events.findById).toHaveBeenCalledWith(event.id);
    expect(events.findOne).not.toHaveBeenCalled();
    expect(guestService.create).toHaveBeenCalledWith(expect.objectContaining({
      eventId: event.id,
      fullName: 'New Guest',
      email: 'new@example.com',
    }), 'GOOGLE_FORM');
  });
});
