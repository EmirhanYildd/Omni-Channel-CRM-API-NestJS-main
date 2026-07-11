import { IsNotEmpty, IsString } from 'class-validator';

export class DuplicateRoleDto {
  @IsString()
  @IsNotEmpty()
  name!: string;
}
