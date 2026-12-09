import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, timingSafeEqual } from 'crypto';
import { Model } from 'mongoose';
import { isEmail } from 'class-validator';
import { Event, Guest, IntegrationLog, IntegrationSubmission } from '../../database/schemas';
import { GuestsService } from '../guests/guests.service';
import { InvitationsService } from '../invitations/invitations.service';
import { GoogleWebhookDto } from './dto/google-webhook.dto';
import { GoogleSheetsService } from './google-sheets.service';

@Injectable()
export class IntegrationsService {
  constructor(
    @InjectModel(IntegrationSubmission.name) private readonly submissions: Model<IntegrationSubmission>,
    @InjectModel(IntegrationLog.name) private readonly logs: Model<IntegrationLog>,
    @InjectModel(Guest.name) private readonly guests: Model<Guest>,
    @InjectModel(Event.name) private readonly events: Model<Event>,
    private readonly guestService: GuestsService,
    private readonly invitations: InvitationsService,
    private readonly sheets: GoogleSheetsService,
    private readonly config: ConfigService,
  ) {}

  verifyWebhookSecret(received?: string) {
    const expected = this.config.get<string>('GOOGLE_WEBHOOK_SECRET');
    if (!expected || !received) throw new UnauthorizedException('Invalid integration credential');
    const left = Buffer.from(expected);
    const right = Buffer.from(received);
    if (left.length !== right.length || !timingSafeEqual(left, right)) {
      throw new UnauthorizedException('Invalid integration credential');
    }
  }

  async processWebhook(dto: GoogleWebhookDto, retrySubmissionId?: string, sourceType = 'WEBHOOK') {
    const externalKey = createHash('sha256')
      .update(`${dto.spreadsheetId}\n${dto.sheetName}\n${dto.rowNumber}`)
      .digest('hex');
    let submission = await this.submissions.findOne({ externalKey });
    if (submission && submission.id !== retrySubmissionId) {
      if (submission.status !== 'FAILED') {
        if (submission.status === 'COMPLETED' && submission.guestId &&
          !await this.invitations.hasSentOrPending(submission.guestId.toString())) {
          await this.invitations.send(submission.guestId.toString());
        }
        return { duplicate: true, status: submission.status, guestId: submission.guestId ?? null };
      }
      submission.status = 'PROCESSING';
      submission.lastError = '';
      submission.payload = dto as unknown as Record<string, unknown>;
      await submission.save();
    } else if (!submission) {
      try {
        submission = await this.submissions.create({
          externalKey,
          spreadsheetId: dto.spreadsheetId,
          sheetName: dto.sheetName,
          rowNumber: dto.rowNumber,
          sourceType,
          status: 'PROCESSING',
          payload: dto as unknown as Record<string, unknown>,
        });
      } catch (error) {
        if (this.isDuplicateKey(error)) {
          const previous = await this.submissions.findOne({ externalKey });
          return { duplicate: true, status: previous?.status ?? 'PROCESSING', guestId: previous?.guestId ?? null };
        }
        throw error;
      }
    }

    try {
      if (!dto.guest.fullName?.trim() || !isEmail(dto.guest.email?.trim() ?? '')) {
        throw new ConflictException('A valid guest name and email are required');
      }
      const integrationConfig = await this.sheets.configuration();
      const event = integrationConfig.eventId
        ? await this.events.findById(integrationConfig.eventId)
        : await this.events.findOne({ status: { $in: ['UPCOMING', 'ONGOING'] } }).sort({ eventDate: 1 });
      if (!event) {
        throw new NotFoundException(integrationConfig.eventId
          ? 'Configured integration event was not found'
          : 'No upcoming or ongoing event is configured');
      }
      const email = dto.guest.email.trim().toLowerCase();
      let guest = await this.guests.findOne({ eventId: event._id, normalizedEmail: email, deletedAt: null });
      const sourceInfo = {
        spreadsheetId: dto.spreadsheetId,
        sheetName: dto.sheetName,
        rowNumber: dto.rowNumber,
      };
      if (guest) {
        const alreadyLinked = guest.externalRegistrations.some((registration) =>
          registration.spreadsheetId === dto.spreadsheetId &&
          registration.sheetName === dto.sheetName &&
          registration.rowNumber === dto.rowNumber);
        if (!alreadyLinked) {
          guest.externalRegistrations.push(sourceInfo);
          await guest.save();
        }
      } else {
        guest = await this.guestService.create({
          eventId: event.id,
          fullName: dto.guest.fullName,
          email,
          phoneNumber: dto.guest.phoneNumber,
          institution: dto.guest.institution,
          position: dto.guest.position,
        }, 'GOOGLE_FORM');
        guest.externalRegistrations.push(sourceInfo);
        await guest.save();
      }
      submission.guestId = guest._id;
      submission.status = 'COMPLETED';
      await submission.save();
      await this.logs.create({
        action: 'GOOGLE_FORM_WEBHOOK',
        status: 'COMPLETED',
        message: 'Google Form submission processed',
        metadata: { submissionId: submission.id, guestId: guest.id },
      });

      if (!await this.invitations.hasSentOrPending(guest.id)) {
        await this.invitations.send(guest.id);
      }
      return { duplicate: false, status: 'COMPLETED', guestId: guest.id };
    } catch (error) {
      submission.status = 'FAILED';
      submission.lastError = error instanceof Error ? error.message : 'Webhook processing failed';
      await submission.save();
      await this.logs.create({
        action: 'GOOGLE_FORM_WEBHOOK',
        status: 'FAILED',
        message: 'Google Form submission processing failed',
        metadata: { submissionId: submission.id },
      });
      throw error;
    }
  }

