/**
 * Canonical Studio Portfolio URL Validator & Location Pills
 * Mirrors apps/web/src/app/photographers/page.tsx (commit 3ea91b1) 1:1:
 * Only real uploaded portfolio images (https:// or /api/) are shown — zero fallback stock photos.
 */

export const STUDIO_LOCATION_PILLS = [
  'All',
  'Victoria Island',
  'Ikoyi',
  'Lekki',
  'Abuja',
] as const;

export function getValidPortfolioUrls(urls?: string[] | null): string[] {
  return (urls || []).filter(
    (u) =>
      typeof u === 'string' &&
      !u.includes('localhost') &&
      !u.includes('127.0.0.1') &&
      (u.startsWith('https://') || u.startsWith('/api/') || u.startsWith('data:image/'))
  );
}
