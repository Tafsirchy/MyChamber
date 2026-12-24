import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  AppProviders,
  useI18n,
  useThemePreset,
} from './app-providers';

function Probe() {
  const { locale, toggleLocale, t } = useI18n();
  const { themePreset, setThemePreset, tokens } = useThemePreset();

  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="brand">{t.common.brandName}</span>
      <span data-testid="theme">{themePreset}</span>
      <span data-testid="action-color">{tokens.action}</span>
      <button type="button" onClick={toggleLocale}>
        Toggle
      </button>
      <button type="button" onClick={() => setThemePreset('plum')}>
        Plum
      </button>
    </div>
  );
}

describe('AppProviders', () => {
  beforeEach(() => {
    cleanup();
    document.cookie = 'mychamber_locale=; max-age=0; path=/';
    document.cookie = 'mychamber_theme=; max-age=0; path=/';
    document.documentElement.lang = 'en';
    document.documentElement.removeAttribute('data-theme');
  });

  it('defaults to English locale and teal preset, and switches cleanly', () => {
    render(
      <AppProviders>
        <Probe />
      </AppProviders>,
    );

    expect(screen.getByTestId('locale').textContent).toBe('en');
    expect(screen.getByTestId('brand').textContent).toBe('MyChamber');
    expect(screen.getByTestId('theme').textContent).toBe('teal');
    expect(screen.getByTestId('action-color').textContent).toBe('#C2492F');

    fireEvent.click(screen.getByText('Toggle'));
    expect(screen.getByTestId('locale').textContent).toBe('bn');
    expect(screen.getByTestId('brand').textContent).toBe('মাইচেম্বার');
    expect(document.documentElement.lang).toBe('bn');
    expect(document.cookie).toContain('mychamber_locale=bn');

    fireEvent.click(screen.getByText('Plum'));
    expect(screen.getByTestId('theme').textContent).toBe('plum');
    expect(screen.getByTestId('action-color').textContent).toBe('#C2492F');
    expect(document.documentElement.getAttribute('data-theme')).toBe('plum');
    expect(document.cookie).toContain('mychamber_theme=plum');
  });
});
