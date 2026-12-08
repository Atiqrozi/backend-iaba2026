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
    const invitations = { send: jest.fn() };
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
    expect(invitations.send).not.toHaveBeenCalled();
  });
});
