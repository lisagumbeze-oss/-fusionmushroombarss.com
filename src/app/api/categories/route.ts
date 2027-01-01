import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const catData = await (prisma as any).product.findMany({
      where: { isActive: true },
      select: { category: true },
      distinct: ['category'],
      orderBy: { category: 'asc' },
    });

    const categories = Array.from(
      new Set(catData.map((product: { category: string }) => product.category).filter(Boolean))
    ) as string[];

    return NextResponse.json(
      { categories },
      { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' } }
    );
  } catch (error) {
    console.error('[Categories API] Error:', error);
    return NextResponse.json({ categories: [] });
  }
}
