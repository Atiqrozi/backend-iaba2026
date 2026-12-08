import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsMongoId, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CheckInDto {
  @ApiProperty() @IsMongoId() eventId: string;
  @ApiProperty() @IsString() @MinLength(16) token: string;
}

export class ManualCheckInDto {
  @ApiProperty() @IsMongoId() eventId: string;
  @ApiProperty() @IsMongoId() guestId: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() notes?: string;
}

export class AttendanceListDto {
  @ApiProperty({ required: false }) @IsOptional() @IsMongoId() eventId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() search?: string;
  @ApiProperty({ required: false, default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiProperty({ required: false, default: 20 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) limit = 20;
}
