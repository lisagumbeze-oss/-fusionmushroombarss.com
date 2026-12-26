'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Eye,
  Mail,
  Paperclip,
  RefreshCw,
  Truck,
  X,
} from 'lucide-react';

interface TimelineItem {
  id: string;
  source: 'manual' | 'automatic';
  type: string;
  subtype: string;
  subject: string;
  sender: string;
  recipient: string;
  status: string;
  linkedStatusChange?: string | null;
  copyToAdmin?: boolean;
  isTest?: boolean;
  attachments?: Array<{ name: string; size: number }>;
  lastError?: string | null;
  attempts?: number;
  renderedHtml?: string | null;
  createdAt: string;
}

interface OrderCommunicationsPanelProps {
  orderId: string;
  customerPhone?: string | null;
  emailBounced?: boolean;
  emailBounceReason?: string | null;
  shipments: any[];
  awaitingCustomerNote?: string | null;
  timeline: TimelineItem[];
  loading: boolean;
  onRefresh: () => void;
}

function statusPillColor(status: string): { bg: string; color: string } {
  const s = status.toUpperCase();
  if (s === 'DELIVERED') return { bg: 'rgba(34,197,94,0.18)', color: '#86efac' };
  if (s === 'SENT') return { bg: 'rgba(59,130,246,0.18)', color: '#93c5fd' };
  if (s === 'BOUNCED' || s === 'FAILED' || s === 'COMPLAINED') {
    return { bg: 'rgba(239,68,68,0.18)', color: '#fca5a5' };
  }
  return { bg: 'rgba(255,255,255,0.1)', color: '#cbd5e1' };
}

