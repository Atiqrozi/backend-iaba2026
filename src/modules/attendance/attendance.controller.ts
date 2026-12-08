import { Body, Controller, Get, Header, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Request } from 'express';
import { Roles } from '../../common/auth.decorators';
import { RolesGuard } from '../../common/roles.guard';
import { AttendanceListDto, CheckInDto, ManualCheckInDto } from './dto/attendance.dto';
import { AttendanceService } from './attendance.service';

@ApiTags('Attendance')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}
  @Post('check-in')
  checkIn(@Body() dto: CheckInDto, @Req() req: Request & { user: { id: string } }) {
    return this.attendance.checkIn(dto.eventId, dto.token, req.user.id);
  }
  @Post('manual') @Roles('ADMIN', 'PANITIA')
  manual(@Body() dto: ManualCheckInDto, @Req() req: Request & { user: { id: string } }) {
    return this.attendance.manualCheckIn(dto.eventId, dto.guestId, req.user.id, dto.notes);
  }
  @Get() list(@Query() query: AttendanceListDto) { return this.attendance.list(query); }
  @Get('export') @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="attendance.csv"')
  export(@Query() query: AttendanceListDto) { return this.attendance.exportCsv(query); }
  @Get(':guestId') getByGuest(@Param('guestId') id: string) { return this.attendance.getByGuest(id); }
}
