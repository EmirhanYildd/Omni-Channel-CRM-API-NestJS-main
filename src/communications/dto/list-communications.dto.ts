import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationDto } from 'src/common/dto/pagination.dto';

export class ListCommunicationsDto extends PaginationDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsIn(['email', 'sms', 'push'])
  channel?: 'email' | 'sms' | 'push';

  @IsOptional()
  @IsIn(['queued', 'sent', 'delivered', 'failed'])
  status?: 'queued' | 'sent' | 'delivered' | 'failed';

  @IsOptional()
  @IsIn(['manual', 'workflow', 'campaign'])
  triggerSource?: 'manual' | 'workflow' | 'campaign';
}
