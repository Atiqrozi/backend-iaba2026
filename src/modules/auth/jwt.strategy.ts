import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from '../../database/schemas';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: { sub: string; type: string; role: string; ver: number }) {
    if (payload.type !== 'access') throw new UnauthorizedException('Invalid access token');
    const user = await this.users.findOne({ _id: new Types.ObjectId(payload.sub), isActive: true })
      .select('_id email fullName role tokenVersion');
    if (!user || user.tokenVersion !== payload.ver) throw new UnauthorizedException('Access token has been revoked');
    return { id: user.id, email: user.email, fullName: user.fullName, role: user.role };
  }
}
