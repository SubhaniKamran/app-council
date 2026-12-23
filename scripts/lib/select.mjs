/** @typedef {{id:string, store:'apple'|'play', rating:number, title:string,
 *   text:string, date:string|null, version:string|null, helpful:number}} Review */
/** @typedef {{store:'apple'|'play', appId:string, name:string, developer:string,
 *   rating:number|null, ratingCount:number|null, url:string}} AppHit */
/** @typedef {{counts:{total:number,positive:number,negative:number,mixed:number},
 *   positive:Review[], negative:Review[], mixed:Review[]}} Selection */

/** Cut text to `max` characters, counting code points so pairs are never split. */
export function truncate(text, max = 1500) {
  const chars = [...text];
  return chars.length <= max ? text : chars.slice(0, max).join('');
}

/** Drop repeats of the same store+id, keeping the first. */
export function dedupe(reviews) {
  const seen = new Set();
  return reviews.filter((rv) => {
    const key = `${rv.store}:${rv.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function time(rv) {
  const t = rv.date ? Date.parse(rv.date) : NaN;
  return Number.isNaN(t) ? -Infinity : t; // null/invalid dates sort last
}

function rank(list) {
  return [...list].sort((a, b) => b.helpful - a.helpful || time(b) - time(a));
}

/**
 * Bucket by rating (4-5 positive, 1-2 negative, 3 mixed), rank by helpful
 * then newest, and cap each bucket. Counts are taken before the cap.
 * @returns {Selection}
 */
export function selectTop(reviews, { perBucket = 75, mixedMax = 30 } = {}) {
  const positive = reviews.filter((x) => x.rating >= 4);
  const negative = reviews.filter((x) => x.rating <= 2);
  const mixed = reviews.filter((x) => x.rating === 3);
  return {
    counts: {
      total: reviews.length,
      positive: positive.length,
      negative: negative.length,
      mixed: mixed.length,
    },
    positive: rank(positive).slice(0, perBucket),
    negative: rank(negative).slice(0, perBucket),
    mixed: rank(mixed).slice(0, mixedMax),
  };
}
