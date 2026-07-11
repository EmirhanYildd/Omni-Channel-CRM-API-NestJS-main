import { ApiPropertyOptional } from '@nestjs/swagger';
import { CustomerSource } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, Length } from 'class-validator';

export class UpdateCustomerDto {
  @ApiPropertyOptional({ example: 'ACME Holding' })
  @IsOptional()
  @IsString()
  @Length(2, 120)
  name?: string;

  @ApiPropertyOptional({ example: 'new@acme.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+90 555 111 11 11' })
  @IsOptional()
  @IsString()
  @Length(5, 30)
  phone?: string;

  @ApiPropertyOptional({ enum: CustomerSource, example: CustomerSource.referral })
  @IsOptional()
  @IsEnum(CustomerSource)
  source?: CustomerSource;
}
