import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDefined, IsOptional, IsString, MinLength, ValidateNested } from 'class-validator';

export class GoogleColumnMappingDto {
  @ApiProperty() @IsString() @MinLength(1) fullName: string;
  @ApiProperty() @IsString() @MinLength(1) email: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() phoneNumber?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() institution?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() position?: string;
}

export class GoogleSheetsConfigDto {
  @ApiProperty() @IsString() @MinLength(1) spreadsheetId: string;
  @ApiProperty() @IsString() @MinLength(1) worksheetName: string;
  @ApiProperty({ type: GoogleColumnMappingDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => GoogleColumnMappingDto)
  columnMapping: GoogleColumnMappingDto;
}
