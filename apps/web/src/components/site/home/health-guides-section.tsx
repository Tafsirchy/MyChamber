'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, PlayCircle } from 'lucide-react';
import type { ContentItem } from '@mychamber/shared';
import { useI18n } from '@/components/providers/app-providers';
import { formatDigits } from '../formatters';

type HomeArticleFilter = 'all' | 'article' | 'video';

export interface HealthGuidesSectionProps {
  items: ContentItem[];
}

export function HealthGuidesSection({ items }: HealthGuidesSectionProps) {
  const { locale } = useI18n();
  const [articleFilter, setArticleFilter] = useState<HomeArticleFilter>('all');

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

  const filteredArticles = useMemo(() => {
    if (articleFilter === 'all') return items;
    return items.filter((item) => item.type === articleFilter);
  }, [articleFilter, items]);

  if (items.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="articles-preview-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <h2
            id="articles-preview-heading"
            className="text-xl font-bold text-foreground sm:text-2xl"
          >
            {locale === 'bn'
              ? 'স্বাস্থ্য সচেতনতা প্রবন্ধ ও ভিডিও'
              : 'Health Awareness Articles & Videos'}
          </h2>
          <div
            role="group"
            aria-label={
              locale === 'bn'
                ? 'প্রবন্ধ ও ভিডিও ফিল্টার'
                : 'Filter health guides'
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
                  onClick={() => setArticleFilter(tab.id)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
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
        </div>

        <Link
          href="/articles"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span>
            {locale === 'bn'
              ? 'সব প্রবন্ধ ও ভিডিও'
              : 'All Articles & Videos'}
          </span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden={true} />
        </Link>
      </div>

      <div
        key={articleFilter}
        className="mc-stage-enter grid gap-4 md:grid-cols-2 lg:grid-cols-3"
      >
        {filteredArticles.slice(0, 6).map((item) => {
          const isVideo = item.type === 'video';
          const excerpt =
            item.body[locale].split('\n\n')[0] ?? item.body[locale];
          const coverImage =
            item.mediaUrl ||
            (isVideo
              ? '/images/demo-ecg-cardiology-prep.jpg'
              : '/images/demo-bp-monitor-guide.jpg');

          return (
            <Link
              key={item.id}
              href={`/articles/${item.slug}`}
              className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-surface shadow-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div>
                <div className="aspect-[16/9] overflow-hidden border-b border-border bg-muted">
                  <img
                    src={coverImage}
                    alt={item.title[locale]}
                    loading="lazy"
                    className="mc-media-zoom h-full w-full object-cover"
                  />
                </div>
                <div className="space-y-2 p-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold text-primary group-hover:bg-surface">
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
                          ? 'ভিডিও'
                          : 'Video'
                        : locale === 'bn'
                          ? 'প্রবন্ধ'
                          : 'Article'}
                    </span>
                  </span>

                  <h3 className="text-base font-bold text-foreground">
                    {item.title[locale]}
                  </h3>
                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    {excerpt}
                  </p>
                </div>
              </div>

              <div className="px-4 pb-4">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                  <span>
                    {isVideo
                      ? locale === 'bn'
                        ? 'নির্দেশিকা দেখুন'
                        : 'View guide'
                      : locale === 'bn'
                        ? 'পড়ুন'
                        : 'Read article'}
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

      <p className="text-xs text-muted-foreground">
        {locale === 'bn'
          ? 'সতর্কীকরণ: এই প্রবন্ধ ও ভিডিওসমূহ কেবল সাধারণ স্বাস্থ্য সচেতনতার জন্য, সরাসরি চিকিৎসকের পরামর্শ বা জরুরি চিকিৎসার বিকল্প নয়।'
          : 'Medical education disclaimer: Articles and video guides are for general awareness only and do not replace individual medical consultation or emergency care.'}
      </p>
    </section>
  );
}
