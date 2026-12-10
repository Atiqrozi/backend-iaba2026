import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  DEFAULT_EMAIL_SUBJECT,
  DEFAULT_EMAIL_TEMPLATE,
  DEFAULT_EMAIL_TEMPLATE_FIELDS,
} from '../modules/mail/email-template.constants';

export type UserDocument = HydratedDocument<User>;
export type EventDocument = HydratedDocument<Event>;
export type GuestDocument = HydratedDocument<Guest>;
export type QrTokenDocument = HydratedDocument<QrToken>;
export type InvitationDocument = HydratedDocument<Invitation>;
export type AttendanceDocument = HydratedDocument<Attendance>;
export type IntegrationSubmissionDocument = HydratedDocument<IntegrationSubmission>;
export type GoogleSheetsConfigDocument = HydratedDocument<GoogleSheetsConfig>;

@Schema({ timestamps: true, collection: 'users' })
export class User {
  @Prop({ required: true, unique: true, lowercase: true, trim: true, minlength: 3, maxlength: 32, match: /^[a-z0-9._-]+$/ }) username!: string;
  @Prop({ required: true, unique: true, lowercase: true, trim: true, index: true }) email!: string;
  @Prop({ required: true, select: false }) passwordHash!: string;
  @Prop({ required: true, trim: true }) fullName!: string;
  @Prop({ required: true, enum: ['ADMIN', 'PANITIA'], default: 'PANITIA' }) role!: string;
  @Prop({ default: true }) isActive!: boolean;
  @Prop({ default: 0 }) tokenVersion!: number;
  @Prop({ select: false }) refreshTokenHash?: string;
}
export const UserSchema = SchemaFactory.createForClass(User);

@Schema({ timestamps: true, collection: 'events' })
export class Event {
  @Prop({ required: true, trim: true }) eventName!: string;
  @Prop({ default: '' }) eventDescription!: string;
  @Prop({ required: true }) eventDate!: Date;
  @Prop({ default: '' }) startTime!: string;
  @Prop({ default: '' }) endTime!: string;
  @Prop({ default: '' }) location!: string;
  @Prop({ default: '' }) venue!: string;
  @Prop({ enum: ['UPCOMING', 'ONGOING', 'COMPLETED'], default: 'UPCOMING', index: true }) status!: string;
  @Prop({ default: '' }) invitationMessage!: string;
  @Prop({ default: '' }) organizerContact!: string;
  @Prop({ default: DEFAULT_EMAIL_SUBJECT }) emailSubject!: string;
  @Prop({ default: DEFAULT_EMAIL_TEMPLATE }) emailTemplate!: string;
  @Prop({ type: [String], default: () => [...DEFAULT_EMAIL_TEMPLATE_FIELDS] }) emailTemplateFields!: string[];
}
export const EventSchema = SchemaFactory.createForClass(Event);
EventSchema.index({ status: 1, eventDate: 1 });

@Schema({ timestamps: true, collection: 'guests' })
export class Guest {
  @Prop({ type: Types.ObjectId, ref: Event.name, required: true, index: true }) eventId!: Types.ObjectId;
  @Prop({ required: true, unique: true, index: true }) guestCode!: string;
  @Prop({ required: true, trim: true }) fullName!: string;
  @Prop({ required: true, lowercase: true, trim: true }) email!: string;
  @Prop({ required: true, lowercase: true, trim: true }) normalizedEmail!: string;
  @Prop({ default: '' }) phoneNumber!: string;
  @Prop({ default: '' }) institution!: string;
  @Prop({ default: '' }) position!: string;
  @Prop({ default: 'General', index: true }) guestCategory!: string;
  @Prop({ enum: ['MANUAL', 'GOOGLE_FORM'], default: 'MANUAL', index: true }) registrationSource!: string;
  @Prop({ type: [Object], default: [] }) externalRegistrations!: Array<Record<string, unknown>>;
  @Prop({ default: Date.now }) registrationDate!: Date;
  @Prop({ enum: ['NOT_SENT', 'QUEUED', 'SENDING', 'SMTP_ACCEPTED', 'FAILED'], default: 'NOT_SENT', index: true }) invitationStatus!: string;
  @Prop({ type: Date, default: null, index: true }) deletedAt!: Date | null;
}
export const GuestSchema = SchemaFactory.createForClass(Guest);
GuestSchema.index({ eventId: 1, normalizedEmail: 1 }, { unique: true, partialFilterExpression: { deletedAt: null } });
GuestSchema.index({ fullName: 'text', email: 'text', phoneNumber: 'text', institution: 'text', guestCode: 'text' });

