import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../../common/auth.decorators';
import { RolesGuard } from '../../common/roles.guard';
import { CreateEventDto, UpdateEventDto } from './dto/event.dto';
import { EventsService } from './events.service';

@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}
  @Post() @ApiBearerAuth() @UseGuards(AuthGuard('jwt'), RolesGuard) @Roles('ADMIN')
  create(@Body() dto: CreateEventDto) { return this.events.create(dto); }
  @Get() list() { return this.events.list(); }
  @Get(':id') get(@Param('id') id: string) { return this.events.get(id); }
  @Patch(':id') @ApiBearerAuth() @UseGuards(AuthGuard('jwt'), RolesGuard) @Roles('ADMIN')
  update(@Param('id') id: string, @Body() dto: UpdateEventDto) { return this.events.update(id, dto); }
}
