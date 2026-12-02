import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Model } from 'mongoose';
import type { StudentSettings } from '@placecampus/shared-types';
import {
  StudentProfile,
  StudentProfileDocument,
} from './schemas/student-profile.schema.js';
import { User, UserDocument } from '../users/schemas/user.schema.js';
import { UpdateStudentProfileDto } from './dto/update-student-profile.dto.js';
import { UpdateStudentPreferencesDto } from './dto/update-student-preferences.dto.js';
import { resolvePreferences } from './student-preferences.js';
import { StorageService } from '../storage/storage.service.js';

const MAX_PROFILE_PICTURE_BYTES = 5 * 1024 * 1024;
const PROFILE_PICTURE_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function validateProfilePicture(file: any) {
  if (!file?.buffer?.length) {
    throw new BadRequestException('Choose a JPG, PNG, or WebP image.');
  }
  if (file.size > MAX_PROFILE_PICTURE_BYTES) {
    throw new BadRequestException('Profile pictures must be 5 MB or smaller.');
  }

  const extension = file.originalname?.slice(file.originalname.lastIndexOf('.')).toLowerCase();
  const expectedMimeType = PROFILE_PICTURE_TYPES[extension];
  if (!expectedMimeType || file.mimetype !== expectedMimeType) {
    throw new BadRequestException('Use a JPG, PNG, or WebP image with a matching file extension.');
  }

  const bytes: Buffer = file.buffer;
  const signatureMatches = expectedMimeType === 'image/jpeg'
    ? bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : expectedMimeType === 'image/png'
      ? bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';

  if (!signatureMatches) {
    throw new BadRequestException('The uploaded file contents do not match its image type.');
  }
}

@Injectable()
export class StudentsService {
  constructor(
    @InjectModel(StudentProfile.name)
    private readonly profileModel: Model<StudentProfileDocument>,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
    private readonly storage: StorageService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async getProfileByUserId(userId: string): Promise<StudentProfileDocument> {
    let profile = await this.profileModel.findOne({ userId });

    // Auto-create an empty profile if one doesn't exist yet for the authenticated student
    if (!profile) {
      profile = await this.profileModel.create({ userId });
      this.events?.emit('student.profile_created', { userId });
    }

    return profile;
  }

  /** Minimal identity lookup for services that have explicit permission to show a student's name. */
  async getFullNameByUserId(userId: string): Promise<string | undefined> {
    const user = await this.userModel.findById(userId).select('fullName').lean().exec();
    return user?.fullName;
  }

  /** Read-only batch department lookup (never creates profiles) for aggregate reporting. */
  async getDepartmentsByUserIds(userIds: string[]): Promise<Map<string, string>> {
    if (!userIds.length) return new Map();
    const profiles = await this.profileModel.find({ userId: { $in: userIds } }).select('userId department').lean().exec();
    return new Map(profiles.filter((profile: any) => profile.department).map((profile: any) => [String(profile.userId), String(profile.department)]));
  }

  /** Minimal contact lookup for services with explicit consent to expose student email. */
  async getEmailByUserId(userId: string): Promise<string | undefined> {
    const user = await this.userModel.findById(userId).select('email').lean().exec();
    return user?.email;
  }

  async updateProfile(
    userId: string,
    updateDto: UpdateStudentProfileDto,
  ): Promise<StudentProfileDocument> {
    const profile = await this.profileModel.findOneAndUpdate(
      { userId },
      { $set: updateDto },
      { new: true, upsert: true },
    );
    return profile;
  }

  async saveProfilePicture(userId: string, file: any): Promise<StudentProfileDocument> {
    validateProfilePicture(file);
    if (!this.storage.isPersistentStorageConfigured) {
      throw new ServiceUnavailableException(
        'Profile pictures must be stored in Cloudinary. Configure CLOUDINARY_URL before uploading.',
      );
    }

    const existingProfile = await this.getProfileByUserId(userId);
    const saved = await this.storage.saveFile(`profile-pictures/${userId}`, file);
    try {
      const profile = await this.profileModel.findOneAndUpdate(
        { userId },
        { $set: { profilePictureKey: saved.key, profilePictureMimeType: saved.mimeType } },
        { new: true, upsert: true },
      ).exec();
      if (!profile) throw new NotFoundException('Student profile not found.');
      if (existingProfile.profilePictureKey) {
        await this.storage.deleteFile(existingProfile.profilePictureKey);
      }
      return profile;
    } catch (error) {
      await this.storage.deleteFile(saved.key);
      throw error;
    }
  }

  async getProfilePicture(userId: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const profile = await this.getProfileByUserId(userId);
    if (!profile.profilePictureKey || !profile.profilePictureMimeType) {
      throw new NotFoundException('No profile picture has been uploaded.');
    }
    return {
      buffer: await this.storage.getFileBuffer(profile.profilePictureKey),
      mimeType: profile.profilePictureMimeType,
    };
  }

  async removeProfilePicture(userId: string): Promise<StudentProfileDocument> {
    const profile = await this.getProfileByUserId(userId);
    const previousKey = profile.profilePictureKey;
    if (!previousKey) return profile;

    const updated = await this.profileModel.findOneAndUpdate(
      { userId },
      { $unset: { profilePictureKey: 1, profilePictureMimeType: 1 } },
      { new: true },
    ).exec();
    if (!updated) throw new NotFoundException('Student profile not found.');
    await this.storage.deleteFile(previousKey);
    return updated;
  }

  /** Account details (read-only, institution-managed) plus the student's own preferences. */
  async getSettings(userId: string): Promise<StudentSettings> {
    const [user, profile] = await Promise.all([
      this.userModel.findById(userId).lean().exec(),
      this.getProfileByUserId(userId),
    ]);
    if (!user) throw new NotFoundException('Account not found');
    const u: any = user;
    return {
      account: {
        fullName: u.fullName,
        email: u.email,
        registrationNumber: profile.registrationNumber,
        university: profile.university,
        department: profile.department,
        program: profile.program,
        batch: profile.batch,
        graduationYear: profile.graduationYear,
        lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : undefined,
        createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : undefined,
      },
      preferences: resolvePreferences(profile.preferences),
      // No outbound mailer is configured in this API yet; the email choice is stored for when one is.
      emailDeliveryAvailable: false,
    };
  }

  /** Partial update: only the keys sent are changed. */
  async updatePreferences(userId: string, dto: UpdateStudentPreferencesDto) {
    const $set: Record<string, unknown> = {};
    for (const group of ['notifications', 'privacy'] as const) {
      for (const [key, value] of Object.entries(dto[group] ?? {})) {
        if (typeof value === 'boolean') $set[`preferences.${group}.${key}`] = value;
      }
    }
    if (dto.theme) $set['preferences.theme'] = dto.theme;

    const profile = await this.profileModel.findOneAndUpdate(
      { userId },
      Object.keys($set).length ? { $set } : {},
      { new: true, upsert: true },
    );
    return resolvePreferences(profile?.preferences);
  }

  /** Resolved preferences keyed by user id, for the users that have a student profile. */
  async getPreferencesForUsers(userIds: string[]) {
    const profiles = await this.profileModel
      .find({ userId: { $in: userIds } })
      .select('userId preferences')
      .lean()
      .exec();
    return new Map(
      profiles.map((p: any) => [String(p.userId), resolvePreferences(p.preferences)]),
    );
  }

  /** Preferences for a user, or null when they have no student profile (staff). */
  async getPreferencesIfStudent(userId: string) {
    const profile = await this.profileModel.findOne({ userId }).select('preferences').lean().exec();
    return profile ? resolvePreferences((profile as any).preferences) : null;
  }
}
