import { ApiProperty } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsDateString, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { EMAIL_TEMPLATE_FIELD_KEYS } from '../../mail/email-template.constants';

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
  @ApiProperty({ required: false, maxLength: 200 }) @IsOptional() @IsString() @MaxLength(200) emailSubject?: string;
  @ApiProperty({ required: false, maxLength: 20000 }) @IsOptional() @IsString() @MaxLength(20000) emailTemplate?: string;
  @ApiProperty({ required: false, isArray: true, enum: EMAIL_TEMPLATE_FIELD_KEYS }) @IsOptional() @IsArray() @ArrayUnique() @IsIn(EMAIL_TEMPLATE_FIELD_KEYS, { each: true }) emailTemplateFields?: string[];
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
  @ApiProperty({ required: false, maxLength: 200 }) @IsOptional() @IsString() @MaxLength(200) emailSubject?: string;
  @ApiProperty({ required: false, maxLength: 20000 }) @IsOptional() @IsString() @MaxLength(20000) emailTemplate?: string;
  @ApiProperty({ required: false, isArray: true, enum: EMAIL_TEMPLATE_FIELD_KEYS }) @IsOptional() @IsArray() @ArrayUnique() @IsIn(EMAIL_TEMPLATE_FIELD_KEYS, { each: true }) emailTemplateFields?: string[];
}
