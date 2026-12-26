'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Loader2,
  Mail,
  MessageSquare,
  Monitor,
  Paperclip,
  Send,
  Smartphone,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type {
  AttachmentMetadata,
  CarrierConfig,
  OrderUpdateSubtype,
  OrderUpdateType,
} from '@/lib/order-updates';

interface OrderUpdateComposerProps {
  order: any;
  allowedNextStatuses: string[];
  carriers: CarrierConfig[];
  paymentMethods: Array<{ id: string; name: string; details: string; instructions?: string | null }>;
  adminPermissions: string[];
  adminEmail: string;
  onClose: () => void;
  onSent: () => void;
}

const UPDATE_CARDS: Array<{
  type: OrderUpdateType;
  title: string;
  description: string;
  defaultSubtype: OrderUpdateSubtype;
  icon: any;
}> = [
  {
    type: 'payment',
    title: 'Payment details',
    description: 'Send verified payment instructions, a reminder, payment link, or payment receipt.',
    defaultSubtype: 'payment_instructions',
    icon: CreditCard,
  },
  {
    type: 'tracking',
    title: 'Tracking & delivery',
    description: 'Share carrier, tracking link, partial shipments, pickup readiness, or delay notice.',
    defaultSubtype: 'shipped',
    icon: Truck,
  },
  {
    type: 'message',
    title: 'Custom message',
    description: 'Write a branded message for stock notes, substitutions, or personal follow-up.',
    defaultSubtype: 'custom_message',
    icon: MessageSquare,
  },
  {
    type: 'request',
    title: 'Request info / confirmation',
    description: 'Ask the customer to confirm their address, phone, flavor choice, or order decision.',
    defaultSubtype: 'info_request',
    icon: HelpCircle,
  },
];

const PAYMENT_SUBTYPES: Array<{ value: OrderUpdateSubtype; label: string }> = [
  { value: 'payment_instructions', label: 'Payment instructions' },
  { value: 'payment_reminder', label: 'Payment reminder' },
  { value: 'payment_link', label: 'Payment link' },
  { value: 'payment_received', label: 'Payment received confirmation' },
];

const TRACKING_SUBTYPES: Array<{ value: OrderUpdateSubtype; label: string }> = [
  { value: 'shipped', label: 'Shipped' },
  { value: 'out_for_delivery', label: 'Out for delivery' },
  { value: 'pickup_ready', label: 'Pickup ready' },
  { value: 'delivery_delay', label: 'Delivery delay' },
  { value: 'delivered_with_proof', label: 'Delivered with proof' },
];

function createUpdateKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `upd_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.65rem 0.8rem',
  borderRadius: '8px',
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.14)',
  color: '#fff',
  fontSize: '0.9rem',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: '#cbd5e1',
  marginBottom: '0.35rem',
};

export default function OrderUpdateComposer({
  order,
  allowedNextStatuses,
  carriers,
  paymentMethods,
  adminPermissions,
  adminEmail,
  onClose,
  onSent,
}: OrderUpdateComposerProps) {
  const shortId = order.id.slice(-6).toUpperCase();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [updateKey] = useState<string>(() => createUpdateKey());

  const [type, setType] = useState<OrderUpdateType>('payment');
  const [subtype, setSubtype] = useState<OrderUpdateSubtype>('payment_instructions');
  const [subject, setSubject] = useState('');
  const [note, setNote] = useState('');
  const [linkedStatusChange, setLinkedStatusChange] = useState<string>('');
  const [copyToAdmin, setCopyToAdmin] = useState(false);

  // Recipient override (locked by default)
  const canOverrideRecipient = adminPermissions.includes('orders:override_recipient');
  const canConfirmPayment = adminPermissions.includes('orders:confirm_payment');
  const [showRecipientOverride, setShowRecipientOverride] = useState(false);
  const [recipientOverride, setRecipientOverride] = useState(order.customerEmail);
  const [recipientChangedReason, setRecipientChangedReason] = useState('');

  // Payment fields (pre-filled from order's payment method if available)
  const defaultPm = order.paymentMethod || paymentMethods[0];
  const [paymentMethodLabel, setPaymentMethodLabel] = useState(defaultPm?.name || 'Bank Transfer');
  const [bankName, setBankName] = useState(defaultPm?.name || '');
  const [accountName, setAccountName] = useState('Fusion Mushroom Bars');
  const [accountNumber, setAccountNumber] = useState(defaultPm?.details || '');
  const [ibanOrRouting, setIbanOrRouting] = useState('');
  const [paymentReference, setPaymentReference] = useState(order.paymentReference || `#${shortId}`);
  const [dueDate, setDueDate] = useState(order.paymentDueDate || '');
  const [instructionsText, setInstructionsText] = useState(defaultPm?.instructions || '');
  const [proofMethod, setProofMethod] = useState<'reply' | 'link'>('reply');
  const [proofLink, setProofLink] = useState('');
  const [paymentLinkUrl, setPaymentLinkUrl] = useState('');

  // Tracking fields
  const [carrier, setCarrier] = useState('usps');
  const [customCarrierName, setCustomCarrierName] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [shippedDate, setShippedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [estimatedDelivery, setEstimatedDelivery] = useState('');
  const [includedItemIds, setIncludedItemIds] = useState<string[]>(() =>
    (order.items || []).map((i: any) => i.id)
  );
  const [pickupLocation, setPickupLocation] = useState('');
  const [pickupHours, setPickupHours] = useState('');
  const [delayReason, setDelayReason] = useState('');
  const [newEstimatedDelivery, setNewEstimatedDelivery] = useState('');

  // Custom message fields
  const [headline, setHeadline] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');

  // Request fields
  const [neededType, setNeededType] = useState<
    'address_confirmation' | 'phone_number' | 'variant_choice' | 'document_verification' | 'option_decision' | 'other'
  >('address_confirmation');
  const [questionText, setQuestionText] = useState('');
  const [responseDeadline, setResponseDeadline] = useState('');
  const [responseMethod, setResponseMethod] = useState<'reply' | 'signed_link'>('reply');
  const [saveAwaitingNote, setSaveAwaitingNote] = useState(true);

  // Attachments
  const [attachments, setAttachments] = useState<AttachmentMetadata[]>([]);
  const [uploading, setUploading] = useState(false);

  // Preview & Send state
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [previewTab, setPreviewTab] = useState<'desktop' | 'mobile' | 'text'>('desktop');
  const [revealEmail, setRevealEmail] = useState(false);
  const [confirmPaymentChecked, setConfirmPaymentChecked] = useState(false);
  const [overrideWarnings, setOverrideWarnings] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Keyboard Escape handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Suggest sensible linked status checkbox based on type/subtype
  const suggestedStatus = (() => {
    if (type === 'tracking') {
      if (subtype === 'shipped' && allowedNextStatuses.includes('SHIPPED')) return 'SHIPPED';
      if (subtype === 'delivered_with_proof' && allowedNextStatuses.includes('DELIVERED')) return 'DELIVERED';
    }
    if (type === 'payment' && subtype === 'payment_received') {
      if (canConfirmPayment && allowedNextStatuses.includes('PAID')) return 'PAID';
    }
    return null;
  })();

  function selectType(nextType: OrderUpdateType, defaultSub: OrderUpdateSubtype) {
    setType(nextType);
    setSubtype(defaultSub);
    setLinkedStatusChange('');
    setSubject('');
    setError(null);
    setStep(2);
  }

  function buildFieldsPayload() {
    if (type === 'payment') {
      return {
        paymentMethodLabel,
        bankName,
        accountName,
        accountNumber,
        ibanOrRouting,
        paymentReference,
        dueDate,
        instructionsText,
        proofMethod,
        proofLink: proofMethod === 'link' ? proofLink : undefined,
        paymentLinkUrl: subtype === 'payment_link' ? paymentLinkUrl : undefined,
      };
    }
    if (type === 'tracking') {
      return {
        carrier,
        customCarrierName: carrier === 'other' ? customCarrierName : undefined,
        trackingNumber,
        trackingUrl,
        shippedDate,
        estimatedDelivery,
        includedItemIds,
        pickupLocation: subtype === 'pickup_ready' ? pickupLocation : undefined,
        pickupHours: subtype === 'pickup_ready' ? pickupHours : undefined,
        delayReason: subtype === 'delivery_delay' ? delayReason : undefined,
        newEstimatedDelivery: subtype === 'delivery_delay' ? newEstimatedDelivery : undefined,
      };
    }
    if (type === 'message') {
      return {
        headline,
        bodyHtml,
        ctaLabel: ctaLabel || undefined,
        ctaUrl: ctaUrl || undefined,
      };
    }
    return {
      neededType,
      questionText,
      responseDeadline,
      responseMethod,
      saveAwaitingNote,
    };
  }

  async function handleFileUpload(file: File) {
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`/api/admin/orders/${order.id}/updates/upload`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setAttachments((prev) => [...prev, data.attachment]);
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleGeneratePdf(kind: 'invoice' | 'receipt') {
    setUploading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/updates/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generate: kind }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to generate ${kind}`);
      setAttachments((prev) => [...prev, data.attachment]);
    } catch (err: any) {
      setError(err.message || 'PDF generation failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleGeneratePreview(overrideSubject?: string) {
    setPreviewing(true);
    setError(null);
    setTestFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/updates/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updateKey,
          type,
          subtype,
          subject: overrideSubject !== undefined ? overrideSubject : subject || undefined,
          note,
          recipientOverride: showRecipientOverride ? recipientOverride : undefined,
          recipientChangedReason: showRecipientOverride ? recipientChangedReason : undefined,
          linkedStatusChange: linkedStatusChange || null,
          copyToAdmin,
          attachments,
          fields: buildFieldsPayload(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate preview');
      setPreview(data);
      setSubject(data.subject);
      setConfirmPaymentChecked(false);
      setOverrideWarnings(false);
      setStep(3);
    } catch (err: any) {
      setError(err.message || 'Preview failed');
    } finally {
      setPreviewing(false);
    }
  }

  async function handleSendTest() {
    if (!preview?.previewId) return;
    setSendingTest(true);
    setError(null);
    setTestFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/updates/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ previewId: preview.previewId, sendTest: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Test send failed');
      setTestFeedback(`Test email sent to ${data.sentTo} (${data.status}).`);
    } catch (err: any) {
      setError(err.message || 'Test send failed');
    } finally {
      setSendingTest(false);
    }
  }

  async function handleConfirmSend() {
    if (!preview?.previewId) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/updates/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previewId: preview.previewId,
          sendTest: false,
          confirmPaymentDetailsChecked: confirmPaymentChecked,
          overrideWarnings,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send email');
      onSent();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Send failed');
    } finally {
      setSending(false);
    }
  }

  const hasBlocks = (preview?.blocks || []).length > 0;
  const hasWarnings = (preview?.warnings || []).length > 0;
  const canConfirmSend =
    !sending &&
    !hasBlocks &&
    (type !== 'payment' || confirmPaymentChecked) &&
    (!hasWarnings || overrideWarnings);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Send update to customer for order #${shortId}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        background: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '1rem',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '880px',
          maxHeight: '92vh',
          background: '#130e1c',
          border: '1px solid rgba(168,85,247,0.28)',
          borderRadius: '14px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#fff',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '1.1rem 1.5rem',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Mail size={18} color="#a855f7" />
              Send Update to Customer — Order #{shortId}
            </h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
              Step {step} of 3: {step === 1 ? 'Choose update type' : step === 2 ? 'Fill details' : 'Preview & confirm'}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close composer"
            style={{ background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer', padding: '0.25rem' }}
          >
            <X size={22} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1 }}>
          {error && (
            <div
              role="alert"
              style={{
                background: 'rgba(239,68,68,0.14)',
                border: '1px solid rgba(239,68,68,0.4)',
                color: '#fca5a5',
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                marginBottom: '1rem',
                fontSize: '0.88rem',
              }}
            >
              {error}
            </div>
          )}

          {/* STEP 1: CHOOSE UPDATE TYPE */}
          {step === 1 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
              {UPDATE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.type}
                    type="button"
                    onClick={() => selectType(card.type, card.defaultSubtype)}
                    style={{
                      textAlign: 'left',
                      padding: '1.25rem',
                      borderRadius: '10px',
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.12)',
                      color: '#fff',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.6rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#c084fc', fontWeight: 700 }}>
                      <Icon size={20} />
                      <span>{card.title}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8', lineHeight: 1.5 }}>
                      {card.description}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 2: FILL FIELDS */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              {/* Locked server-authoritative summary bar */}
              <div
                style={{
                  background: 'rgba(168,85,247,0.08)',
                  border: '1px solid rgba(168,85,247,0.22)',
                  borderRadius: '8px',
                  padding: '0.75rem 1rem',
                  fontSize: '0.83rem',
                  color: '#e2e8f0',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                }}
              >
                <span>
                  <strong>Locked Order Data:</strong> #{shortId} · {order.customerName} ·{' '}
                  <strong>${Number(order.totalAmount).toFixed(2)} USD</strong> ({order.items?.length || 0} items)
                </span>
                <span>
                  Recipient: <strong>{showRecipientOverride ? recipientOverride : order.customerEmail}</strong>
                  {canOverrideRecipient && (
                    <button
                      type="button"
                      onClick={() => setShowRecipientOverride((v) => !v)}
                      style={{
                        marginLeft: '0.5rem',
                        background: 'none',
                        border: 'none',
                        color: '#c084fc',
                        textDecoration: 'underline',
                        cursor: 'pointer',
                        fontSize: '0.78rem',
                      }}
                    >
                      {showRecipientOverride ? 'Cancel override' : 'Change recipient'}
                    </button>
                  )}
                </span>
              </div>

              {showRecipientOverride && canOverrideRecipient && (
                <div
                  style={{
                    background: 'rgba(245,158,11,0.1)',
                    border: '1px solid rgba(245,158,11,0.35)',
                    borderRadius: '8px',
                    padding: '0.9rem',
                    display: 'grid',
                    gap: '0.75rem',
                  }}
                >
                  <div>
                    <label style={labelStyle}>Override Recipient Email (Audited)</label>
                    <input
                      type="email"
                      value={recipientOverride}
                      onChange={(e) => setRecipientOverride(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Reason for changing recipient (required)</label>
                    <input
                      type="text"
                      placeholder="e.g. Customer requested update at their alternate email"
                      value={recipientChangedReason}
                      onChange={(e) => setRecipientChangedReason(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                </div>
              )}

              {/* TYPE A: PAYMENT FIELDS */}
              {type === 'payment' && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.9rem' }}>
                    <div>
                      <label style={labelStyle}>Payment Update Subtype</label>
                      <select
                        value={subtype}
                        onChange={(e) => {
                          setSubtype(e.target.value as OrderUpdateSubtype);
                          setLinkedStatusChange('');
                        }}
                        style={inputStyle}
                      >
                        {PAYMENT_SUBTYPES.map((s) => (
                          <option key={s.value} value={s.value} style={{ background: '#130e1c' }}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Prefill from Store Payment Method</label>
                      <select
                        value=""
                        onChange={(e) => {
                          const pm = paymentMethods.find((m) => m.id === e.target.value);
                          if (pm) {
                            setPaymentMethodLabel(pm.name);
                            setBankName(pm.name);
                            setAccountNumber(pm.details);
                            setInstructionsText(pm.instructions || '');
                          }
                        }}
                        style={inputStyle}
                      >
                        <option value="" style={{ background: '#130e1c' }}>
                          — Select configured method —
                        </option>
                        {paymentMethods.map((m) => (
                          <option key={m.id} value={m.id} style={{ background: '#130e1c' }}>
                            {m.name} ({m.details.slice(0, 24)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.9rem' }}>
                    <div>
                      <label style={labelStyle}>Payment Method Label</label>
                      <input value={paymentMethodLabel} onChange={(e) => setPaymentMethodLabel(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Bank / Network Name</label>
                      <input value={bankName} onChange={(e) => setBankName(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Account Name</label>
                      <input value={accountName} onChange={(e) => setAccountName(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Account Number / Wallet / Tag</label>
                      <input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>IBAN / Routing / SWIFT (optional)</label>
                      <input value={ibanOrRouting} onChange={(e) => setIbanOrRouting(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Payment Reference</label>
                      <input value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Due Date (optional)</label>
                      <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} style={inputStyle} />
                    </div>
                  </div>

                  {subtype === 'payment_link' && (
                    <div>
                      <label style={labelStyle}>Approved Gateway Payment Link (HTTPS only)</label>
                      <input
                        type="url"
                        placeholder="https://checkout.stripe.com/..."
                        value={paymentLinkUrl}
                        onChange={(e) => setPaymentLinkUrl(e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                  )}

                  <div>
                    <label style={labelStyle}>Payment Instructions</label>
                    <textarea
                      rows={3}
                      value={instructionsText}
                      onChange={(e) => setInstructionsText(e.target.value)}
                      placeholder="Clear payment instructions..."
                      style={inputStyle}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.9rem' }}>
                    <div>
                      <label style={labelStyle}>How customer sends proof of payment</label>
                      <select
                        value={proofMethod}
                        onChange={(e) => setProofMethod(e.target.value as 'reply' | 'link')}
                        style={inputStyle}
                      >
                        <option value="reply" style={{ background: '#130e1c' }}>Reply to this email</option>
                        <option value="link" style={{ background: '#130e1c' }}>Store link</option>
                      </select>
                    </div>
                    {proofMethod === 'link' && (
                      <div>
                        <label style={labelStyle}>Proof submission HTTPS URL (store domain)</label>
                        <input
                          type="url"
                          placeholder="https://fusionmushroombarss.com/contact"
                          value={proofLink}
                          onChange={(e) => setProofLink(e.target.value)}
                          style={inputStyle}
                        />
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* TYPE B: TRACKING FIELDS */}
              {type === 'tracking' && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.9rem' }}>
                    <div>
                      <label style={labelStyle}>Delivery Update Subtype</label>
                      <select
                        value={subtype}
                        onChange={(e) => {
                          setSubtype(e.target.value as OrderUpdateSubtype);
                          setLinkedStatusChange('');
                        }}
                        style={inputStyle}
                      >
                        {TRACKING_SUBTYPES.map((s) => (
                          <option key={s.value} value={s.value} style={{ background: '#130e1c' }}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Carrier</label>
                      <select value={carrier} onChange={(e) => setCarrier(e.target.value)} style={inputStyle}>
                        {carriers.map((c) => (
                          <option key={c.id} value={c.id} style={{ background: '#130e1c' }}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {carrier === 'other' && (
                      <div>
                        <label style={labelStyle}>Custom Carrier Name</label>
                        <input value={customCarrierName} onChange={(e) => setCustomCarrierName(e.target.value)} style={inputStyle} />
                      </div>
                    )}
                    <div>
                      <label style={labelStyle}>Tracking Number</label>
                      <input value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Tracking URL (auto-built if blank, HTTPS)</label>
                      <input
                        type="url"
                        placeholder="Auto-generated from carrier + tracking #"
                        value={trackingUrl}
                        onChange={(e) => setTrackingUrl(e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Shipped Date</label>
                      <input type="date" value={shippedDate} onChange={(e) => setShippedDate(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Estimated Delivery</label>
                      <input
                        placeholder="e.g. 2–4 business days"
                        value={estimatedDelivery}
                        onChange={(e) => setEstimatedDelivery(e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  {subtype === 'pickup_ready' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                      <div>
                        <label style={labelStyle}>Pickup Location</label>
                        <input value={pickupLocation} onChange={(e) => setPickupLocation(e.target.value)} style={inputStyle} />
                      </div>
                      <div>
                        <label style={labelStyle}>Pickup Hours</label>
                        <input value={pickupHours} onChange={(e) => setPickupHours(e.target.value)} style={inputStyle} />
                      </div>
                    </div>
                  )}

                  {subtype === 'delivery_delay' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                      <div>
                        <label style={labelStyle}>Delay Reason</label>
                        <input value={delayReason} onChange={(e) => setDelayReason(e.target.value)} style={inputStyle} />
                      </div>
                      <div>
                        <label style={labelStyle}>New Estimated Delivery</label>
                        <input value={newEstimatedDelivery} onChange={(e) => setNewEstimatedDelivery(e.target.value)} style={inputStyle} />
                      </div>
                    </div>
                  )}

                  {/* Partial shipment item checkboxes */}
                  <div>
                    <label style={labelStyle}>Items Included In This Shipment (uncheck for partial shipment)</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', background: 'rgba(0,0,0,0.25)', padding: '0.75rem', borderRadius: '8px' }}>
                      {(order.items || []).map((item: any) => {
                        const checked = includedItemIds.includes(item.id);
                        return (
                          <label key={item.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setIncludedItemIds((prev) => [...prev, item.id]);
                                } else {
                                  setIncludedItemIds((prev) => prev.filter((id) => id !== item.id));
                                }
                              }}
                            />
                            <span>
                              {item.quantity}× {item.productName}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* TYPE C: CUSTOM MESSAGE */}
              {type === 'message' && (
                <>
                  <div>
                    <label style={labelStyle}>Headline</label>
                    <input
                      placeholder="e.g. Quick update on your chocolate bar flavor"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>
                      Message Body (supports paragraphs, &lt;strong&gt;, &lt;em&gt;, &lt;ul&gt;/&lt;li&gt;, and HTTPS &lt;a&gt; — sanitized on server)
                    </label>
                    <textarea
                      rows={5}
                      value={bodyHtml}
                      onChange={(e) => setBodyHtml(e.target.value)}
                      placeholder="Write your clear, helpful update..."
                      style={inputStyle}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                    <div>
                      <label style={labelStyle}>Optional CTA Button Label</label>
                      <input placeholder="e.g. Browse Shop" value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Optional CTA URL (store HTTPS domain only)</label>
                      <input
                        type="url"
                        placeholder="https://fusionmushroombarss.com/shop"
                        value={ctaUrl}
                        onChange={(e) => setCtaUrl(e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                  </div>
                </>
              )}

              {/* TYPE D: INFO REQUEST */}
              {type === 'request' && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                    <div>
                      <label style={labelStyle}>What is needed?</label>
                      <select
                        value={neededType}
                        onChange={(e) => setNeededType(e.target.value as any)}
                        style={inputStyle}
                      >
                        <option value="address_confirmation" style={{ background: '#130e1c' }}>Address confirmation</option>
                        <option value="phone_number" style={{ background: '#130e1c' }}>Phone number</option>
                        <option value="variant_choice" style={{ background: '#130e1c' }}>Flavor / variant choice</option>
                        <option value="document_verification" style={{ background: '#130e1c' }}>ID / document verification</option>
                        <option value="option_decision" style={{ background: '#130e1c' }}>Decision between options</option>
                        <option value="other" style={{ background: '#130e1c' }}>Other</option>
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Response Deadline (optional)</label>
                      <input
                        placeholder="e.g. Within 24 hours"
                        value={responseDeadline}
                        onChange={(e) => setResponseDeadline(e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                  </div>
                  <div>
                    <label style={labelStyle}>Question / Confirmation Needed</label>
                    <textarea
                      rows={4}
                      value={questionText}
                      onChange={(e) => setQuestionText(e.target.value)}
                      placeholder="Clearly describe what you need the customer to confirm..."
                      style={inputStyle}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem', alignItems: 'center' }}>
                    <div>
                      <label style={labelStyle}>Response Method</label>
                      <select
                        value={responseMethod}
                        onChange={(e) => setResponseMethod(e.target.value as 'reply' | 'signed_link')}
                        style={inputStyle}
                      >
                        <option value="reply" style={{ background: '#130e1c' }}>Reply to this email</option>
                        <option value="signed_link" style={{ background: '#130e1c' }}>Signed order link + reply</option>
                      </select>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer', marginTop: '1.2rem' }}>
                      <input
                        type="checkbox"
                        checked={saveAwaitingNote}
                        onChange={(e) => setSaveAwaitingNote(e.target.checked)}
                      />
                      <span>Save &ldquo;Awaiting customer confirmation&rdquo; note on order</span>
                    </label>
                  </div>
                </>
              )}

              {/* OPTIONAL PERSONAL NOTE */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <label style={labelStyle}>Optional Personal Note (plain text)</label>
                  <span style={{ fontSize: '0.75rem', color: note.length > 900 ? '#f59e0b' : '#94a3b8' }}>
                    {note.length} / 1000
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add a brief personal note (optional)..."
                  style={inputStyle}
                />
              </div>

              {/* ATTACHMENTS */}
              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '0.9rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.6rem' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Paperclip size={15} /> Attachments (PDF, PNG, JPG · max 5 MB each / 10 MB total)
                  </span>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => handleGeneratePdf('invoice')}
                      style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', background: 'rgba(168,85,247,0.18)', border: '1px solid rgba(168,85,247,0.4)', color: '#e9d5ff', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                    >
                      <FileText size={13} /> Attach Invoice (PDF)
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => handleGeneratePdf('receipt')}
                      style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', background: 'rgba(168,85,247,0.18)', border: '1px solid rgba(168,85,247,0.4)', color: '#e9d5ff', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                    >
                      <FileText size={13} /> Attach Receipt (PDF)
                    </button>
                    <label
                      style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.18)', color: '#fff', fontSize: '0.75rem', cursor: 'pointer' }}
                    >
                      {uploading ? 'Uploading...' : '+ Upload File'}
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFileUpload(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
                {attachments.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    {attachments.map((att) => (
                      <div key={att.storageKey} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', background: 'rgba(0,0,0,0.3)', padding: '0.4rem 0.6rem', borderRadius: '6px' }}>
                        <span>{att.name} ({Math.max(1, Math.round(att.size / 1024))} KB)</span>
                        <button
                          type="button"
                          onClick={() => setAttachments((prev) => prev.filter((a) => a.storageKey !== att.storageKey))}
                          style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* OPTIONAL CONTROLS: STATUS LINK + COPY TO ADMIN */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {suggestedStatus && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={linkedStatusChange === suggestedStatus}
                      onChange={(e) => setLinkedStatusChange(e.target.checked ? suggestedStatus : '')}
                    />
                    <span>
                      Also update order status to <strong>{suggestedStatus}</strong>{' '}
                      <span style={{ color: '#94a3b8' }}>(suppresses automatic status email — customer receives only this one email)</span>
                    </span>
                  </label>
                )}

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={copyToAdmin}
                    onChange={(e) => setCopyToAdmin(e.target.checked)}
                  />
                  <span>
                    Send me a copy ({adminEmail}) <span style={{ color: '#94a3b8' }}>(sent as a separate &ldquo;[Copy]&rdquo; email — never CC&rsquo;d to customer)</span>
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* STEP 3: PREVIEW & CONFIRM */}
          {step === 3 && preview && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Blocks & Warnings */}
              {(preview.blocks || []).map((b: any) => (
                <div
                  key={b.code}
                  style={{
                    background: 'rgba(239,68,68,0.16)',
                    border: '1px solid #ef4444',
                    borderRadius: '8px',
                    padding: '0.8rem 1rem',
                    color: '#fecaca',
                    fontSize: '0.85rem',
                    display: 'flex',
                    gap: '0.6rem',
                    alignItems: 'flex-start',
                  }}
                >
                  <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong>Blocked:</strong> {b.message}
                  </div>
                </div>
              ))}

              {(preview.warnings || []).map((w: any) => (
                <div
                  key={w.code}
                  style={{
                    background: 'rgba(245,158,11,0.14)',
                    border: '1px solid #f59e0b',
                    borderRadius: '8px',
                    padding: '0.8rem 1rem',
                    color: '#fde68a',
                    fontSize: '0.85rem',
                    display: 'flex',
                    gap: '0.6rem',
                    alignItems: 'flex-start',
                  }}
                >
                  <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong>Warning:</strong> {w.message}
                  </div>
                </div>
              ))}

              {/* Recipient & Editable Subject */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem', alignItems: 'end' }}>
                <div>
                  <label style={labelStyle}>Recipient (Customer Only)</label>
                  <div style={{ ...inputStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>
                      {preview.customerName} &lt;{revealEmail ? preview.recipient : preview.recipientMasked}&gt;
                    </span>
                    <button
                      type="button"
                      onClick={() => setRevealEmail((v) => !v)}
                      style={{ background: 'none', border: 'none', color: '#c084fc', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.75rem' }}
                    >
                      {revealEmail ? <EyeOff size={14} /> : <Eye size={14} />}
                      {revealEmail ? 'Hide' : 'Reveal'}
                    </button>
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <label style={labelStyle}>Subject</label>
                    <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{subject.length} / 160</span>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <input
                      value={subject}
                      maxLength={160}
                      onChange={(e) => setSubject(e.target.value)}
                      style={inputStyle}
                    />
                    {subject !== preview.subject && (
                      <button
                        type="button"
                        onClick={() => handleGeneratePreview(subject)}
                        disabled={previewing}
                        style={{ padding: '0 0.75rem', borderRadius: '8px', background: '#a855f7', border: 'none', color: '#fff', fontSize: '0.78rem', cursor: 'pointer', whiteSpace: 'nowrap' }}
                      >
                        Update
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Preview Viewport Tabs + Send Test */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  {[
                    { id: 'desktop', label: 'Desktop', icon: Monitor },
                    { id: 'mobile', label: 'Mobile (320px)', icon: Smartphone },
                    { id: 'text', label: 'Plain Text', icon: FileText },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPreviewTab(tab.id as any)}
                        style={{
                          padding: '0.4rem 0.75rem',
                          borderRadius: '6px',
                          border: '1px solid rgba(255,255,255,0.14)',
                          background: previewTab === tab.id ? '#a855f7' : 'rgba(255,255,255,0.05)',
                          color: '#fff',
                          fontSize: '0.78rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                        }}
                      >
                        <Icon size={14} /> {tab.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleSendTest}
                  disabled={sendingTest}
                  style={{
                    padding: '0.45rem 0.85rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(168,85,247,0.5)',
                    background: 'rgba(168,85,247,0.12)',
                    color: '#e9d5ff',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  {sendingTest ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  Send test to me ({adminEmail})
                </button>
              </div>

              {testFeedback && (
                <div style={{ background: 'rgba(34,197,94,0.14)', border: '1px solid rgba(34,197,94,0.4)', color: '#86efac', padding: '0.6rem 0.9rem', borderRadius: '8px', fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <CheckCircle2 size={16} /> {testFeedback}
                </div>
              )}

              {/* Sandboxed Preview Frame */}
              <div
                style={{
                  background: '#e5e5e2',
                  borderRadius: '10px',
                  padding: previewTab === 'mobile' ? '1rem' : '0',
                  display: 'flex',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                {previewTab === 'text' ? (
                  <pre
                    style={{
                      width: '100%',
                      maxHeight: '360px',
                      overflow: 'auto',
                      margin: 0,
                      padding: '1rem',
                      background: '#0f172a',
                      color: '#e2e8f0',
                      fontSize: '0.82rem',
                      whiteSpace: 'pre-wrap',
                      fontFamily: 'monospace',
                    }}
                  >
                    {preview.text}
                  </pre>
                ) : (
                  <iframe
                    title="Branded Email Preview"
                    sandbox=""
                    srcDoc={preview.html}
                    style={{
                      width: previewTab === 'mobile' ? '340px' : '100%',
                      height: '380px',
                      border: 'none',
                      background: '#fff',
                      borderRadius: previewTab === 'mobile' ? '8px' : '0',
                    }}
                  />
                )}
              </div>

              {/* Final Confirmation Box */}
              <div
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: '10px',
                  padding: '1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem',
                }}
              >
                <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600 }}>
                  Send this {type} email to {preview.customerName} &lt;{preview.recipient}&gt; for order #{shortId}?
                </p>
                {preview.linkedStatusChange && (
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#c084fc' }}>
                    Order status will also be updated to <strong>{preview.linkedStatusChange}</strong> (no duplicate automatic email).
                  </p>
                )}

                {type === 'payment' && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer', color: '#fde68a' }}>
                    <input
                      type="checkbox"
                      checked={confirmPaymentChecked}
                      onChange={(e) => setConfirmPaymentChecked(e.target.checked)}
                    />
                    <span>I have checked the account details are correct.</span>
                  </label>
                )}

                {hasWarnings && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer', color: '#fde68a' }}>
                    <input
                      type="checkbox"
                      checked={overrideWarnings}
                      onChange={(e) => setOverrideWarnings(e.target.checked)}
                    />
                    <span>I have reviewed the warning(s) above and want to proceed anyway.</span>
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                style={{
                  padding: '0.6rem 1rem',
                  borderRadius: '8px',
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  color: '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.85rem',
                }}
              >
                <ArrowLeft size={15} /> Back
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.6rem 1rem',
                borderRadius: '8px',
                background: 'transparent',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#cbd5e1',
                cursor: 'pointer',
                fontSize: '0.85rem',
              }}
            >
              Cancel
            </button>

            {step === 2 && (
              <button
                type="button"
                disabled={previewing}
                onClick={() => handleGeneratePreview()}
                style={{
                  padding: '0.6rem 1.25rem',
                  borderRadius: '8px',
                  background: '#a855f7',
                  border: 'none',
                  color: '#fff',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontSize: '0.88rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                }}
              >
                {previewing ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />}
                {previewing ? 'Rendering preview...' : 'Preview Email'}
              </button>
            )}

            {step === 3 && (
              <button
                type="button"
                disabled={!canConfirmSend}
                onClick={handleConfirmSend}
                style={{
                  padding: '0.65rem 1.35rem',
                  borderRadius: '8px',
                  background: canConfirmSend ? '#22c55e' : 'rgba(255,255,255,0.12)',
                  border: 'none',
                  color: canConfirmSend ? '#052e16' : '#94a3b8',
                  fontWeight: 700,
                  cursor: canConfirmSend ? 'pointer' : 'not-allowed',
                  fontSize: '0.88rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                }}
              >
                {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                {sending ? 'Sending...' : 'Confirm & Send'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
