#!/usr/bin/env node
/**
 * Send a live Resend verification email to EMAIL_TEST_RECIPIENT or --to <email>.
 * Usage:
 *   npm run emails:test -- --to you@example.com
 */
const fs = require('fs');
const path = require('path');
const { Resend } = require('resend');

// Load .env manually (no dotenv dependency required)
const envPath = path.join(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

const toArgIdx = process.argv.indexOf('--to');
const recipient =
  (toArgIdx !== -1 ? process.argv[toArgIdx + 1] : null) ||
  process.env.EMAIL_TEST_RECIPIENT ||
  process.env.RESEND_TO_EMAIL ||
  process.env.ADMIN_EMAIL;

const apiKey = process.env.RESEND_API_KEY;
const fromName = process.env.RESEND_FROM_NAME || 'Fusion Mushroom Bars';
const fromEmail = process.env.RESEND_FROM_EMAIL || 'sales@fusionmushroombarss.com';

if (!apiKey) {
  console.error('RESEND_API_KEY is missing in .env');
  process.exit(1);
}
if (!recipient) {
  console.error('Pass --to <email> or set EMAIL_TEST_RECIPIENT in .env');
  process.exit(1);
}

(async () => {
  const resend = new Resend(apiKey);
  const { data, error } = await resend.emails.send({
    from: `${fromName} <${fromEmail}>`,
    to: recipient,
    replyTo: fromEmail,
    subject: `[Test] Resend Transactional Email Verification — ${fromName}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e5e2;border-radius:10px;">
        <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#9a6b32;margin:0 0 8px;">RESEND VERIFICATION</p>
        <h1 style="margin:0 0 12px;color:#111315;font-size:22px;">${fromName} Email System Ready</h1>
        <p style="color:#4b515c;font-size:14px;line-height:1.6;">
          This test confirms your Resend API key, sender domain (<strong>${fromEmail}</strong>), and Modern Clinical Luxury email delivery are working end to end.
        </p>
        <p style="color:#6b7280;font-size:12px;margin-top:18px;">
          Recipient rules active: New orders email Customer + Admin separately; all later status changes email Customer ONLY.
        </p>
      </div>
    `,
    text: `${fromName} Resend verification succeeded from ${fromEmail}. New orders email Customer + Admin separately; all later status changes email Customer ONLY.`,
  });

  if (error) {
    console.error('Resend test send failed:', error);
    process.exit(1);
  }
  console.log(`Test email sent to ${recipient} (Resend ID: ${data?.id})`);
})();
