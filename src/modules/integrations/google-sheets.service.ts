import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GoogleSheetsConfig, GoogleSheetsConfigDocument } from '../../database/schemas';
import { google } from 'googleapis';

@Injectable()
export class GoogleSheetsService {
  constructor(
    private readonly config: ConfigService,
    @InjectModel(GoogleSheetsConfig.name) private readonly configurations: Model<GoogleSheetsConfigDocument>,
  ) {}

  async readRows(range?: string) {
    const savedConfig = await this.configurations.findOne({ key: 'default' }).lean();
    const spreadsheetId = savedConfig?.spreadsheetId || this.config.get<string>('GOOGLE_SHEET_ID');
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
    const resolvedRange = range || (savedConfig
      ? `${savedConfig.worksheetName}!A:Z`
      : this.config.get<string>('GOOGLE_SHEET_RANGE', 'Form Responses 1!A:G'));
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
    return savedConfig ?? {
      spreadsheetId: this.config.get<string>('GOOGLE_SHEET_ID') ?? null,
      worksheetName: this.config.get<string>('GOOGLE_SHEET_RANGE', 'Form Responses 1!A:G').split('!')[0],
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
    columnMapping: GoogleSheetsConfig['columnMapping'];
  }) {
    return this.configurations.findOneAndUpdate(
      { key: 'default' },
      { ...input, key: 'default' },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    ).select('-_id -key -__v');
  }
}
