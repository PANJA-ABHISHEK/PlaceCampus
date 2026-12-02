import { describe, expect, it, vi } from 'vitest';
import { EvidenceStatus } from '@placecampus/shared-types';
import { VerificationService } from './verification.service.js';

const evidence = {
  _id: 'evidence-1',
  studentId: 'student-1',
  document: { key: 'evidence/student-1/certificate.pdf' },
};

function makeService(
  options: {
    recordExists?: any;
    updatedEvidence?: any;
    queueAdd?: any;
    emit?: any;
  } = {},
) {
  const {
    recordExists = null,
    updatedEvidence = evidence,
    queueAdd = vi.fn().mockResolvedValue({ id: 'job-1' }),
    emit = vi.fn().mockReturnValue(true),
  } = options;
  const recordModel = { exists: vi.fn().mockResolvedValue(recordExists) };
  const extractionModel = {};
  const analysisModel = {};
  const aiAnalysisService = {};
  const evidenceModel = {
    findOneAndUpdate: vi.fn().mockReturnValue({
      lean: () => ({ exec: vi.fn().mockResolvedValue(updatedEvidence) }),
    }),
  };
  const evidenceService = {
    updateVerificationResult: vi.fn().mockResolvedValue(undefined),
  };
  const queue = { add: queueAdd };
  const eventEmitter = { emit };
  const service = new VerificationService(
    recordModel as any,
    evidenceModel as any,
    extractionModel as any,
    analysisModel as any,
    evidenceService as any,
    aiAnalysisService as any,
    queue as any,
    eventEmitter as any,
  );
  return {
    service,
    recordModel,
    evidenceModel,
    evidenceService,
    queue,
    eventEmitter,
  };
}

describe('VerificationService.startMissingVerification', () => {
  it('restarts verification and queues an evidence document with no record', async () => {
    const { service, evidenceModel, queue } = makeService();

    await expect(
      service.startMissingVerification('evidence-1', 'student-1'),
    ).resolves.toBe(true);

    expect(evidenceModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: 'evidence-1',
        studentId: 'student-1',
        status: {
          $in: [
            EvidenceStatus.NEEDS_REVIEW,
            EvidenceStatus.RESUBMISSION_REQUESTED,
            EvidenceStatus.UNVERIFIED,
          ],
        },
      }),
      expect.objectContaining({ $set: { status: EvidenceStatus.PROCESSING } }),
      { new: true },
    );
    expect(queue.add).toHaveBeenCalledWith(
      'verify-evidence',
      {
        evidenceId: 'evidence-1',
        studentId: 'student-1',
        documentKey: evidence.document.key,
      },
      expect.any(Object),
    );
  });

  it('uses in-process verification when Redis rejects the retry', async () => {
    const queueAdd = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const { service, eventEmitter } = makeService({ queueAdd });

    await expect(
      service.startMissingVerification('evidence-1', 'student-1'),
    ).resolves.toBe(true);

    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'evidence.verification.fallback',
      {
        evidenceId: 'evidence-1',
        studentId: 'student-1',
        documentKey: evidence.document.key,
      },
    );
  });

  it('does not retry evidence without a supporting document', async () => {
    const { service, queue } = makeService({ updatedEvidence: null });

    await expect(
      service.startMissingVerification('evidence-1', 'student-1'),
    ).resolves.toBe(false);
    expect(queue.add).not.toHaveBeenCalled();
  });
});
