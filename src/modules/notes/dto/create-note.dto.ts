import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { NoteEntityType, NoteType } from '@prisma/client';

export class CreateNoteDto {
  @IsEnum(NoteEntityType)
  entityType!: NoteEntityType;

  @IsString()
  @IsNotEmpty()
  entityId!: string;

  @IsOptional()
  @IsEnum(NoteType)
  type?: NoteType;

  @IsOptional()
  @IsString()
  title?: string;

  @IsString()
  @IsNotEmpty()
  content!: string;

  @IsOptional()
  @IsDateString()
  activityAt?: string;
}
