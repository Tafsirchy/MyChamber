'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Link2,
  Phone,
  Play,
  PlayCircle,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ContentItem, Locale } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { formatDigits } from './formatters';
import type { PublicSiteData } from './types';

type MediaFilter = 'all' | 'article' | 'video';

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

function formatMetaLabel(item: ContentItem, locale: Locale): string {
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
 * International-standard Health Awareness Library (/articles):
 * Featured Lead Guide + zero-duplicate Split Articles & Video Walkthrough Shelf,
 * live keyword search, filter pills with counts, and strictly 1 Warm Coral CTA.
 */
export function ArticlesView({ data }: { data: PublicSiteData }) {
  const { locale } = useI18n();
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const allItems = useMemo(
    () =>
      data.contents.filter((c) => c.type === 'article' || c.type === 'video'),
    [data.contents],
  );
  const articles = useMemo(
    () => allItems.filter((c) => c.type === 'article'),
    [allItems],
  );
  const videos = useMemo(
    () => allItems.filter((c) => c.type === 'video'),
    [allItems],
  );

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (filter !== 'all' && item.type !== filter) return false;
      if (!q) return true;
      return (
        item.title.en.toLowerCase().includes(q) ||
        item.title.bn.toLowerCase().includes(q) ||
        item.body.en.toLowerCase().includes(q) ||
        item.body.bn.toLowerCase().includes(q)
      );
    });
  }, [allItems, filter, searchQuery]);

  const showEditorialSplit =
    filter === 'all' && !searchQuery.trim() && articles.length > 0;
  const featuredArticle = showEditorialSplit ? articles[0] ?? null : null;
  const remainingArticles = showEditorialSplit ? articles.slice(1) : [];

  const filterTabs: Array<{
    id: MediaFilter;
    label: string;
    ariaLabel: string;
    count: number;
  }> = [
    {
      id: 'all',
      label: locale === 'bn' ? 'সব' : 'All',
      ariaLabel:
        locale === 'bn'
          ? `সব (${formatDigits(allItems.length, 'bn')})`
          : `All (${allItems.length})`,
      count: allItems.length,
    },
    {
      id: 'article',
      label: locale === 'bn' ? 'প্রবন্ধ' : 'Articles',
      ariaLabel:
        locale === 'bn'
          ? `প্রবন্ধ (${formatDigits(articles.length, 'bn')})`
          : `Articles (${articles.length})`,
      count: articles.length,
    },
    {
      id: 'video',
      label: locale === 'bn' ? 'ভিডিও' : 'Videos',
      ariaLabel:
        locale === 'bn'
          ? `ভিডিও (${formatDigits(videos.length, 'bn')})`
          : `Videos (${videos.length})`,
      count: videos.length,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-8 sm:px-6 sm:py-10">
      {/* Band 1 — Editorial Header + Above-the-Fold CTA + Search & Filter Pills */}
      <section aria-labelledby="articles-page-title" className="space-y-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1
                id="articles-page-title"
                className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-[34px]"
              >
                {locale === 'bn'
                  ? 'স্বাস্থ্য সচেতনতা প্রবন্ধ ও ভিডিও'
                  : 'Health Awareness Articles & Videos'}
              </h1>
              {data.doctor.isDemo && (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold text-primary">
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden={true}
                  />
                  <span>{locale === 'bn' ? 'ডেমো' : 'DEMO'}</span>
                </span>
              )}
            </div>
            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              {locale === 'bn'
                ? 'উচ্চ রক্তচাপ, হৃদরোগের পরীক্ষা ও দৈনন্দিন স্বাস্থ্য সচেতনতা নিয়ে সহজ ভাষায় প্রমাণভিত্তিক নির্দেশিকা।'
                : 'Evidence-based patient guides on blood pressure monitoring, cardiac test preparation, and everyday heart health.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/book"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
            </Link>
            <Link
              href="/schedule"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Calendar className="h-4 w-4 text-primary" aria-hidden={true} />
              <span>{locale === 'bn' ? 'সময়সূচি দেখুন' : 'View Schedule'}</span>
            </Link>
          </div>
        </div>

        {/* Filter Pills + Live Search */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label={locale === 'bn' ? 'বিষয় ফিল্টার' : 'Filter guides'}
            className="flex flex-wrap items-center gap-2"
          >
            {filterTabs.map((tab) => {
              const isSelected = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-label={tab.ariaLabel}
                  aria-pressed={isSelected}
                  onClick={() => setFilter(tab.id)}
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

          <div className="relative w-full lg:max-w-xs">
            <label htmlFor="articles-search-input" className="sr-only">
              {locale === 'bn'
                ? 'প্রবন্ধ বা ভিডিও খুঁজুন'
                : 'Search articles or video guides'}
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden={true}
            />
            <input
              id="articles-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                locale === 'bn'
                  ? 'যেমন: BP, ECG, লবণ, ঘুম…'
                  : 'Search BP, ECG, salt, sleep…'
              }
              className="min-h-[44px] w-full rounded-xl border border-border bg-surface py-2 pl-10 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={locale === 'bn' ? 'সার্চ মুছুন' : 'Clear search'}
                className="absolute top-1/2 right-1 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
              >
                <X className="h-4 w-4" aria-hidden={true} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Band 2 — Featured Lead Guide + Split Articles & Video Shelf (zero duplicate photos) */}
      <section
        aria-label={
          locale === 'bn' ? 'প্রবন্ধ ও ভিডিও তালিকা' : 'Articles and videos library'
        }
        className="space-y-8"
      >
        {showEditorialSplit && featuredArticle ? (
          <>
            {/* Featured Lead Article */}
            <Link
              href={`/articles/${featuredArticle.slug}`}
              data-testid="articles-featured-lead"
              className="group grid overflow-hidden rounded-2xl border border-border bg-surface shadow-xs transition-colors hover:border-primary/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:grid-cols-[1.15fr_1fr]"
            >
              <div className="relative aspect-[16/9] overflow-hidden border-b border-border bg-muted lg:aspect-auto lg:min-h-[290px] lg:border-r lg:border-b-0">
                <img
                  src={
                    featuredArticle.mediaUrl ||
                    '/images/demo-bp-monitor-guide.jpg'
                  }
                  alt={featuredArticle.title[locale]}
                  className="mc-media-zoom h-full w-full object-cover"
                />
                <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-3 py-1 text-xs font-semibold text-primary shadow-xs">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{formatMetaLabel(featuredArticle, locale)}</span>
                </span>
              </div>

              <div className="flex flex-col justify-between gap-5 p-6 sm:p-8">
                <div className="space-y-3">
                  <h2 className="text-balance text-xl font-bold leading-snug text-foreground group-hover:text-primary sm:text-2xl">
                    {featuredArticle.title[locale]}
                  </h2>
                  <p className="max-w-[60ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
                    {extractExcerpt(featuredArticle.body[locale], 260)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                  <span className="text-xs font-medium text-muted-foreground">
                    {locale === 'bn'
                      ? `পর্যালোচনায়: ${data.doctor.name.bn}`
                      : `Reviewed by ${data.doctor.name.en}`}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <span>
                      {locale === 'bn' ? 'সম্পূর্ণ পড়ুন' : 'Read Full Article'}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1"
                      aria-hidden={true}
                    />
                  </span>
                </div>
              </div>
            </Link>

            {/* Clean 2-Column Split: Remaining Articles (unique images) + Video Walkthrough Shelf (zero duplicate photos) */}
            <div className="grid gap-6 lg:grid-cols-[1.28fr_1fr] lg:items-start">
              {/* Left — More Reading Guides */}
              {remainingArticles.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-lg font-bold text-foreground sm:text-xl">
                    {locale === 'bn'
                      ? 'আরও স্বাস্থ্য প্রবন্ধ'
                      : 'More Reading Guides'}
                  </h2>
                  <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
                    {remainingArticles.map((article) => (
                      <Link
                        key={article.id}
                        href={`/articles/${article.slug}`}
                        className="group grid gap-4 p-4 transition-colors hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:grid-cols-[172px_1fr] sm:items-center sm:p-5"
                      >
                        <div className="aspect-[16/10] overflow-hidden rounded-xl border border-border bg-muted">
                          <img
                            src={
                              article.mediaUrl ||
                              '/images/demo-ecg-cardiology-prep.jpg'
                            }
                            alt={article.title[locale]}
                            loading="lazy"
                            className="mc-media-zoom h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 space-y-1.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary tabular-nums">
                            <BookOpen
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden={true}
                            />
                            <span>{formatMetaLabel(article, locale)}</span>
                          </span>
                          <h3 className="text-base font-bold leading-snug text-foreground group-hover:text-primary">
                            {article.title[locale]}
                          </h3>
                          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                            {extractExcerpt(article.body[locale], 150)}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Right — Single-Surface Soft Mint Video Walkthrough Shelf */}
              {videos.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-lg font-bold text-foreground sm:text-xl">
                    {locale === 'bn'
                      ? 'সংক্ষিপ্ত ভিডিও নির্দেশিকা'
                      : 'Video Walkthroughs'}
                  </h2>
                  <div
                    data-testid="articles-video-shelf"
                    className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-muted"
                  >
                    {videos.map((video) => (
                      <Link
                        key={video.id}
                        href={`/articles/${video.slug}`}
                        className="group flex items-start gap-3.5 p-5 transition-colors hover:bg-surface/65 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                      >
                        <span className="mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface text-primary shadow-xs transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                          <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden={true} />
                        </span>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary tabular-nums">
                            <PlayCircle
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden={true}
                            />
                            <span>{formatMetaLabel(video, locale)}</span>
                          </span>
                          <h3 className="text-base font-bold leading-snug text-foreground group-hover:text-primary">
                            {video.title[locale]}
                          </h3>
                          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                            {extractExcerpt(video.body[locale], 140)}
                          </p>
                          <span className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-primary">
                            <span>
                              {locale === 'bn'
                                ? 'ভিডিও নির্দেশিকা দেখুন'
                                : 'Open video guide'}
                            </span>
                            <ArrowRight
                              className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-1"
                              aria-hidden={true}
                            />
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : visibleItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-surface p-10 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-primary">
              <Search className="h-5 w-5" aria-hidden={true} />
            </span>
            <div className="space-y-1">
              <p className="text-base font-bold text-foreground">
                {locale === 'bn'
                  ? 'এই বিভাগে কোনো প্রবন্ধ বা ভিডিও পাওয়া যায়নি'
                  : 'No matching articles or videos found'}
              </p>
              <p className="max-w-md text-sm text-muted-foreground">
                {locale === 'bn'
                  ? 'অন্য কোনো শব্দ দিয়ে চেষ্টা করুন অথবা ফিল্টার রিসেট করুন।'
                  : 'Try another keyword or clear your filters to browse all guides.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFilter('all');
                }}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {locale === 'bn' ? 'ফিল্টার রিসেট করুন' : 'Clear filters'}
              </button>
              <a
                href={`tel:${data.doctor.phone}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
              >
                <Phone className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{data.doctor.phone}</span>
              </a>
            </div>
          </div>
        ) : (
          /* Filtered or Search Results — Single-Surface Hairline List (no orphan gaps or duplicate covers) */
          <div
            data-testid="articles-filtered-list"
            className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-xs"
          >
            {visibleItems.map((item) => {
              const isVideo = item.type === 'video';
              const Icon = isVideo ? PlayCircle : BookOpen;
              return (
                <Link
                  key={item.id}
                  href={`/articles/${item.slug}`}
                  className="group flex flex-col gap-3 p-5 transition-colors hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:flex-row sm:items-center sm:gap-5 sm:p-6"
                >
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted text-primary transition-colors group-hover:bg-surface">
                    <Icon className="h-5 w-5" aria-hidden={true} />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary tabular-nums">
                      <span>{formatMetaLabel(item, locale)}</span>
                    </span>
                    <h2 className="text-base font-bold text-foreground group-hover:text-primary sm:text-lg">
                      {item.title[locale]}
                    </h2>
                    <p className="line-clamp-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
                      {extractExcerpt(item.body[locale], 190)}
                    </p>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1"
                    aria-hidden={true}
                  />
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Band 3 — Medical Education Disclaimer (Zero Coral) */}
      <aside
        aria-label={
          locale === 'bn'
            ? 'চিকিৎসা সতর্কীকরণ'
            : 'Medical education disclaimer'
        }
        className="rounded-2xl border border-border bg-muted p-5 text-sm text-foreground sm:p-6"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-primary"
            aria-hidden={true}
          />
          <div className="space-y-1">
            <p className="font-bold">
              {locale === 'bn'
                ? 'স্বাস্থ্য শিক্ষা বিষয়ক সতর্কীকরণ'
                : 'Medical Education Disclaimer'}
            </p>
            <p className="max-w-[75ch] leading-relaxed text-muted-foreground">
              {locale === 'bn'
                ? 'এই পাতার সকল প্রবন্ধ ও ভিডিও কেবল সাধারণ স্বাস্থ্য সচেতনতার উদ্দেশ্যে প্রকাশিত। এগুলো ব্যক্তিগত চিকিৎসকের পরামর্শ, রোগ নির্ণয় বা জরুরি চিকিৎসার বিকল্প নয়।'
                : 'All articles and educational video guides on this page are for general patient awareness only. They are not a substitute for personal medical evaluation, diagnosis, or emergency care.'}
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}

/**
 * International reading layout (/articles/[slug]):
 * Comfortable 65ch article column paired with a sticky physician reviewer card,
 * 1-tap Share Link button with fallback notice, single Coral CTA, and More Guides.
 */
export function ArticleDetailView({
  data,
  item,
}: {
  data: PublicSiteData;
  item: ContentItem;
}) {
  const { locale } = useI18n();
  const isVideo = item.type === 'video';
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const paragraphs = item.body[locale]
    .split('\n\n')
    .map((p) => p.trim())
    .filter(Boolean);

  const related = useMemo(
    () =>
      data.contents
        .filter(
          (c) =>
            (c.type === 'article' || c.type === 'video') && c.id !== item.id,
        )
        .slice(0, 3),
    [data.contents, item.id],
  );

  const portraitSrc = data.doctor.photoUrl || '/images/demo-doctor-portrait.jpg';

  async function handleCopyShareLink() {
    const shareUrl =
      typeof window !== 'undefined'
        ? window.location.href
        : `/articles/${item.slug}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopyState('idle');
      copyTimerRef.current = null;
    }, 2400);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <div>
        <Link
          href="/articles"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>
            {locale === 'bn'
              ? 'সব প্রবন্ধ ও ভিডিওতে ফিরুন'
              : 'Back to Articles & Videos'}
          </span>
        </Link>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.4fr_0.85fr] lg:items-start">
        {/* Left — Focused 65ch Reading Column */}
        <article className="space-y-6 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold text-primary tabular-nums">
              {isVideo ? (
                <PlayCircle
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden={true}
                />
              ) : (
                <BookOpen
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden={true}
                />
              )}
              <span>{formatMetaLabel(item, locale)}</span>
            </span>
            {data.doctor.isDemo && (
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground">
                <ShieldCheck
                  className="h-3.5 w-3.5 shrink-0 text-primary"
                  aria-hidden={true}
                />
                <span>{locale === 'bn' ? 'ডেমো' : 'DEMO'}</span>
              </span>
            )}
          </div>

          <h1 className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-[34px]">
            {item.title[locale]}
          </h1>

          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
            <span>
              {locale === 'bn'
                ? `পর্যালোচনায়: ${data.doctor.name.bn}`
                : `Reviewed by ${data.doctor.name.en}`}
            </span>
            <span aria-hidden={true}>·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
              <span>
                {isVideo
                  ? locale === 'bn'
                    ? 'সংক্ষিপ্ত লিখিত ও ভিজ্যুয়াল গাইড'
                    : 'Step-by-step video walkthrough'
                  : locale === 'bn'
                    ? `${formatDigits(estimateReadMinutes(item.body[locale]), 'bn')} মিনিট পড়া`
                    : `${estimateReadMinutes(item.body[locale])} min read`}
              </span>
            </span>
          </p>

          {item.mediaUrl && (
            <figure className="overflow-hidden rounded-2xl border border-border bg-muted">
              <div className="relative aspect-[16/9] overflow-hidden">
                <img
                  src={item.mediaUrl}
                  alt={item.title[locale]}
                  className="h-full w-full object-cover"
                />
                {isVideo && (
                  <div
                    aria-hidden={true}
                    className="pointer-events-none absolute inset-0 flex items-center justify-center bg-foreground/20"
                  >
                    <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-surface/95 text-primary shadow-md">
                      <Play className="ml-0.5 h-6 w-6 fill-current" />
                    </span>
                  </div>
                )}
              </div>
              {isVideo && (
                <figcaption className="flex items-center gap-2 border-t border-border bg-muted px-4 py-2.5 text-xs font-medium text-foreground">
                  <PlayCircle
                    className="h-4 w-4 shrink-0 text-primary"
                    aria-hidden={true}
                  />
                  <span>
                    {locale === 'bn'
                      ? 'ডেমো ভিডিও প্রিভিউ — নিচে সম্পূর্ণ লিখিত নির্দেশিকা পড়ুন।'
                      : 'Demo video preview — read the complete step-by-step guide below.'}
                  </span>
                </figcaption>
              )}
            </figure>
          )}

          <div className="max-w-[65ch] space-y-5 text-base leading-[1.75] text-foreground">
            {paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">
            <p className="font-semibold">
              {locale === 'bn'
                ? 'চিকিৎসা সতর্কীকরণ'
                : 'Medical Education Disclaimer'}
            </p>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              {locale === 'bn'
                ? 'এই তথ্য কেবল সাধারণ শিক্ষামূলক সচেতনতার জন্য। ব্যক্তিগত স্বাস্থ্য সমস্যা বা জরুরি লক্ষণের জন্য সরাসরি নিবন্ধিত চিকিৎসকের পরামর্শ নিন।'
                : 'This content is for general health education only and does not replace personal consultation with a registered physician. In an emergency, seek immediate hospital care.'}
            </p>
          </div>
        </article>

        {/* Right — Sticky Physician Reviewer, Share Link & More Guides */}
        <aside className="space-y-5 lg:sticky lg:top-24">
          <div className="space-y-4 rounded-2xl border border-border bg-muted p-5 sm:p-6">
            <div className="flex items-center gap-3.5">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border border-border bg-surface">
                <img
                  src={portraitSrc}
                  alt={data.doctor.name[locale]}
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="truncate text-sm font-bold text-foreground">
                  {data.doctor.name[locale]}
                </p>
                <p className="truncate text-xs font-medium text-primary">
                  {data.doctor.specialty[locale]}
                </p>
                <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {locale === 'bn'
                    ? `বিএমডিসি: ${data.doctor.bmdcNo}`
                    : `BMDC: ${data.doctor.bmdcNo}`}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <Link
                href="/book"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-4 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
              </Link>

              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {copyState === 'copied' ? (
                  <>
                    <Check
                      className="h-4 w-4 text-success"
                      aria-hidden={true}
                    />
                    <span>{locale === 'bn' ? 'লিংক কপি হয়েছে' : 'Link copied'}</span>
                  </>
                ) : (
                  <>
                    <Link2
                      className="h-4 w-4 text-primary"
                      aria-hidden={true}
                    />
                    <span>
                      {locale === 'bn' ? 'লিংক কপি করুন' : 'Copy guide link'}
                    </span>
                  </>
                )}
              </button>

              <p
                role="status"
                aria-live="polite"
                className={
                  copyState === 'failed'
                    ? 'text-center text-xs font-medium text-[var(--danger)]'
                    : 'sr-only'
                }
              >
                {copyState === 'copied'
                  ? locale === 'bn'
                    ? 'নির্দেশিকার লিংক কপি হয়েছে।'
                    : 'Guide link copied to clipboard.'
                  : copyState === 'failed'
                    ? locale === 'bn'
                      ? 'লিংক কপি করা যায়নি।'
                      : 'Unable to copy link in this browser.'
                    : ''}
              </p>
            </div>
          </div>

          {related.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
              <div className="border-b border-border px-5 py-3.5">
                <h2 className="text-sm font-bold text-foreground">
                  {locale === 'bn'
                    ? 'আরও স্বাস্থ্য নির্দেশিকা'
                    : 'More Health Guides'}
                </h2>
              </div>
              <div className="divide-y divide-border">
                {related.map((entry) => (
                  <Link
                    key={entry.id}
                    href={`/articles/${entry.slug}`}
                    className="group flex items-start gap-3 p-4 transition-colors hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                  >
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                      {entry.type === 'video' ? (
                        <PlayCircle className="h-4 w-4" aria-hidden={true} />
                      ) : (
                        <BookOpen className="h-4 w-4" aria-hidden={true} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block text-sm font-semibold leading-snug text-foreground group-hover:text-primary">
                        {entry.title[locale]}
                      </span>
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {formatMetaLabel(entry, locale)}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