  async preview(range?: string) {
    const { rows, range: resolvedRange, spreadsheetId } = await this.sheets.readRows(range);
    return { spreadsheetId, range: resolvedRange, rowCount: rows.length, rows: rows.slice(0, 100) };
  }

  async sync(range?: string) {
    const { rows, spreadsheetId, range: resolvedRange, columnMapping } = await this.sheets.readRows(range);
    if (!rows.length) return { spreadsheetId, range: resolvedRange, imported: 0, failed: 0, results: [] };
    const headers = rows[0].map((header) => String(header).trim().toLowerCase());
    const column = (name: string) => headers.findIndex((header) => header === name.trim().toLowerCase());
    const indexes = {
      fullName: column(columnMapping.fullName),
      email: column(columnMapping.email),
      phoneNumber: columnMapping.phoneNumber ? column(columnMapping.phoneNumber) : -1,
      institution: columnMapping.institution ? column(columnMapping.institution) : -1,
      position: columnMapping.position ? column(columnMapping.position) : -1,
    };
    if (indexes.fullName < 0 || indexes.email < 0) {
      throw new ConflictException('Spreadsheet requires name and email columns');
    }
    const sheetName = (resolvedRange || '').split('!')[0].replace(/^'|'$/g, '') || 'Form Responses 1';
    const results: Array<{ rowNumber: number; success: boolean; message?: string }> = [];
    for (let index = 1; index < rows.length; index += 1) {
      const row = rows[index];
      try {
        const email = String(row[indexes.email] ?? '').trim().toLowerCase();
        const name = String(row[indexes.fullName] ?? '').trim();
        const rowNumber = index + 1;
        const result = await this.processWebhook({
          source: 'GOOGLE_FORM',
          spreadsheetId,
          sheetName,
          rowNumber,
          timestamp: new Date().toISOString(),
          guest: {
            fullName: name,
            email,
            phoneNumber: indexes.phoneNumber < 0 ? '' : String(row[indexes.phoneNumber] ?? ''),
            institution: indexes.institution < 0 ? '' : String(row[indexes.institution] ?? ''),
            position: indexes.position < 0 ? '' : String(row[indexes.position] ?? ''),
          },
        }, undefined, 'SHEETS_SYNC');
        results.push({ rowNumber, success: true, message: result.duplicate ? 'Already synchronized' : 'Submission synchronized' });
      } catch (error) {
        results.push({ rowNumber: index + 1, success: false, message: error instanceof Error ? error.message : 'Import failed' });
      }
    }
    const failed = results.filter((result) => !result.success).length;
    await this.logs.create({
      action: 'GOOGLE_SHEETS_SYNC',
      status: failed ? 'PARTIAL' : 'COMPLETED',
      message: `Processed ${results.length} sheet rows`,
      metadata: { spreadsheetId, range: resolvedRange, failed },
    });
    return { spreadsheetId, range: resolvedRange, imported: results.length - failed, failed, results };
  }

