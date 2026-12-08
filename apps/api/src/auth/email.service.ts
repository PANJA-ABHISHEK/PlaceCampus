import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';

@Injectable()
export class AuthEmailService {
  private readonly logger = new Logger(AuthEmailService.name);

  constructor(private readonly config: ConfigService) {}

  isConfigured() {
    return Boolean(
      this.config.get<string>('EMAIL_HOST') &&
      this.config.get<string>('EMAIL_USER') &&
      this.config.get<string>('EMAIL_PASSWORD'),
    );
  }

  async sendPasswordReset(to: string, name: string, resetUrl: string) {
    if (!this.isConfigured()) throw new Error('Email delivery is not configured.');

    const host = this.config.get<string>('EMAIL_HOST')!;
    const port = Number(this.config.get<string>('EMAIL_PORT', '587'));
    const user = this.config.get<string>('EMAIL_USER')!;
    const password = this.config.get<string>('EMAIL_PASSWORD')!;
    const from = this.config.get<string>('EMAIL_FROM', user);
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass: password },
    });

    try {
      await transporter.sendMail({
        from,
        to,
        subject: 'Reset your PlaceCampus password',
        text: `Hello ${name},\n\nUse this one-time link to reset your PlaceCampus password. It expires in 30 minutes.\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
        html: `<p>Hello ${escapeHtml(name)},</p><p>Use this one-time link to reset your PlaceCampus password. It expires in 30 minutes.</p><p><a href="${escapeHtml(resetUrl)}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
      });
    } catch {
      // Never log recipient credentials, reset URLs, or provider payloads.
      this.logger.error('Password reset email delivery failed.');
      throw new Error('Email delivery failed.');
    } finally {
      transporter.close();
    }
  }

  async sendInterviewUpdate(to: string, name: string, subject: string, message: string) {
    if (!this.isConfigured()) return;
    const host = this.config.get<string>('EMAIL_HOST')!;
    const port = Number(this.config.get<string>('EMAIL_PORT', '587'));
    const user = this.config.get<string>('EMAIL_USER')!;
    const transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass: this.config.get<string>('EMAIL_PASSWORD')! } });
    try {
      await transporter.sendMail({ from: this.config.get<string>('EMAIL_FROM', user), to, subject, text: `Hello ${name},\n\n${message}\n\nView your interview schedule in PlaceCampus: /student/interviews`, html: `<p>Hello ${escapeHtml(name)},</p><p>${escapeHtml(message)}</p><p>View your interview schedule in PlaceCampus.</p>` });
    } catch {
      this.logger.error('Interview schedule email delivery failed.');
    } finally {
      transporter.close();
    }
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}
