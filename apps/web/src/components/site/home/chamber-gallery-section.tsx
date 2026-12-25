'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
} from 'lucide-react';
import type { ContentItem } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { formatDigits } from '../formatters';

export interface ChamberGallerySectionProps {
  galleryItems: ContentItem[];
}

function cleanRoomTitle(raw: string): string {
  return raw.replace(/\s*\((Demo Preview|ডেমো প্রিভিউ)\)\s*$/i, '').trim();
}

/**
 * Option 1: 50/50 Editorial Room Diptych + Accessible Fullscreen Lightbox.
 * Breaks the visual rhythm immediately after the Health Guides split hub,
 * shows each room once with aligned architectural baselines, and opens a
 * keyboard-navigable fullscreen room preview (Esc / ArrowLeft / ArrowRight).
 */
export function ChamberGallerySection({
  galleryItems,
}: ChamberGallerySectionProps) {
  const { locale } = useI18n();
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastTriggerIndexRef = useRef<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const isOpen =
    lightboxIndex !== null &&
    lightboxIndex >= 0 &&
    lightboxIndex < galleryItems.length;
  const activePhoto = isOpen ? galleryItems[lightboxIndex] ?? null : null;

  function openLightbox(index: number) {
    lastTriggerIndexRef.current = index;
    setLightboxIndex(index);
  }

  function closeLightbox() {
    setLightboxIndex(null);
    const prevIdx = lastTriggerIndexRef.current;
    if (prevIdx !== null) {
      requestAnimationFrame(() => {
        triggerRefs.current[prevIdx]?.focus();
      });
    }
  }

  function showPrev() {
    if (galleryItems.length < 2) return;
    setLightboxIndex((prev) =>
      prev === null ? 0 : (prev - 1 + galleryItems.length) % galleryItems.length,
    );
  }

  function showNext() {
    if (galleryItems.length < 2) return;
    setLightboxIndex((prev) =>
      prev === null ? 0 : (prev + 1) % galleryItems.length,
    );
  }

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeLightbox();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        showPrev();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        showNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, galleryItems.length]);

  if (galleryItems.length === 0) {
    return null;
  }

  const gridClass =
    galleryItems.length === 1
      ? 'grid-cols-1'
      : galleryItems.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  return (
    <section aria-labelledby="chamber-gallery-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="chamber-gallery-heading"
            className="text-xl font-bold text-foreground sm:text-2xl"
          >
            {locale === 'bn'
              ? 'চেম্বার পরিবেশ ও ফটো গ্যালারি'
              : 'Chamber Environment & Media Gallery'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'বড় করে দেখতে যেকোনো রুমের ছবিতে ক্লিক করুন।'
              : 'Click any room photo to open a full-resolution calm preview.'}
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold text-primary">
          <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
          <span>
            {locale === 'bn' ? 'ডেমো চেম্বার প্রিভিউ' : 'DEMO Chamber Preview'}
          </span>
        </span>
      </div>

      {/* Equal-Height Architectural Room Diptych (zero duplicate photos) */}
      <div className={`grid gap-5 ${gridClass}`}>
        {galleryItems.map((photo, index) => {
          const displayTitle = cleanRoomTitle(photo.title[locale]);
          const roomSrc =
            photo.mediaUrl || '/images/demo-chamber-consultation.jpg';

          return (
            <button
              key={photo.id}
              ref={(el) => {
                triggerRefs.current[index] = el;
              }}
              type="button"
              onClick={() => openLightbox(index)}
              aria-label={
                locale === 'bn'
                  ? `${displayTitle} — বড় করে দেখুন`
                  : `${displayTitle} — view full photo`
              }
              className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface text-left shadow-xs transition-colors hover:border-primary/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-border bg-muted">
                <img
                  src={roomSrc}
                  alt={displayTitle}
                  loading="lazy"
                  className="mc-media-zoom h-full w-full object-cover"
                />
                <span
                  aria-hidden={true}
                  className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-3 py-1 text-xs font-semibold text-foreground shadow-xs transition-colors group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary"
                >
                  <Maximize2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{locale === 'bn' ? 'বড় করে দেখুন' : 'Expand'}</span>
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-2 p-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold leading-snug text-foreground group-hover:text-primary sm:text-lg">
                      {displayTitle}
                    </h3>
                    <span className="shrink-0 font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                      {formatDigits(index + 1, locale)}/
                      {formatDigits(galleryItems.length, locale)}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {photo.body[locale]}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Accessible Viewport-Safe Fullscreen Lightbox Dialog */}
      {isOpen && activePhoto && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gallery-lightbox-title"
          data-testid="gallery-lightbox"
          onClick={closeLightbox}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-foreground/90 p-3 sm:p-5"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="mc-stage-enter relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-surface shadow-2xl sm:max-h-[calc(100dvh-2.5rem)]"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2.5 sm:px-5 sm:py-3">
              <div className="min-w-0">
                <h3
                  id="gallery-lightbox-title"
                  className="truncate text-sm font-bold text-foreground sm:text-base"
                >
                  {cleanRoomTitle(activePhoto.title[locale])}
                </h3>
                <p className="font-mono text-xs text-muted-foreground tabular-nums">
                  {locale === 'bn'
                    ? `ছবি ${formatDigits(lightboxIndex + 1, 'bn')} / ${formatDigits(galleryItems.length, 'bn')}`
                    : `Photo ${lightboxIndex + 1} of ${galleryItems.length}`}
                </p>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeLightbox}
                aria-label={
                  locale === 'bn' ? 'প্রিভিউ বন্ধ করুন' : 'Close photo preview'
                }
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <X className="h-5 w-5" aria-hidden={true} />
              </button>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0E2629]">
              <img
                src={
                  activePhoto.mediaUrl ||
                  '/images/demo-chamber-consultation.jpg'
                }
                alt={cleanRoomTitle(activePhoto.title[locale])}
                className="max-h-[calc(100dvh-12rem)] w-full object-contain sm:max-h-[calc(100dvh-13rem)]"
              />

              {galleryItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={showPrev}
                    aria-label={
                      locale === 'bn' ? 'আগের ছবি' : 'Previous room photo'
                    }
                    className="absolute top-1/2 left-3 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/95 text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden={true} />
                  </button>
                  <button
                    type="button"
                    onClick={showNext}
                    aria-label={
                      locale === 'bn' ? 'পরের ছবি' : 'Next room photo'
                    }
                    className="absolute top-1/2 right-3 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/95 text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden={true} />
                  </button>
                </>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 sm:px-5">
              <p className="max-w-[65ch] text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {activePhoto.body[locale]}
              </p>

              {galleryItems.length > 1 && (
                <span className="shrink-0 text-xs font-medium text-muted-foreground">
                  {locale === 'bn'
                    ? 'কীবোর্ড: ← / → অথবা Esc'
                    : 'Keyboard: ← / → to browse · Esc to close'}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
