import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cookies } from 'next/headers';
import { calculateBitcoinDiscount, isBitcoinPaymentMethod } from '@/lib/bitcoin-payment';
import { calculateWholesaleOrder } from '@/lib/wholesale';
import {
    FROM_ORDERS,
    FROM_SYSTEM,
    ORDER_EMAIL,
    getAdminOrderEmails,
    getResend,
    renderEmail,
    sendIdempotentEmail,
    siteUrl,
} from '@/lib/email';
import { OrderAdminAlertEmail, OrderConfirmationEmail } from '@/emails/order-emails';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const cookieStore = await cookies();
        const session = cookieStore.get('admin_session');
        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const orders = await prisma.order.findMany({
            include: {
                items: true,
                paymentMethod: true,
            },
            orderBy: { createdAt: 'desc' },
        });
        return NextResponse.json(orders);
    } catch (error) {
        console.error('Error fetching orders:', error);
        return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const {
            customerName,
            customerEmail,
            customerPhone,
            shippingAddress,
            shippingMethod,
            shippingPrice,
            totalAmount,
            paymentMethodId,
            items,
            socialProofOptOut,
        } = body;

        if (!customerEmail || !customerPhone?.trim() || !shippingAddress || !paymentMethodId || !items.length) {
            return NextResponse.json({ error: 'Missing required order fields' }, { status: 400 });
        }

        if (totalAmount < 100 && !isBitcoinPaymentMethod(paymentMethodId)) {
            return NextResponse.json(
                { error: 'Orders under $100 must be paid with Bitcoin.' },
                { status: 400 },
            );
        }

        if (totalAmount >= 100) {
            const paymentMethod = await prisma.manualPaymentMethod.findUnique({
                where: { id: paymentMethodId },
            });

            if (!paymentMethod || !paymentMethod.isActive) {
                return NextResponse.json({ error: 'Invalid payment method' }, { status: 400 });
            }
        }

        const order = await prisma.$transaction(async (tx) => {
            const dbProducts = new Map<string, any>();
            for (const item of items) {
                if (item.productId) {
                    const product = await tx.product.findUnique({
                        where: { id: item.productId },
                    });

                    if (!product) {
                        throw new Error(`Product ${item.productName} not found`);
                    }

                    if (product.stock < item.quantity) {
                        throw new Error(`Insufficient stock for ${product.name}. Only ${product.stock} left.`);
                    }

                    dbProducts.set(product.id, product);

                    await tx.product.update({
                        where: { id: item.productId },
                        data: { stock: { decrement: item.quantity } },
                    });
                }
            }

            // Recompute tier unit prices server-side (never trust client-submitted prices)
            const pricedEntries = items
                .filter((i: any) => i.productId && dbProducts.has(i.productId))
                .map((i: any) => ({ product: dbProducts.get(i.productId), quantity: Math.max(1, Math.floor(Number(i.quantity))) }));
            const serverSummary = calculateWholesaleOrder(pricedEntries);
            const serverUnitPriceById = new Map(serverSummary.lines.map((l) => [l.productId, l.unitPrice]));

            const safeShipping = Math.max(0, Number(shippingPrice) || 0);
            const preBitcoinTotal = pricedEntries.length === items.length
                ? Number((serverSummary.netSubtotal + safeShipping).toFixed(2))
                : Number(totalAmount);
            const btcDiscount =
                pricedEntries.length === items.length && isBitcoinPaymentMethod(paymentMethodId)
                    ? calculateBitcoinDiscount(preBitcoinTotal)
                    : 0;
            const verifiedTotal = Math.max(0, Number((preBitcoinTotal - btcDiscount).toFixed(2)));

            const loyaltySetting = await (tx as any).loyaltySetting.findUnique({
                where: { id: 'default' },
            });
            const pointsPerDollar = loyaltySetting?.pointsPerDollar ?? 1;
            const pointsEarned = Math.floor(verifiedTotal * pointsPerDollar);

            const order = await tx.order.create({
                data: {
                    customerName,
                    customerEmail,
                    customerPhone,
                    shippingAddress,
                    shippingMethod,
                    shippingPrice: safeShipping,
                    totalAmount: verifiedTotal,
                    paymentMethodId,
                    pointsEarned,
                    socialProofOptOut: Boolean(socialProofOptOut),
                    items: {
                        create: items.map((item: any) => ({
                            productId: item.productId,
                            productName: item.productName,
                            quantity: item.quantity,
                            price: serverUnitPriceById.get(item.productId) ?? item.price,
                        })),
                    },
                },
                include: {
                    items: true,
                    paymentMethod: true,
                },
            });

            await tx.loyaltyAccount.upsert({
                where: { email: customerEmail },
                update: { points: { increment: pointsEarned } },
                create: { email: customerEmail, points: pointsEarned },
            });

            return order;
        });

        if (getResend()) {
            try {
                const paymentMethod = (order as any).paymentMethod;
                const customerHtml = await renderEmail(
                    OrderConfirmationEmail({
                        customerName,
                        orderId: order.id,
                        totalAmount: order.totalAmount,
                        shippingAddress,
                        paymentMethodName: paymentMethod?.name || 'Manual Payment',
                        paymentDetails: paymentMethod?.details || '',
                        paymentInstructions: paymentMethod?.instructions,
                        shopUrl: siteUrl('/shop'),
                        contactUrl: siteUrl('/contact'),
                    }),
                );

                await sendIdempotentEmail({
                    idempotencyKey: `${order.id}:new_order:customer`,
                    orderId: order.id,
                    eventType: 'new_order',
                    recipientRole: 'customer',
                    from: FROM_ORDERS,
                    to: customerEmail,
                    replyTo: ORDER_EMAIL,
                    template: 'order_confirmation',
                    subject: `Order #${order.id.slice(-6).toUpperCase()} received — Fusion Mushroom Bars`,
                    html: customerHtml,
                });

                const adminHtml = await renderEmail(
                    OrderAdminAlertEmail({
                        customerName,
                        customerEmail,
                        orderId: order.id,
                        totalAmount: order.totalAmount,
                        items: (order as any).items.map((item: any) => ({
                            productName: item.productName,
                            quantity: item.quantity,
                            price: item.price,
                        })),
                        paymentMethodName: paymentMethod?.name || 'Manual Payment',
                        paymentDetails: paymentMethod?.details || '',
                        adminUrl: siteUrl('/admin/orders'),
                    }),
                );

                await sendIdempotentEmail({
                    idempotencyKey: `${order.id}:new_order:admin`,
                    orderId: order.id,
                    eventType: 'new_order',
                    recipientRole: 'admin',
                    from: FROM_SYSTEM,
                    to: getAdminOrderEmails(),
                    template: 'order_admin_alert',
                    subject: `New order #${order.id.slice(-6).toUpperCase()} - $${order.totalAmount.toFixed(2)} - ${customerName}`,
                    html: adminHtml,
                });
            } catch (emailErr) {
                console.error('Failed to send emails:', emailErr);
            }
        }

        return NextResponse.json(order, { status: 201 });
    } catch (error) {
        console.error('Error creating order:', error);
        return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
    }
}
