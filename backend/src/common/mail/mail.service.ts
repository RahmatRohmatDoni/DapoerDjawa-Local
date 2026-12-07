import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly driver: string;
  private readonly fromAddress: string;
  private readonly transporter: nodemailer.Transporter | null;

  constructor(private readonly configService: ConfigService) {
    this.driver = (this.configService.get<string>('MAIL_DRIVER', 'mailpit') || 'mailpit').trim().toLowerCase();
    this.fromAddress = this.configService.get<string>('SMTP_FROM', 'DapoerDjawa <no-reply@dapoerdjawa.local>');

    if (this.driver === 'mailpit' || this.driver === 'smtp') {
      const host = this.configService.get<string>('SMTP_HOST', '127.0.0.1');
      const port = Number(this.configService.get<string>('SMTP_PORT', '1025')) || 1025;
      const user = this.configService.get<string>('SMTP_USER', '');
      const pass = this.configService.get<string>('SMTP_PASS', '');

      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        ...(user ? { auth: { user, pass } } : {}),
        connectionTimeout: 3000,
        greetingTimeout: 3000,
        socketTimeout: 5000,
      });
    } else {
      this.transporter = null;
    }
  }

  async sendMail(options: SendMailOptions): Promise<{ delivered: boolean; channel: 'smtp' | 'console' }> {
    if (this.transporter && (this.driver === 'mailpit' || this.driver === 'smtp')) {
      try {
        await this.transporter.sendMail({
          from: this.fromAddress,
          to: options.to,
          subject: options.subject,
          text: options.text,
          html: options.html,
        });
        this.logger.log(`[Mail/${this.driver}] Terkirim ke ${options.to}: ${options.subject}`);
        return { delivered: true, channel: 'smtp' };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `[Mail/${this.driver}] SMTP lokal tidak dapat dijangkau (${msg}); fallback cetak ke console terminal.`,
        );
      }
    }

    this.logger.log(
      `\n================ [LOCAL MAIL PREVIEW] ================\nTo: ${options.to}\nSubject: ${options.subject}\n------------------------------------------------------\n${options.text}\n======================================================`,
    );
    return { delivered: false, channel: 'console' };
  }

  async sendOtpEmail(to: string, nama: string, code: string): Promise<void> {
    const safeNama = escapeHtml(nama);
    const safeCode = escapeHtml(code);
    await this.sendMail({
      to,
      subject: `[DapoerDjawa] Kode Verifikasi OTP: ${code}`,
      text: `Halo ${nama},\n\nKode OTP pendaftaran akun DapoerDjawa Anda adalah: ${code}\nKode ini berlaku selama 10 menit.\n\nJika Anda tidak merasa mendaftar, abaikan email ini.`,
      html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="margin:0 0 12px">Verifikasi Email DapoerDjawa</h2>
        <p>Halo <strong>${safeNama}</strong>,</p>
        <p>Gunakan kode OTP berikut untuk menyelesaikan pendaftaran akun Anda:</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px;background:#f4f4f5;border-radius:8px;text-align:center;margin:16px 0">${safeCode}</div>
        <p style="color:#666;font-size:13px">Kode berlaku selama 10 menit.</p>
      </div>`,
    });
  }

  async sendPasswordResetEmail(to: string, nama: string, resetUrl: string): Promise<void> {
    const safeNama = escapeHtml(nama);
    const safeUrl = escapeHtml(resetUrl);
    await this.sendMail({
      to,
      subject: '[DapoerDjawa] Link Reset Password',
      text: `Halo ${nama},\n\nKlik link berikut untuk mengatur ulang password akun DapoerDjawa Anda:\n${resetUrl}\n\nLink berlaku selama 30 menit.`,
      html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="margin:0 0 12px">Reset Password DapoerDjawa</h2>
        <p>Halo <strong>${safeNama}</strong>,</p>
        <p>Klik tombol di bawah ini untuk mengatur ulang password Anda:</p>
        <p style="margin:20px 0"><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#111;color:#fff;text-decoration:none;border-radius:8px">Reset Password</a></p>
        <p style="font-size:12px;color:#666;word-break:break-all">${safeUrl}</p>
        <p style="color:#666;font-size:13px">Link berlaku selama 30 menit.</p>
      </div>`,
    });
  }

  async sendAdminInviteEmail(to: string, nama: string, inviteUrl: string): Promise<void> {
    const safeNama = escapeHtml(nama);
    const safeUrl = escapeHtml(inviteUrl);
    await this.sendMail({
      to,
      subject: '[DapoerDjawa] Undangan Admin Dashboard',
      text: `Halo ${nama},\n\nAnda diundang sebagai Admin DapoerDjawa. Silakan buka link berikut untuk mengatur password akun Anda:\n${inviteUrl}\n\nLink berlaku selama 48 jam.`,
      html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="margin:0 0 12px">Undangan Admin DapoerDjawa</h2>
        <p>Halo <strong>${safeNama}</strong>,</p>
        <p>Anda telah diundang untuk mengelola DapoerDjawa sebagai Admin. Klik tombol berikut untuk mengaktifkan akun dan membuat password:</p>
        <p style="margin:20px 0"><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#111;color:#fff;text-decoration:none;border-radius:8px">Aktifkan Akun Admin</a></p>
        <p style="font-size:12px;color:#666;word-break:break-all">${safeUrl}</p>
        <p style="color:#666;font-size:13px">Link berlaku selama 48 jam.</p>
      </div>`,
    });
  }
}
