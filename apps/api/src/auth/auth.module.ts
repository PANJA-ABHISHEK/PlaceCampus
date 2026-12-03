import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthService } from './auth.service.js';
import { AuthController, RecruiterAuthController } from './auth.controller.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { UsersModule } from '../users/users.module.js';
import { AuditModule } from '../audit/audit.module.js';
import {
  RefreshSession,
  RefreshSessionSchema,
} from './schemas/refresh-session.schema.js';
import { PasswordResetToken, PasswordResetTokenSchema } from './schemas/password-reset-token.schema.js';
import { PasswordResetRateLimit, PasswordResetRateLimitSchema } from './schemas/password-reset-rate-limit.schema.js';
import { AuthEmailService } from './email.service.js';

@Module({
  imports: [
    UsersModule,
    AuditModule,
    PassportModule,
    MongooseModule.forFeature([
      { name: RefreshSession.name, schema: RefreshSessionSchema },
      { name: PasswordResetToken.name, schema: PasswordResetTokenSchema },
      { name: PasswordResetRateLimit.name, schema: PasswordResetRateLimitSchema },
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>(
          'JWT_SECRET',
          'fallback_secret_for_development_only',
        ),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRES_IN', '15m'),
        },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController, RecruiterAuthController],
  providers: [AuthService, JwtStrategy, AuthEmailService],
  exports: [AuthService],
})
export class AuthModule {}
