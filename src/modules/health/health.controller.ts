import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Get('health')
  getHealth() {
    return this.getDatabaseStatus();
  }

  @Get('ready')
  getReadiness() {
    const status = this.getDatabaseStatus();
    if (status.status !== 'ok') {
      throw new ServiceUnavailableException('Service is not ready');
    }
    return status;
  }

  private getDatabaseStatus() {
    const databaseConnected = this.connection.readyState === 1;
    return {
      status: databaseConnected ? 'ok' : 'unavailable',
      database: databaseConnected ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    };
  }
}
