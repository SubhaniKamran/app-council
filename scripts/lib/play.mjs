import { truncate, dedupe } from './select.mjs';

/** @typedef {import('./select.mjs').Review} Review */
/** @typedef {import('./select.mjs').AppHit} AppHit */

// Imported lazily so Apple commands work before the dependency is installed.
async function loadGplay() {
  return (await import('google-play-scraper')).default;
}

function toIso(value) {
  if (value == null) return null;
  const t = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/** Convert one google-play-scraper review. The reviewer name is never read. @returns {Review} */
export function normalizePlayReview(raw) {
  return {
    id: String(raw.id ?? ''),
    store: 'play',
    rating: Number(raw.score),
    title: truncate(String(raw.title ?? '')),
    text: truncate(String(raw.text ?? '')),
    date: toIso(raw.date),
    version: raw.version ?? null,
    helpful: Number(raw.thumbsUp ?? 0) || 0,
  };
}

/** Search Google Play. The library gives no rating count for search hits. @returns {Promise<AppHit[]>} */
export async function searchPlay(term, { country = 'us', limit = 10, gplay } = {}) {
  gplay ??= await loadGplay();
  const items = await gplay.search({ term, num: limit, country });
  return items.map((x) => ({
    store: 'play',
    appId: x.appId,
    name: x.title ?? '',
    developer: x.developer ?? '',
    rating: x.score ?? null,
    ratingCount: null,
    url: x.url ?? '',
  }));
}

/**
 * Fetch up to `max` unique reviews: half most helpful, half newest, because the
 * most helpful ones alone skew years old. One failed sort is reported through
 * `onWarning` and the other is kept; if every request fails, the error throws.
 * @param {{country?:string, lang?:string, max?:number, gplay?:object, onWarning?:(message:string)=>void}} [options]
 * @returns {Promise<Review[]>}
 */
export async function fetchPlayReviews(appId, { country = 'us', lang = 'en', max = 300, gplay, onWarning } = {}) {
  gplay ??= await loadGplay();
  const parts = [
    { name: 'most helpful', sort: gplay.sort.HELPFULNESS, num: Math.ceil(max / 2) },
    { name: 'newest', sort: gplay.sort.NEWEST, num: Math.floor(max / 2) },
  ].filter((part) => part.num > 0);
  const all = [];
  const failures = [];
  for (const { name, sort, num } of parts) {
    try {
      const res = await gplay.reviews({ appId, sort, num, country, lang });
      all.push(...(res.data ?? []).map(normalizePlayReview));
    } catch (error) {
      failures.push({ name, error });
    }
  }
  if (failures.length === parts.length) throw failures[0].error;
  for (const { name, error } of failures) onWarning?.(`Google Play reviews (${name}): ${error?.message ?? error}`);
  return dedupe(all).slice(0, max);
}
