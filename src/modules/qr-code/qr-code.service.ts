import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes, createHash } from 'crypto';
import { Model, Types } from 'mongoose';
import * as QRCode from 'qrcode';
import { Guest, QrToken } from '../../database/schemas';

@Injectable()
export class QrCodeService {
  constructor(
    @InjectModel(QrToken.name) private readonly tokens: Model<QrToken>,
    @InjectModel(Guest.name) private readonly guests: Model<Guest>,
    private readonly config: ConfigService,
  ) {}

  async issueForGuest(guestId: string, rotate = false) {
    const guest = await this.guests.findOne({ _id: guestId, deletedAt: null });
    if (!guest) throw new NotFoundException('Guest not found');
    if (rotate) {
      await this.tokens.updateMany(
        { guestId: guest._id, status: 'ACTIVE' },
        { status: 'REVOKED', revokedAt: new Date() },
      );
    } else {
      const active = await this.tokens.findOne({ guestId: guest._id, status: 'ACTIVE' });
      if (active) {
        return { guest, token: null, imageDataUrl: null, qrTokenId: active.id, reused: true };
      }
    }
    const token = randomBytes(32).toString('base64url');
    const qrToken = await this.tokens.create({
      eventId: new Types.ObjectId(guest.eventId.toString()),
      guestId: new Types.ObjectId(guest._id.toString()),
      tokenHash: this.hash(token),
      status: 'ACTIVE',
      issuedAt: new Date(),
    });
    const url = new URL('/check-in', this.config.get<string>('PUBLIC_APP_URL', 'http://localhost:3001'));
    url.searchParams.set('token', token);
    const imageDataUrl = await QRCode.toDataURL(url.toString(), {
      type: 'image/png',
      errorCorrectionLevel: this.config.get<'L' | 'M' | 'Q' | 'H'>('QR_CODE_ERROR_CORRECTION', 'H'),
      width: Number(this.config.get('QR_CODE_SIZE', 400)),
      margin: 4,
      color: { dark: '#000000', light: '#FFFFFF' },
    });
    return { guest, token, imageDataUrl, qrTokenId: qrToken.id, reused: false };
  }

  async validate(rawToken: string, eventId: string) {
    const token = await this.tokens.findOne({
      tokenHash: this.hash(rawToken),
      status: 'ACTIVE',
    });
    return token && token.eventId.toString().toLowerCase() === eventId.toLowerCase()
      ? token
      : null;
  }

  async getForGuest(guestId: string) {
    const guest = await this.guests.findOne({ _id: guestId, deletedAt: null });
    if (!guest) throw new NotFoundException('Guest not found');
    const token = await this.tokens.findOne({ guestId, status: 'ACTIVE' })
      .select('_id eventId guestId status issuedAt createdAt');
    return { guestId, eventId: guest.eventId, token: token ?? null };
  }

  async revoke(guestId: string) {
    const token = await this.tokens.findOneAndUpdate(
      { guestId, status: 'ACTIVE' },
      { status: 'REVOKED', revokedAt: new Date() },
      { new: true },
    ).select('_id status revokedAt');
    if (!token) throw new NotFoundException('Active QR token not found');
    return token;
  }

  private hash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
