import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';

type JwtPayload = { sub: string; companyId?: string };

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: process.env.JWT_SECRET || 'dev_secret',
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        memberships: {
          where: {
            isActive: true,
            company: { isActive: true },
          },
          select: {
            companyId: true,
          },
        },
      },
    });

    if (!user || user.status !== UserStatus.active || user.disabledAt) {
      throw new UnauthorizedException('Kullanici aktif degil.');
    }

    if (
      payload.companyId &&
      !user.memberships.some(
        (membership) => membership.companyId === payload.companyId,
      )
    ) {
      throw new UnauthorizedException('Workspace erisimi dogrulanamadi.');
    }

    void this.prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: new Date() },
    });

    return {
      userId: user.id,
      companyId: payload.companyId ?? user.activeCompanyId ?? undefined,
    };
  }
}
