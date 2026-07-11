import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantContextGuard } from '../../common/guards/tenant-context.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { SegmentsService } from './segments.service';
import { CreateSegmentDto } from './dto/create-segment.dto';
import { UpdateSegmentDto } from './dto/update-segment.dto';
import { ListSegmentsDto } from './dto/list-segments.dto';

@ApiTags('segments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantContextGuard, PermissionsGuard)
@Controller('segments')
export class SegmentsController {
  constructor(private readonly segments: SegmentsService) {}

  @Permissions('segment:create')
  @Post()
  create(@Body() dto: CreateSegmentDto) {
    return this.segments.create(dto);
  }

  @Permissions('segment:read')
  @Get()
  list(@Query() query: ListSegmentsDto) {
    return this.segments.list(query);
  }

  @Permissions('segment:read')
  @Get(':id')
  getById(@Param('id') id: string) {
    return this.segments.getById(id);
  }

  @Permissions('segment:update')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateSegmentDto) {
    return this.segments.update(id, dto);
  }

  @Permissions('segment:delete')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.segments.remove(id);
  }
}