@Schema({ timestamps: true, collection: 'qr_tokens' })
export class QrToken {
  @Prop({ type: Types.ObjectId, ref: Event.name, required: true, index: true }) eventId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: Guest.name, required: true, index: true }) guestId!: Types.ObjectId;
  @Prop({ required: true, unique: true, select: false }) tokenHash!: string;
  @Prop({ enum: ['ACTIVE', 'REVOKED'], default: 'ACTIVE', index: true }) status!: string;
  @Prop({ default: Date.now }) issuedAt!: Date;
  @Prop({ type: Date, default: null }) revokedAt!: Date | null;
}
export const QrTokenSchema = SchemaFactory.createForClass(QrToken);
QrTokenSchema.index({ eventId: 1, guestId: 1, status: 1 });
QrTokenSchema.index(
  { eventId: 1, guestId: 1 },
  { unique: true, partialFilterExpression: { status: 'ACTIVE' } },
);

@Schema({ timestamps: true, collection: 'invitations' })
export class Invitation {
  @Prop({ type: Types.ObjectId, ref: Event.name, required: true, index: true }) eventId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: Guest.name, required: true, index: true }) guestId!: Types.ObjectId;
  @Prop({ required: true }) recipientEmail!: string;
  @Prop({ required: true }) subject!: string;
  @Prop({ enum: ['NOT_SENT', 'QUEUED', 'SENDING', 'SMTP_ACCEPTED', 'FAILED'], default: 'NOT_SENT', index: true }) status!: string;
  @Prop() providerMessageId?: string;
  @Prop({ default: 0 }) attemptCount!: number;
  @Prop({ default: '' }) lastError!: string;
  @Prop({ default: Date.now }) queuedAt!: Date;
  @Prop() sentAt?: Date;
  @Prop({ required: true, unique: true }) idempotencyKey!: string;
}
export const InvitationSchema = SchemaFactory.createForClass(Invitation);
InvitationSchema.index({ guestId: 1, eventId: 1, createdAt: -1 });

@Schema({ timestamps: true, collection: 'attendances' })
export class Attendance {
  @Prop({ type: Types.ObjectId, ref: Event.name, required: true }) eventId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: Guest.name, required: true }) guestId!: Types.ObjectId;
  @Prop({ default: Date.now, index: true }) checkInTime!: Date;
  @Prop({ type: Types.ObjectId, ref: User.name, required: true }) checkInBy!: Types.ObjectId;
  @Prop({ enum: ['QR_CODE', 'MANUAL'], required: true }) checkInMethod!: string;
  @Prop({ default: '' }) notes!: string;
}
export const AttendanceSchema = SchemaFactory.createForClass(Attendance);
AttendanceSchema.index({ eventId: 1, guestId: 1 }, { unique: true });

@Schema({ timestamps: true, collection: 'integration_submissions' })
export class IntegrationSubmission {
  @Prop({ required: true, unique: true }) externalKey!: string;
  @Prop({ required: true }) spreadsheetId!: string;
  @Prop({ required: true }) sheetName!: string;
  @Prop({ required: true }) rowNumber!: number;
  @Prop({ enum: ['WEBHOOK', 'SHEETS_SYNC'], default: 'WEBHOOK' }) sourceType!: string;
  @Prop({ enum: ['PROCESSING', 'COMPLETED', 'FAILED'], default: 'PROCESSING', index: true }) status!: string;
  @Prop({ type: Types.ObjectId, ref: Guest.name }) guestId?: Types.ObjectId;
  @Prop({ default: '' }) lastError!: string;
  @Prop({ type: Object }) payload?: Record<string, unknown>;
}
export const IntegrationSubmissionSchema = SchemaFactory.createForClass(IntegrationSubmission);

@Schema({ timestamps: true, collection: 'integration_logs' })
export class IntegrationLog {
  @Prop({ required: true }) action!: string;
  @Prop({ required: true }) status!: string;
  @Prop({ default: '' }) message!: string;
  @Prop({ type: Object }) metadata?: Record<string, unknown>;
}
export const IntegrationLogSchema = SchemaFactory.createForClass(IntegrationLog);

@Schema({ timestamps: true, collection: 'google_sheets_config' })
export class GoogleSheetsConfig {
  @Prop({ required: true, unique: true, default: 'default' }) key!: string;
  @Prop({ required: true }) spreadsheetId!: string;
  @Prop({ required: true }) worksheetName!: string;
  @Prop({ type: Types.ObjectId, ref: Event.name }) eventId?: Types.ObjectId;
  @Prop({ default: 'A:K' }) range!: string;
  @Prop({ type: Object, required: true }) columnMapping!: {
    fullName: string;
    email: string;
    phoneNumber?: string;
    institution?: string;
    position?: string;
  };
}
export const GoogleSheetsConfigSchema = SchemaFactory.createForClass(GoogleSheetsConfig);

@Schema({ timestamps: true, collection: 'audit_logs' })
export class AuditLog {
  @Prop({ type: Types.ObjectId, ref: User.name }) userId?: Types.ObjectId;
  @Prop({ required: true, index: true }) action!: string;
  @Prop({ required: true }) module!: string;
  @Prop({ default: '' }) description!: string;
  @Prop() targetId?: string;
  @Prop() ipAddress?: string;
  @Prop() userAgent?: string;
}
export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
