import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
    return {
        rules: [
            {
                userAgent: '*',
                allow: '/',
                disallow: [
                    '/admin/',
                    '/admin',
                    '/api/',
                    '/checkout/',
                    '/checkout',
                    '/go/whatsapp',
                    '/_next/',
                    '/private/',
                ],
            },
            {
                // Googlebot-specific: allow everything that's public
                userAgent: 'Googlebot',
                allow: '/',
                disallow: [
                    '/admin/',
                    '/api/',
                    '/checkout/',
                    '/go/whatsapp',
                    '/_next/',
                ],
            },
        ],
        sitemap: 'https://fusionmushroombarss.com/sitemap.xml',
    };
}