export default function OrderCommunicationsPanel({
  orderId,
  customerPhone,
  emailBounced,
  emailBounceReason,
  shipments,
  awaitingCustomerNote,
  timeline,
  loading,
  onRefresh,
}: OrderCommunicationsPanelProps) {
  const [viewingHtml, setViewingHtml] = useState<{ subject: string; html: string } | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);

  async function handleRetry(updateId: string) {
    setRetryingId(updateId);
    setRetryError(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/updates/retry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updateId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Retry failed');
      onRefresh();
    } catch (err: any) {
      setRetryError(err.message || 'Retry failed');
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <div style={{ marginTop: '1.5rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1.25rem' }}>
      {/* Bounce Alert */}
      {emailBounced && (
        <div
          style={{
            background: 'rgba(239,68,68,0.15)',
            border: '1px solid #ef4444',
            borderRadius: '8px',
            padding: '0.75rem',
            marginBottom: '1rem',
            fontSize: '0.8rem',
            color: '#fecaca',
            display: 'flex',
            gap: '0.5rem',
          }}
        >
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Email hard-bounced:</strong> {emailBounceReason || 'Undeliverable address.'}{' '}
            Suggested action: contact customer via phone/WhatsApp
            {customerPhone ? ` (${customerPhone})` : ''}.
          </div>
        </div>
      )}

      {/* Awaiting Customer Note */}
      {awaitingCustomerNote && (
        <div
          style={{
            background: 'rgba(245,158,11,0.12)',
            border: '1px solid rgba(245,158,11,0.35)',
            borderRadius: '8px',
            padding: '0.65rem 0.85rem',
            marginBottom: '1rem',
            fontSize: '0.8rem',
            color: '#fde68a',
          }}
        >
          <strong>Pending Customer Action:</strong> {awaitingCustomerNote}
        </div>
      )}

      {/* Saved Shipments */}
      {shipments.length > 0 && (
        <div style={{ marginBottom: '1.25rem' }}>
          <h3 style={{ color: '#aaa', fontSize: '0.82rem', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Truck size={14} /> Saved Shipments ({shipments.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {shipments.map((s) => (
              <div
                key={s.id}
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '8px',
                  padding: '0.65rem 0.8rem',
                  fontSize: '0.82rem',
                }}
              >
                <div style={{ fontWeight: 600 }}>
                  {s.carrier} {s.trackingNumber ? `— ${s.trackingNumber}` : ''}
                </div>
                {s.estimatedDelivery && (
                  <div style={{ color: '#94a3b8', fontSize: '0.76rem' }}>ETA: {s.estimatedDelivery}</div>
                )}
                {s.trackingUrl && (
                  <a
                    href={s.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: '#c084fc', fontSize: '0.76rem', textDecoration: 'underline' }}
                  >
                    Open tracking link ↗
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Communications Timeline */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <h3 style={{ color: '#aaa', fontSize: '0.82rem', textTransform: 'uppercase', letterSpacing: '0.06em', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Mail size={14} /> Customer Communications ({timeline.length})
        </h3>
        <button
          type="button"
          onClick={onRefresh}
          style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem' }}
        >
          <RefreshCw size={12} /> Refresh
        </button>
      </div>

      {retryError && (
        <p style={{ color: '#f87171', fontSize: '0.8rem', margin: '0 0 0.5rem' }}>{retryError}</p>
      )}

      {loading ? (
        <p style={{ color: '#94a3b8', fontSize: '0.82rem' }}>Loading communications...</p>
      ) : timeline.length === 0 ? (
        <p style={{ color: '#64748b', fontSize: '0.82rem', fontStyle: 'italic' }}>
          No emails recorded for this order yet.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {timeline.map((item) => {
            const pill = statusPillColor(item.status);
            return (
              <div
                key={`${item.source}-${item.id}`}
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.09)',
                  borderRadius: '8px',
                  padding: '0.7rem 0.85rem',
                  fontSize: '0.8rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginBottom: '0.3rem' }}>
                  <span style={{ fontWeight: 600, color: '#f8fafc' }}>{item.subject}</span>
                  <span
                    style={{
                      padding: '0.15rem 0.5rem',
                      borderRadius: '999px',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      background: pill.bg,
                      color: pill.color,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.status}
                  </span>
                </div>

                <div style={{ color: '#94a3b8', fontSize: '0.74rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span>{item.sender}</span>
                  <span>·</span>
                  <span>{item.type}</span>
                  <span>·</span>
                  <span>{new Date(item.createdAt).toLocaleString()}</span>
                </div>

                {item.linkedStatusChange && (
                  <div style={{ color: '#c084fc', fontSize: '0.73rem', marginTop: '0.25rem' }}>
                    Linked status → {item.linkedStatusChange}
                  </div>
                )}

                {item.attachments && item.attachments.length > 0 && (
                  <div style={{ color: '#cbd5e1', fontSize: '0.73rem', marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Paperclip size={11} /> {item.attachments.map((a) => a.name).join(', ')}
                  </div>
                )}

                {item.lastError && (
                  <div style={{ color: '#fca5a5', fontSize: '0.74rem', marginTop: '0.3rem' }}>
                    Error: {item.lastError}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.45rem' }}>
                  {item.renderedHtml && (
                    <button
                      type="button"
                      onClick={() => setViewingHtml({ subject: item.subject, html: item.renderedHtml! })}
                      style={{
                        padding: '0.25rem 0.55rem',
                        borderRadius: '5px',
                        background: 'rgba(255,255,255,0.08)',
                        border: 'none',
                        color: '#e2e8f0',
                        fontSize: '0.73rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                      }}
                    >
                      <Eye size={12} /> View email
                    </button>
                  )}

                  {item.source === 'manual' && item.status === 'FAILED' && (
                    <button
                      type="button"
                      disabled={retryingId === item.id}
                      onClick={() => handleRetry(item.id)}
                      style={{
                        padding: '0.25rem 0.55rem',
                        borderRadius: '5px',
                        background: 'rgba(239,68,68,0.2)',
                        border: '1px solid rgba(239,68,68,0.4)',
                        color: '#fecaca',
                        fontSize: '0.73rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                      }}
                    >
                      <RefreshCw size={12} /> {retryingId === item.id ? 'Retrying...' : 'Retry send'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Exact Sent Email Viewer Modal */}
      {viewingHtml && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 250,
            background: 'rgba(0,0,0,0.75)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            padding: '1rem',
          }}
          onClick={() => setViewingHtml(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '720px',
              background: '#130e1c',
              borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.15)',
              overflow: 'hidden',
            }}
          >
            <div style={{ padding: '0.9rem 1.2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
              <strong style={{ fontSize: '0.92rem' }}>{viewingHtml.subject}</strong>
              <button onClick={() => setViewingHtml(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <iframe
              title="Sent email content"
              sandbox=""
              srcDoc={viewingHtml.html}
              style={{ width: '100%', height: '500px', border: 'none', background: '#fff' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
