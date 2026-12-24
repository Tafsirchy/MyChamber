'use client';

import { useState } from 'react';
import { Camera } from 'lucide-react';
import type { ContentItem } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';

export interface ChamberGallerySectionProps {
  galleryItems: ContentItem[];
}

export function ChamberGallerySection({
  galleryItems,
}: ChamberGallerySectionProps) {
  const { locale } = useI18n();
  const [activeGalleryIndex, setActiveGalleryIndex] = useState(0);

  const activeGalleryPhoto =
    galleryItems[activeGalleryIndex] ?? galleryItems[0] ?? null;

  if (galleryItems.length === 0 || !activeGalleryPhoto) {
    return null;
  }

  return (
    <section aria-labelledby="chamber-gallery-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2
          id="chamber-gallery-heading"
          className="text-xl font-bold text-foreground sm:text-2xl"
        >
          {locale === 'bn'
            ? 'চেম্বার পরিবেশ ও ফটো গ্যালারি'
            : 'Chamber Environment & Media Gallery'}
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold text-primary">
          <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
          <span>
            {locale === 'bn' ? 'ডেমো চেম্বার প্রিভিউ' : 'DEMO Chamber Preview'}
          </span>
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.45fr_0.85fr] lg:items-stretch">
        <figure
          key={activeGalleryPhoto.id}
          data-testid="gallery-spotlight"
          className="mc-stage-enter overflow-hidden rounded-2xl border border-border bg-surface shadow-xs"
        >
          <div className="aspect-[16/9] overflow-hidden bg-muted">
            <img
              src={
                activeGalleryPhoto.mediaUrl ||
                '/images/demo-chamber-consultation.jpg'
              }
              alt=""
              aria-hidden={true}
              className="h-full w-full object-cover"
            />
          </div>
          <figcaption className="space-y-1.5 p-5">
            <h3 className="text-base font-bold text-foreground sm:text-lg">
              {activeGalleryPhoto.title[locale]}
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {activeGalleryPhoto.body[locale]}
            </p>
          </figcaption>
        </figure>

        <div
          role="group"
          aria-label={
            locale === 'bn'
              ? 'চেম্বার ফটো নির্বাচন'
              : 'Select chamber photo preview'
          }
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1"
        >
          {galleryItems.map((photo, index) => {
            const isSelected = index === activeGalleryIndex;
            return (
              <button
                key={photo.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveGalleryIndex(index)}
                className={`group flex flex-col overflow-hidden rounded-2xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isSelected
                    ? 'border-primary bg-muted shadow-xs'
                    : 'border-border bg-surface hover:bg-muted/60'
                }`}
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-muted">
                  <img
                    src={
                      photo.mediaUrl || '/images/demo-chamber-consultation.jpg'
                    }
                    alt={photo.title[locale]}
                    loading="lazy"
                    className="mc-media-zoom h-full w-full object-cover"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 p-3.5">
                  <span className="text-sm font-semibold text-foreground">
                    {photo.title[locale]}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      isSelected
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-primary'
                    }`}
                  >
                    {isSelected
                      ? locale === 'bn'
                        ? 'দেখছেন'
                        : 'Viewing'
                      : locale === 'bn'
                        ? 'দেখুন'
                        : 'View'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
