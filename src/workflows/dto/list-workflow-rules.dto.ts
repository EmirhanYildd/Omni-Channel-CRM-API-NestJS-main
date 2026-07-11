import { IsOptional, IsString } from 'class-validator';
import { PaginationDto } from 'src/common/dto/pagination.dto';

export class ListWorkflowRulesDto extends PaginationDto {
  @IsOptional()
  @IsString()
  eventKey?: string;
}
