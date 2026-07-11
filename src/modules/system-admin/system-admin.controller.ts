import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantContextGuard } from '../../common/guards/tenant-context.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { SystemAdminService } from './system-admin.service';
import { ListAdminUsersDto } from './dto/list-admin-users.dto';
import { CreateAdminUserDto } from './dto/create-admin-user.dto';
import { UpdateAdminUserDto } from './dto/update-admin-user.dto';
import { UpdateAdminUserStatusDto } from './dto/update-admin-user-status.dto';
import { ListRolesDto } from './dto/list-roles.dto';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { DuplicateRoleDto } from './dto/duplicate-role.dto';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto';

@ApiTags('system-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantContextGuard, PermissionsGuard)
@Controller('system-admin')
export class SystemAdminController {
  constructor(private readonly systemAdmin: SystemAdminService) {}

  @Permissions('user:read')
  @Get('users')
  listUsers(@Query() query: ListAdminUsersDto) {
    return this.systemAdmin.listUsers(query);
  }

  @Permissions('user:create')
  @Post('users')
  createUser(@Body() dto: CreateAdminUserDto) {
    return this.systemAdmin.createUser(dto);
  }

  @Permissions('user:read')
  @Get('users/:id')
  getUserById(@Param('id') id: string) {
    return this.systemAdmin.getUserById(id);
  }

  @Permissions('user:update')
  @Patch('users/:id')
  updateUser(@Param('id') id: string, @Body() dto: UpdateAdminUserDto) {
    return this.systemAdmin.updateUser(id, dto);
  }

  @Permissions('user:disable')
  @Post('users/:id/status')
  updateUserStatus(
    @Param('id') id: string,
    @Body() dto: UpdateAdminUserStatusDto,
  ) {
    return this.systemAdmin.updateUserStatus(id, dto);
  }

  @Permissions('role:read')
  @Get('roles/permissions/catalog')
  listPermissionCatalog() {
    return this.systemAdmin.listPermissionCatalog();
  }

  @Permissions('role:read')
  @Get('roles')
  listRoles(@Query() query: ListRolesDto) {
    return this.systemAdmin.listRoles(query);
  }

  @Permissions('role:create')
  @Post('roles')
  createRole(@Body() dto: CreateRoleDto) {
    return this.systemAdmin.createRole(dto);
  }

  @Permissions('role:read')
  @Get('roles/:id')
  getRoleById(@Param('id') id: string) {
    return this.systemAdmin.getRoleById(id);
  }

  @Permissions('role:update')
  @Patch('roles/:id')
  updateRole(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    return this.systemAdmin.updateRole(id, dto);
  }

  @Permissions('role:create')
  @Post('roles/:id/duplicate')
  duplicateRole(@Param('id') id: string, @Body() dto: DuplicateRoleDto) {
    return this.systemAdmin.duplicateRole(id, dto);
  }

  @Permissions('role:delete')
  @Delete('roles/:id')
  deleteRole(@Param('id') id: string) {
    return this.systemAdmin.deleteRole(id);
  }

  @Permissions('audit:read')
  @Get('audit-logs')
  listAuditLogs(@Query() query: ListAuditLogsDto) {
    return this.systemAdmin.listAuditLogs(query);
  }
}
