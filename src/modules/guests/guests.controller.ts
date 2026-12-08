import { Body, Controller, Delete, Get, Header, Param, ParseArrayPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../../common/auth.decorators';
import { RolesGuard } from '../../common/roles.guard';
import { CreateGuestDto, GuestListQueryDto, UpdateGuestDto } from './dto/guest.dto';
import { GuestsService } from './guests.service';

@ApiTags('Guests')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('guests')
export class GuestsController {
  constructor(private readonly guests: GuestsService) {}
  @Post() @Roles('ADMIN')
  create(@Body() dto: CreateGuestDto) { return this.guests.create(dto, 'MANUAL', true); }
  @Post('bulk') @Roles('ADMIN')
  bulk(@Body(new ParseArrayPipe({ items: CreateGuestDto, whitelist: true, forbidNonWhitelisted: true })) items: CreateGuestDto[]) {
    return this.guests.bulk(items);
  }
  @Get('export') @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="guests.csv"')
  export(@Query() query: GuestListQueryDto) { return this.guests.exportCsv(query); }
  @Get() list(@Query() query: GuestListQueryDto) { return this.guests.list(query); }
  @Get(':id') get(@Param('id') id: string) { return this.guests.get(id); }
  @Patch(':id') @Roles('ADMIN')
  update(@Param('id') id: string, @Body() dto: UpdateGuestDto) { return this.guests.update(id, dto); }
  @Delete(':id') @Roles('ADMIN')
  remove(@Param('id') id: string) { return this.guests.softDelete(id); }
}
