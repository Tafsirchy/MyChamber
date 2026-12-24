'use client';

import { useEffect } from 'react';
import { Check, MessageSquareText, ShieldCheck, X } from 'lucide-react';
import { useI18n } from '@/components/providers/app-providers';

export interface SimulatedSmsEntry {
  id: string;
  recipientPhone: string;
  template: string;
  message: string;
  createdAt: string;
  previewCode?: string;
}

export interface SmsPreviewDrawerProps {
  open: boolean;
  onClose: () => void;
  messages: SimulatedSmsEntry[];
  onUseOtpCode?: (code: string) => void;
}

/**
 * Simulated SMS preview drawer for demo OTP codes and booking confirmations without carrier SMS.
 */
export function SmsPreviewDrawer({
  open,
  onClose,
  messages,
  onUseOtpCode,
}: SmsPreviewDrawerProps) {
  const { locale } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-foreground/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sms-preview-drawer-title"
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-border bg-surface text-foreground shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <MessageSquareText className="h-4 w-4" aria-hidden={true} />
            </span>
            <div className="min-w-0">
              <h2
                id="sms-preview-drawer-title"
                className="truncate text-sm font-bold text-foreground sm:text-base"
              >
                {locale === 'bn'
                  ? 'সিমুলেটেড এসএমএস প্রিভিউ'
                  : 'Simulated SMS Preview'}
              </h2>
              <p className="truncate text-xs text-muted-foreground">
                {locale === 'bn'
                  ? 'ডেমো মোড — প্রকৃত এসএমএস পাঠানো হয় না'
                  : 'Demo outbox — no carrier SMS is sent'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={locale === 'bn' ? 'ড্রয়ার বন্ধ করুন' : 'Close SMS preview'}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="h-5 w-5" aria-hidden={true} />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden={true} />
            <span>
              {locale === 'bn'
                ? 'ওটিপি কোড ও সিরিয়াল কনফার্মেশন এখানে তাৎক্ষণিক দেখা যাবে।'
                : 'OTP verification codes and booking confirmations appear here immediately.'}
            </span>
          </div>

          {messages.length === 0 ? (
            <p className="rounded-xl border border-border bg-background p-4 text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'এখনও কোনো সিমুলেটেড এসএমএস তৈরি হয়নি।'
                : 'No simulated SMS messages generated yet.'}
            </p>
          ) : (
            <ul className="space-y-3">
              {messages.map((item) => (
                <li
                  key={item.id}
                  className="space-y-2.5 rounded-2xl border border-border bg-background p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-foreground">
                      {item.recipientPhone}
                    </span>
                    <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 font-medium text-primary">
                      {item.template === 'otp_verification'
                        ? locale === 'bn'
                          ? 'ওটিপি কোড'
                          : 'OTP Code'
                        : locale === 'bn'
                          ? 'বুকিং নিশ্চিতকরণ'
                          : 'Confirmation'}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed text-foreground">
                    {item.message}
                  </p>

                  {item.previewCode && onUseOtpCode && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                      <span className="font-mono text-xs font-semibold text-primary">
                        {locale === 'bn'
                          ? `কোড: ${item.previewCode}`
                          : `Code: ${item.previewCode}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onUseOtpCode(item.previewCode!);
                          onClose();
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                        <span>
                          {locale === 'bn'
                            ? 'এই কোড ব্যবহার করুন'
                            : 'Use This Code'}
                        </span>
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
