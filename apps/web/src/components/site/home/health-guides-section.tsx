'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Play,
  PlayCircle,
} from 'lucide-react';
import type { ContentItem } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { formatDigits } from '../formatters';

type HomeArticleFilter = 'all' | 'article' | 'video';

export interface HealthGuidesSectionProps {
  items: ContentItem[];
}

function estimateReadMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}

function extractExcerpt(text: string, maxChars = 220): string {
  const firstPara = text.split('\n\n')[0]?.trim() ?? text.trim();
  if (firstPara.length <= maxChars) return firstPara;
  const sliced = firstPara.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  const base = (lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).replace(
    /[.,;:!?।\s]+$/,
    '',
  );
  return `${base}…`;
}

function formatMetaLabel(
  item: ContentItem,
  locale: 'en' | 'bn',
): string {
  if (item.type === 'video') {
    const durMatch = /\((\d+)\s*min\)/i.exec(item.title.en);
    if (durMatch?.[1]) {
      return locale === 'bn'
        ? `ভিডিও · ${formatDigits(durMatch[1], 'bn')} মি.`
        : `Video · ${durMatch[1]} min`;
    }
    return locale === 'bn' ? 'ভিডিও নির্দেশিকা' : 'Video guide';
  }
  const mins = estimateReadMinutes(item.body[locale]);
  return locale === 'bn'
    ? `প্রবন্ধ · ${formatDigits(mins, 'bn')} মি. পড়া`
    : `Article · ${mins} min read`;
}

/**
 * Interactive Editorial Spotlight + Hairline Playlist Index (Anthropic × Cal.com):
 * Eliminates duplicate card thumbnails and orphan 3+2 grid gaps by spotlighting
 * one selected Article or Video alongside a single-surface interactive playlist.
 */
