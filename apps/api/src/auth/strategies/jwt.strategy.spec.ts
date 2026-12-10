import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy account lifecycle checks', () => {
  const sessionId = '507f1f77bcf86cd799439011';
  const payload = { sub: '507f1f77bcf86cd799439012', sid: sessionId, role: 'recruiter' };
  const build = (user: any) => new JwtStrategy(
    { get: () => 'secret' } as any,
    { findById: vi.fn(() => ({ select: vi.fn().mockReturnThis(), lean: vi.fn().mockReturnThis(), exec: vi.fn().mockResolvedValue({ expiresAt: new Date(Date.now() + 60_000) }) })) } as any,
    { findById: vi.fn().mockResolvedValue(user) } as any,
  );

  it('denies an otherwise valid token immediately after its account is disabled', async () => {
    await expect(build({ isActive: false }).validate(payload)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('allows an active account with a live refresh session', async () => {
    const result = await build({ isActive: true }).validate(payload);
    expect(result).toMatchObject({ userId: payload.sub, sessionId, role: 'recruiter' });
  });
});
