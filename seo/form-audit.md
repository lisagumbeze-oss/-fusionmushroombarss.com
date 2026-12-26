# Storefront Form Audit Report

**Audited:** December 26, 2026  
**Mail Provider:** Resend (`src/lib/email.ts` — `EMAIL_ENABLED` kill switch, `EMAIL_TEST_RECIPIENT` staging override, `EmailLog` idempotency outbox, Svix webhook at `/api/webhooks/resend`).

| Form | Page | Handler / Route | Validation & Security | Persistence | Emails Sent | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Checkout & Order Placement** | `/checkout` | `POST /api/orders` | Server-side price & wholesale tier recalculation, stock check, `$100` BTC rule | `Order` + `LineItem` + `LoyaltyAccount` | Customer (`Order received`, idempotent) + Admin (`New order`, separate send, idempotent) | **Fixed & Verified** |
| **Order Status Updates** | `/admin/orders` & `/checkout/success` | `updateOrderStatus()` (`src/lib/order-status.ts`) | State machine transition guard, no-op on same status | `Order` + `OrderStatusHistory` + `EmailLog` | **Customer ONLY** (Paid, Processing, Shipped, Delivered, Completed, Cancelled, Refunded) — **zero admin sends** | **Fixed & Verified** |
| **Wholesale Proforma PDF / Email** | `/wholesale` | `POST /api/wholesale/invoice` & `/email` | Server-side pricing, MOQ & stock check, honeypot, 3/hr IP + email rate limit, `noindex` | `WholesaleInvoice` | Buyer only (with PDF attachment + Resume link); optional admin lead copy only when buyer opts in | **Verified** |
| **Wholesale Large-Order Inquiry** | `/wholesale` | `POST /api/wholesale/inquiry` | Required field + email regex, length caps, honeypot, 5/hr IP rate limit | `WholesaleInquiry` | Admin notification (`replyTo` sender) + Buyer auto-confirmation | **Verified** |
| **Contact Form** | `/contact` | `POST /api/contact` | Required fields, sanitized HTML | Resend direct | Admin notification (`replyTo` sender) + Sender confirmation | **Verified** |
| **Newsletter Signup** | `/blog`, `/deals` | `POST /api/newsletter` | Normalized email validation | `NewsletterSubscriber` | Subscriber welcome + Admin notification | **Verified** |
| **Blog Comments** | `/blog/[slug]` | `POST /api/comments` | Required fields | `Comment` | Admin notification + Commenter confirmation | **Verified** |