export function HealthGuidesSection({ items }: HealthGuidesSectionProps) {
  const { locale } = useI18n();
  const [articleFilter, setArticleFilter] = useState<HomeArticleFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(
    () => items[0]?.id ?? null,
  );

  const articleCount = useMemo(
    () => items.filter((item) => item.type === 'article').length,
    [items],
  );
  const videoCount = useMemo(
    () => items.filter((item) => item.type === 'video').length,
    [items],
  );

  const filterTabs = useMemo(
    () =>
      [
        {
          id: 'all' as const,
          label: locale === 'bn' ? 'সব' : 'All',
          count: items.length,
        },
        {
          id: 'article' as const,
          label: locale === 'bn' ? 'প্রবন্ধ' : 'Articles',
          count: articleCount,
        },
        {
          id: 'video' as const,
          label: locale === 'bn' ? 'ভিডিও' : 'Videos',
          count: videoCount,
        },
      ].filter((tab) => tab.id === 'all' || tab.count > 0),
    [locale, items.length, articleCount, videoCount],
  );

  const filteredItems = useMemo(() => {
    if (articleFilter === 'all') return items;
    return items.filter((item) => item.type === articleFilter);
  }, [articleFilter, items]);

  const activeItem =
    filteredItems.find((item) => item.id === selectedId) ??
    filteredItems[0] ??
    null;

  if (items.length === 0 || !activeItem) {
    return null;
  }

  const isSpotlightVideo = activeItem.type === 'video';
  const spotlightImage =
    activeItem.mediaUrl ||
    (isSpotlightVideo
      ? '/images/demo-ecg-cardiology-prep.jpg'
      : '/images/demo-bp-monitor-guide.jpg');
  const spotlightExcerpt = extractExcerpt(activeItem.body[locale], 260);
  const activeIndex = filteredItems.findIndex((i) => i.id === activeItem.id);

  function handleFilterChange(nextFilter: HomeArticleFilter) {
    setArticleFilter(nextFilter);
    const nextList =
      nextFilter === 'all'
        ? items
        : items.filter((item) => item.type === nextFilter);
    if (nextList[0]) {
      setSelectedId(nextList[0].id);
    }
  }

  return (
    <section aria-labelledby="articles-preview-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="articles-preview-heading"
            className="text-xl font-bold text-foreground sm:text-2xl"
          >
            {locale === 'bn'
              ? 'স্বাস্থ্য সচেতনতা প্রবন্ধ ও ভিডিও'
              : 'Health Awareness Articles & Videos'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'যেকোনো নির্দেশিকা নির্বাচন করে সারাংশ দেখুন বা সম্পূর্ণ পড়ুন।'
              : 'Select any guide from the playlist to preview key points before reading.'}
          </p>
        </div>

        <Link
          href="/articles"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span>
            {locale === 'bn'
              ? 'সব প্রবন্ধ ও ভিডিও'
              : 'All Articles & Videos'}
          </span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
        </Link>
      </div>

      {/* Category Filter Pills with Live Counts */}
      <div
        role="group"
        aria-label={
          locale === 'bn' ? 'প্রবন্ধ ও ভিডিও ফিল্টার' : 'Filter health guides'
        }
        className="flex flex-wrap items-center gap-2"
      >
        {filterTabs.map((tab) => {
          const isSelected = articleFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleFilterChange(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm ${
                isSelected
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface text-foreground hover:border-primary/40 hover:bg-muted'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none tabular-nums ${
                  isSelected
                    ? 'bg-white/20 text-primary-foreground'
                    : 'bg-muted text-primary'
                }`}
              >
                {formatDigits(tab.count, locale)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Interactive Split: Featured Spotlight + Hairline Playlist Index */}
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr] lg:items-stretch">
        {/* Left — Featured Spotlight Card */}
        <article
          key={activeItem.id}
          data-testid="health-guide-spotlight"
          className="mc-stage-enter flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xs"
        >
          <Link
            href={`/articles/${activeItem.slug}`}
            className="group relative block aspect-[16/9] overflow-hidden border-b border-border bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
          >
            <img
              src={spotlightImage}
              alt={activeItem.title[locale]}
              className="mc-media-zoom h-full w-full object-cover"
            />
            {isSpotlightVideo && (
              <div
                aria-hidden={true}
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-foreground/20 transition-colors group-hover:bg-foreground/30"
              >
                <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-surface/95 text-primary shadow-md transition-transform group-hover:scale-105">
                  <Play className="ml-0.5 h-6 w-6 fill-current" />
                </span>
              </div>
            )}
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-3 py-1 text-xs font-semibold text-primary shadow-xs">
              {isSpotlightVideo ? (
                <PlayCircle className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              ) : (
                <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              )}
              <span>{formatMetaLabel(activeItem, locale)}</span>
            </span>
            <span className="absolute bottom-3 right-3 rounded-full border border-border bg-surface/95 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-foreground shadow-xs tabular-nums">
              {formatDigits(activeIndex + 1, locale)}/
              {formatDigits(filteredItems.length, locale)}
            </span>
          </Link>

          <div className="flex flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
            <div className="space-y-2.5">
              <h3 className="text-balance text-lg font-bold leading-snug text-foreground sm:text-xl">
                {activeItem.title[locale]}
              </h3>
              <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
                {spotlightExcerpt}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
                <span>
                  {isSpotlightVideo
                    ? locale === 'bn'
                      ? 'সংক্ষিপ্ত ভিজ্যুয়াল নির্দেশিকা'
                      : 'Step-by-step video walkthrough'
                    : locale === 'bn'
                      ? 'সহজ বাংলা ও ইংরেজিতে প্রমাণভিত্তিক তথ্য'
                      : 'Clear evidence-based patient guide'}
                </span>
              </span>

              <Link
                href={`/articles/${activeItem.slug}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-muted px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span>
                  {isSpotlightVideo
                    ? locale === 'bn'
                      ? 'নির্দেশিকা দেখুন'
                      : 'Open Video Guide'
                    : locale === 'bn'
                      ? 'সম্পূর্ণ পড়ুন'
                      : 'Read Full Guide'}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
              </Link>
            </div>
          </div>
        </article>

        {/* Right — Single-Surface Hairline Interactive Playlist (zero duplicate photos) */}
        <div
          data-testid="health-guide-playlist"
          role="group"
          aria-label={
            locale === 'bn'
              ? 'স্বাস্থ্য নির্দেশিকার তালিকা'
              : 'Health guides playlist'
          }
          className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-xs"
        >
          {filteredItems.map((item) => {
            const isVideo = item.type === 'video';
            const isSelected = item.id === activeItem.id;
            const Icon = isVideo ? PlayCircle : BookOpen;

            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedId(item.id)}
                className={`group flex min-h-[76px] w-full flex-1 items-center gap-3.5 px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:px-5 ${
                  isSelected
                    ? 'bg-muted/85 text-foreground'
                    : 'bg-surface text-foreground hover:bg-muted/45'
                }`}
              >
                <span
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    isSelected
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-primary group-hover:bg-surface'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden={true} />
                </span>

                <span className="min-w-0 flex-1 space-y-1">
                  <span
                    className={`block line-clamp-2 text-sm font-semibold leading-snug ${
                      isSelected ? 'text-primary' : 'text-foreground'
                    }`}
                  >
                    {item.title[locale]}
                  </span>
                  <span className="block text-xs font-medium text-muted-foreground tabular-nums">
                    {formatMetaLabel(item, locale)}
                  </span>
                </span>

                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    isSelected
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-primary opacity-80 group-hover:opacity-100'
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
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {locale === 'bn'
          ? 'সতর্কীকরণ: এই প্রবন্ধ ও ভিডিওসমূহ কেবল সাধারণ স্বাস্থ্য সচেতনতার জন্য, সরাসরি চিকিৎসকের পরামর্শ বা জরুরি চিকিৎসার বিকল্প নয়।'
          : 'Medical education disclaimer: Articles and video guides are for general awareness only and do not replace individual medical consultation or emergency care.'}
      </p>
    </section>
  );
}
