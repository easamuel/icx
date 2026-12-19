import type { Metadata, Viewport } from 'next';
import './globals.css';
import { WhatsAppSupportButton } from '@/components/layout/WhatsAppSupportButton';

export const metadata: Metadata = {
  metadataBase: new URL('https://icxora.com'),
  title: {
    default: 'ICXORA — Commercial Retouching, Master Photographers & Cinema Gear Rental',
    template: '%s | ICXORA',
  },
  description:
    'The premier creative production house in Lagos & Abuja. Bespoke editorial photo retouching, vetted master photographers, and insured RED/Sony/Profoto cinema equipment rentals.',
  applicationName: 'ICXORA',
  icons: {
    icon: [
      { url: '/icon.png', type: 'image/png', sizes: '512x512' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    shortcut: [{ url: '/icon.png', type: 'image/png' }],
    apple: [{ url: '/apple-icon.png', type: 'image/png', sizes: '180x180' }],
  },
  openGraph: {
    type: 'website',
    locale: 'en_NG',
    url: 'https://icxora.com',
    siteName: 'ICXORA',
    title: 'ICXORA — Commercial Retouching, Master Photographers & Cinema Gear Rental',
    description:
      'Where Master Imagery Meets Precision Production. Commission magazine-grade photo retouching, book vetted editorial photographers, and rent insured cinema gear.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'ICXORA — Precision Creative Production Studio',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ICXORA — Commercial Retouching, Master Photographers & Cinema Gear Rental',
    description:
      'Where Master Imagery Meets Precision Production. Photo retouching, curated photographers & cinema gear vault.',
    images: ['/og-image.png'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#09090B',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-zinc-950 antialiased selection:bg-zinc-950 selection:text-white">
        {children}
        <WhatsAppSupportButton />
      </body>
    </html>
  );
}
