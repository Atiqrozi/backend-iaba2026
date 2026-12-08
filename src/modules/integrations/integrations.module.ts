import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Event, EventSchema, Guest, GuestSchema, IntegrationLog, IntegrationLogSchema,
  GoogleSheetsConfig, GoogleSheetsConfigSchema, IntegrationSubmission, IntegrationSubmissionSchema,
} from '../../database/schemas';
import { GuestsModule } from '../guests/guests.module';
import { InvitationsModule } from '../invitations/invitations.module';
import { GoogleSheetsService } from './google-sheets.service';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: IntegrationSubmission.name, schema: IntegrationSubmissionSchema },
      { name: GoogleSheetsConfig.name, schema: GoogleSheetsConfigSchema },
      { name: IntegrationLog.name, schema: IntegrationLogSchema },
      { name: Guest.name, schema: GuestSchema },
      { name: Event.name, schema: EventSchema },
    ]),
    GuestsModule,
    InvitationsModule,
  ],
  controllers: [IntegrationsController],
  providers: [IntegrationsService, GoogleSheetsService],
})
export class IntegrationsModule {}
