import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InjectQueue } from '@nestjs/bull';
import { Model } from 'mongoose';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Queue } from 'bull';
import { EvidenceStatus } from '@placecampus/shared-types';
import { VerificationRecord } from './schemas/verification-record.schema.js';
import { EvidenceService } from '../evidence/evidence.service.js';
import { Evidence } from '../evidence/schemas/evidence.schema.js';
import { EvidenceExtraction } from './schemas/evidence-extraction.schema.js';
import { AiAnalysis } from './schemas/ai-analysis.schema.js';
import { AiAnalysisService } from './ai/ai-analysis.service.js';
import { VERIFICATION_ENQUEUE_TIMEOUT_MS } from '../evidence/evidence.service.js';

const VERIFICATION_JOB = 'verify-evidence';

@Injectable()
export class VerificationService {
  constructor(
    @InjectModel(VerificationRecord.name)
    private recordModel: Model<VerificationRecord>,
    @InjectModel(Evidence.name)
    private evidenceModel: Model<Evidence>,
    @InjectModel(EvidenceExtraction.name)
    private extractionModel: Model<EvidenceExtraction>,
    @InjectModel(AiAnalysis.name)
    private analysisModel: Model<AiAnalysis>,
    private evidenceService: EvidenceService,
    private aiAnalysisService: AiAnalysisService,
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

  /** Retry just the advisory AI step when OCR and deterministic verification succeeded. */
  async retryAiAnalysis(evidenceId: string, studentId: string) {
    const evidence = await this.evidenceModel
      .findOne({ _id: evidenceId, studentId })
      .lean()
      .exec();
    if (!evidence) throw new NotFoundException('Evidence not found.');
    if (!evidence.document?.key) {
      throw new BadRequestException(
        'Attach a supporting document before running AI analysis.',
      );
    }
    if (evidence.status === EvidenceStatus.PROCESSING) {
      throw new ConflictException('Evidence verification is already running.');
    }

    const record = await this.recordModel
      .findOne({ evidenceId, studentId })
      .sort({ attemptNumber: -1 })
      .lean()
      .exec();
    if (!record) {
      const started = await this.startMissingVerification(
        evidenceId,
        studentId,
      );
      if (!started) {
        throw new BadRequestException(
          'Automated verification could not be restarted. Try again or continue with manual review.',
        );
      }
      return { status: 'PROCESSING' as const };
    }

    const previousAnalysis = record.aiAnalysisId
      ? await this.analysisModel.findById(record.aiAnalysisId).lean().exec()
      : await this.analysisModel
          .findOne({ evidenceId, studentId })
          .sort({ version: -1, createdAt: -1 })
          .lean()
          .exec();
    if (previousAnalysis?.status === 'SUCCEEDED') {
      throw new BadRequestException(
        'AI analysis already completed for this evidence.',
      );
    }
    if (previousAnalysis?.status === 'DISABLED') {
      throw new BadRequestException(
        previousAnalysis.errorDetail ||
          'AI analysis is disabled for this evidence.',
      );
    }

    const extraction = record.extractionId
      ? await this.extractionModel.findById(record.extractionId).lean().exec()
      : await this.extractionModel
          .findOne({ evidenceId, studentId })
          .sort({ version: -1, createdAt: -1 })
          .lean()
          .exec();
    if (!extraction?.text?.trim()) {
      throw new BadRequestException(
        'No readable text was extracted. Replace the supporting document and resubmit it.',
      );
    }

    const reviewStatus = evidence.status;
    const claimed = await this.evidenceModel
      .findOneAndUpdate(
        {
          _id: evidenceId,
          studentId,
          status: {
            $in: [
              EvidenceStatus.NEEDS_REVIEW,
              EvidenceStatus.RESUBMISSION_REQUESTED,
            ],
          },
        },
        { $set: { status: EvidenceStatus.PROCESSING } },
        { new: true },
      )
      .lean()
      .exec();
    if (!claimed) {
      throw new ConflictException(
        'Evidence status changed. Refresh the review and try again.',
      );
    }

    try {
      const version = (previousAnalysis?.version ?? 0) + 1;
      const result = await this.aiAnalysisService.analyze(
        {
          evidenceId,
          studentId,
          version,
          type: evidence.type,
          title: evidence.title,
          issuer: evidence.issuer,
          issuedDate: evidence.issuedDate,
        },
        {
          text: extraction.text,
          method: extraction.method as any,
          status: extraction.status as any,
          hasText: true,
          wordCount: extraction.wordCount,
          charCount: extraction.charCount,
          ocrConfidence: extraction.ocrConfidence,
          pageCount: extraction.pageCount,
          pages: [],
          fileSha256: extraction.fileSha256 ?? null,
          textFingerprint: extraction.textFingerprint ?? null,
          engineVersions: extraction.engineVersions ?? {},
          durationMs: extraction.durationMs ?? 0,
        },
      );
      await this.recordModel.updateOne(
        { _id: record._id },
        {
          $set: {
            aiProvider: result.outcome.provider,
            modelVersion: result.outcome.model ?? 'none',
            aiStatus: result.outcome.status,
            aiAnalysisId: result.analysisId,
            aiResult: result.legacy,
          },
        },
      );
      return { status: result.outcome.status };
    } finally {
      await this.evidenceModel.updateOne(
        { _id: evidenceId, studentId, status: EvidenceStatus.PROCESSING },
        { $set: { status: reviewStatus } },
      );
    }
  }
}
