import { truncate, dedupe } from './select.mjs';

/** @typedef {import('./select.mjs').Review} Review */
/** @typedef {import('./select.mjs').AppHit} AppHit */

const MAX_PAGES = 10;
const SORTS = ['mosthelpful', 'mostrecent'];

/** Parse one customer-review feed page. Reviewer names are never read. @returns {Review[]} */
export function parseAppleFeed(json) {
  const raw = json?.feed?.entry;
  const entries = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
  return entries
    // Entries without an id would all collapse into one in dedupe.
    .filter((e) => e?.['im:rating']?.label != null && e.id?.label)
    .map((e) => {
      const updated = e.updated?.label;
      const t = updated ? Date.parse(updated) : NaN;
      return {
        id: String(e.id.label),
        store: 'apple',
        rating: Number(e['im:rating'].label),
        title: truncate(String(e.title?.label ?? '')),
        text: truncate(String(e.content?.label ?? '')),
        date: Number.isNaN(t) ? null : new Date(t).toISOString(),
        version: e['im:version']?.label ?? null,
        helpful: Number(e['im:voteSum']?.label ?? 0) || 0,
      };
    });
}

async function getJson(fetchImpl, url, what) {
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`${what} failed: HTTP ${res.status}`);
  return res.json();
}

/** Search the App Store. @returns {Promise<AppHit[]>} */
export async function searchApple(term, { country = 'us', limit = 10, fetchImpl = fetch } = {}) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=software&country=${country}&limit=${limit}`;
  const json = await getJson(fetchImpl, url, 'App Store search');
  return (json.results ?? []).map((x) => ({
    store: 'apple',
    appId: String(x.trackId),
    name: x.trackName ?? '',
    developer: x.sellerName ?? '',
    rating: x.averageUserRating ?? null,
    ratingCount: x.userRatingCount ?? null,
    url: x.trackViewUrl ?? '',
  }));
}

/**
 * Fetch up to `max` unique reviews: half from the most-helpful feed, then the
 * most-recent feed up to `max`, so it also fills any shortfall of the first.
 * A sort whose page 1 stays empty while the other has reviews is reported
 * through `onWarning`. A failed later page keeps what was gathered; a failed first page in
 * both sorts throws. Each failed request that does not end in a throw is
 * reported once through `onWarning`. The feed is intermittently empty, so an
 * empty page 1 is retried up to `retries` more times, `retryDelayMs` apart.
 * @param {{country?:string, max?:number, fetchImpl?:typeof fetch, onWarning?:(message:string)=>void,
 *   retries?:number, retryDelayMs?:number}} [options]
 * @returns {Promise<Review[]>}
 */
export async function fetchAppleReviews(appId, { country = 'us', max = 300, fetchImpl = fetch, onWarning, retries = 2, retryDelayMs = 1500 } = {}) {
  let all = [];
  const warnings = [];
  let firstPageFailures = 0;
  let lastError;
  const emptySorts = [];
  let gotReviews = false;
  for (const sort of SORTS) {
    const quota = sort === SORTS[0] ? Math.ceil(max / 2) : max;
    for (let page = 1; page <= MAX_PAGES && all.length < quota; page++) {
      const url = `https://itunes.apple.com/${country}/rss/customerreviews/page=${page}/id=${encodeURIComponent(appId)}/sortby=${sort}/json`;
      let batch;
      try {
        batch = parseAppleFeed(await getJson(fetchImpl, url, 'App Store reviews'));
        for (let attempt = 0; page === 1 && batch.length === 0 && attempt < retries; attempt++) {
          if (retryDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          batch = parseAppleFeed(await getJson(fetchImpl, url, 'App Store reviews'));
        }
      } catch (err) {
        lastError = err;
        warnings.push(`App Store reviews (${sort}, page ${page}): ${err.message}`);
        if (page === 1) firstPageFailures++;
        break;
      }
      if (batch.length === 0) {
        if (page === 1) emptySorts.push(sort);
        break;
      }
      gotReviews = true;
      all = dedupe([...all, ...batch]).slice(0, quota);
    }
  }
  if (firstPageFailures === SORTS.length) throw lastError;
  if (gotReviews) {
    for (const sort of emptySorts) {
      warnings.push(`App Store reviews (${sort}, page 1): still empty after retries although the other sort returned reviews`);
    }
  }
  for (const w of warnings) onWarning?.(w);
  return all;
}

/** Rating count from the iTunes lookup API, or null if unknown. Never throws. @returns {Promise<number|null>} */
export async function lookupAppleRatingCount(appId, { country = 'us', fetchImpl = fetch } = {}) {
  try {
    const json = await getJson(fetchImpl, `https://itunes.apple.com/lookup?id=${encodeURIComponent(appId)}&country=${country}`, 'App Store lookup');
    const n = json?.results?.[0]?.userRatingCount;
    return typeof n === 'number' ? n : null;
  } catch {
    return null;
  }
}
