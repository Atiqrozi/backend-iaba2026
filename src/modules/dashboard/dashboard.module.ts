import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Attendance, AttendanceSchema, Event, EventSchema, Guest, GuestSchema, Invitation, InvitationSchema } from '../../database/schemas';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Attendance.name, schema: AttendanceSchema },
    { name: Event.name, schema: EventSchema },
    { name: Guest.name, schema: GuestSchema },
    { name: Invitation.name, schema: InvitationSchema },
  ])],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
