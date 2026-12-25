'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ContentItem } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';

export interface FaqSectionProps {
  faqs: ContentItem[];
  showTestimonials: boolean;
}

export function FaqSection({ faqs, showTestimonials }: FaqSectionProps) {
  const { locale, t } = useI18n();
  const [openFaqId, setOpenFaqId] = useState<string | null>(
    () => faqs[0]?.id ?? null,
  );

  if (faqs.length === 0 && !showTestimonials) {
    return null;
  }

  return (
    <>
      {/* Testimonials — strictly hidden unless doctor.theme.showTestimonials === true */}
      {showTestimonials && (
        <section
          aria-labelledby="testimonials-heading"
          className="rounded-2xl border border-border bg-surface p-6"
        >
          <h2
            id="testimonials-heading"
            className="text-lg font-bold text-foreground"
          >
            {locale === 'bn' ? 'রোগীদের অভিজ্ঞতা' : 'Patient Feedback'}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'যাচাইকৃত পরামর্শ পরবর্তী মতামত।'
              : 'Verified post-consultation feedback.'}
          </p>
        </section>
      )}

      {/* Frequently Asked Questions (Smooth Grid Accordion) */}
      {faqs.length > 0 && (
        <section aria-labelledby="faq-heading" className="space-y-4">
          <h2
            id="faq-heading"
            className="text-xl font-bold text-foreground sm:text-2xl"
          >
            {t.patient.faqTitle}
          </h2>

          <div className="divide-y divide-border rounded-2xl border border-border bg-surface">
            {faqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="px-5 py-1.5">
                  <button
                    id={`faq-trigger-${faq.id}`}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${faq.id}`}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-4 py-2 text-left text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-base"
                  >
                    <span>{faq.title[locale]}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-primary transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden={true}
                    />
                  </button>
                  <div
                    id={`faq-panel-${faq.id}`}
                    role="region"
                    aria-labelledby={`faq-trigger-${faq.id}`}
                    data-open={isOpen ? 'true' : 'false'}
                    aria-hidden={!isOpen}
                    className="mc-accordion-grid"
                  >
                    <div className={`mc-accordion-inner ${isOpen ? '' : 'invisible'}`}>
                      <p className="pb-4 pt-1 text-sm leading-relaxed text-muted-foreground">
                        {faq.body[locale]}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
