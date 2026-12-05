/**
 * Transactional e-mail. Three modes, chosen by the environment:
 * - SMTP_URL + MAIL_FROM: real delivery through the configured SMTP server;
 * - MAIL_OUTBOX_DIR: each message is written as a JSON file (automated tests);
 * - neither: nothing is sent. In development the message is printed to the
 *   console; in production only the subject is logged (links are secrets).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";

export type MailResult = { delivered: boolean; mode: "smtp" | "outbox" | "console" | "disabled" };

let transporter: Transporter | undefined;

export function mailDeliveryAvailable(): boolean {
  const e = env();
  return Boolean((e.SMTP_URL && e.MAIL_FROM) || process.env.MAIL_OUTBOX_DIR);
}

export async function sendMail(message: { to: string; subject: string; text: string }): Promise<MailResult> {
  const e = env();
  const outbox = process.env.MAIL_OUTBOX_DIR;
  if (outbox) {
    await mkdir(outbox, { recursive: true });
    const file = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
    await writeFile(join(outbox, file), JSON.stringify({ ...message, sentAt: new Date().toISOString() }), "utf8");
    return { delivered: true, mode: "outbox" };
  }
  if (e.SMTP_URL && e.MAIL_FROM) {
    transporter ??= nodemailer.createTransport(e.SMTP_URL);
    await transporter.sendMail({ from: e.MAIL_FROM, ...message });
    return { delivered: true, mode: "smtp" };
  }
  if (e.NODE_ENV !== "production") {
    console.info(`[mail:console] to=${message.to} subject=${message.subject}\n${message.text}`);
    return { delivered: false, mode: "console" };
  }
  console.warn(`[mail] not sent, no delivery configured: ${message.subject}`);
  return { delivered: false, mode: "disabled" };
}
