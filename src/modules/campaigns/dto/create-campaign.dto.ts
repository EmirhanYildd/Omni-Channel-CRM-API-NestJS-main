import {
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { CampaignAudienceType, CommunicationChannel } from '@prisma/client';

export class CreateCampaignDto {
  @IsString()
  name!: string;

  @IsEnum(CommunicationChannel)
  channel!: CommunicationChannel;

  @IsEnum(CampaignAudienceType)
  audienceType!: CampaignAudienceType;

  @IsOptional()
  @IsUUID()
  segmentId?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  customerIds?: string[];

  @IsOptional()
  @IsUUID()
  templateId?: string;

  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}