  async status() {
    const [completed, failed, processing, lastSync, configuration] = await Promise.all([
      this.submissions.countDocuments({ status: 'COMPLETED' }),
      this.submissions.countDocuments({ status: 'FAILED' }),
      this.submissions.countDocuments({ status: 'PROCESSING' }),
      this.logs.findOne().sort({ createdAt: -1 }).select('action status createdAt'),
      this.sheets.configuration(),
    ]);
    return {
      webhookConfigured: Boolean(this.config.get<string>('GOOGLE_WEBHOOK_SECRET')),
      sheetsConfigured: Boolean(configuration.spreadsheetId && this.config.get<string>('GOOGLE_CLIENT_EMAIL') && this.config.get<string>('GOOGLE_PRIVATE_KEY')),
      submissions: { completed, failed, processing },
      lastIntegration: lastSync,
    };
  }

  async listLogs() { return this.logs.find().sort({ createdAt: -1 }).limit(200); }

  configuration() { return this.sheets.configuration(); }

  updateConfiguration(input: {
    spreadsheetId: string;
    worksheetName: string;
    eventId?: string;
    range?: string;
    columnMapping: GoogleWebhookDto['guest'] & { fullName: string; email: string };
  }) {
    return this.sheets.updateConfiguration(input);
  }

  async retry(id: string) {
    const submission = await this.submissions.findById(id);
    if (!submission) throw new NotFoundException('Integration submission not found');
    if (submission.status !== 'FAILED' || !submission.payload) throw new ConflictException('Only failed submissions can be retried');
    const refreshedPayload = submission.sourceType === 'SHEETS_SYNC'
      ? await this.readSubmissionFromSheet(submission)
      : null;
    if (refreshedPayload) submission.payload = refreshedPayload as unknown as Record<string, unknown>;
    submission.status = 'PROCESSING';
    await submission.save();
    return this.processWebhook(submission.payload as unknown as GoogleWebhookDto, submission.id);
  }

  private async readSubmissionFromSheet(submission: IntegrationSubmission): Promise<GoogleWebhookDto | null> {
    const { rows, spreadsheetId, columnMapping } = await this.sheets.readRows(`${submission.sheetName}!A:K`);
    const headers = rows[0]?.map((header) => String(header).trim().toLowerCase()) ?? [];
    const indexes = {
      fullName: headers.indexOf(columnMapping.fullName.toLowerCase()),
      email: headers.indexOf(columnMapping.email.toLowerCase()),
      phoneNumber: columnMapping.phoneNumber ? headers.indexOf(columnMapping.phoneNumber.toLowerCase()) : -1,
      institution: columnMapping.institution ? headers.indexOf(columnMapping.institution.toLowerCase()) : -1,
      position: columnMapping.position ? headers.indexOf(columnMapping.position.toLowerCase()) : -1,
    };
    const row = rows[submission.rowNumber - 1];
    if (!row || indexes.fullName < 0 || indexes.email < 0) return null;
    return {
      source: 'GOOGLE_FORM',
      spreadsheetId,
      sheetName: submission.sheetName,
      rowNumber: submission.rowNumber,
      timestamp: new Date().toISOString(),
      guest: {
        fullName: String(row[indexes.fullName] ?? ''),
        email: String(row[indexes.email] ?? ''),
        phoneNumber: indexes.phoneNumber < 0 ? '' : String(row[indexes.phoneNumber] ?? ''),
        institution: indexes.institution < 0 ? '' : String(row[indexes.institution] ?? ''),
        position: indexes.position < 0 ? '' : String(row[indexes.position] ?? ''),
      },
    };
  }

  private isDuplicateKey(error: unknown): boolean {
    return !!error && typeof error === 'object' && 'code' in error && error.code === 11000;
  }
}
