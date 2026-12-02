import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserRole } from '@placecampus/shared-types';
import { Model, Types } from 'mongoose';
import { FacultyAssignment } from '../assignments/schemas/faculty-assignment.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { DirectMessage } from './schemas/direct-message.schema.js';
import { MessageConversation } from './schemas/message-conversation.schema.js';

@Injectable()
export class MessagingService {
  constructor(
    @InjectModel(MessageConversation.name)
    private conversations: Model<MessageConversation>,
    @InjectModel(DirectMessage.name) private messages: Model<DirectMessage>,
    @InjectModel(FacultyAssignment.name)
    private assignments: Model<FacultyAssignment>,
    @InjectModel(User.name) private users: Model<User>,
  ) {}

  private async activePair(
    conversation: MessageConversation,
    userId: string,
    role: UserRole,
  ) {
    const isStudent =
      role === UserRole.STUDENT && conversation.studentId === userId;
    const isFaculty =
      role === UserRole.FACULTY && conversation.facultyUserId === userId;
    if (!isStudent && !isFaculty)
      throw new ForbiddenException(
        'You are not a participant in this conversation.',
      );
    const assignment = await this.assignments.exists({
      studentId: conversation.studentId,
      facultyUserId: conversation.facultyUserId,
      status: 'ACTIVE',
    });
    if (!assignment)
      throw new ForbiddenException(
        'This faculty and student are no longer assigned to each other.',
      );
    return isStudent ? conversation.facultyUserId : conversation.studentId;
  }

  async list(userId: string, role: UserRole) {
    if (role !== UserRole.STUDENT && role !== UserRole.FACULTY) {
      throw new ForbiddenException(
        'Messaging is available to students and faculty only.',
      );
    }
    const filter =
      role === UserRole.STUDENT
        ? { studentId: userId, status: 'ACTIVE' }
        : { facultyUserId: userId, status: 'ACTIVE' };
    const links = await this.assignments.find(filter).lean();
    const pairs = links.map((link) => ({
      studentId: link.studentId,
      facultyUserId: link.facultyUserId,
    }));
    if (!pairs.length) return [];
    if (pairs.length)
      await this.conversations.bulkWrite(
        pairs.map((pair) => ({
          updateOne: {
            filter: pair,
            update: { $setOnInsert: pair },
            upsert: true,
          },
        })),
        { ordered: false },
      );
    const conversations = await this.conversations
      .find(
        role === UserRole.STUDENT
          ? {
              studentId: userId,
              facultyUserId: { $in: pairs.map((pair) => pair.facultyUserId) },
            }
          : {
              facultyUserId: userId,
              studentId: { $in: pairs.map((pair) => pair.studentId) },
            },
      )
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .lean();
    const others = [
      ...new Set(
        conversations.map((c) =>
          role === UserRole.STUDENT ? c.facultyUserId : c.studentId,
        ),
      ),
    ];
    const users = await this.users
      .find({ _id: { $in: others } }, { fullName: 1, email: 1 })
      .lean();
    const userById = new Map(
      users.map((person) => [String(person._id), person]),
    );
    return Promise.all(
      conversations.map(async (conversation) => {
        const counterpartId =
          role === UserRole.STUDENT
            ? conversation.facultyUserId
            : conversation.studentId;
        const person = userById.get(counterpartId);
        const unreadCount = await this.messages.countDocuments({
          conversationId: conversation._id,
          recipientId: userId,
          readAt: null,
        });
        return {
          id: String(conversation._id),
          counterpartId,
          counterpartName: person?.fullName ?? 'Campus member',
          counterpartEmail: person?.email ?? '',
          lastMessageAt: conversation.lastMessageAt ?? null,
          lastMessagePreview: conversation.lastMessagePreview ?? '',
          unreadCount,
        };
      }),
    );
  }

  async history(id: string, userId: string, role: UserRole) {
    const conversation = await this.getConversation(id);
    await this.activePair(conversation, userId, role);
    const messages = await this.messages
      .find({ conversationId: conversation._id })
      .sort({ createdAt: 1 })
      .lean();
    return messages.map((message) => ({
      id: String(message._id),
      senderId: message.senderId,
      recipientId: message.recipientId,
      body: message.body,
      createdAt: message.createdAt,
      readAt: message.readAt,
    }));
  }

  async send(id: string, userId: string, role: UserRole, body: string) {
    const conversation = await this.getConversation(id);
    const recipientId = await this.activePair(conversation, userId, role);
    const clean = body.trim();
    if (!clean) throw new BadRequestException('Message cannot be empty.');
    const message = await this.messages.create({
      conversationId: conversation._id,
      senderId: userId,
      recipientId,
      body: clean,
    });
    await this.conversations.updateOne(
      { _id: conversation._id },
      {
        $set: {
          lastMessageAt: message.createdAt,
          lastMessagePreview: clean.slice(0, 180),
        },
      },
    );
    return {
      id: String(message._id),
      senderId: message.senderId,
      recipientId: message.recipientId,
      body: message.body,
      createdAt: message.createdAt,
      readAt: message.readAt,
    };
  }

  async markRead(id: string, userId: string, role: UserRole) {
    const conversation = await this.getConversation(id);
    await this.activePair(conversation, userId, role);
    const result = await this.messages.updateMany(
      { conversationId: conversation._id, recipientId: userId, readAt: null },
      { $set: { readAt: new Date() } },
    );
    return { markedRead: result.modifiedCount };
  }

  async unreadCount(userId: string, role: UserRole) {
    if (role !== UserRole.STUDENT && role !== UserRole.FACULTY) {
      throw new ForbiddenException(
        'Messaging is available to students and faculty only.',
      );
    }
    const assignmentFilter =
      role === UserRole.STUDENT
        ? { studentId: userId, status: 'ACTIVE' }
        : { facultyUserId: userId, status: 'ACTIVE' };
    const links = await this.assignments.find(assignmentFilter).lean();
    if (!links.length) return { unreadCount: 0 };
    const pairFilter =
      role === UserRole.STUDENT
        ? {
            studentId: userId,
            facultyUserId: { $in: links.map((link) => link.facultyUserId) },
          }
        : {
            facultyUserId: userId,
            studentId: { $in: links.map((link) => link.studentId) },
          };
    const activeConversations = await this.conversations
      .find(pairFilter, { _id: 1 })
      .lean();
    if (!activeConversations.length) return { unreadCount: 0 };
    return {
      unreadCount: await this.messages.countDocuments({
        conversationId: {
          $in: activeConversations.map((conversation) => conversation._id),
        },
        recipientId: userId,
        readAt: null,
      }),
    };
  }

  private async getConversation(id: string) {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Conversation not found.');
    const conversation = await this.conversations.findById(id);
    if (!conversation) throw new NotFoundException('Conversation not found.');
    return conversation;
  }
}
