import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Staff Panel — MyChamber',
  description: 'Chamber queue management and clinical desk for MyChamber staff.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F5FAF8] text-foreground">
      {children}
    </div>
  );
}
