import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../../common/auth.decorators';
import { RolesGuard } from '../../common/roles.guard';
import { BulkInvitationDto, InvitationListDto } from './dto/invitation.dto';
import { InvitationsService } from './invitations.service';

@ApiTags('Invitations')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}
  @Post('send/:guestId') send(@Param('guestId') id: string) { return this.invitations.send(id); }
  @Post('bulk-send') bulk(@Body() dto: BulkInvitationDto) { return this.invitations.bulkSend(dto.guestIds); }
  @Post(':id/retry') retry(@Param('id') id: string) { return this.invitations.retry(id); }
  @Get() list(@Query() query: InvitationListDto) { return this.invitations.list(query); }
  @Get(':id') get(@Param('id') id: string) { return this.invitations.get(id); }
}
