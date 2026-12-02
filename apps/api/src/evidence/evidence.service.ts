import {
  Injectable,
  Optional,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Evidence } from './schemas/evidence.schema.js';
import { CreateEvidenceDto, UpdateEvidenceDto } from './dto/evidence.dto.js';
import { EvidenceStatus } from '@placecampus/shared-types';

/** How long to wait for Redis to accept a verification job before falling back to manual review. */
export const VERIFICATION_ENQUEUE_TIMEOUT_MS = 5000;

@Injectable()
export class EvidenceService {
  constructor(
    @InjectModel(Evidence.name) private evidenceModel: Model<Evidence>,
    @InjectQueue('verification') private verificationQueue: Queue,
    @Optional() private eventEmitter?: EventEmitter2,
  ) {}

  sanitize(evidence: any) {
    const doc = evidence.toObject ? evidence.toObject() : evidence;
    doc.id = doc._id.toString();
    delete doc._id;
    delete doc.__v;
    // Don't leak the storage internal key
    if (doc.document && doc.document.key) {
      delete doc.document.key;
    }
    return doc;
  }

  async findAllForStudent(studentId: string) {
    const items = await this.evidenceModel
      .find({ studentId })
      .sort({ createdAt: -1 })
      .exec();
    return items.map((i) => this.sanitize(i));
  }

  async findOne(id: string, studentId: string) {
    const evidence = await this.evidenceModel
      .findOne({ _id: id, studentId })
      .exec();
    if (!evidence) {
      throw new NotFoundException('Evidence not found');
    }
    return this.sanitize(evidence);
  }

  async create(studentId: string, dto: CreateEvidenceDto) {
    const created = new this.evidenceModel({
      ...dto,
      studentId,
      status: EvidenceStatus.UNVERIFIED,
    });
    const saved = await created.save();
    return this.sanitize(saved);
  }

  async update(id: string, studentId: string, dto: UpdateEvidenceDto) {
    const evidence = await this.evidenceModel
      .findOne({ _id: id, studentId })
      .exec();
    if (!evidence) {
      throw new NotFoundException('Evidence not found');
    }

    // Status enforcement rules
    if (
      evidence.status === EvidenceStatus.VERIFIED ||
      evidence.status === EvidenceStatus.PROCESSING
    ) {
      throw new ForbiddenException(
        `Cannot edit evidence that is currently ${evidence.status}`,
      );
    }

    // Apply only provided fields. With ES2022+ class fields the transformed DTO
    // has every property as an own `undefined`, which would wipe required
    // fields like title and type. `null` is kept so a field can be cleared.
    let changed = false;
    for (const [key, value] of Object.entries(dto)) {
      if (value === undefined) continue;
      if (value !== undefined) evidence.set(key, value);
      changed = true;
    }

    if (
      changed &&
      (evidence.status === EvidenceStatus.REJECTED ||
        evidence.status === EvidenceStatus.RESUBMISSION_REQUESTED)
    ) {
      // An edited rejected item is a new student submission. Clear the old
      // decision and put it back into the faculty review queue.
      evidence.status = EvidenceStatus.UNVERIFIED;
      evidence.rejectionReason = undefined;
    }

    const updated = await evidence.save();
    if (changed && updated.status === EvidenceStatus.UNVERIFIED) {
      this.eventEmitter?.emit('evidence.review_needed', { evidenceId: id });
    }
    return this.sanitize(updated);
  }

  /** Resubmits a corrected item, re-running OCR/AI against its current document. */
  async resubmit(id: string, studentId: string) {
    const evidence = await this.evidenceModel.findOne({ _id: id, studentId }).exec();
    if (!evidence) throw new NotFoundException('Evidence not found');
    if (evidence.status !== EvidenceStatus.REJECTED && evidence.status !== EvidenceStatus.RESUBMISSION_REQUESTED) {
      throw new BadRequestException('Only rejected evidence or evidence returned for changes can be resubmitted.');
    }

    evidence.rejectionReason = undefined;
    if (!evidence.document?.key) {
      // External-link or metadata-only evidence still reaches a human reviewer.
      evidence.status = EvidenceStatus.NEEDS_REVIEW;
      const updated = await evidence.save();
      this.eventEmitter?.emit('evidence.review_needed', { evidenceId: id });
      return this.sanitize(updated);
    }

    evidence.status = EvidenceStatus.PROCESSING;
    const updated = await evidence.save();
    await this.startVerification(id, studentId, evidence.document.key);
    return this.sanitize(updated);
  }

