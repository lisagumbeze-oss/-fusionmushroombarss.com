import prisma from '@/lib/prisma';

export const revalidate = 3600;

function escXml(s: string) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET() {
  const posts = await prisma.blogPost.findMany({
    where: { isPublic: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      slug: true,
      title: true,
      excerpt: true,
      category: true,
      createdAt: true,
    },
  });

  const itemsXml = posts
    .map(
      (p) => `
    <item>
      <title>${escXml(p.title)}</title>
      <link>https://fusionmushroombarss.com/blog/${escXml(p.slug)}</link>
      <guid isPermaLink="true">https://fusionmushroombarss.com/blog/${escXml(p.slug)}</guid>
      <description>${escXml(p.excerpt || '')}</description>
      <category>${escXml(p.category || 'Journal')}</category>
      <pubDate>${new Date(p.createdAt).toUTCString()}</pubDate>
    </item>`
    )
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Official Fusion Mushroom Bars Journal</title>
    <link>https://fusionmushroombarss.com/blog</link>
    <description>Lab-tested mushroom chocolate guides, microdosing protocols, and wellness articles from Official Fusion Mushroom Bars.</description>
    <language>en-us</language>${itemsXml}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 's-maxage=3600, stale-while-revalidate',
    },
  });
}
