'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Loader2,
  Palette,
  PlayCircle,
  Plus,
  Save,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import type { ContentItem, Doctor, ThemePreset } from '@mychamber/shared';
import {
  THEME_PRESETS,
  THEME_PRESETS_LIST,
} from '@mychamber/shared/i18n/dictionary';
import {
  useI18n,
  useThemePreset,
} from '@/components/providers/app-providers';
import { formatDigits } from '@/components/site/formatters';
import type { Actor } from '@/server/adapters/types';
import { DoctorAccessNotice } from './doctor-access-notice';

export interface ContentWorkspaceData {
  doctor: Doctor;
  contents: ContentItem[];
}

export interface ContentThemeStudioProps {
  actor: Actor;
  initialData: ContentWorkspaceData;
}

type EditableContentType = 'service' | 'faq' | 'article' | 'video';
type ContentFilter = 'all' | 'service' | 'faq' | 'article' | 'video';

interface ProfileDraft {
  nameEn: string;
  nameBn: string;
  degreesEn: string;
  degreesBn: string;
  specialtyEn: string;
  specialtyBn: string;
  designationEn: string;
  designationBn: string;
  bioEn: string;
  bioBn: string;
  phone: string;
  whatsapp: string;
  email: string;
  experienceYears: string;
}

interface ContentItemDraft {
  id: string | null;
  type: EditableContentType;
  slug: string;
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  mediaUrl: string;
  sortOrder: string;
  published: boolean;
}

