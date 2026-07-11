import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CustomerSource } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, Length } from 'class-validator';

export class CreateCustomerDto {
  @ApiProperty({ example: 'ACME Ltd.' })
  @IsString()
  @Length(2, 120)
  name!: string;

  @ApiPropertyOptional({ example: 'contact@acme.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+90 555 000 00 00' })
  @IsOptional()
  @IsString()
  @Length(5, 30)
  phone?: string;

  @ApiPropertyOptional({ enum: CustomerSource, example: CustomerSource.website })
  @IsOptional()
  @IsEnum(CustomerSource)
  source?: CustomerSource;
}
