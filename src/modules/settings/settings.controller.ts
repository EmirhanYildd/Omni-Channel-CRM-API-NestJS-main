import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { TenantContextGuard } from '../../common/guards/tenant-context.guard';
import { SettingsService } from './settings.service';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';

@ApiTags('settings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantContextGuard, PermissionsGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Permissions('company:update')
  @Get('workspace')
  getWorkspace() {
    return this.settings.getWorkspace();
  }

  @Permissions('company:update')
  @Patch('workspace')
  updateWorkspace(@Body() dto: UpdateWorkspaceDto) {
    return this.settings.updateWorkspace(dto);
  }
}
