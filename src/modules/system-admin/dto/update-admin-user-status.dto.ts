import { IsEnum } from 'class-validator';
import { UserStatus } from '@prisma/client';

export class UpdateAdminUserStatusDto {
  @IsEnum(UserStatus)
  status!: UserStatus;
}
