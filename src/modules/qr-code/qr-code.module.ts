import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Guest, GuestSchema, QrToken, QrTokenSchema } from '../../database/schemas';
import { QrCodeController } from './qr-code.controller';
import { QrCodeService } from './qr-code.service';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Guest.name, schema: GuestSchema },
    { name: QrToken.name, schema: QrTokenSchema },
  ])],
  controllers: [QrCodeController],
  providers: [QrCodeService],
  exports: [QrCodeService],
})
export class QrCodeModule {}
