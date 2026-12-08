import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Event, EventSchema, Guest, GuestSchema, Invitation, InvitationSchema } from '../../database/schemas';
import { MailModule } from '../mail/mail.module';
import { QrCodeModule } from '../qr-code/qr-code.module';
import { InvitationsController } from './invitations.controller';
import { InvitationsService } from './invitations.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Invitation.name, schema: InvitationSchema },
      { name: Guest.name, schema: GuestSchema },
      { name: Event.name, schema: EventSchema },
    ]),
    MailModule,
    QrCodeModule,
  ],
  controllers: [InvitationsController],
  providers: [InvitationsService],
  exports: [InvitationsService],
})
export class InvitationsModule {}
