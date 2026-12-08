import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { Model } from 'mongoose';
import { User, UserDocument } from '../../database/schemas';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(username: string, password: string) {
    const user = await this.users.findOne({ username: username.trim().toLowerCase(), isActive: true }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid username or password');
    }
    return this.issueTokens(user);
  }

  async refresh(rawToken: string) {
    let payload: { sub: string; type: string; ver: number };
    try {
      payload = await this.jwt.verifyAsync(rawToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    if (payload.type !== 'refresh') throw new UnauthorizedException('Invalid refresh token');
    const user = await this.users.findById(payload.sub).select('+refreshTokenHash');
    if (!user?.isActive || user.tokenVersion !== payload.ver || !user.refreshTokenHash ||
      !await bcrypt.compare(this.hash(rawToken), user.refreshTokenHash)) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }
    return this.issueTokens(user);
  }

  async logout(userId: string) {
    await this.users.updateOne({ _id: userId }, {
      $unset: { refreshTokenHash: 1 },
      $inc: { tokenVersion: 1 },
    });
    return { message: 'Logged out successfully' };
  }

  async profile(userId: string) {
    const user = await this.users.findById(userId).select('_id username email fullName role isActive createdAt');
    if (!user) throw new UnauthorizedException('Account no longer exists');
    return user;
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.users.findById(userId).select('+passwordHash');
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.refreshTokenHash = undefined;
    user.tokenVersion += 1;
    await user.save();
    return { message: 'Password changed; please log in again' };
  }

  private async issueTokens(user: UserDocument) {
    const accessExpiresIn = this.config.get<string>('JWT_EXPIRES_IN', '15m');
    const refreshExpiresIn = this.config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d');
    const common = { sub: user.id, email: user.email, role: user.role, ver: user.tokenVersion };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync({ ...common, type: 'access' }, {
        secret: this.config.getOrThrow<string>('JWT_SECRET'),
        expiresIn: accessExpiresIn as never,
      }),
      this.jwt.signAsync({ sub: user.id, type: 'refresh', ver: user.tokenVersion }, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: refreshExpiresIn as never,
      }),
    ]);
    user.refreshTokenHash = await bcrypt.hash(this.hash(refreshToken), 12);
    await user.save();
    return { accessToken, refreshToken, tokenType: 'Bearer', expiresIn: accessExpiresIn };
  }

  private hash(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }
}
