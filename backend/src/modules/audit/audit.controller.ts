import { Controller, Get, Query, UseGuards } from '@nestjs/common';

import { Roles } from '../../common/decorators/roles.decorator';
import { AuthGuard } from '../../common/guards/auth.guard';
import { AuditService } from './audit.service';

@Controller('audit')
@UseGuards(AuthGuard)
@Roles('owner')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('logs')
  async getLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('entity_type') entityType?: string,
  ) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
    return this.auditService.getLogs({
      page: safePage,
      limit: safeLimit,
      entity_type: entityType,
    });
  }
}
