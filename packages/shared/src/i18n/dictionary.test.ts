import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  THEME_PRESETS,
  getDictionary,
  type Locale,
  type ThemePreset,
} from './dictionary';

function collectLeafKeys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) {
    return [prefix];
  }
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      keys.push(...collectLeafKeys(value, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

function assertNonEmptyStrings(obj: unknown, prefix = ''): void {
  if (typeof obj === 'string') {
    expect(obj.trim().length, `Expected non-empty string at ${prefix}`).toBeGreaterThan(0);
    return;
  }
  if (typeof obj === 'object' && obj !== null) {
    for (const [key, value] of Object.entries(obj)) {
      assertNonEmptyStrings(value, prefix ? `${prefix}.${key}` : key);
    }
  }
}

describe('i18n dictionary & theme presets', () => {
  it('defaults locale to English ("en")', () => {
    expect(DEFAULT_LOCALE).toBe('en');
  });

  it('maintains exact key parity and non-empty translations between en and bn', () => {
    const locales: Locale[] = ['en', 'bn'];
    const enDict = getDictionary(locales[0]);
    const bnDict = getDictionary(locales[1]);

    expect(collectLeafKeys(enDict)).toEqual(collectLeafKeys(bnDict));
    assertNonEmptyStrings(enDict, 'en');
    assertNonEmptyStrings(bnDict, 'bn');
  });

  it('covers all required product domains in dictionary', () => {
    const dict = getDictionary('en');
    expect(dict).toHaveProperty('nav');
    expect(dict).toHaveProperty('patient');
    expect(dict).toHaveProperty('booking');
    expect(dict).toHaveProperty('assistant');
    expect(dict).toHaveProperty('doctor');
    expect(dict).toHaveProperty('statuses');
    expect(dict).toHaveProperty('validation');
  });

  it('defines teal, blue, and plum theme presets keeping Warm Coral action #C2492F', () => {
    const presetKeys: ThemePreset[] = ['teal', 'blue', 'plum'];
    expect(Object.keys(THEME_PRESETS).sort()).toEqual([...presetKeys].sort());

    expect(THEME_PRESETS.teal).toMatchObject({
      primary: '#0F6E6E',
      muted: '#E6F4F1',
      border: '#D5E5E2',
      action: '#C2492F',
    });

    expect(THEME_PRESETS.blue).toMatchObject({
      primary: '#1F5A99',
      muted: '#E8F1FA',
      border: '#D2E1F0',
      action: '#C2492F',
    });

    expect(THEME_PRESETS.plum).toMatchObject({
      primary: '#6B3F75',
      muted: '#F3ECF5',
      border: '#E2D4E6',
      action: '#C2492F',
    });

    for (const preset of presetKeys) {
      expect(THEME_PRESETS[preset].action).toBe('#C2492F');
      expect(THEME_PRESETS[preset].background).toBe('#FFFCF8');
      expect(THEME_PRESETS[preset].surface).toBe('#FFFFFF');
      expect(THEME_PRESETS[preset].foreground).toBe('#0B3B40');
      expect(THEME_PRESETS[preset].mutedForeground).toBe('#4A6366');
      expect(THEME_PRESETS[preset].success).toBe('#2E7D4F');
      expect(THEME_PRESETS[preset].warning).toBe('#F2B441');
      expect(THEME_PRESETS[preset].warningForeground).toBe('#0B3B40');
      expect(THEME_PRESETS[preset].danger).toBe('#B3261E');
    }
  });
});
