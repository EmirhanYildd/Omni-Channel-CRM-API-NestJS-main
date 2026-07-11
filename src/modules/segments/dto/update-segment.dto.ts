import {
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export class UpdateSegmentDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  rules?: Record<string, unknown>;
}
