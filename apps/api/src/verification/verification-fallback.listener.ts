import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { VerificationProcessor } from './verification.processor.js';
import type { VerifyEvidenceJob } from './verification.processor.js';

/** Keeps document verification running in-process if Redis is unavailable. */
@Injectable()
export class VerificationFallbackListener {
  private readonly logger = new Logger(VerificationFallbackListener.name);

  constructor(private readonly processor: VerificationProcessor) {}

  @OnEvent('evidence.verification.fallback')
  async handle(data: VerifyEvidenceJob) {
    try {
      this.logger.warn(`Redis unavailable; verifying evidence ${data.evidenceId} in-process.`);
      await this.processor.handleFallback(data);
    } catch (error: any) {
      this.logger.error(`In-process verification failed for ${data.evidenceId}: ${error.message}`, error.stack);
    }
  }
}
