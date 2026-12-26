import { render } from '@react-email/render';
import type { ReactElement } from 'react';
import { Resend } from 'resend';
import prisma from '@/lib/prisma';

export const SITE_URL =
    process.env.NEXT_PUBLIC_BASE_URL || 'https://fusionmushroombarss.com';

export const RESEND_FROM_NAME =
    process.env.RESEND_FROM_NAME || 'Fusion Mushroom Bars';
export const RESEND_FROM_EMAIL =
    process.env.RESEND_FROM_EMAIL || 'sales@fusionmushroombarss.com';
export const RESEND_TO_EMAIL =
    process.env.RESEND_TO_EMAIL || process.env.ADMIN_EMAIL || RESEND_FROM_EMAIL;

export const ORDER_EMAIL = RESEND_FROM_EMAIL;
export const FROM_ORDERS = `${RESEND_FROM_NAME} <${RESEND_FROM_EMAIL}>`;
export const FROM_SYSTEM = `${RESEND_FROM_NAME} <${RESEND_FROM_EMAIL}>`;
export const FROM_CONTACT = `${RESEND_FROM_NAME} <${RESEND_FROM_EMAIL}>`;

export function isEmailEnabled(): boolean {
    return process.env.EMAIL_ENABLED !== 'false';
}

export function getAdminEmail(): string {
    return process.env.RESEND_TO_EMAIL || process.env.ADMIN_EMAIL || ORDER_EMAIL;
}

export function getAdminOrderEmails(): string[] {
    const raw = process.env.ADMIN_ORDER_EMAILS || getAdminEmail();
    return raw
        .split(',')
        .map((e) => e.trim())
        .filter(Boolean);
}

export function getResend() {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) return null;
    return new Resend(apiKey);
}

export function isDummyResendKey(apiKey?: string) {
    return apiKey?.startsWith('re_123');
}

export function siteUrl(path = '') {
    const base = SITE_URL.replace(/\/$/, '');
    if (!path) return base;
    return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!local || !domain) return '***';
    const visible = local.slice(0, 2);
    return `${visible}***@${domain}`;
}

export function htmlToPlainText(html: string): string {
    return html
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<\/(p|div|h1|h2|h3|tr|li)>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

export async function renderEmail(component: ReactElement) {
    return render(component);
}

export interface EmailAttachment {
    filename: string;
    content: Buffer | string;
    contentType?: string;
}

export async function sendEmail(options: {
    from: string;
    to: string | string[];
    subject: string;
    html: string;
    text?: string;
    replyTo?: string;
    idempotencyKey?: string;
    attachments?: EmailAttachment[];
}) {
    if (!isEmailEnabled()) {
        return { skipped: true as const, disabled: true as const };
    }

    const resend = getResend();
    if (!resend) return { skipped: true as const };

    const apiKey = process.env.RESEND_API_KEY;
    if (isDummyResendKey(apiKey)) {
        return { skipped: true as const, dummy: true as const };
    }

    // Staging safety override: never email real customers when EMAIL_TEST_RECIPIENT is set
    const testOverride = process.env.EMAIL_TEST_RECIPIENT?.trim();
    const effectiveTo = testOverride ? testOverride : options.to;
    const effectiveSubject = testOverride
        ? `[STAGING -> ${Array.isArray(options.to) ? options.to.join(',') : options.to}] ${options.subject}`
        : options.subject;

    const { data, error } = await resend.emails.send(
        {
            from: options.from,
            to: effectiveTo,
            subject: effectiveSubject,
            html: options.html,
            text: options.text || htmlToPlainText(options.html),
            replyTo: options.replyTo,
            attachments: options.attachments?.map((a) => ({
                filename: a.filename,
                content: a.content,
                contentType: a.contentType,
            })),
        },
        options.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : undefined,
    );

    if (error) throw error;
    return { success: true as const, id: data?.id };
}

/**
 * Idempotent transactional send backed by EmailLog table.
 * Never throws so an email failure can never break order creation or status transitions.
 */
export async function sendIdempotentEmail(params: {
    idempotencyKey: string;
    orderId?: string;
    eventType: string;
    recipientRole: 'customer' | 'admin';
    to: string | string[];
    from: string;
    replyTo?: string;
    template: string;
    subject: string;
    html: string;
    text?: string;
    attachments?: EmailAttachment[];
    forceResend?: boolean;
}) {
    const toList = Array.isArray(params.to) ? params.to : [params.to];
    const masked = toList.map(maskEmail).join(', ');
    const key = params.forceResend
        ? `${params.idempotencyKey}:resend:${Date.now()}`
        : params.idempotencyKey;

    try {
        const existing = await (prisma as any).emailLog.findUnique({
            where: { idempotencyKey: key },
        });
        if (existing) {
            return { skipped: true as const, duplicate: true as const, logId: existing.id };
        }

        const logRow = await (prisma as any).emailLog.create({
            data: {
                idempotencyKey: key,
                orderId: params.orderId || null,
                eventType: params.eventType,
                recipientRole: params.recipientRole,
                recipientMasked: masked,
                template: params.template,
                subject: params.subject,
                status: 'QUEUED',
            },
        });

        try {
            const res = await sendEmail({
                from: params.from,
                to: params.to,
                replyTo: params.replyTo,
                subject: params.subject,
                html: params.html,
                text: params.text,
                attachments: params.attachments,
                idempotencyKey: key,
            });

            if ('skipped' in res && res.skipped) {
                await (prisma as any).emailLog.update({
                    where: { id: logRow.id },
                    data: { status: 'SKIPPED' },
                });
                return { skipped: true as const, logId: logRow.id };
            }

            await (prisma as any).emailLog.update({
                where: { id: logRow.id },
                data: {
                    status: 'SENT',
                    resendId: res.id || null,
                },
            });
            return { success: true as const, logId: logRow.id, resendId: res.id };
        } catch (sendErr: any) {
            const msg = sendErr?.message || String(sendErr);
            await (prisma as any).emailLog.update({
                where: { id: logRow.id },
                data: {
                    status: 'FAILED',
                    lastError: msg.slice(0, 500),
                },
            });
            console.error(`[EmailLog] Send failed for ${key}:`, msg);
            return { failed: true as const, error: msg, logId: logRow.id };
        }
    } catch (dbErr: any) {
        console.error(`[EmailLog] Outbox error for ${key}:`, dbErr?.message || dbErr);
        return { failed: true as const, error: dbErr?.message || 'Outbox error' };
    }
}

export function escapeHtml(text: string) {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
