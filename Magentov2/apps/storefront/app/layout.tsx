import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Header } from '@/components/Header';
import './globals.css';

export const metadata: Metadata = {
  title: { default: process.env.NEXT_PUBLIC_SITE_NAME ?? 'Magentov2 Store', template: '%s | Magentov2' },
  description: 'Headless storefront powered by Magento 2 GraphQL',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Header />
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
