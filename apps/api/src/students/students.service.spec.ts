import { Test, TestingModule } from '@nestjs/testing';
import { StudentsService } from './students.service.js';
import { getModelToken } from '@nestjs/mongoose';
import { StudentProfile } from './schemas/student-profile.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { DEFAULT_STUDENT_PREFERENCES } from './student-preferences.js';
import { StorageService } from '../storage/storage.service.js';

const lean = (value: unknown) => ({
  select: () => lean(value),
  lean: () => ({ exec: () => Promise.resolve(value) }),
});

describe('StudentsService', () => {
  let service: StudentsService;
  let model: any;
  let userModel: any;
  let storage: any;

  beforeEach(async () => {
    model = {
      findOne: vi.fn(),
      create: vi.fn(),
      findOneAndUpdate: vi.fn(),
    };
    userModel = { findById: vi.fn() };
    storage = {
      isPersistentStorageConfigured: true,
      saveFile: vi.fn(),
      getFileBuffer: vi.fn(),
      deleteFile: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StudentsService,
        {
          provide: getModelToken(StudentProfile.name),
          useValue: model,
        },
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();

    service = module.get<StudentsService>(StudentsService);
  });

  describe('getProfileByUserId', () => {
    it('should return existing profile', async () => {
      model.findOne.mockResolvedValue({ userId: 'user-1', phone: '123' });
      const profile = await service.getProfileByUserId('user-1');
      expect(profile).toEqual({ userId: 'user-1', phone: '123' });
    });

    it('should create new profile if none exists', async () => {
      model.findOne.mockResolvedValue(null);
      model.create.mockResolvedValue({ userId: 'user-1' });
      const profile = await service.getProfileByUserId('user-1');
      expect(model.create).toHaveBeenCalledWith({ userId: 'user-1' });
      expect(profile).toEqual({ userId: 'user-1' });
    });
  });

  describe('updateProfile', () => {
    it('should update and return profile', async () => {
      model.findOneAndUpdate.mockResolvedValue({
        userId: 'user-1',
        phone: 'new',
      });
      const profile = await service.updateProfile('user-1', { phone: 'new' });
      expect(model.findOneAndUpdate).toHaveBeenCalledWith(
        { userId: 'user-1' },
        { $set: { phone: 'new' } },
        { new: true, upsert: true },
      );
      expect(profile).toEqual({ userId: 'user-1', phone: 'new' });
    });
  });

  describe('profile picture', () => {
    const pngFile = {
      originalname: 'portrait.png',
      mimetype: 'image/png',
      size: 8,
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    };

    it('stores a validated image key on the authenticated student profile', async () => {
      const key = 'cloudinary:profile-pictures/user-1/photo.png';
      const updated = { userId: 'user-1', profilePictureKey: key, profilePictureMimeType: 'image/png' };
      model.findOne.mockResolvedValue({ userId: 'user-1' });
      storage.saveFile.mockResolvedValue({ key, mimeType: 'image/png' });
      model.findOneAndUpdate.mockReturnValue({ exec: vi.fn().mockResolvedValue(updated) });

      const profile = await service.saveProfilePicture('user-1', pngFile);

      expect(storage.saveFile).toHaveBeenCalledWith('profile-pictures/user-1', pngFile);
      expect(model.findOneAndUpdate).toHaveBeenCalledWith(
        { userId: 'user-1' },
        { $set: { profilePictureKey: key, profilePictureMimeType: 'image/png' } },
        { new: true, upsert: true },
      );
      expect(profile).toEqual(updated);
    });

    it('requires Cloudinary for profile photos even in development', async () => {
      storage.isPersistentStorageConfigured = false;

      await expect(service.saveProfilePicture('user-1', pngFile)).rejects.toThrow(
        'Profile pictures must be stored in Cloudinary.',
      );
      expect(storage.saveFile).not.toHaveBeenCalled();
    });

    it('rejects image content that does not match its declared type', async () => {
      await expect(service.saveProfilePicture('user-1', {
        ...pngFile,
        buffer: Buffer.from('not an image'),
      })).rejects.toThrow('uploaded file contents do not match its image type');
      expect(storage.saveFile).not.toHaveBeenCalled();
    });

    it('deletes the previous stored image after replacing it', async () => {
      const previousKey = 'cloudinary:profile-pictures/user-1/old.png';
      const nextKey = 'cloudinary:profile-pictures/user-1/new.png';
      model.findOne.mockResolvedValue({ userId: 'user-1', profilePictureKey: previousKey });
      storage.saveFile.mockResolvedValue({ key: nextKey, mimeType: 'image/png' });
      model.findOneAndUpdate.mockReturnValue({ exec: vi.fn().mockResolvedValue({ userId: 'user-1', profilePictureKey: nextKey }) });

      await service.saveProfilePicture('user-1', pngFile);

      expect(storage.deleteFile).toHaveBeenCalledWith(previousKey);
    });

    it('reads the picture from the authenticated student profile storage key', async () => {
      const buffer = Buffer.from('image bytes');
      model.findOne.mockResolvedValue({ userId: 'user-1', profilePictureKey: 'profile-pictures/user-1/photo.png', profilePictureMimeType: 'image/png' });
      storage.getFileBuffer.mockResolvedValue(buffer);

      await expect(service.getProfilePicture('user-1')).resolves.toEqual({ buffer, mimeType: 'image/png' });
      expect(storage.getFileBuffer).toHaveBeenCalledWith('profile-pictures/user-1/photo.png');
    });

    it('removes the key from the profile and deletes the stored image', async () => {
      const key = 'profile-pictures/user-1/photo.png';
      const updated = { userId: 'user-1' };
      model.findOne.mockResolvedValue({ userId: 'user-1', profilePictureKey: key });
      model.findOneAndUpdate.mockReturnValue({ exec: vi.fn().mockResolvedValue(updated) });

      await service.removeProfilePicture('user-1');

      expect(model.findOneAndUpdate).toHaveBeenCalledWith(
        { userId: 'user-1' },
        { $unset: { profilePictureKey: 1, profilePictureMimeType: 1 } },
        { new: true },
      );
      expect(storage.deleteFile).toHaveBeenCalledWith(key);
    });
  });

  describe('settings', () => {
    it('returns account details with default preferences for a new student', async () => {
      userModel.findById.mockReturnValue(lean({ fullName: 'A B', email: 'a@b.edu' }));
      model.findOne.mockResolvedValue({ userId: 'user-1', registrationNumber: 'R1' });
      const settings = await service.getSettings('user-1');
      expect(settings.account).toMatchObject({ fullName: 'A B', email: 'a@b.edu', registrationNumber: 'R1' });
      expect(settings.preferences).toEqual(DEFAULT_STUDENT_PREFERENCES);
      expect(settings.emailDeliveryAvailable).toBe(false);
    });

    it('updates only the preference keys that were sent, scoped to the caller', async () => {
      model.findOneAndUpdate.mockResolvedValue({
        preferences: { notifications: { interviewUpdates: false }, theme: 'dark' },
      });
      const prefs = await service.updatePreferences('user-1', {
        notifications: { interviewUpdates: false },
        theme: 'dark',
      });
      expect(model.findOneAndUpdate).toHaveBeenCalledWith(
        { userId: 'user-1' },
        { $set: { 'preferences.notifications.interviewUpdates': false, 'preferences.theme': 'dark' } },
        { new: true, upsert: true },
      );
      expect(prefs.notifications.interviewUpdates).toBe(false);
      expect(prefs.notifications.applicationUpdates).toBe(true);
      expect(prefs.theme).toBe('dark');
    });

    it('returns null preferences for users without a student profile', async () => {
      model.findOne.mockReturnValue(lean(null));
      expect(await service.getPreferencesIfStudent('staff-1')).toBeNull();
    });
  });
});
