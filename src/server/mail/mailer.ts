import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Transporter } from "nodemailer";
import { serverEnv } from "@/config/env.server";

export type Mail = { to: string; subject: string; text: string };

/** True when emails can be sent (SMTP configured, or a test/dev transport). */
export function isMailEnabled(): boolean {
  const transport = serverEnv.MAIL_TRANSPORT;
  if (transport === "smtp")
    return Boolean(serverEnv.SMTP_HOST && serverEnv.SMTP_USER && serverEnv.SMTP_PASSWORD);
  return transport === "file" || transport === "log";
}

let smtp: Promise<Transporter> | null = null;

async function smtpTransport() {
  smtp ??= import("nodemailer").then((nodemailer) =>
    nodemailer.createTransport({
      host: serverEnv.SMTP_HOST,
      port: serverEnv.SMTP_PORT,
      // 465 = TLS from the start; other ports upgrade with STARTTLS (required).
      secure: serverEnv.SMTP_PORT === 465,
      requireTLS: serverEnv.SMTP_PORT !== 465,
      auth: { user: serverEnv.SMTP_USER, pass: serverEnv.SMTP_PASSWORD },
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
    }),
  );
  return smtp;
}

/** Sends a plain-text email. Throws when mail is off, so callers can tell the person. */
export async function sendMail(mail: Mail): Promise<void> {
  const transport = serverEnv.MAIL_TRANSPORT;
  if (!isMailEnabled()) throw new Error("Email is not configured.");
  if (transport === "smtp") {
    await (await smtpTransport()).sendMail({ from: serverEnv.MAIL_FROM, ...mail });
    return;
  }
  if (transport === "file") {
    const dir = serverEnv.MAIL_OUTBOX_DIR ?? path.join(process.cwd(), "test-results", "outbox");
    await mkdir(dir, { recursive: true });
    const name = `${Date.now()}-${randomBytes(4).toString("hex")}.json`;
    await writeFile(path.join(dir, name), JSON.stringify({ from: serverEnv.MAIL_FROM, ...mail }));
    return;
  }
  // Development only: the link is printed so it can be opened locally.
  console.info(`[mail] to=${mail.to} subject=${mail.subject}\n${mail.text}`);
}
