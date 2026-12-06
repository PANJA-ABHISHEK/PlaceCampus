import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { RefreshSession, RefreshSessionDocument } from '../schemas/refresh-session.schema.js';
import { UsersService } from '../../users/users.service.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    @InjectModel(RefreshSession.name) private refreshSessionModel: Model<RefreshSessionDocument>,
    private usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>(
        'JWT_SECRET',
        'fallback_secret_for_development_only',
      ),
    });
  }

  async validate(payload: any) {
    if (!payload.sid || !Types.ObjectId.isValid(payload.sid)) throw new UnauthorizedException();
    const session = await this.refreshSessionModel.findById(payload.sid).select('revokedAt expiresAt').lean().exec();
    if (!session || session.revokedAt || session.expiresAt <= new Date()) throw new UnauthorizedException();
    // Recheck lifecycle state on every protected request so suspension and
    // rejection take effect without waiting for access-token expiry.
    const user = await this.usersService.findById(String(payload.sub));
    if (!user || !user.isActive) throw new UnauthorizedException('This account is not currently permitted to sign in.');
    return {
      id: payload.sub,
      userId: payload.sub,
      role: payload.role,
      sessionId: payload.sid,
      mustChangePassword: payload.pwc === true,
    };
  }
}
