import type { Metadata } from "next";
import { Suspense } from "react";
import { generateSEO } from '@/lib/seo-utils';
import prisma from '@/lib/prisma';
import "./globals.css";
import Header from "@/components/Header/Header";
import Footer from "@/components/Footer/Footer";
import { CartProvider } from "@/context/CartContext";
import Script from "next/script";
import LayoutWrapper from "@/components/LayoutWrapper";
import GoogleAnalytics from '@/components/GoogleAnalytics';
import { ToastProvider } from "@/context/ToastContext";
import { WishlistProvider } from "@/context/WishlistContext";
import { RecentlyViewedProvider } from "@/context/RecentlyViewedContext";
import GeoDelivery from "@/components/GeoDelivery/GeoDelivery";
import ScrollToTop from "@/components/ScrollToTop/ScrollToTop";
import SmartsuppPosition from "@/components/SmartsuppPosition/SmartsuppPosition";
import { WhatsAppProvider } from "@/context/WhatsAppContext";
import { ContactChannelsProvider } from "@/context/ContactChannelsContext";
import ContactIconSprite from "@/components/ContactChannels/ContactIconSprite";
import FloatingContactDock from "@/components/ContactChannels/FloatingContactDock";
import { getContactPublicConfig } from "@/lib/contact-channels-server";

export const metadata: Metadata = {
  metadataBase: new URL("https://fusionmushroombarss.com"),
  manifest: '/manifest.json',
  title: {
    default: "Fusion Mushroom Bars | Official Lab-Tested Chocolate Bars",
    template: "%s | Fusion Mushroom Bars"
  },
  description: "Shop authentic Fusion Mushroom Bars—triple lab-tested Belgian chocolate bars, gummies & wholesale tiers. Automatic 10% Bitcoin discount & 48h discreet shipping.",
  keywords: [
    "fusion bars", "fusion shroom bars", "fusion mushroom bars", "neau tropics", 
    "fusion chocolate bar", "fusion shroom bar", "fusion chocolate", "buy neau tropics", 
    "fusion mushroom chocolate", "neau tropics chocolate", "fusion chocolate mushroom",
    "fusion chocolate bars", "fusion chocolates", "fusion mushroom chocolate bar",
    "fusion mushroom chocolate bars", "fusion bar", "fusion mushroom bar", 
    "fusion shroom chocolate", "fusion bars mushroom", "where to buy fusion bars",
    "magic mushroom chocolate", "psilocybin edibles", "mushroom gummies", "buy shroom bars online",
    "microdosing chocolate", "psilocybin chocolate bar", "mushroom chocolate bar for sale",
    "lab tested mushroom chocolate", "discreet mushroom shipping", "buy psilocybin online",
    "magic mushroom edibles", "shroom chocolate", "psychedelic chocolate bar",
    "mushroom extract chocolate", "functional mushroom bar", "premium shroom bars"
  ],
  authors: [{ name: "Fusion Team" }],
  creator: "Fusion Shroom Bars",
  publisher: "Fusion Shroom Bars",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://fusionmushroombarss.com",
    siteName: "Official Fusion Mushroom Bars",
    title: "Fusion Mushroom Bars | Official Lab-Tested Chocolate Bars",
    description: "Shop authentic Fusion Mushroom Bars—triple lab-tested Belgian chocolate bars, gummies & wholesale tiers. Automatic 10% Bitcoin discount & 48h discreet shipping.",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Official Fusion Mushroom Bars",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Fusion Mushroom Bars | Official Lab-Tested Chocolate Bars",
    description: "Shop authentic Fusion Mushroom Bars—triple lab-tested Belgian chocolate bars, gummies & wholesale tiers. 48h discreet shipping.",
    images: ["/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  alternates: {
    canonical: 'https://fusionmushroombarss.com',
    types: {
      'application/rss+xml': 'https://fusionmushroombarss.com/blog/rss.xml',
    },
  },
};

const siteGraphJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://fusionmushroombarss.com/#organization",
      "name": "Official Fusion Mushroom Bars",
      "alternateName": ["Fusion Shroom Bars", "Fusion Chocolate Bars"],
      "url": "https://fusionmushroombarss.com",
      "logo": {
        "@type": "ImageObject",
        "url": "https://fusionmushroombarss.com/logo.png"
      },
      "email": "sales@fusionmushroombarss.com",
      "address": {
        "@type": "PostalAddress",
        "streetAddress": "6736 S Sherbourne Dr",
        "addressLocality": "Los Angeles",
        "addressRegion": "CA",
        "postalCode": "90056",
        "addressCountry": "US"
      },
      "contactPoint": {
        "@type": "ContactPoint",
        "contactType": "customer service",
        "email": "sales@fusionmushroombarss.com",
        "availableLanguage": "English"
      }
    },
    {
      "@type": "WebSite",
      "@id": "https://fusionmushroombarss.com/#website",
      "url": "https://fusionmushroombarss.com",
      "name": "Official Fusion Mushroom Bars",
      "publisher": { "@id": "https://fusionmushroombarss.com/#organization" },
      "potentialAction": {
        "@type": "SearchAction",
        "target": {
          "@type": "EntryPoint",
          "urlTemplate": "https://fusionmushroombarss.com/shop?search={search_term_string}"
        },
        "query-input": "required name=search_term_string"
      }
    },
    {
      "@type": "Store",
      "@id": "https://fusionmushroombarss.com/#store",
      "name": "Official Fusion Mushroom Bars",
      "url": "https://fusionmushroombarss.com",
      "image": "https://fusionmushroombarss.com/images/hero-fusion-luxury.jpg",
      "email": "sales@fusionmushroombarss.com",
      "priceRange": "$$",
      "address": {
        "@type": "PostalAddress",
        "streetAddress": "6736 S Sherbourne Dr",
        "addressLocality": "Los Angeles",
        "addressRegion": "CA",
        "postalCode": "90056",
        "addressCountry": "US"
      },
      "areaServed": ["US", "CA", "GB", "AU", "EU"]
    }
  ]
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const contactConfig = getContactPublicConfig();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: "document.documentElement.classList.add('js');",
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteGraphJsonLd) }}
        />
      </head>
      <body className="bg-background text-foreground">
        <ContactIconSprite />
        <Suspense fallback={null}>
          <ScrollToTop />
        </Suspense>
        <GoogleAnalytics ga_id="G-403953413" />
        <ContactChannelsProvider config={contactConfig}>
          <WhatsAppProvider enabled={contactConfig.whatsappEnabled}>
            <ToastProvider>
              <WishlistProvider>
                <RecentlyViewedProvider>
                  <CartProvider>
                    <LayoutWrapper>
                      {children}
                    </LayoutWrapper>
                  </CartProvider>
                </RecentlyViewedProvider>
              </WishlistProvider>
            </ToastProvider>

            <FloatingContactDock />
          </WhatsAppProvider>
        </ContactChannelsProvider>
        <SmartsuppPosition />
        
        {/* Smartsupp Live Chat script */}
        <Script
          id="smartsupp-chat"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              window._smartsupp = window._smartsupp || {};
              window._smartsupp.key = '0bdb3fb9e0920fff6f5fa54237b5821e00ff112f';
              window._smartsupp.color = '#111315';
              if (window.matchMedia('(max-width: 768px)').matches) {
                var nav = 65;
                var gap = 12;
                var buffer = 16;
                var safe = 0;
                try {
                  var probe = document.createElement('div');
                  probe.style.cssText = 'position:fixed;bottom:0;padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none;';
                  document.body.appendChild(probe);
                  safe = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
                  document.body.removeChild(probe);
                } catch (e) {}
                window._smartsupp.offsetY = Math.ceil(nav + safe + gap + buffer);
              }
              window.smartsupp||(function(d) {
                var s,c,o=window.smartsupp=function(){ o._.push(arguments)};o._=[];
                s=d.getElementsByTagName('script')[0];c=d.createElement('script');
                c.type='text/javascript';c.charset='utf-8';c.async=true;
                c.src='https://www.smartsuppchat.com/loader.js?';s.parentNode.insertBefore(c,s);
              })(document);
            `,
          }}
        />
        <noscript>
          Powered by <a href="https://www.smartsupp.com" target="_blank">Smartsupp</a>
        </noscript>
      </body>
    </html>
  );
}
