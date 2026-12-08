import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ minLength: 3, maxLength: 32, pattern: '^[a-zA-Z0-9._-]+$' })
  @IsString() @MinLength(3) @MaxLength(32) @Matches(/^[a-zA-Z0-9._-]+$/) username: string;
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty() @IsString() fullName: string;
  @ApiProperty({ minLength: 8 }) @IsString() @MinLength(8) password: string;
  @ApiProperty({ enum: ['ADMIN', 'PANITIA'] }) @IsIn(['ADMIN', 'PANITIA']) role: string;
}

export class UpdateUserDto {
  @ApiProperty({ required: false, minLength: 3, maxLength: 32, pattern: '^[a-zA-Z0-9._-]+$' })
  @IsOptional() @IsString() @MinLength(3) @MaxLength(32) @Matches(/^[a-zA-Z0-9._-]+$/) username?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() fullName?: string;
  @ApiProperty({ required: false, enum: ['ADMIN', 'PANITIA'] }) @IsOptional() @IsIn(['ADMIN', 'PANITIA']) role?: string;
  @ApiProperty({ required: false, minLength: 8 }) @IsOptional() @IsString() @MinLength(8) password?: string;
}

export class UserStatusDto {
  @ApiProperty() @IsBoolean() isActive: boolean;
}
