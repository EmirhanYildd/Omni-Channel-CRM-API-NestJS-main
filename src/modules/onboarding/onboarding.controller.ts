import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantContextGuard } from '../../common/guards/tenant-context.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import {
  CurrentUser,
  type CurrentUserPayload,
} from '../../common/decorators/current-user.decorator';
import { OnboardingService } from './onboarding.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { TeamSetupDto } from './dto/team-setup.dto';

@ApiTags('onboarding')
@ApiBearerAuth()
@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @UseGuards(JwtAuthGuard)
  @Post('company')
  createCompany(
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: CreateCompanyDto,
  ) {
    return this.onboarding.createCompany(user.userId, dto);
  }

  @UseGuards(JwtAuthGuard, TenantContextGuard, PermissionsGuard)
  @Permissions('user:create')
  @Get('bootstrap')
  getBootstrapData() {
    return this.onboarding.getBootstrapData();
  }

  @UseGuards(JwtAuthGuard, TenantContextGuard, PermissionsGuard)
  @Permissions('user:create')
  @Post('team-setup')
  teamSetup(@Body() dto: TeamSetupDto) {
    return this.onboarding.teamSetup(dto);
  }
}
