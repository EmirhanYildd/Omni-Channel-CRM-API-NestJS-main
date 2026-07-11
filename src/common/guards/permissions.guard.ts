import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequestContextService } from '../logger/request-context.service';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { ScopeAccessService } from '../rbac/scope-access.service';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly ctx: RequestContextService,
    private readonly scopeAccess: ScopeAccessService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required || required.length === 0) return true;

    const userId = this.ctx.getUserId();
    const companyId = this.ctx.getCompanyId();

    if (!userId) throw new UnauthorizedException('Giriş yapmalısın.');
    if (!companyId)
      throw new UnauthorizedException('Tenant (company) çözülemedi.');

    const access = await this.scopeAccess.getAccessContext();
    const missing = required.filter((permission) => !access.permissions.has(permission));

    if (missing.length > 0) {
      throw new ForbiddenException(
        `İzin yok. Eksik izinler: ${missing.join(', ')}`,
      );
    }

    return true;
  }
}