  async delete(id: string, studentId: string) {
    const evidence = await this.evidenceModel
      .findOne({ _id: id, studentId })
      .exec();
    if (!evidence) {
      throw new NotFoundException('Evidence not found');
    }

    if (
      evidence.status === EvidenceStatus.VERIFIED ||
      evidence.status === EvidenceStatus.PROCESSING
    ) {
      throw new ForbiddenException(
        `Cannot delete evidence that is currently ${evidence.status}`,
      );
    }

    await this.evidenceModel.deleteOne({ _id: id }).exec();
    return { success: true };
  }

  // Handle document attachment
  async attachDocument(id: string, studentId: string, documentMeta: any) {
    const evidence = await this.evidenceModel
      .findOne({ _id: id, studentId })
      .exec();
    if (!evidence) {
      throw new NotFoundException('Evidence not found');
    }

    if (
      evidence.status === EvidenceStatus.VERIFIED ||
      evidence.status === EvidenceStatus.PROCESSING
    ) {
      throw new ForbiddenException(
        `Cannot attach documents to evidence that is currently ${evidence.status}`,
      );
    }

    evidence.document = documentMeta;
    evidence.status = EvidenceStatus.PROCESSING;
    evidence.rejectionReason = undefined;

    const updated = await evidence.save();

    await this.startVerification(id, studentId, documentMeta.key);
    return this.sanitize(updated);
  }

  private async startVerification(id: string, studentId: string, documentKey: string) {
    // Bull waits for Redis to reconnect instead of failing, so bound the wait.
    let enqueueTimer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.verificationQueue.add(
          'verify-evidence',
          {
            evidenceId: id,
            studentId,
            documentKey,
          },
          {
            attempts: 3,
            backoff: { type: 'exponential', delay: 5000 },
            removeOnComplete: true,
          },
        ),
        new Promise((_, reject) => {
          enqueueTimer = setTimeout(
            () => reject(new Error('Verification queue unavailable')),
            VERIFICATION_ENQUEUE_TIMEOUT_MS,
          );
        }),
      ]);
    } catch {
      // Keep verification automated when Redis is unavailable by handing the
      // same job to the in-process listener registered by VerificationModule.
      // The worker changes PROCESSING to NEEDS_REVIEW when its findings are ready.
      const fallbackStarted = this.eventEmitter?.emit(
        'evidence.verification.fallback',
        {
          evidenceId: id,
          studentId,
          documentKey,
        },
      );
      if (fallbackStarted) return;

      // If the verification module is unavailable, don't leave the student
      // with a permanent PROCESSING state; route it to a manual reviewer.
      await this.updateVerificationResult(
        id,
        studentId,
        EvidenceStatus.NEEDS_REVIEW,
        'Automated verification could not be started. Manual faculty review is required.',
      );
    } finally {
      clearTimeout(enqueueTimer);
    }

  }

  // Allow controller to access internal document data for download
  async getInternalDocumentMeta(id: string, studentId: string) {
    const evidence = await this.evidenceModel
      .findOne({ _id: id, studentId })
      .exec();
    if (!evidence || !evidence.document) {
      throw new NotFoundException('Evidence document not found');
    }
    return evidence.document;
  }

  // Secure internal method for the verification worker
  async updateVerificationResult(
    id: string,
    studentId: string,
    status: EvidenceStatus,
    reason?: string,
  ) {
    const evidence = await this.evidenceModel
      .findOne({ _id: id, studentId })
      .exec();
    if (!evidence) {
      throw new NotFoundException('Evidence not found');
    }

    evidence.status = status;

    if (
      status === EvidenceStatus.REJECTED ||
      status === EvidenceStatus.NEEDS_REVIEW ||
      status === EvidenceStatus.RESUBMISSION_REQUESTED
    ) {
      evidence.rejectionReason = reason;
    } else {
      evidence.rejectionReason = undefined;
    }

    if (status === EvidenceStatus.VERIFIED) {
      evidence.verifiedAt = new Date().toISOString();
    }

    const updated = await evidence.save();
    // Hand the item to the reviewer router (assignments module).
    if (status === EvidenceStatus.NEEDS_REVIEW) {
      this.eventEmitter?.emit('evidence.review_needed', { evidenceId: id });
    }
    return this.sanitize(updated);
  }
}
