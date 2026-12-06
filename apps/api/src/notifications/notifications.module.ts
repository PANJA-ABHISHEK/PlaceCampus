import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { Notification, NotificationSchema } from './schemas/notification.schema.js';
import { NotificationsListener } from './notifications.listener.js';
import { StudentsModule } from '../students/students.module.js';
import { UsersModule } from '../users/users.module.js';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RefreshSession, RefreshSessionSchema } from '../auth/schemas/refresh-session.schema.js';
import { NotificationsGateway } from './notifications.gateway.js';
import { StudentProfile, StudentProfileSchema } from '../students/schemas/student-profile.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { StudentSkillProfile, StudentSkillProfileSchema } from '../skills/schemas/student-skill-profile.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Notification.name, schema: NotificationSchema }]),
    MongooseModule.forFeature([{ name: RefreshSession.name, schema: RefreshSessionSchema }]),
    MongooseModule.forFeature([{ name: StudentProfile.name, schema: StudentProfileSchema }]),
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
    MongooseModule.forFeature([{ name: StudentSkillProfile.name, schema: StudentSkillProfileSchema }]),
    JwtModule.registerAsync({ imports: [ConfigModule], useFactory: (config: ConfigService) => ({ secret: config.get<string>('JWT_SECRET', 'fallback_secret_for_development_only') }), inject: [ConfigService] }),
    // Student preferences decide which notifications are delivered.
    StudentsModule,
    UsersModule,
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsListener, NotificationsGateway],
  exports: [NotificationsService],
})
export class NotificationsModule {}
