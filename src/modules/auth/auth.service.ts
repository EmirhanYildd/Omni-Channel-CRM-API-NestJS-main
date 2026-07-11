import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MessageService } from '../../communications/message.service';
import { CommunicationChannel } from '../../communications/dto/send.dto';
import {
  assertStrongPassword,
  buildFullName,
} from '../../common/security/password-policy';
import {
  generatePlainToken,
  hashToken,
} from '../../common/security/token.util';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly messageService: MessageService,
  ) {}

  async register(dto: RegisterDto) {
    const email = this.normalizeEmail(dto.email);

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException('Bu email zaten kullanimda.');
    }

    assertStrongPassword(dto.password);

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const fullName = buildFullName(dto.firstName, dto.lastName);

    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
      },
    });

    const accessToken = await this.signAccessToken(user.id, null);

    return {
      accessToken,
      user: this.serializeUser(user),
      company: null,
      onboarding: {
        requiresCompanySetup: true,
        requiresPasswordChange: false,
        requiresProfileCompletion: false,
      },
    };
  }

  async login(dto: LoginDto) {
    const email = this.normalizeEmail(dto.email);

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        activeCompany: true,
        memberships: {
          where: {
            isActive: true,
            company: {
              isActive: true,
            },
          },
          include: {
            company: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Email veya sifre hatali.');
    }

    if (user.status === UserStatus.disabled || user.disabledAt) {
      throw new UnauthorizedException('Kullanici devre disi.');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Email veya sifre hatali.');
    }

    const activeCompany =
      user.memberships.find(
        (membership) => membership.companyId === user.activeCompanyId,
      )?.company ??
      user.memberships[0]?.company ??
      null;

    const updatedUser =
      activeCompany && user.activeCompanyId !== activeCompany.id
        ? await this.prisma.user.update({
            where: { id: user.id },
            data: {
              activeCompanyId: activeCompany.id,
              lastLoginAt: new Date(),
              lastActiveAt: new Date(),
            },
          })
        : await this.prisma.user.update({
            where: { id: user.id },
            data: {
              lastLoginAt: new Date(),
              lastActiveAt: new Date(),
            },
          });

    const accessToken = await this.signAccessToken(
      updatedUser.id,
      activeCompany?.id ?? null,
    );

    return {
      accessToken,
      user: this.serializeUser(updatedUser),
      company: activeCompany ? this.serializeCompany(activeCompany) : null,
      memberships: user.memberships.map((membership) => ({
        id: membership.id,
        role: membership.role,
        company: this.serializeCompany(membership.company),
      })),
      onboarding: {
        requiresCompanySetup: user.memberships.length === 0,
        requiresPasswordChange: updatedUser.firstLoginRequired,
        requiresProfileCompletion: !updatedUser.profileCompletedAt,
      },
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = this.normalizeEmail(dto.email);

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          where: {
            isActive: true,
            company: { isActive: true },
          },
          include: {
            company: true,
          },
        },
      },
    });

    if (!user) {
      return {
        sent: true,
        message: 'Eger hesap varsa sifre sifirlama baglantisi gonderildi.',
      };
    }

    const rawToken = generatePlainToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60);

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    const companyId =
      user.activeCompanyId ??
      user.memberships.find((membership) => membership.companyId)?.companyId ??
      null;

    if (companyId) {
      await this.messageService.sendManual(
        {
          channel: CommunicationChannel.email,
          to: user.email,
          subject: 'Password reset request',
          body: this.buildResetEmail(rawToken),
        },
        {
          companyId,
          userId: user.id,
          requestId: null,
        },
      );
    }

    return {
      sent: true,
      message: 'Eger hesap varsa sifre sifirlama baglantisi gonderildi.',
      ...(process.env.NODE_ENV === 'production'
        ? {}
        : { debugResetToken: rawToken }),
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    assertStrongPassword(dto.password);

    const tokenHash = hashToken(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Reset token gecersiz veya suresi dolmus.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.userId },
        data: {
          passwordHash,
          firstLoginRequired: false,
          passwordChangedAt: new Date(),
        },
      });

      await tx.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });
    });

    return {
      passwordUpdated: true,
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Kullanici bulunamadi.');
    }

    const passwordMatches = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException('Mevcut sifre hatali.');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('Yeni sifre mevcut sifre ile ayni olamaz.');
    }

    assertStrongPassword(dto.newPassword);

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        firstLoginRequired: false,
        passwordChangedAt: new Date(),
      },
    });

    return {
      passwordUpdated: true,
    };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        activeCompany: true,
        memberships: {
          where: {
            isActive: true,
            company: { isActive: true },
          },
          include: {
            company: true,
          },
        },
        userRoles: {
          where: {
            role: {
              deletedAt: null,
              isActive: true,
            },
          },
          select: {
            role: {
              select: {
                id: true,
                name: true,
                companyId: true,
                scopePolicy: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Kullanici bulunamadi.');
    }

    return {
      user: this.serializeUser(user),
      company: user.activeCompany
        ? this.serializeCompany(user.activeCompany)
        : null,
      memberships: user.memberships.map((membership) => ({
        id: membership.id,
        role: membership.role,
        company: this.serializeCompany(membership.company),
      })),
      roles: user.userRoles.map((assignment) => assignment.role),
      onboarding: {
        requiresCompanySetup: user.memberships.length === 0,
        requiresPasswordChange: user.firstLoginRequired,
        requiresProfileCompletion: !user.profileCompletedAt,
      },
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Kullanici bulunamadi.');
    }

    const firstName = dto.firstName?.trim() ?? user.firstName ?? null;
    const lastName = dto.lastName?.trim() ?? user.lastName ?? null;
    const fullName =
      firstName || lastName
        ? buildFullName(firstName ?? '', lastName)
        : user.fullName;

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        firstName,
        lastName,
        fullName,
        phone: dto.phone !== undefined ? dto.phone : user.phone,
        title: dto.title !== undefined ? dto.title : user.title,
        department:
          dto.department !== undefined ? dto.department : user.department,
        profileCompletedAt: new Date(),
      },
    });

    return this.serializeUser(updated);
  }

  async switchCompany(userId: string, companyId: string) {
    const membership = await this.prisma.userCompany.findFirst({
      where: {
        userId,
        companyId,
        isActive: true,
        company: {
          isActive: true,
        },
      },
      include: {
        company: true,
      },
    });

    if (!membership) {
      throw new UnauthorizedException('Bu workspace icin erisimin yok.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { activeCompanyId: companyId },
    });

    const accessToken = await this.signAccessToken(userId, companyId);

    return {
      accessToken,
      company: this.serializeCompany(membership.company),
    };
  }

  private buildResetEmail(token: string) {
    return [
      'You requested a password reset for your CRM account.',
      '',
      `Reset token: ${token}`,
      '',
      'If you did not request this action, you can ignore this email.',
    ].join('\n');
  }

  private normalizeEmail(email: string) {
    return email.trim().toLowerCase();
  }

  private serializeUser(user: {
    id: string;
    email: string;
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
    phone?: string | null;
    title?: string | null;
    department?: string | null;
    status?: UserStatus;
    firstLoginRequired?: boolean;
    activeCompanyId?: string | null;
    profileCompletedAt?: Date | null;
    lastLoginAt?: Date | null;
    lastActiveAt?: Date | null;
    createdAt?: Date;
    updatedAt?: Date;
  }) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      firstName: user.firstName ?? null,
      lastName: user.lastName ?? null,
      phone: user.phone ?? null,
      title: user.title ?? null,
      department: user.department ?? null,
      status: user.status ?? UserStatus.active,
      firstLoginRequired: user.firstLoginRequired ?? false,
      activeCompanyId: user.activeCompanyId ?? null,
      profileCompletedAt: user.profileCompletedAt ?? null,
      lastLoginAt: user.lastLoginAt ?? null,
      lastActiveAt: user.lastActiveAt ?? null,
      createdAt: user.createdAt ?? null,
      updatedAt: user.updatedAt ?? null,
    };
  }

  private serializeCompany(company: {
    id: string;
    name: string;
    slug: string;
    phone?: string | null;
    industry?: string | null;
  }) {
    return {
      id: company.id,
      name: company.name,
      slug: company.slug,
      phone: company.phone ?? null,
      industry: company.industry ?? null,
    };
  }

  private async signAccessToken(userId: string, companyId: string | null) {
    const payload = companyId ? { companyId } : {};
    return this.jwt.signAsync(payload, {
      subject: userId,
      expiresIn: '15m',
    });
  }
}
