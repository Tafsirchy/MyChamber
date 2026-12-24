'use client';

import { useEffect } from 'react';
import type { ThemePreset } from '@mychamber/shared';
import { useThemePreset } from '@/components/providers/app-providers';

/**
 * Syncs the doctor's configured theme preset onto ThemePresetProvider when no cookie override is set.
 */
export function SiteThemeSync({
  preset,
  hasThemeOverride,
}: {
  preset: ThemePreset;
  hasThemeOverride: boolean;
}) {
  const { themePreset, syncThemePreset } = useThemePreset();

  useEffect(() => {
    if (!hasThemeOverride && themePreset !== preset) {
      syncThemePreset(preset);
    }
  }, [hasThemeOverride, preset, syncThemePreset, themePreset]);

  return null;
}
