import { afterEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '@placecampus/shared-types';
import { UsersService } from './users.service.js';

const originalDemoMode = process.env.DEMO_MODE;
const originalNodeEnv = process.env.NODE_ENV;

afterEach(() => {
  if (originalDemoMode === undefined) delete process.env.DEMO_MODE;
  else process.env.DEMO_MODE = originalDemoMode;
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
});

function serviceForFind(find: ReturnType<typeof vi.fn>) {
  return new UsersService({ find } as any, {} as any);
}

describe('UsersService.findActiveStudentIds', () => {
  it('includes demo student accounts while demo mode is enabled', async () => {
    process.env.DEMO_MODE = 'true';
    process.env.NODE_ENV = 'development';
    const exec = vi.fn().mockResolvedValue([{ _id: 'demo-student' }]);
    const select = vi.fn(() => ({ lean: () => ({ exec }) }));
    const find = vi.fn(() => ({ select }));

    const result = await serviceForFind(find).findActiveStudentIds();

    expect(result).toEqual(['demo-student']);
    expect(find).toHaveBeenCalledWith({
      isActive: true,
      $or: [{ role: UserRole.STUDENT }, { roles: UserRole.STUDENT }],
    });
  });

  it('excludes demo student accounts outside demo mode', async () => {
    delete process.env.DEMO_MODE;
    process.env.NODE_ENV = 'production';
    const exec = vi.fn().mockResolvedValue([]);
    const select = vi.fn(() => ({ lean: () => ({ exec }) }));
    const find = vi.fn(() => ({ select }));

    await serviceForFind(find).findActiveStudentIds();

    expect(find).toHaveBeenCalledWith(expect.objectContaining({ isDemoData: { $ne: true } }));
  });
});
