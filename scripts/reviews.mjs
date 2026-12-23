import { parseArgs } from 'node:util';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { slugify } from './lib/slug.mjs';
import { selectTop } from './lib/select.mjs';
import * as appleModule from './lib/apple.mjs';
import * as playModule from './lib/play.mjs';

const USAGE = [
  'usage: reviews.mjs slug "<name>"',
  '       reviews.mjs search --store apple|play --term "<text>" [--country us] [--limit 10]',
  '       reviews.mjs fetch --store apple|play --app <id> --out <file> [--country us] [--max 300]',
].join('\n');
const MAX_REVIEWS = 300;

class UsageError extends Error {}

function positiveInt(value, flag, fallback) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value) || Number(value) < 1) throw new UsageError(`${flag} must be a whole number of 1 or more`);
  return Number(value);
}

function countryCode(value) {
  const code = value.toLowerCase();
  if (code === 'uk') throw new UsageError('--country uk is not an ISO country code; use gb for the United Kingdom');
  if (!/^[a-z]{2}$/.test(code)) throw new UsageError('--country must be a two-letter ISO country code, such as us or gb');
  return code;
}

function parse(argv) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        store: { type: 'string' }, term: { type: 'string' }, app: { type: 'string' }, out: { type: 'string' },
        country: { type: 'string', default: 'us' }, limit: { type: 'string' }, max: { type: 'string' },
      },
    });
  } catch (e) {
    throw new UsageError(e.message);
  }
}

/**
 * Run the CLI. Returns the exit code: 0 success, 1 fetch failure, 2 bad usage.
 * @param {string[]} argv
 * @param {{apple?:object, play?:object, stdout?:(s:string)=>void, stderr?:(s:string)=>void}} [deps]
 */
export async function main(argv, deps = {}) {
  const { apple = appleModule, play = playModule } = deps;
  const stdout = deps.stdout ?? ((s) => process.stdout.write(s));
  const stderr = deps.stderr ?? ((s) => process.stderr.write(s));
  const json = (write, value) => write(`${JSON.stringify(value)}\n`);

  let command, values, positionals;
  try {
    ({ values, positionals } = parse(argv));
    [command] = positionals;
    const store = values.store;
    if (command === 'slug') {
      if (positionals.length !== 2) throw new UsageError('slug needs a name');
      stdout(`${slugify(positionals[1])}\n`);
      return 0;
    }
    if (command !== 'search' && command !== 'fetch') throw new UsageError('unknown or missing command');
    if (store !== 'apple' && store !== 'play') throw new UsageError('--store must be apple or play');
    if (command === 'search' && !values.term) throw new UsageError('search needs --term');
    if (command === 'fetch' && (!values.app || !values.out)) throw new UsageError('fetch needs --app and --out');
    const limit = positiveInt(values.limit, '--limit', 10);
    const max = Math.min(positiveInt(values.max, '--max', MAX_REVIEWS), MAX_REVIEWS);
    const country = countryCode(values.country);
    return await execute(command, { ...values, store, country, limit, max });
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    stderr(`${e.message}\n${USAGE}\n`);
    return 2;
  }

  async function execute(cmd, o) {
    const mod = o.store === 'apple' ? apple : play;
    const subject = cmd === 'search' ? { term: o.term } : { app: o.app };
    try {
      if (cmd === 'search') {
        const search = o.store === 'apple' ? mod.searchApple : mod.searchPlay;
        json(stdout, await search(o.term, { country: o.country, limit: o.limit }));
        return 0;
      }
      const warnings = [];
      const reviews = o.store === 'apple'
        ? await mod.fetchAppleReviews(o.app, { country: o.country, max: o.max, onWarning: (m) => warnings.push(m) })
        : await mod.fetchPlayReviews(o.app, { country: o.country, max: o.max, onWarning: (m) => warnings.push(m) });
      if (o.store === 'apple' && reviews.length === 0) {
        const n = await mod.lookupAppleRatingCount?.(o.app, { country: o.country });
        if (n > 0) {
          warnings.push(`Apple review feed returned no reviews although the app has ${n} ratings; the feed is intermittently empty, try again later`);
        }
      }
      if (reviews.length === 0 && warnings.length === 0) {
        warnings.push(`${o.store} returned no reviews for ${o.app}; wrong id, wrong country, or the source could not be read`);
      }
      const { counts, positive, negative, mixed } = selectTop(reviews);
      const kept = {
        total: positive.length + negative.length + mixed.length,
        positive: positive.length, negative: negative.length, mixed: mixed.length,
      };
      const result = {
        store: o.store, appId: o.app, country: o.country, fetchedAt: new Date().toISOString(),
        counts, kept, warnings, positive, negative, mixed,
      };
      mkdirSync(dirname(o.out), { recursive: true });
      writeFileSync(o.out, JSON.stringify(result, null, 2), 'utf8');
      json(stdout, { out: o.out, counts, kept, warnings });
      return 0;
    } catch (e) {
      json(stderr, { error: e?.message ?? String(e), store: o.store, ...subject });
      return 1;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Not process.exit(): on Windows that can crash Node while fetch handles are still closing.
  process.exitCode = await main(process.argv.slice(2));
}
