import { MetadataRoute } from 'next';

const SHARED_DISALLOW = [
  '/admin/',
  '/admin',
  '/api/',
  '/checkout/',
  '/checkout',
  '/cart',
  '/wishlist',
  '/order/',
  '/debug-blog',
  '/contact/whatsapp',
  '/contact/telegram',
  '/go/whatsapp',
  '/private/',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/_next/static/'],
        disallow: SHARED_DISALLOW,
      },
      {
        // Classic & AI search retrieval crawlers explicitly allowed for public indexable content
        userAgent: [
          'Googlebot',
          'Bingbot',
          'OAI-SearchBot',
          'ChatGPT-User',
          'PerplexityBot',
          'Perplexity-User',
          'Claude-SearchBot',
          'Claude-User',
        ],
        allow: ['/', '/_next/static/'],
        disallow: SHARED_DISALLOW,
      },
    ],
    sitemap: 'https://fusionmushroombarss.com/sitemap.xml',
  };
}
