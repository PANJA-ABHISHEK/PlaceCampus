import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InjectQueue } from '@nestjs/bull';
import { Model } from 'mongoose';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Queue } from 'bull';
import { EvidenceStatus } from '@placecampus/shared-types';
import { VerificationRecord } from './schemas/verification-record.schema.js';
import { EvidenceService } from '../evidence/evidence.service.js';
import { Evidence } from '../evidence/schemas/evidence.schema.js';
import { VERIFICATION_ENQUEUE_TIMEOUT_MS } from '../evidence/evidence.service.js';

const VERIFICATION_JOB = 'verify-evidence';

@Injectable()
export class VerificationService {
  constructor(
    @InjectModel(VerificationRecord.name)
    private recordModel: Model<VerificationRecord>,
    @InjectModel(Evidence.name)
    private evidenceModel: Model<Evidence>,
    private evidenceService: EvidenceService,
    @InjectQueue('verification') private verificationQueue: Queue,
    private eventEmitter: EventEmitter2,
  ) {}

  /**
   * Repair evidence that reached the faculty queue before its automated
   * verification record was saved (for example, while Redis was unavailable).
   * The status transition is atomic so opening the same review twice does not
   * enqueue duplicate runs.
   */
  async startMissingVerification(evidenceId: string, studentId: string) {
    const existing = await this.recordModel.exists({ evidenceId, studentId });
    if (existing) return false;

    const evidence = await this.evidenceModel
      .findOneAndUpdate(
        {
          _id: evidenceId,
          studentId,
          status: {
            $in: [
              EvidenceStatus.NEEDS_REVIEW,
              EvidenceStatus.RESUBMISSION_REQUESTED,
              EvidenceStatus.UNVERIFIED,
            ],
          },
          'document.key': { $exists: true, $ne: '' },
        },
        {
          $set: { status: EvidenceStatus.PROCESSING },
          $unset: { rejectionReason: 1 },
        },
        { new: true },
      )
      .lean()
      .exec();

    const documentKey = evidence?.document?.key;
    if (!evidence || !documentKey) return false;

    const job = { evidenceId: String(evidence._id), studentId, documentKey };
    let enqueueTimer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.verificationQueue.add(VERIFICATION_JOB, job, {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: true,
        }),
        new Promise((_, reject) => {
          enqueueTimer = setTimeout(
            () => reject(new Error('Verification queue unavailable')),
            VERIFICATION_ENQUEUE_TIMEOUT_MS,
          );
        }),
      ]);
    } catch {
      const fallbackStarted = this.eventEmitter.emit(
        'evidence.verification.fallback',
        job,
      );
      if (!fallbackStarted) {
        await this.evidenceService.updateVerificationResult(
          evidenceId,
          studentId,
          EvidenceStatus.NEEDS_REVIEW,
          'Automated verification could not be restarted. Manual faculty review is required.',
        );
      }
    } finally {
      clearTimeout(enqueueTimer);
    }

    return true;
  }

  async getLatestRecord(evidenceId: string, studentId: string) {
    // 1. Verify ownership first
    await this.evidenceService.findOne(evidenceId, studentId);

    // 2. Fetch latest verification record
    const record = await this.recordModel
      .findOne({ evidenceId, studentId })
      .sort({ attemptNumber: -1 })
      .exec();

    if (!record) {
      throw new NotFoundException(
        'No verification record found for this evidence',
      );
    }

    // Sanitize the record (don't leak AI API internal errors, full AI dumps, etc., unless necessary)
    const sanitized = record.toObject();
    delete (sanitized as any)._id;
    delete (sanitized as any).__v;
    // Students see the neutral AI summary only, never the full analysis (§ data model ai_analyses).
    (sanitized as any).aiSummary = (sanitized as any).aiResult?.summary ?? null;
    delete (sanitized as any).aiResult;
    delete (sanitized as any).aiAnalysisId;
    delete (sanitized as any).errorInformation; // Hide raw errors
    delete (sanitized as any).duplicateMatches; // May reference other students' evidence
    delete (sanitized as any).extractionId;

    return sanitized;
  }
}
