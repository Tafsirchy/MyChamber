'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  DEFAULT_LOCALE,
  DEFAULT_THEME_PRESET,
  LOCALE_COOKIE_NAME,
  THEME_COOKIE_NAME,
  THEME_PRESETS,
  getDictionary,
  type Dictionary,
  type Locale,
  type ThemePreset,
  type ThemeTokens,
} from '@mychamber/shared/i18n/dictionary';

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: Dictionary;
}

const I18nContext = createContext<I18nContextValue | null>(null);

interface ThemePresetContextValue {
  themePreset: ThemePreset;
  setThemePreset: (preset: ThemePreset) => void;
  syncThemePreset: (preset: ThemePreset) => void;
  tokens: ThemeTokens;
}

const ThemePresetContext = createContext<ThemePresetContextValue | null>(null);

function writeCookie(name: string, value: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`;
}

export function I18nProvider({
  initialLocale = DEFAULT_LOCALE,
  children,
}: {
  initialLocale?: Locale;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    setLocaleState(initialLocale);
  }, [initialLocale]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    writeCookie(LOCALE_COOKIE_NAME, next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'en' ? 'bn' : 'en');
  }, [locale, setLocale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      t: getDictionary(locale),
    }),
    [locale, setLocale, toggleLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return context;
}

export function useOptionalI18n(): I18nContextValue | null {
  return useContext(I18nContext);
}

export function ThemePresetProvider({
  initialTheme = DEFAULT_THEME_PRESET,
  children,
}: {
  initialTheme?: ThemePreset;
  children: ReactNode;
}) {
  const [themePreset, setThemePresetState] = useState<ThemePreset>(initialTheme);

  useEffect(() => {
    setThemePresetState(initialTheme);
  }, [initialTheme]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', themePreset);
    }
  }, [themePreset]);

  const setThemePreset = useCallback((preset: ThemePreset) => {
    setThemePresetState(preset);
    writeCookie(THEME_COOKIE_NAME, preset);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', preset);
    }
  }, []);

  const syncThemePreset = useCallback((preset: ThemePreset) => {
    setThemePresetState(preset);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', preset);
    }
  }, []);

  const value = useMemo<ThemePresetContextValue>(
    () => ({
      themePreset,
      setThemePreset,
      syncThemePreset,
      tokens: THEME_PRESETS[themePreset],
    }),
    [themePreset, setThemePreset, syncThemePreset],
  );

  return (
    <ThemePresetContext.Provider value={value}>
      {children}
    </ThemePresetContext.Provider>
  );
}

export function useThemePreset(): ThemePresetContextValue {
  const context = useContext(ThemePresetContext);
  if (!context) {
    throw new Error('useThemePreset must be used within a ThemePresetProvider');
  }
  return context;
}

export function AppProviders({
  initialLocale = DEFAULT_LOCALE,
  initialTheme = DEFAULT_THEME_PRESET,
  children,
}: {
  initialLocale?: Locale;
  initialTheme?: ThemePreset;
  children: ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemePresetProvider initialTheme={initialTheme}>
        <I18nProvider initialLocale={initialLocale}>{children}</I18nProvider>
      </ThemePresetProvider>
    </QueryClientProvider>
  );
}
