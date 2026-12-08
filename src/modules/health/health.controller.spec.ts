import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns readiness when the database is connected', () => {
    const controller = new HealthController({ readyState: 1 } as never);

    expect(controller.getReadiness()).toMatchObject({
      status: 'ok',
      database: 'connected',
    });
  });

  it('rejects readiness when the database is disconnected', () => {
    const controller = new HealthController({ readyState: 0 } as never);

    expect(() => controller.getReadiness()).toThrow(ServiceUnavailableException);
  });
});
