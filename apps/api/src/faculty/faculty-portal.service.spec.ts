import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { FacultyPortalService } from './faculty-portal.service.js';

function setup() {
  const create = vi.fn();
  const findOneAndUpdate = vi.fn();
  const isAssigned = vi.fn();
  const userExists = vi.fn();
  const assignments = { isAssigned };
  const users = { exists: userExists };
  const learningAssignments = { create, findOneAndUpdate };
  const service = new FacultyPortalService(
    {} as any,
    users as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    learningAssignments as any,
    {} as any,
    assignments as any,
    {} as any,
  );
  return { service, create, findOneAndUpdate, isAssigned, userExists };
}

describe('FacultyPortalService student assignments', () => {
  it('creates assignments only for students assigned to the faculty member', async () => {
    const { service, create, isAssigned, userExists } = setup();
    isAssigned.mockResolvedValue(true);
    userExists.mockResolvedValue({ _id: 'student-1' });
    create.mockResolvedValue({ id: 'assignment-1', status: 'OPEN' });

    const result = await service.createLearningAssignment(
      { userId: 'faculty-1', role: UserRole.FACULTY },
      '507f1f77bcf86cd799439011',
      { title: 'Practice SQL', instructions: 'Complete five query exercises.' },
    );

    expect(isAssigned).toHaveBeenCalledWith(
      'faculty-1',
      '507f1f77bcf86cd799439011',
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        facultyUserId: 'faculty-1',
        studentId: '507f1f77bcf86cd799439011',
        title: 'Practice SQL',
        status: 'OPEN',
      }),
    );
    expect(result).toEqual({ id: 'assignment-1', status: 'OPEN' });
  });

  it('rejects creating work for a student outside the faculty assignment scope', async () => {
    const { service, create, isAssigned, userExists } = setup();
    isAssigned.mockResolvedValue(false);

    await expect(
      service.createLearningAssignment(
        { userId: 'faculty-1', role: UserRole.FACULTY },
        '507f1f77bcf86cd799439011',
        {
          title: 'Practice SQL',
          instructions: 'Complete five query exercises.',
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(userExists).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('saves a student submission with the completed assignment state', async () => {
    const { service, findOneAndUpdate } = setup();
    const record = {
      id: 'assignment-1',
      status: 'COMPLETED',
      submissionText: 'I completed the exercises.',
    };
    const exec = vi.fn().mockResolvedValue(record);
    findOneAndUpdate.mockReturnValue({ exec });

    await expect(
      service.completeStudentLearningAssignment(
        '507f1f77bcf86cd799439011',
        '507f1f77bcf86cd799439012',
        'I completed the exercises.',
      ),
    ).resolves.toEqual(record);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: '507f1f77bcf86cd799439012',
        studentId: '507f1f77bcf86cd799439011',
      },
      expect.objectContaining({
        $set: expect.objectContaining({
          status: 'COMPLETED',
          submissionText: 'I completed the exercises.',
        }),
      }),
      { new: true, runValidators: true },
    );
  });
});
