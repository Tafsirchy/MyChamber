'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarPlus,
  PlayCircle,
  ShieldCheck,
} from 'lucide-react';
import type { ContentItem } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { formatDigits } from './formatters';
import type { PublicSiteData } from './types';

type MediaFilter = 'all' | 'article' | 'video';

/**
 * Bilingual Health Awareness Articles & Educational Videos hub (/articles).
 */
export function ArticlesView({ data }: { data: PublicSiteData }) {
  const { locale } = useI18n();
  const [filter, setFilter] = useState<MediaFilter>('all');

  const allItems = useMemo(
    () =>
      data.contents.filter((c) => c.type === 'article' || c.type === 'video'),
    [data.contents],
  );

  const articleCount = useMemo(
    () => allItems.filter((c) => c.type === 'article').length,
    [allItems],
  );
  const videoCount = useMemo(
    () => allItems.filter((c) => c.type === 'video').length,
    [allItems],
  );

  const visibleItems = useMemo(() => {
    if (filter === 'all') return allItems;
    return allItems.filter((c) => c.type === filter);
  }, [allItems, filter]);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <section aria-labelledby="articles-page-title" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1
            id="articles-page-title"
            className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
          >
            {locale === 'bn'
              ? 'স্বাস্থ্য সচেতনতা প্রবন্ধ ও ভিডিও'
              : 'Health Awareness Articles & Videos'}
          </h1>
          {data.doctor.isDemo && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold text-primary">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'ডেমো' : 'DEMO'}</span>
            </span>
          )}
        </div>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          {locale === 'bn'
            ? 'উচ্চ রক্তচাপ, হৃদরোগের পরীক্ষা ও দৈনন্দিন স্বাস্থ্য সচেতনতা নিয়ে সহজ ভাষায় প্রমাণভিত্তিক নির্দেশিকা।'
            : 'Evidence-based patient guides on blood pressure monitoring, cardiac test preparation, and everyday heart health.'}
        </p>

        {/* Filter bar — Teal active / Surface outline inactive (never Coral) */}
        <div
          role="group"
          aria-label={locale === 'bn' ? 'বিষয় ফিল্টার' : 'Filter guides'}
          className="flex flex-wrap items-center gap-2 pt-2"
        >
          {(
            [
              {
                id: 'all' as const,
                label:
                  locale === 'bn'
                    ? `সব (${formatDigits(allItems.length, 'bn')})`
                    : `All (${allItems.length})`,
              },
              {
                id: 'article' as const,
                label:
                  locale === 'bn'
                    ? `প্রবন্ধ (${formatDigits(articleCount, 'bn')})`
                    : `Articles (${articleCount})`,
              },
              {
                id: 'video' as const,
                label:
                  locale === 'bn'
                    ? `ভিডিও (${formatDigits(videoCount, 'bn')})`
                    : `Videos (${videoCount})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`inline-flex min-h-[44px] items-center rounded-xl px-4 py-2 text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                filter === tab.id
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-surface text-foreground hover:bg-muted'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      <section aria-label={locale === 'bn' ? 'প্রবন্ধ ও ভিডিও তালিকা' : 'Articles and videos list'}>
        {visibleItems.length === 0 ? (
          <p className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted-foreground">
            {locale === 'bn'
              ? 'এই বিভাগে কোনো প্রবন্ধ বা ভিডিও পাওয়া যায়নি।'
              : 'No articles or videos available in this category yet.'}
          </p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visibleItems.map((item) => {
              const isVideo = item.type === 'video';
              const excerpt =
                item.body[locale].split('\n\n')[0] ?? item.body[locale];
              return (
                <Link
                  key={item.id}
                  href={`/articles/${item.slug}`}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-surface shadow-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <div>
                    {item.mediaUrl && (
                      <div className="aspect-[16/9] overflow-hidden border-b border-border bg-muted">
                        <img
                          src={item.mediaUrl}
                          alt={item.title[locale]}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="space-y-2.5 p-5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-semibold text-primary group-hover:bg-surface">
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
                        <span>
                          {isVideo
                            ? locale === 'bn'
                              ? 'শিক্ষামূলক ভিডিও'
                              : 'Educational Video'
                            : locale === 'bn'
                              ? 'স্বাস্থ্য প্রবন্ধ'
                              : 'Health Article'}
                        </span>
                      </span>

                      <h2 className="text-base font-bold text-foreground">
                        {item.title[locale]}
                      </h2>
                      <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                        {excerpt}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 pb-5">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                      <span>
                        {isVideo
                          ? locale === 'bn'
                            ? 'ভিডিও নির্দেশিকা দেখুন'
                            : 'View video guide'
                          : locale === 'bn'
                            ? 'সম্পূর্ণ প্রবন্ধ পড়ুন'
                            : 'Read full article'}
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden={true}
                      />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Medical Education Disclaimer */}
      <aside
        aria-label={locale === 'bn' ? 'চিকিৎসা সতর্কীকরণ' : 'Medical education disclaimer'}
        className="rounded-2xl border border-border bg-muted p-5 text-sm text-foreground"
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-primary"
            aria-hidden={true}
          />
          <div className="space-y-1">
            <p className="font-semibold">
              {locale === 'bn'
                ? 'স্বাস্থ্য শিক্ষা বিষয়ক সতর্কীকরণ'
                : 'Medical Education Disclaimer'}
            </p>
            <p className="leading-relaxed text-muted-foreground">
              {locale === 'bn'
                ? 'এই পাতার সকল প্রবন্ধ ও ভিডিও কেবল সাধারণ স্বাস্থ্য সচেতনতার উদ্দেশ্যে প্রকাশিত। এগুলো ব্যক্তিগত চিকিৎসকের পরামর্শ, রোগ নির্ণয় বা জরুরি চিকিৎসার বিকল্প নয়।'
                : 'All articles and educational video guides on this page are for general patient awareness only. They are not a substitute for personal medical evaluation, diagnosis, or emergency care.'}
            </p>
          </div>
        </div>
      </aside>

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
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span>{locale === 'bn' ? 'সময়সূচি দেখুন' : 'View Schedule'}</span>
        </Link>
      </div>
    </div>
  );
}

/**
 * Bilingual single health article or video guide detail page (/articles/[slug]).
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

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <div>
        <Link
          href="/articles"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden={true} />
          <span>
            {locale === 'bn'
              ? 'সব প্রবন্ধ ও ভিডিওতে ফিরুন'
              : 'Back to Articles & Videos'}
          </span>
        </Link>
      </div>

      <article className="space-y-6 rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold text-primary">
            {isVideo ? (
              <PlayCircle className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            ) : (
              <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            )}
            <span>
              {isVideo
                ? locale === 'bn'
                  ? 'শিক্ষামূলক ভিডিও নির্দেশিকা'
                  : 'Educational Video Guide'
                : locale === 'bn'
                  ? 'স্বাস্থ্য সচেতনতা প্রবন্ধ'
                  : 'Health Awareness Article'}
            </span>
          </span>
          {data.doctor.isDemo && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden={true} />
              <span>{locale === 'bn' ? 'ডেমো' : 'DEMO'}</span>
            </span>
          )}
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {item.title[locale]}
        </h1>

        <p className="text-xs font-medium text-muted-foreground">
          {locale === 'bn'
            ? `প্রকাশনা: ${data.doctor.name.bn} (${data.doctor.specialty.bn})`
            : `Reviewed by ${data.doctor.name.en} — ${data.doctor.specialty.en}`}
        </p>

        {item.mediaUrl && (
          <figure className="overflow-hidden rounded-xl border border-border bg-muted">
            <div className="aspect-[16/9] overflow-hidden">
              <img
                src={item.mediaUrl}
                alt={item.title[locale]}
                className="h-full w-full object-cover"
              />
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

        <div className="space-y-4 text-base leading-relaxed text-foreground">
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

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Link
            href="/book"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--action)] px-5 py-2.5 text-sm font-semibold text-[var(--action-foreground)] shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}</span>
          </Link>
          <Link
            href="/schedule"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span>{locale === 'bn' ? 'চেম্বার সময়সূচি' : 'Chamber Schedule'}</span>
          </Link>
        </div>
      </article>

      {related.length > 0 && (
        <section aria-labelledby="related-articles-heading" className="space-y-4">
          <h2
            id="related-articles-heading"
            className="text-lg font-bold text-foreground"
          >
            {locale === 'bn'
              ? 'আরও স্বাস্থ্য সচেতনতা নির্দেশিকা'
              : 'More Health Awareness Guides'}
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {related.map((entry) => (
              <Link
                key={entry.id}
                href={`/articles/${entry.slug}`}
                className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                  {entry.type === 'video' ? (
                    <PlayCircle className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  ) : (
                    <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  )}
                  <span>
                    {entry.type === 'video'
                      ? locale === 'bn'
                        ? 'ভিডিও'
                        : 'Video'
                      : locale === 'bn'
                        ? 'প্রবন্ধ'
                        : 'Article'}
                  </span>
                </span>
                <p className="text-sm font-bold text-foreground">
                  {entry.title[locale]}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
