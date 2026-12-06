import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { Model } from 'mongoose';
import { RefreshSession, RefreshSessionDocument } from '../auth/schemas/refresh-session.schema.js';
import { UsersService } from '../users/users.service.js';

@WebSocketGateway({ namespace: '/notifications', cors: { origin: process.env.FRONTEND_URL ?? 'http://localhost:3000', credentials: true } })
@Injectable()
export class NotificationsGateway implements OnGatewayConnection {
  @WebSocketServer() private server!: Namespace;
  constructor(private jwt: JwtService, private users: UsersService, @InjectModel(RefreshSession.name) private sessions: Model<RefreshSessionDocument>) {}

  async handleConnection(client: Socket) {
    try {
      const token = (client.handshake.auth as any)?.token;
      if (typeof token !== 'string' || !token) throw new UnauthorizedException();
      const payload = await this.jwt.verifyAsync<{ sub: string; sid: string }>(token);
      const [user, session] = await Promise.all([
        this.users.findById(String(payload.sub)),
        this.sessions.findById(String(payload.sid)).select('revokedAt expiresAt').lean().exec(),
      ]);
      if (!user?.isActive || !session || session.revokedAt || session.expiresAt <= new Date()) throw new UnauthorizedException();
      client.join(`user:${user.id}`);
    } catch { client.disconnect(true); }
  }

  emitToUser(userId: string, notification: unknown) {
    this.server?.to(`user:${userId}`).emit('notification:new', notification);
  }

  disconnectUser(userId: string) {
    this.server?.in(`user:${userId}`).disconnectSockets(true);
  }
}
