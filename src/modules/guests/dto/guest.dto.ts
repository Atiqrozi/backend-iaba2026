import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsInt, IsMongoId, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateGuestDto {
  @ApiProperty() @IsMongoId() eventId: string;
  @ApiProperty() @IsString() @MinLength(2) fullName: string;
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() phoneNumber?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() institution?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() position?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() guestCategory?: string;
}

export class UpdateGuestDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MinLength(2) fullName?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsEmail() email?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() phoneNumber?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() institution?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() position?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() guestCategory?: string;
}

export class GuestListQueryDto {
  @ApiProperty({ required: false }) @IsOptional() @IsMongoId() eventId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() search?: string;
  @ApiProperty({ required: false, enum: ['prefix'] }) @IsOptional() @IsIn(['prefix']) searchMode?: 'prefix';
  @ApiProperty({ required: false }) @IsOptional() @IsString() guestCategory?: string;
  @ApiProperty({ required: false, enum: ['MANUAL', 'GOOGLE_FORM'] }) @IsOptional() @IsIn(['MANUAL', 'GOOGLE_FORM']) registrationSource?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() invitationStatus?: string;
  @ApiProperty({ required: false, enum: ['CHECKED_IN', 'NOT_CHECKED_IN'] }) @IsOptional() @IsIn(['CHECKED_IN', 'NOT_CHECKED_IN']) attendanceStatus?: string;
  @ApiProperty({ required: false, default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiProperty({ required: false, default: 20 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) limit = 20;
  @ApiProperty({ required: false }) @IsOptional() @IsString() sortBy?: string;
  @ApiProperty({ required: false, enum: ['asc', 'desc'] }) @IsOptional() @IsIn(['asc', 'desc']) sortOrder: 'asc' | 'desc' = 'desc';
}
