import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GoogleSheetsConfig, GoogleSheetsConfigDocument } from '../../database/schemas';
import { google } from 'googleapis';

const DEFAULT_SHEET_RANGE = 'Form Responses 1!A:K';
const DEFAULT_COLUMN_RANGE = 'A:K';

export function normalizeSheetRange(range: string, defaultWorksheetName: string) {
  const bangIndex = range.indexOf('!');
  const rawWorksheetName = bangIndex < 0
    ? defaultWorksheetName
    : range.slice(0, bangIndex).trim();
  const worksheetName = rawWorksheetName.startsWith("'") && rawWorksheetName.endsWith("'")
    ? rawWorksheetName.slice(1, -1).replace(/''/g, "'")
    : rawWorksheetName;
  const cellRange = bangIndex < 0 ? range.trim() : range.slice(bangIndex + 1).trim();
  return `'${worksheetName.replace(/'/g, "''")}'!${cellRange}`;
}

function worksheetNameFromRange(range: string) {
  const bangIndex = range.indexOf('!');
  if (bangIndex < 0) return 'Form Responses 1';
  const worksheetName = range.slice(0, bangIndex).trim();
  return worksheetName.startsWith("'") && worksheetName.endsWith("'")
    ? worksheetName.slice(1, -1).replace(/''/g, "'")
    : worksheetName;
}

function cellRangeFromRange(range: string) {
  const bangIndex = range.indexOf('!');
  return bangIndex < 0 ? range.trim() : range.slice(bangIndex + 1).trim();
}

@Injectable()
export class GoogleSheetsService {
  constructor(
    private readonly config: ConfigService,
    @InjectModel(GoogleSheetsConfig.name) private readonly configurations: Model<GoogleSheetsConfigDocument>,
  ) {}

  async readRows(range?: string) {
    const savedConfig = await this.configurations.findOne({ key: 'default' }).lean();
    const spreadsheetId = savedConfig?.spreadsheetId || this.config.get<string>('GOOGLE_SHEET_ID');
    const configuredRange = this.config.get<string>('GOOGLE_SHEET_RANGE', DEFAULT_SHEET_RANGE);
    const worksheetName = savedConfig?.worksheetName || worksheetNameFromRange(configuredRange);
    const email = this.config.get<string>('GOOGLE_CLIENT_EMAIL');
    const privateKey = this.config.get<string>('GOOGLE_PRIVATE_KEY')?.replace(/\\n/g, '\n');
    if (!spreadsheetId || !email || !privateKey) {
      throw new ServiceUnavailableException('Google Sheets credentials are not configured');
    }
    const auth = new google.auth.JWT({
      email,
      key: privateKey,
      scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });
    const sheets = google.sheets({ version: 'v4', auth });
    const selectedRange = range || (savedConfig ? savedConfig.range || DEFAULT_COLUMN_RANGE : configuredRange);
    const resolvedRange = normalizeSheetRange(selectedRange, worksheetName);
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: resolvedRange,
    });
    return {
      spreadsheetId,
      range: response.data.range,
      rows: response.data.values ?? [],
      columnMapping: savedConfig?.columnMapping ?? {
        fullName: 'Nama Lengkap',
        email: 'Email',
        phoneNumber: 'Nomor Telepon',
        institution: 'Instansi',
        position: 'Jabatan',
      },
    };
  }

  async configuration() {
    const savedConfig = await this.configurations.findOne({ key: 'default' }).select('-_id -key -__v');
    const configuredRange = this.config.get<string>('GOOGLE_SHEET_RANGE', DEFAULT_SHEET_RANGE);
    if (savedConfig) {
      const value = savedConfig.toObject();
      return { ...value, range: value.range || DEFAULT_COLUMN_RANGE };
    }
    return {
      spreadsheetId: this.config.get<string>('GOOGLE_SHEET_ID') ?? null,
      worksheetName: worksheetNameFromRange(configuredRange),
      eventId: null,
      range: cellRangeFromRange(configuredRange),
      columnMapping: {
        fullName: 'Nama Lengkap',
        email: 'Email',
        phoneNumber: 'Nomor Telepon',
        institution: 'Instansi',
        position: 'Jabatan',
      },
    };
  }

  async updateConfiguration(input: {
    spreadsheetId: string;
    worksheetName: string;
    eventId?: string;
    range?: string;
    columnMapping: GoogleSheetsConfig['columnMapping'];
  }) {
    return this.configurations.findOneAndUpdate(
      { key: 'default' },
      { ...input, range: input.range?.trim() || DEFAULT_COLUMN_RANGE, key: 'default' },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    ).select('-_id -key -__v');
  }
}
