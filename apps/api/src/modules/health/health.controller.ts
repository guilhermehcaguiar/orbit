import { Controller, Get, Header, ServiceUnavailableException } from '@nestjs/common';
import { HealthService } from '#app/modules/health/health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('deployment')
  @Header('Cache-Control', 'no-store')
  async deployment() {
    const readiness = await this.healthService.deploymentReadiness();
    if (!readiness) throw new ServiceUnavailableException('Ambiente de conta indisponível.');
    return readiness;
  }

  @Get()
  getHealth(): ReturnType<HealthService['getHealth']> {
    return this.healthService.getHealth();
  }
}
