import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsString } from 'class-validator';

export class CreateEventDto {
  @ApiProperty() @IsString() eventName: string;
  @ApiProperty() @IsDateString() eventDate: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() eventDescription?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() startTime?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() endTime?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() location?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() venue?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsIn(['UPCOMING', 'ONGOING', 'COMPLETED']) status?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() invitationMessage?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() organizerContact?: string;
}

export class UpdateEventDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() eventName?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsDateString() eventDate?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() eventDescription?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() startTime?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() endTime?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() location?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() venue?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsIn(['UPCOMING', 'ONGOING', 'COMPLETED']) status?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() invitationMessage?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() organizerContact?: string;
}
