import { Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Request } from 'express';
import { Roles } from '../../common/auth.decorators';
import { RolesGuard } from '../../common/roles.guard';
import { QrCodeService } from './qr-code.service';

@ApiTags('QR Codes')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('qr')
export class QrCodeController {
  constructor(private readonly qr: QrCodeService) {}
  @Post(':guestId/generate') @Roles('ADMIN')
  generate(@Param('guestId') id: string) { return this.qr.issueForGuest(id); }
  @Get(':guestId') get(@Param('guestId') id: string) { return this.qr.getForGuest(id); }
  @Post(':guestId/regenerate') @Roles('ADMIN')
  regenerate(@Param('guestId') id: string) { return this.qr.issueForGuest(id, true); }
  @Post(':guestId/revoke') @Roles('ADMIN')
  revoke(@Param('guestId') id: string, @Req() _request: Request) { return this.qr.revoke(id); }
}
