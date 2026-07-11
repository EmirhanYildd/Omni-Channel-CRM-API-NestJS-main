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
import { PeopleService } from './people.service';
import { CreatePersonDto } from './dto/create-person.dto';
import { UpdatePersonDto } from './dto/update-person.dto';
import { ListPeopleDto } from './dto/list-people.dto';

@ApiTags('people')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantContextGuard, PermissionsGuard)
@Controller('people')
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Permissions('customer:create')
  @Post()
  create(@Body() dto: CreatePersonDto) {
    return this.people.create(dto);
  }

  @Permissions('customer:read')
  @Get()
  list(@Query() query: ListPeopleDto) {
    return this.people.list(query);
  }

  @Permissions('customer:read')
  @Get(':id')
  getById(@Param('id') id: string) {
    return this.people.getById(id);
  }

  @Permissions('customer:update')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePersonDto) {
    return this.people.update(id, dto);
  }

  @Permissions('customer:delete')
  @Delete(':id')
  archive(@Param('id') id: string) {
    return this.people.archive(id);
  }
}
