import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../../common/auth.decorators';
import { RolesGuard } from '../../common/roles.guard';
import { GoogleWebhookDto } from './dto/google-webhook.dto';
import { GoogleSheetsConfigDto } from './dto/google-config.dto';
import { IntegrationsService } from './integrations.service';

@ApiTags('Google Sheets Integration')
@Controller('integrations/google-sheets')
export class IntegrationsController {
  constructor(private readonly integrations: IntegrationsService) {}

  @Post('webhook')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  webhook(@Headers('x-webhook-secret') secret: string, @Body() dto: GoogleWebhookDto) {
    this.integrations.verifyWebhookSecret(secret);
    return this.integrations.processWebhook(dto);
  }

  @ApiBearerAuth() @UseGuards(AuthGuard('jwt'), RolesGuard) @Roles('ADMIN')
  @Post('sync') sync(@Query('range') range?: string) { return this.integrations.sync(range); }

  @ApiBearerAuth() @UseGuards(AuthGuard('jwt'), RolesGuard) @Roles('ADMIN')
  @Get('config') configuration() { return this.integrations.configuration(); }

  @ApiBearerAuth() @UseGuards(AuthGuard('jwt'), RolesGuard) @Roles('ADMIN')
  @Post('config') updateConfiguration(@Body() dto: GoogleSheetsConfigDto) {
    return this.integrations.updateConfiguration(dto);
  }

  @ApiBearerAuth() @UseGuards(AuthGuard('jwt'), RolesGuard) @Roles('ADMIN')
  @Get('preview') preview(@Query('range') range?: string) { return this.integrations.preview(range); }

  @ApiBearerAuth() @UseGuards(AuthGuard('jwt'), RolesGuard) @Roles('ADMIN')
  @Get('logs') logs() { return this.integrations.listLogs(); }

  @ApiBearerAuth() @UseGuards(AuthGuard('jwt'), RolesGuard) @Roles('ADMIN')
  @Post('retry/:id') retry(@Param('id') id: string) { return this.integrations.retry(id); }

  @ApiBearerAuth() @UseGuards(AuthGuard('jwt'), RolesGuard) @Get('status') @Roles('ADMIN')
  status() { return this.integrations.status(); }
}
