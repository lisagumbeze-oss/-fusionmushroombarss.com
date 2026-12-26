import type { Metadata } from 'next';
import { getPageMetadata } from '@/lib/metadata-utils';

export async function generateMetadata(): Promise<Metadata> {
  const fallback: Metadata = {
    title: 'Contact Official Fusion Mushroom Bars | 24/7 Support',
    description:
      'Contact Official Fusion Mushroom Bars in Los Angeles for order support, authenticity verification, wholesale inquiries, and discreet shipping questions.',
    openGraph: {
      title: 'Contact Official Fusion Mushroom Bars | 24/7 Support',
      description:
        'Reach our support team at sales@fusionmushroombarss.com for order tracking, product verification, and bulk wholesale inquiries.',
      url: 'https://fusionmushroombarss.com/contact',
      images: ['/og-image.jpg'],
    },
  };
  return await getPageMetadata('/contact', fallback);
}

const contactPageJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'ContactPage',
      '@id': 'https://fusionmushroombarss.com/contact#webpage',
      url: 'https://fusionmushroombarss.com/contact',
      name: 'Contact Official Fusion Mushroom Bars',
      isPartOf: { '@id': 'https://fusionmushroombarss.com/#website' },
      about: { '@id': 'https://fusionmushroombarss.com/#organization' },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: 'https://fusionmushroombarss.com',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Contact',
          item: 'https://fusionmushroombarss.com/contact',
        },
      ],
    },
  ],
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(contactPageJsonLd) }}
      />
      {children}
    </>
  );
}