function slugifyTitle(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildProfileDraft(doctor: Doctor): ProfileDraft {
  return {
    nameEn: doctor.name.en,
    nameBn: doctor.name.bn,
    degreesEn: doctor.degrees.en,
    degreesBn: doctor.degrees.bn,
    specialtyEn: doctor.specialty.en,
    specialtyBn: doctor.specialty.bn,
    designationEn: doctor.designation?.en ?? '',
    designationBn: doctor.designation?.bn ?? '',
    bioEn: doctor.bio.en,
    bioBn: doctor.bio.bn,
    phone: doctor.phone,
    whatsapp: doctor.whatsapp ?? '',
    email: doctor.email ?? '',
    experienceYears:
      doctor.experienceYears !== undefined
        ? String(doctor.experienceYears)
        : '',
  };
}

function buildNewContentDraft(
  type: EditableContentType,
  nextOrder: number,
): ContentItemDraft {
  return {
    id: null,
    type,
    slug: '',
    titleEn: '',
    titleBn: '',
    bodyEn: '',
    bodyBn: '',
    mediaUrl: '',
    sortOrder: String(nextOrder),
    published: true,
  };
}

function buildEditContentDraft(item: ContentItem): ContentItemDraft {
  const editableType: EditableContentType =
    item.type === 'faq' || item.type === 'article' || item.type === 'video'
      ? item.type
      : 'service';
  return {
    id: item.id,
    type: editableType,
    slug: item.slug,
    titleEn: item.title.en,
    titleBn: item.title.bn,
    bodyEn: item.body.en,
    bodyBn: item.body.bn,
    mediaUrl: item.mediaUrl ?? '',
    sortOrder: String(item.sortOrder),
    published: item.published,
  };
}

/**
 * Doctor-only Content & Theme Studio (/panel/content).
 * Uses Ink Teal & White surfaces with zero interactive Coral buttons, strictly three
 * theme presets (teal / blue / plum), factual-only doctor profile fields, and bilingual
 * Service/FAQ management with strict input preservation on error.
 */
export function ContentThemeStudio({
  actor,
  initialData,
}: ContentThemeStudioProps) {
  const { locale } = useI18n();
  const { setThemePreset } = useThemePreset();
  const isDoctor = actor.role === 'doctor' || actor.role === 'super_admin';

  const [doctor, setDoctor] = useState<Doctor>(initialData.doctor);
  const [contents, setContents] = useState<ContentItem[]>(initialData.contents);
  const [activePreset, setActivePreset] = useState<ThemePreset>(
    initialData.doctor.theme.preset,
  );

  // Theme preset save state
  const [savingPreset, setSavingPreset] = useState<ThemePreset | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [presetSavedMessage, setPresetSavedMessage] = useState<string | null>(
    null,
  );

  // Doctor profile editor state
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>(() =>
    buildProfileDraft(initialData.doctor),
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSavedMessage, setProfileSavedMessage] = useState<string | null>(
    null,
  );

  // Services & FAQs state
  const [contentFilter, setContentFilter] = useState<ContentFilter>('all');
  const [slugTouched, setSlugTouched] = useState(false);
  const [itemDraft, setItemDraft] = useState<ContentItemDraft>(() =>
    buildNewContentDraft('service', initialData.contents.length + 1),
  );
  const [savingItem, setSavingItem] = useState(false);
  const [itemError, setItemError] = useState<string | null>(null);
  const [itemSavedMessage, setItemSavedMessage] = useState<string | null>(null);

  const manageableContents = useMemo(
    () =>
      contents
        .filter(
          (item) =>
            item.type === 'service' ||
            item.type === 'faq' ||
            item.type === 'article' ||
            item.type === 'video',
        )
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [contents],
  );

  const filteredContents = useMemo(() => {
    if (contentFilter === 'all') return manageableContents;
    return manageableContents.filter((item) => item.type === contentFilter);
  }, [contentFilter, manageableContents]);

  const serviceCount = useMemo(
    () => manageableContents.filter((item) => item.type === 'service').length,
    [manageableContents],
  );
  const faqCount = useMemo(
    () => manageableContents.filter((item) => item.type === 'faq').length,
    [manageableContents],
  );
  const articleCount = useMemo(
    () => manageableContents.filter((item) => item.type === 'article').length,
    [manageableContents],
  );
  const videoCount = useMemo(
    () => manageableContents.filter((item) => item.type === 'video').length,
    [manageableContents],
  );

  if (!isDoctor) {
    return <DoctorAccessNotice />;
  }

  const previewTokens = THEME_PRESETS[activePreset];

  async function handleSelectPreset(preset: ThemePreset) {
    setSavingPreset(preset);
    setPresetError(null);
    setPresetSavedMessage(null);

    try {
      const response = await fetch('/api/v1/panel/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset }),
      });

      const data = (await response.json()) as {
        theme?: Doctor['theme'];
        error?: { message?: string };
      };

      if (!response.ok) {
        setPresetError(
          data.error?.message ??
            (locale === 'bn'
              ? 'থিম প্রিসেট সংরক্ষণ করা যায়নি।'
              : 'Unable to save theme preset.'),
        );
        return;
      }

      const persistedPreset = data.theme?.preset ?? preset;
      setActivePreset(persistedPreset);
      setThemePreset(persistedPreset);
      setDoctor((prev) => ({
        ...prev,
        theme: data.theme ?? { ...prev.theme, preset: persistedPreset },
      }));
      setPresetSavedMessage(
        locale === 'bn'
          ? `থিম "${THEME_PRESETS[persistedPreset].label.bn}" সংরক্ষিত ও সক্রিয় হয়েছে।`
          : `Theme "${THEME_PRESETS[persistedPreset].label.en}" saved and applied live.`,
      );
    } catch {
      setPresetError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটির কারণে থিম আপডেট করা যায়নি।'
          : 'Network error while updating theme preset.',
      );
    } finally {
      setSavingPreset(null);
    }
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setProfileError(null);
    setProfileSavedMessage(null);

    const parsedExp =
      profileDraft.experienceYears.trim() === ''
        ? undefined
        : Number.parseInt(profileDraft.experienceYears, 10);

    if (
      parsedExp !== undefined &&
      (!Number.isFinite(parsedExp) || parsedExp < 0)
    ) {
      setProfileError(
        locale === 'bn'
          ? 'অভিজ্ঞতার বছর অবশ্যই ০ বা তার বেশি পূর্ণসংখ্যা হতে হবে।'
          : 'Experience years must be a whole number of 0 or greater.',
      );
      setSavingProfile(false);
      return;
    }

    const payload: Record<string, unknown> = {
      kind: 'profile',
      name: {
        en: profileDraft.nameEn.trim(),
        bn: profileDraft.nameBn.trim(),
      },
      degrees: {
        en: profileDraft.degreesEn.trim(),
        bn: profileDraft.degreesBn.trim(),
      },
      specialty: {
        en: profileDraft.specialtyEn.trim(),
        bn: profileDraft.specialtyBn.trim(),
      },
      designation: {
        en: profileDraft.designationEn.trim(),
        bn: profileDraft.designationBn.trim(),
      },
      bio: {
        en: profileDraft.bioEn.trim(),
        bn: profileDraft.bioBn.trim(),
      },
      phone: profileDraft.phone.trim(),
      whatsapp: profileDraft.whatsapp.trim(),
      ...(profileDraft.email.trim() ? { email: profileDraft.email.trim() } : {}),
      ...(parsedExp !== undefined ? { experienceYears: parsedExp } : {}),
    };

    try {
      const response = await fetch('/api/v1/panel/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        doctor?: Doctor;
        error?: { message?: string };
      };

      if (!response.ok) {
        setProfileError(
          data.error?.message ??
            (locale === 'bn'
              ? 'ডাক্তারের প্রোফাইল সংরক্ষণ করা যায়নি।'
              : 'Unable to save doctor profile.'),
        );
        return;
      }

      if (data.doctor) {
        setDoctor(data.doctor);
        setProfileDraft(buildProfileDraft(data.doctor));
      }
      setProfileSavedMessage(
        locale === 'bn'
          ? 'ডাক্তারের প্রোফাইল সফলভাবে সংরক্ষিত হয়েছে।'
          : 'Doctor profile saved successfully.',
      );
    } catch {
      setProfileError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটির কারণে প্রোফাইল সংরক্ষণ করা যায়নি।'
          : 'Network error while saving doctor profile.',
      );
    } finally {
      setSavingProfile(false);
    }
  }

  function handleSelectItemToEdit(item: ContentItem) {
    setItemDraft(buildEditContentDraft(item));
    setSlugTouched(true);
    setItemError(null);
    setItemSavedMessage(null);
  }

  function handleStartNewItem(type: EditableContentType) {
    const nextOrder =
      manageableContents.reduce(
        (maxOrder, item) => Math.max(maxOrder, item.sortOrder),
        0,
      ) + 1;
    setItemDraft(buildNewContentDraft(type, nextOrder));
    setSlugTouched(false);
    setItemError(null);
    setItemSavedMessage(null);
  }

  async function handleSaveContentItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingItem(true);
    setItemError(null);
    setItemSavedMessage(null);

    const parsedOrder = Number.parseInt(itemDraft.sortOrder, 10);
    const sortOrder = Number.isFinite(parsedOrder) ? parsedOrder : 0;

    const payload = {
      ...(itemDraft.id ? { id: itemDraft.id } : {}),
      type: itemDraft.type,
      slug: itemDraft.slug.trim(),
      title: {
        en: itemDraft.titleEn.trim(),
        bn: itemDraft.titleBn.trim(),
      },
      body: {
        en: itemDraft.bodyEn.trim(),
        bn: itemDraft.bodyBn.trim(),
      },
      ...(itemDraft.mediaUrl.trim()
        ? { mediaUrl: itemDraft.mediaUrl.trim() }
        : {}),
      sortOrder,
      published: itemDraft.published,
    };

    try {
      const response = await fetch('/api/v1/panel/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as Partial<ContentItem> & {
        error?: { message?: string };
      };

      if (!response.ok) {
        setItemError(
          data.error?.message ??
            (locale === 'bn'
              ? 'কনটেন্ট আইটেম সংরক্ষণ করা যায়নি।'
              : 'Unable to save content item.'),
        );
        return;
      }

      if (data.id) {
        const savedItem = data as ContentItem;
        setContents((prev) => {
          const exists = prev.some((c) => c.id === savedItem.id);
          const next = exists
            ? prev.map((c) => (c.id === savedItem.id ? savedItem : c))
            : [...prev, savedItem];
          return next.sort((a, b) => a.sortOrder - b.sortOrder);
        });
        setItemDraft(buildEditContentDraft(savedItem));
        setSlugTouched(true);
      }

      setItemSavedMessage(
        locale === 'bn'
          ? 'কনটেন্ট আইটেম সফলভাবে সংরক্ষিত হয়েছে।'
          : 'Content item saved successfully.',
      );
    } catch {
      setItemError(
        locale === 'bn'
          ? 'নেটওয়ার্ক ত্রুটির কারণে কনটেন্ট সংরক্ষণ করা যায়নি।'
          : 'Network error while saving content item.',
      );
    } finally {
      setSavingItem(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Studio Heading */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {locale === 'bn'
                ? 'কনটেন্ট ও থিম স্টুডিও'
                : 'Content & Theme Studio'}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
              {locale === 'bn'
                ? 'পাবলিক সাইটের রঙের প্রিসেট, যাচাইযোগ্য চিকিৎসক পরিচিতি এবং দ্বিভাষিক সেবা ও প্রশ্নোত্তর পরিচালনা করুন।'
                : 'Manage your public website color preset, factual doctor credentials, and bilingual clinical services & FAQs.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-muted px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'পাবলিক সাইট দেখুন' : 'Preview Public Site'}
              </span>
            </Link>
            <Link
              href="/panel/settings"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Settings className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'চেম্বার সেটিংস' : 'Chamber Settings'}
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Section 1: Three Curated Theme Presets + Live Patient Site Preview */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              <Palette className="h-5 w-5" aria-hidden={true} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'পাবলিক সাইটের থিম প্রিসেট'
                  : 'Patient Site Theme Presets'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {locale === 'bn'
                  ? 'ক্লিনিক্যাল কনট্রাস্ট বজায় রাখতে তিনটি নির্বাচিত প্রিসেট। "সিরিয়াল নিন" বাটন সর্বদা ওয়ার্ম কোরাল (#C2492F) থাকবে।'
                  : 'Three calibrated clinical presets (no free color picker). The patient "Get my serial" CTA stays Warm Coral (#C2492F) across all presets.'}
              </p>
            </div>
          </div>
        </div>

        {presetError ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/5 px-3.5 py-3 text-sm text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
            <span>{presetError}</span>
          </div>
        ) : null}

        {presetSavedMessage ? (
          <div
            role="status"
            className="mt-4 flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-3 text-sm text-foreground"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-success"
              aria-hidden={true}
            />
            <span>{presetSavedMessage}</span>
          </div>
        ) : null}

        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          {/* Preset Picker Buttons */}
          <div className="grid gap-3 sm:grid-cols-3 lg:col-span-7">
            {THEME_PRESETS_LIST.map((presetId) => {
              const tokens = THEME_PRESETS[presetId];
              const isSelected = activePreset === presetId;
              const isBusy = savingPreset === presetId;

              return (
                <button
                  key={presetId}
                  type="button"
                  data-testid={`theme-preset-${presetId}`}
                  aria-pressed={isSelected}
                  disabled={savingPreset !== null}
                  onClick={() => void handleSelectPreset(presetId)}
                  className={`flex min-h-[124px] flex-col justify-between rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-70 ${
                    isSelected
                      ? 'border-primary bg-muted shadow-xs ring-1 ring-primary'
                      : 'border-border bg-surface hover:bg-muted/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-6 w-6 rounded-full border border-black/10"
                        style={{ backgroundColor: tokens.primary }}
                        aria-hidden={true}
                      />
                      <span
                        className="h-6 w-6 rounded-full border border-black/10"
                        style={{ backgroundColor: tokens.muted }}
                        aria-hidden={true}
                      />
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        isSelected
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-foreground'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden={true}
                        />
                      ) : isSelected ? (
                        <CheckCircle2
                          className="h-3.5 w-3.5"
                          aria-hidden={true}
                        />
                      ) : (
                        <Palette className="h-3.5 w-3.5" aria-hidden={true} />
                      )}
                      <span>
                        {isSelected
                          ? locale === 'bn'
                            ? 'সক্রিয়'
                            : 'Active'
                          : locale === 'bn'
                            ? 'নির্বাচন'
                            : 'Select'}
                      </span>
                    </span>
                  </div>

                  <div className="mt-3">
                    <p className="text-sm font-bold text-foreground">
                      {tokens.label[locale]}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                      {tokens.primary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Miniature Patient Site Live Theme Preview Card (non-interactive Coral swatch) */}
          <div
            data-testid="theme-live-preview"
            className="overflow-hidden rounded-xl border shadow-xs lg:col-span-5"
            style={{
              backgroundColor: previewTokens.background,
              borderColor: previewTokens.border,
            }}
          >
            <div
              className="flex items-center justify-between gap-2 px-4 py-3 text-white"
              style={{ backgroundColor: previewTokens.primary }}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">
                  {doctor.name[locale]}
                </p>
                <p className="truncate text-xs opacity-90">
                  {doctor.specialty[locale]}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold">
                <ShieldCheck className="h-3 w-3" aria-hidden={true} />
                <span>DEMO</span>
              </span>
            </div>

            <div className="space-y-3 p-4">
              <div
                className="rounded-lg border p-3"
                style={{
                  backgroundColor: previewTokens.surface,
                  borderColor: previewTokens.border,
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground">
                      {locale === 'bn'
                        ? 'পাবলিক সাইট লাইভ প্রিভিউ'
                        : 'Patient Site Live Preview'}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {previewTokens.label[locale]} · {previewTokens.primary}
                    </p>
                  </div>

                  {/* Static visual preview pill illustrating invariant Warm Coral #C2492F on the public site */}
                  <span
                    aria-hidden={false}
                    className="inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-semibold shadow-xs"
                    style={{
                      backgroundColor: previewTokens.action,
                      color: previewTokens.actionForeground,
                    }}
                  >
                    {locale === 'bn' ? 'সিরিয়াল নিন' : 'Get my serial'}
                  </span>
                </div>
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs text-foreground"
                style={{ backgroundColor: previewTokens.muted }}
              >
                <span className="font-medium">
                  {locale === 'bn'
                    ? 'অপরিবর্তনীয় অ্যাকশন রঙ:'
                    : 'Invariant Patient CTA Token:'}
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {previewTokens.action}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Factual Doctor Profile Editor (Blueprint §2 Medical Ethics) */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              <UserRound className="h-5 w-5" aria-hidden={true} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'চিকিৎসকের যাচাইযোগ্য প্রোফাইল'
                  : 'Verified Doctor Profile'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {locale === 'bn'
                  ? 'বিএমঅ্যান্ডডিসি নীতিমালা অনুযায়ী শুধুমাত্র যাচাইযোগ্য তথ্য (নাম, ডিগ্রি, বিশেষত্ব, পদবি ও সংক্ষিপ্ত পরিচিতি) প্রদর্শিত হয়।'
                  : 'BM&DC ethics compliant: factual credentials and verifiable chamber contact details only — no unproven medical claims.'}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold text-foreground tabular-nums">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden={true} />
            <span>
              {locale === 'bn' ? 'বিএমঅ্যান্ডডিসি:' : 'BM&DC:'} {doctor.bmdcNo}
            </span>
          </span>
        </div>

        <form
          data-testid="doctor-profile-form"
          onSubmit={(e) => void handleSaveProfile(e)}
          className="mt-5 space-y-4"
        >
          {profileError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/5 px-3.5 py-3 text-sm text-danger"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden={true}
              />
              <span>{profileError}</span>
            </div>
          ) : null}

          {profileSavedMessage ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-3 text-sm text-foreground"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-success"
                aria-hidden={true}
              />
              <span>{profileSavedMessage}</span>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-name-en"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'পূর্ণ নাম (ইংরেজি)' : 'Full Name (English)'}
              </label>
              <input
                id="profile-name-en"
                type="text"
                required
                value={profileDraft.nameEn}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    nameEn: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-name-bn"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'পূর্ণ নাম (বাংলা)' : 'Full Name (Bangla)'}
              </label>
              <input
                id="profile-name-bn"
                type="text"
                required
                value={profileDraft.nameBn}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    nameBn: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-degrees-en"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn'
                  ? 'ডিগ্রি ও যোগ্যতা (ইংরেজি)'
                  : 'Degrees & Qualifications (English)'}
              </label>
              <input
                id="profile-degrees-en"
                type="text"
                required
                value={profileDraft.degreesEn}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    degreesEn: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-degrees-bn"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn'
                  ? 'ডিগ্রি ও যোগ্যতা (বাংলা)'
                  : 'Degrees & Qualifications (Bangla)'}
              </label>
              <input
                id="profile-degrees-bn"
                type="text"
                required
                value={profileDraft.degreesBn}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    degreesBn: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-specialty-en"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'বিশেষত্ব (ইংরেজি)' : 'Specialty (English)'}
              </label>
              <input
                id="profile-specialty-en"
                type="text"
                required
                value={profileDraft.specialtyEn}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    specialtyEn: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-specialty-bn"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'বিশেষত্ব (বাংলা)' : 'Specialty (Bangla)'}
              </label>
              <input
                id="profile-specialty-bn"
                type="text"
                required
                value={profileDraft.specialtyBn}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    specialtyBn: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-designation-en"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'পদবি (ইংরেজি)' : 'Designation (English)'}
              </label>
              <input
                id="profile-designation-en"
                type="text"
                value={profileDraft.designationEn}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    designationEn: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-designation-bn"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'পদবি (বাংলা)' : 'Designation (Bangla)'}
              </label>
              <input
                id="profile-designation-bn"
                type="text"
                value={profileDraft.designationBn}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    designationBn: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-bio-en"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn'
                  ? 'সংক্ষিপ্ত পরিচিতি (ইংরেজি)'
                  : 'Clinical Bio (English)'}
              </label>
              <textarea
                id="profile-bio-en"
                rows={3}
                required
                value={profileDraft.bioEn}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    bioEn: e.target.value,
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-bio-bn"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn'
                  ? 'সংক্ষিপ্ত পরিচিতি (বাংলা)'
                  : 'Clinical Bio (Bangla)'}
              </label>
              <textarea
                id="profile-bio-bn"
                rows={3}
                required
                value={profileDraft.bioBn}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    bioBn: e.target.value,
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="profile-phone"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'চেম্বার ফোন' : 'Chamber Phone'}
              </label>
              <input
                id="profile-phone"
                type="tel"
                required
                value={profileDraft.phone}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    phone: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-whatsapp"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'হোয়াটসঅ্যাপ নম্বর' : 'WhatsApp Number'}
              </label>
              <input
                id="profile-whatsapp"
                type="tel"
                value={profileDraft.whatsapp}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    whatsapp: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'যোগাযোগের ইমেইল' : 'Contact Email'}
              </label>
              <input
                id="profile-email"
                type="email"
                value={profileDraft.email}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    email: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-experience"
                className="block text-xs font-semibold text-foreground"
              >
                {locale === 'bn' ? 'অভিজ্ঞতা (বছর)' : 'Experience (Years)'}
              </label>
              <input
                id="profile-experience"
                type="number"
                min={0}
                step={1}
                value={profileDraft.experienceYears}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    experienceYears: e.target.value,
                  }))
                }
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />
              ) : (
                <Save className="h-4 w-4 shrink-0" aria-hidden={true} />
              )}
              <span>
                {savingProfile
                  ? locale === 'bn'
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : locale === 'bn'
                    ? 'প্রোফাইল সংরক্ষণ করুন'
                    : 'Save Profile'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* Section 3: Bilingual Services & FAQs Editor */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
              <FileText className="h-5 w-5" aria-hidden={true} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {locale === 'bn'
                  ? 'দ্বিভাষিক সেবা, প্রবন্ধ, ভিডিও ও প্রশ্নোত্তর'
                  : 'Bilingual Services, Articles, Videos & FAQs'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {locale === 'bn'
                  ? 'রোগীদের জন্য প্রকাশিত সেবা, স্বাস্থ্য সচেতনতা প্রবন্ধ, শিক্ষামূলক ভিডিও এবং সাধারণ প্রশ্নোত্তর ইংরেজি ও বাংলায় সম্পাদনা করুন।'
                  : 'Create or edit published clinical services, health awareness articles, educational videos, and patient FAQs in English and Bangla.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleStartNewItem('service')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-muted px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>
                {locale === 'bn' ? 'নতুন সেবা' : 'New Service'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleStartNewItem('article')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-muted px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'নতুন প্রবন্ধ' : 'New Article'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleStartNewItem('video')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-muted px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'নতুন ভিডিও' : 'New Video'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleStartNewItem('faq')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-muted px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>{locale === 'bn' ? 'নতুন প্রশ্নোত্তর' : 'New FAQ'}</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-12">
          {/* Left: Existing Items List */}
          <div className="space-y-3 lg:col-span-5">
            <div
              role="group"
              aria-label={
                locale === 'bn' ? 'কনটেন্ট ফিল্টার' : 'Filter content items'
              }
              className="flex flex-wrap items-center gap-2"
            >
              {(
                [
                  {
                    id: 'all' as const,
                    label:
                      locale === 'bn'
                        ? `সব (${formatDigits(manageableContents.length, locale)})`
                        : `All (${manageableContents.length})`,
                  },
                  {
                    id: 'service' as const,
                    label:
                      locale === 'bn'
                        ? `সেবা (${formatDigits(serviceCount, locale)})`
                        : `Services (${serviceCount})`,
                  },
                  {
                    id: 'article' as const,
                    label:
                      locale === 'bn'
                        ? `প্রবন্ধ (${formatDigits(articleCount, locale)})`
                        : `Articles (${articleCount})`,
                  },
                  {
                    id: 'video' as const,
                    label:
                      locale === 'bn'
                        ? `ভিডিও (${formatDigits(videoCount, locale)})`
                        : `Videos (${videoCount})`,
                  },
                  {
                    id: 'faq' as const,
                    label:
                      locale === 'bn'
                        ? `প্রশ্নোত্তর (${formatDigits(faqCount, locale)})`
                        : `FAQs (${faqCount})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={contentFilter === tab.id}
                  onClick={() => setContentFilter(tab.id)}
                  className={`inline-flex min-h-[44px] items-center rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    contentFilter === tab.id
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-surface text-foreground hover:bg-muted'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5" data-testid="content-items-list">
              {filteredContents.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                  {locale === 'bn'
                    ? 'কোনো কনটেন্ট আইটেম পাওয়া যায়নি।'
                    : 'No matching content items yet.'}
                </p>
              ) : (
                filteredContents.map((item) => {
                  const isEditing = itemDraft.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        isEditing
                          ? 'border-primary bg-muted/70'
                          : 'border-border bg-surface'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">
                              {item.type === 'faq' ? (
                                <HelpCircle
                                  className="h-3 w-3 text-primary"
                                  aria-hidden={true}
                                />
                              ) : item.type === 'article' ? (
                                <BookOpen
                                  className="h-3 w-3 text-primary"
                                  aria-hidden={true}
                                />
                              ) : item.type === 'video' ? (
                                <PlayCircle
                                  className="h-3 w-3 text-primary"
                                  aria-hidden={true}
                                />
                              ) : (
                                <Stethoscope
                                  className="h-3 w-3 text-primary"
                                  aria-hidden={true}
                                />
                              )}
                              <span>
                                {item.type === 'faq'
                                  ? locale === 'bn'
                                    ? 'প্রশ্নোত্তর'
                                    : 'FAQ'
                                  : item.type === 'article'
                                    ? locale === 'bn'
                                      ? 'প্রবন্ধ'
                                      : 'Article'
                                    : item.type === 'video'
                                      ? locale === 'bn'
                                        ? 'ভিডিও'
                                        : 'Video'
                                      : locale === 'bn'
                                        ? 'সেবা'
                                        : 'Service'}
                              </span>
                            </span>

                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                item.published
                                  ? 'bg-success/15 text-foreground'
                                  : 'bg-[#F2B441] text-[#0B3B40]'
                              }`}
                            >
                              {item.published ? (
                                <Eye
                                  className="h-3 w-3 text-success"
                                  aria-hidden={true}
                                />
                              ) : (
                                <EyeOff
                                  className="h-3 w-3 text-[#0B3B40]"
                                  aria-hidden={true}
                                />
                              )}
                              <span>
                                {item.published
                                  ? locale === 'bn'
                                    ? 'প্রকাশিত'
                                    : 'Published'
                                  : locale === 'bn'
                                    ? 'খসড়া'
                                    : 'Draft'}
                              </span>
                            </span>

                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              #{formatDigits(item.sortOrder, locale)}
                            </span>
                          </div>

                          <p className="mt-1.5 text-sm font-semibold text-foreground">
                            {item.title[locale]}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                            /{item.slug}
                          </p>
                        </div>

                        <button
                          type="button"
                          data-testid={`edit-content-${item.id}`}
                          onClick={() => handleSelectItemToEdit(item)}
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden={true} />
                          <span>{locale === 'bn' ? 'সম্পাদনা' : 'Edit'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Bilingual Item Form */}
          <div className="lg:col-span-7">
            <form
              data-testid="content-item-form"
              onSubmit={(e) => void handleSaveContentItem(e)}
              className="space-y-4 rounded-xl border border-border bg-muted/35 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-foreground">
                  {itemDraft.id
                    ? locale === 'bn'
                      ? 'কনটেন্ট আইটেম সম্পাদনা'
                      : 'Edit Content Item'
                    : locale === 'bn'
                      ? 'নতুন কনটেন্ট আইটেম যোগ করুন'
                      : 'Add New Content Item'}
                </h3>
                {itemDraft.id ? (
                  <span className="rounded-full bg-surface px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                    {itemDraft.id}
                  </span>
                ) : null}
              </div>

              {itemError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/5 px-3.5 py-3 text-sm text-danger"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden={true}
                  />
                  <span>{itemError}</span>
                </div>
              ) : null}

              {itemSavedMessage ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-3 text-sm text-foreground"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-success"
                    aria-hidden={true}
                  />
                  <span>{itemSavedMessage}</span>
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="content-item-type"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'ধরন' : 'Content Type'}
                  </label>
                  <select
                    id="content-item-type"
                    value={itemDraft.type}
                    onChange={(e) =>
                      setItemDraft((prev) => ({
                        ...prev,
                        type: e.target.value as EditableContentType,
                      }))
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <option value="service">
                      {locale === 'bn' ? 'সেবা (Service)' : 'Service'}
                    </option>
                    <option value="article">
                      {locale === 'bn' ? 'স্বাস্থ্য প্রবন্ধ (Article)' : 'Article'}
                    </option>
                    <option value="video">
                      {locale === 'bn' ? 'শিক্ষামূলক ভিডিও (Video)' : 'Video'}
                    </option>
                    <option value="faq">
                      {locale === 'bn' ? 'প্রশ্নোত্তর (FAQ)' : 'FAQ'}
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="content-item-slug"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'URL স্লাগ' : 'URL Slug'}
                  </label>
                  <input
                    id="content-item-slug"
                    type="text"
                    required
                    value={itemDraft.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setItemDraft((prev) => ({
                        ...prev,
                        slug: e.target.value,
                      }));
                    }}
                    placeholder="hypertension-care"
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="content-item-order"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'প্রদর্শন ক্রম' : 'Sort Order'}
                  </label>
                  <input
                    id="content-item-order"
                    type="number"
                    step={1}
                    value={itemDraft.sortOrder}
                    onChange={(e) =>
                      setItemDraft((prev) => ({
                        ...prev,
                        sortOrder: e.target.value,
                      }))
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="content-title-en"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'শিরোনাম (ইংরেজি)' : 'Title (English)'}
                  </label>
                  <input
                    id="content-title-en"
                    type="text"
                    required
                    value={itemDraft.titleEn}
                    onChange={(e) => {
                      const nextEn = e.target.value;
                      setItemDraft((prev) => ({
                        ...prev,
                        titleEn: nextEn,
                        slug:
                          !slugTouched && !prev.id
                            ? slugifyTitle(nextEn)
                            : prev.slug,
                      }));
                    }}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="content-title-bn"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'শিরোনাম (বাংলা)' : 'Title (Bangla)'}
                  </label>
                  <input
                    id="content-title-bn"
                    type="text"
                    required
                    value={itemDraft.titleBn}
                    onChange={(e) =>
                      setItemDraft((prev) => ({
                        ...prev,
                        titleBn: e.target.value,
                      }))
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="content-body-en"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'বিবরণ (ইংরেজি)' : 'Details (English)'}
                  </label>
                  <textarea
                    id="content-body-en"
                    rows={4}
                    required
                    value={itemDraft.bodyEn}
                    onChange={(e) =>
                      setItemDraft((prev) => ({
                        ...prev,
                        bodyEn: e.target.value,
                      }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="content-body-bn"
                    className="block text-xs font-semibold text-foreground"
                  >
                    {locale === 'bn' ? 'বিবরণ (বাংলা)' : 'Details (Bangla)'}
                  </label>
                  <textarea
                    id="content-body-bn"
                    rows={4}
                    required
                    value={itemDraft.bodyBn}
                    onChange={(e) =>
                      setItemDraft((prev) => ({
                        ...prev,
                        bodyBn: e.target.value,
                      }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={itemDraft.published}
                    onChange={(e) =>
                      setItemDraft((prev) => ({
                        ...prev,
                        published: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-primary"
                  />
                  <span>
                    {locale === 'bn'
                      ? 'পাবলিক সাইটে প্রকাশ করুন'
                      : 'Published on Public Site'}
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStartNewItem(itemDraft.type)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <Plus className="h-4 w-4 shrink-0" aria-hidden={true} />
                    <span>{locale === 'bn' ? 'নতুন ফর্ম' : 'Reset Form'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={savingItem}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-foreground px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                  >
                    {savingItem ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden={true}
                      />
                    ) : (
                      <Save className="h-4 w-4 shrink-0" aria-hidden={true} />
                    )}
                    <span>
                      {savingItem
                        ? locale === 'bn'
                          ? 'সংরক্ষণ হচ্ছে...'
                          : 'Saving...'
                        : locale === 'bn'
                          ? 'কনটেন্ট সংরক্ষণ করুন'
                          : 'Save Content Item'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
