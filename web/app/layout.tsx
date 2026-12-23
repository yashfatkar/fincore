import './globals.css';
import type { ReactNode } from 'react';

export const metadata = { title: 'FinCore (practice)' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="mx-auto max-w-md p-4">{children}</body>
    </html>
  );
}
