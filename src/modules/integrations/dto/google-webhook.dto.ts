import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, Min, MinLength } from 'class-validator';

export class GoogleGuestDto {
  @ApiProperty() @IsString() @MinLength(2) fullName: string;
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() phoneNumber?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() institution?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() position?: string;
}

export class GoogleWebhookDto {
  @ApiProperty({ enum: ['GOOGLE_FORM'] }) @IsIn(['GOOGLE_FORM']) source: 'GOOGLE_FORM';
  @ApiProperty() @IsString() spreadsheetId: string;
  @ApiProperty() @IsString() sheetName: string;
  @ApiProperty() @IsInt() @Min(1) rowNumber: number;
  @ApiProperty() @IsDateString() timestamp: string;
  @ApiProperty({ type: GoogleGuestDto }) @IsObject() guest: GoogleGuestDto;
}
