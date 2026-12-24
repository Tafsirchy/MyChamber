'use client';

import Link from 'next/link';
import { CalendarPlus, Phone } from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';

/**
 * Mobile-only sticky bottom action bar with 44px+ touch targets and single Coral CTA.
 */
export function StickyMobileBar({ phone }: { phone: string }) {
  const { locale } = useI18n();

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 px-3 py-2 backdrop-blur md:hidden">
      <div className="mx-auto flex max-w-md items-center gap-2">
        <a
          href={`tel:${phone}`}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-muted px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Phone className="h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
          <span>{locale === 'bn' ? 'কল করুন' : 'Call'}</span>
        </a>
        <Link
          href="/book"
          className="inline-flex min-h-[44px] flex-[1.5] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-4 py-2 text-sm font-semibold text-[var(--action-foreground)] shadow-sm transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
        </Link>
      </div>
    </div>
  );
}
