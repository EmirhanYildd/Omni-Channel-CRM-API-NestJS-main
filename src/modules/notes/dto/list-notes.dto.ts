import { IsEnum, IsOptional, IsString } from 'class-validator';
import { NoteEntityType, NoteType } from '@prisma/client';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListNotesDto extends PaginationDto {
  @IsEnum(NoteEntityType)
  entityType!: NoteEntityType;

  @IsString()
  entityId!: string;

  @IsOptional()
  @IsEnum(NoteType)
  type?: NoteType;
}
