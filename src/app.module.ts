import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import {
  Attendance, AttendanceSchema, AuditLog, AuditLogSchema, Event, EventSchema,
  Guest, GuestSchema, IntegrationLog, IntegrationLogSchema, IntegrationSubmission,
  GoogleSheetsConfig, GoogleSheetsConfigSchema, IntegrationSubmissionSchema, Invitation, InvitationSchema, QrToken, QrTokenSchema,
  User, UserSchema,
} from './database/schemas';
import { AuditInterceptor } from './common/audit.interceptor';
import { AuditLogsModule } from './modules/audit-logs/audit-logs.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { AuthModule } from './modules/auth/auth.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { EventsModule } from './modules/events/events.module';
import { GuestsModule } from './modules/guests/guests.module';
import { HealthModule } from './modules/health/health.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { InvitationsModule } from './modules/invitations/invitations.module';
import { QrCodeModule } from './modules/qr-code/qr-code.module';
import { UsersModule } from './modules/users/users.module';
import { BootstrapService } from './bootstrap.service';

function validateEnvironment(config: Record<string, unknown>) {
  const required = ['MONGODB_URI', 'JWT_SECRET', 'JWT_REFRESH_SECRET'];
  const missing = required.filter((key) => !config[key]);
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  for (const key of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
    if (String(config[key]).length < 32) throw new Error(`${key} must contain at least 32 characters`);
  }
  if (config.BOOTSTRAP_ADMIN_PASSWORD && !config.BOOTSTRAP_ADMIN_EMAIL) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL is required when BOOTSTRAP_ADMIN_PASSWORD is set');
  }
  return config;
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env', validate: validateEnvironment }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ uri: config.getOrThrow<string>('MONGODB_URI') }),
    }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60000, limit: 100 }]),
    ScheduleModule.forRoot(),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Event.name, schema: EventSchema },
      { name: Guest.name, schema: GuestSchema },
      { name: QrToken.name, schema: QrTokenSchema },
      { name: Invitation.name, schema: InvitationSchema },
      { name: Attendance.name, schema: AttendanceSchema },
      { name: IntegrationSubmission.name, schema: IntegrationSubmissionSchema },
      { name: IntegrationLog.name, schema: IntegrationLogSchema },
      { name: GoogleSheetsConfig.name, schema: GoogleSheetsConfigSchema },
      { name: AuditLog.name, schema: AuditLogSchema },
    ]),
    AuthModule,
    UsersModule,
    EventsModule,
    GuestsModule,
    QrCodeModule,
    InvitationsModule,
    IntegrationsModule,
    AttendanceModule,
    DashboardModule,
    AuditLogsModule,
    HealthModule,
  ],
  providers: [
    BootstrapService,
    AuditInterceptor,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
