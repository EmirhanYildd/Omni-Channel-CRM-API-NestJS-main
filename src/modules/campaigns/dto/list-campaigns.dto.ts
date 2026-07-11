import { IsEnum, IsOptional, IsString } from 'class-validator';
import { CampaignStatus, CommunicationChannel } from '@prisma/client';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class ListCampaignsDto extends PaginationDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;

  @IsOptional()
  @IsEnum(CommunicationChannel)
  channel?: CommunicationChannel;
}
