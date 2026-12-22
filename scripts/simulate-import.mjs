/**
 * Plays a complete Steam import against the running dev server with every Steam call faked
 * from the sample library. Uses its own throwaway browser, so saved data is untouched.
 *
 *   node scripts/simulate-import.mjs            screenshot each stage, desktop and phone
 *   node scripts/simulate-import.mjs --watch    open a visible browser and drive it yourself
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const watch = process.argv.includes('--watch');
const baseURL = process.env.UI_BASE_URL || 'http://127.0.0.1:5188';
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(baseURL).hostname))
  throw Error('The simulation must target a local server.');

const sample = JSON.parse(
  await fs.readFile(new URL('../public/demo.json', import.meta.url), 'utf8')
);
// Results are saved as they arrive, so the screenshot run uses a shorter library to stay under a minute.
if (!watch) sample.games = sample.games.slice(0, 60);
const games = new Map(sample.games.map((game) => [game.appid, game]));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const out = path.join(os.tmpdir(), 'atlas-import-simulation');
await fs.mkdir(out, { recursive: true });

const rows = {
  schema: (a) => ({
    api_name: a.api_name,
    name: a.name,
    description: a.description,
    icon: a.icon,
    icon_gray: a.icon_gray
  }),
  progress: (a) => ({
    api_name: a.api_name,
    name: a.name,
    description: a.description,
    unlocked: a.unlocked,
    unlock_time: a.unlock_time
  }),
  rarity: (a) => ({
    api_name: a.api_name,
    global_completion_rate_pct: a.global_completion_rate_pct ?? 0
  })
};

function answer(op) {
  const achievements = games.get(op.appid).achievements;
  if (achievements.length)
    return { ...op, status: 'success', data: achievements.map(rows[op.kind]) };
  return op.kind === 'schema'
    ? {
        ...op,
        status: 'error',
        code: 'no_achievement_schema',
        message: 'No achievement schema.',
        retryable: false
      }
    : null;
}

/** Fakes Steam. Request 30 is denied and request 45 rate limited, once each. */
async function fakeSteam(page) {
  const steam = { batches: 0, hold: null, startDelay: watch ? 1500 : 700 };
  const once = new Set();
  await page.route('**/api/steam/**', async (route) => {
    const reply = (json) => route.fulfill({ json }).catch(() => {});
    if (route.request().method() === 'GET') return reply({ enabled: true });
    if (route.request().url().endsWith('/start')) {
      await wait(steam.startDelay);
      return reply({
        ok: true,
        attempts: 3,
        data: {
          ...sample,
          games: sample.games.map((game) => ({
            ...game,
            has_achievements: false,
            achievements: [],
            achievements_total: 0,
            achievements_unlocked: 0,
            completion_rate_pct: null
          }))
        },
        token: 'simulated',
        expiresAt: new Date(Date.now() + 1800000).toISOString()
      });
    }
    const { operations } = route.request().postDataJSON();
    const batch = ++steam.batches;
    if (steam.hold) await steam.hold(batch);
    else await wait(watch ? 300 + Math.random() * 900 : 10);
    if (batch >= 30 && !once.has('denied')) {
      once.add('denied');
      const op = operations[0];
      return reply({
        ok: true,
        attempts: 1,
        paused: true,
        results: [
          {
            ...op,
            status: 'error',
            code: 'steam_access_denied',
            message: 'Steam denied access (403).',
            retryable: true
          }
        ]
      });
    }
    if (batch >= 45 && !once.has('limited')) {
      once.add('limited');
      return reply({
        ok: false,
        attempts: 1,
        code: 'rate_limited',
        message: 'Steam is temporarily limiting requests.',
        retryAfterSeconds: watch ? 15 : 4
      });
    }
    const results = operations.map(answer).filter(Boolean);
    return reply({ ok: true, attempts: results.length, paused: false, results });
  });
  return steam;
}

const browser = await chromium.launch({ headless: !watch });

if (watch) {
  const page = await browser.newPage({ baseURL, viewport: null });
  await fakeSteam(page);
  await page.goto('/');
  await page.getByLabel('Steam profile link or SteamID').fill(sample.steamid64);
  console.log('Simulated import ready. Press Check profile; close the browser to finish.');
  await new Promise((resolve) => browser.on('disconnected', resolve));
} else {
  const sizes = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
  await Promise.all(
    Object.entries(sizes).map(async ([size, viewport]) => {
      const page = await browser.newPage({ baseURL, viewport });
      page.setDefaultTimeout(20000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      const steam = await fakeSteam(page);
      const button = (name) => page.getByRole('button', { name, exact: true });
      const shot = async (name) => {
        await wait(350);
        await page.screenshot({ path: path.join(out, `${size}-${name}.png`) });
      };
      await page.goto('/');
      const profile = page.getByLabel('Steam profile link or SteamID');
      await profile.fill(sample.steamid64);
      await profile.scrollIntoViewIfNeeded();
      await shot('0-start');
      await button('Check profile').click();
      await shot('1-checking');
      await button('Start import').waitFor();
      await shot('2-review');

      let release;
      const held = new Promise((resolve) => (release = resolve));
      let reached;
      const running = new Promise((resolve) => (reached = resolve));
      steam.hold = async (batch) => {
        if (batch < 16) return wait(10);
        if (batch === 20) reached();
        await held;
      };
      await button('Start import').click();
      await running;
      await shot('3-running');
      await button('Pause import').click();
      await shot('4-pausing');
      release();
      await button('Resume import').waitFor();
      await shot('5-paused');
      await button('Resume import').click();
      await button('Skip this game').waitFor();
      await shot('6-blocked');
      await button('Skip this game').click();
      await button('Skip game').click();
      await button('Skip this game').waitFor({ state: 'hidden' });
      await button('Resume import').click();
      await page.getByText('Steam is temporarily limiting requests.').first().waitFor();
      await shot('7-limited');
      await wait(4500);
      await button('Resume import').click();
      await button('View library').waitFor();
      await shot('8-complete');
      await page.getByRole('button', { name: /^Import details/ }).click();
      await shot('9-details');
      await button('Check another profile').click();
      await shot('9-refresh');
      console.log(`${size}: ${steam.batches} requests, page errors: ${errors.length}`, errors);
    })
  );
  await browser.close();
  console.log(`Screenshots: ${out}`);
}
