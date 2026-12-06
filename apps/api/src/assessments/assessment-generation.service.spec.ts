import { BadRequestException, HttpException, ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AssessmentGenerationService } from './assessment-generation.service.js';

const configuration: any = {
  title: 'Data Structures Quiz', subject: 'Computer Science', topic: 'Trees', questionCount: 1,
  marksPerQuestion: 2, durationMinutes: 20, difficulty: { easy: 1, medium: 0, hard: 0 },
  questionTypes: [{ type: 'MCQ', count: 1 }],
};

const mcq = (overrides: Record<string, unknown> = {}) => ({
  questionText: 'Which traversal visits a node before its children?', type: 'MCQ', options: ['Preorder', 'Inorder', 'Postorder', 'Level order'],
  correctAnswer: 'Preorder', correctAnswers: [], explanation: 'Preorder visits the root first.', expectedAnswer: '', rubric: [],
  difficulty: 'EASY', marks: 2, topic: 'Trees', tags: [], ...overrides,
});

describe('AssessmentGenerationService', () => {
  it('checks that requested difficulty and question type counts match total', () => {
    const service = new AssessmentGenerationService({ get: vi.fn() } as any);
    expect(() => (service as any).validateConfiguration({ ...configuration, difficulty: { easy: 1, medium: 1, hard: 0 } })).toThrow(BadRequestException);
    expect(() => (service as any).validateConfiguration({ ...configuration, questionTypes: [{ type: 'MCQ', count: 0 }] })).toThrow(BadRequestException);
  });

  it('rejects malformed answer keys and repeated questions', () => {
    const service = new AssessmentGenerationService({ get: vi.fn() } as any);
    const requested = { MCQ: 1 };
    expect(() => (service as any).validateGenerated([mcq({ correctAnswer: 'Missing option' })], configuration, { ...requested })).toThrow(BadRequestException);
    expect(() => (service as any).validateGenerated([mcq(), mcq()], { ...configuration, questionCount: 2, difficulty: { easy: 2, medium: 0, hard: 0 } }, { MCQ: 2 })).toThrow(BadRequestException);
  });

  it('fails closed when the AI provider is disabled', async () => {
    const config = { get: (key: string, fallback?: string) => key === 'AI_ENABLED' ? 'false' : fallback };
    const service = new AssessmentGenerationService(config as any);
    await expect(service.generate(configuration)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('applies a per-faculty generation request limit', () => {
    const service = new AssessmentGenerationService({ get: vi.fn() } as any);
    for (let index = 0; index < 3; index += 1) (service as any).enforceRateLimit('faculty-1');
    expect(() => (service as any).enforceRateLimit('faculty-1')).toThrow(HttpException);
  });
});
