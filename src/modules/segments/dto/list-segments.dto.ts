import { IsOptional, IsString } from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListSegmentsDto extends PaginationDto {
  @IsOptional()
  @IsString()
  q?: string;
}
