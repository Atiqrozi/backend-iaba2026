import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}
  @Get('overview') overview(@Query('eventId') eventId: string) { return this.dashboard.overview(eventId); }
  @Get('attendance') attendance(@Query('eventId') eventId: string) { return this.dashboard.attendanceStats(eventId); }
  @Get('invitations') invitations(@Query('eventId') eventId: string) { return this.dashboard.invitationStats(eventId); }
  @Get('recent-checkins') recent(@Query('eventId') eventId: string, @Query('limit') limit?: string) {
    return this.dashboard.recentCheckins(eventId, Number(limit) || 20);
  }
  @Get('guests') guests(@Query('eventId') eventId: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.dashboard.guestsSummary(eventId, Number(page) || 1, Number(limit) || 20);
  }
}
