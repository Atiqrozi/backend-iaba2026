import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly config: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: config.get<string>('SMTP_HOST', 'smtp.gmail.com'),
      port: Number(config.get<string>('SMTP_PORT', '587')),
      secure: config.get<string>('SMTP_SECURE', 'false') === 'true',
      auth: config.get<string>('SMTP_USER') && config.get<string>('SMTP_PASSWORD')
        ? { user: config.get<string>('SMTP_USER'), pass: config.get<string>('SMTP_PASSWORD') }
        : undefined,
    });
  }

  async sendInvitation(input: { to: string; subject: string; html: string; qrImageDataUrl: string }) {
    if (!this.config.get<string>('SMTP_USER') || !this.config.get<string>('SMTP_PASSWORD')) {
      throw new ServiceUnavailableException('SMTP credentials are not configured');
    }
    const image = input.qrImageDataUrl.replace(/^data:image\/png;base64,/, '');
    return this.transporter.sendMail({
      from: `"${this.config.get<string>('SMTP_FROM_NAME', 'Road To IABA East Java Chapter')}" <${this.config.get<string>('SMTP_FROM_EMAIL', this.config.get<string>('SMTP_USER', ''))}>`,
      to: input.to,
      subject: input.subject,
      html: input.html,
      attachments: [{ filename: 'iaba-qr.png', content: image, encoding: 'base64', cid: 'guest-qr' }],
    });
  }
}
