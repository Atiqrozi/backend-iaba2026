import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Attendance, AttendanceSchema, Event, EventSchema, Guest, GuestSchema, QrToken, QrTokenSchema } from '../../database/schemas';
import { GuestsController } from './guests.controller';
import { GuestsService } from './guests.service';
import { InvitationsModule } from '../invitations/invitations.module';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Guest.name, schema: GuestSchema },
    { name: Event.name, schema: EventSchema },
    { name: Attendance.name, schema: AttendanceSchema },
    { name: QrToken.name, schema: QrTokenSchema },
  ]), InvitationsModule],
  controllers: [GuestsController],
  providers: [GuestsService],
  exports: [GuestsService],
})
export class GuestsModule {}
