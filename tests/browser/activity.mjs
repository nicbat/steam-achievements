import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { launchUi } from './harness.mjs';
const sample = JSON.parse(await readFile(new URL('../../public/demo.json', import.meta.url), 'utf8'));
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  const nav = name => p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();
  const main = p.locator('main');
  const card = title => main.locator('[data-slot="card"]', { has: p.getByRole('heading', { name: title, exact: true }) });

  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await nav('Activity');
  await p.getByRole('heading', { name: 'Activity', level: 1 }).waitFor();
  await card('By weekday').waitFor();

  // Counts that do not depend on the browser's time zone.
  const text = await main.innerText();
  assert.match(text, /Last 30 days\s*46\s*Jun 14, 2026 – Jul 14, 2026/);
  assert.match(text, /1,353 dated unlocks/);
  assert.match(text, /Longest streak\s*\d+ days?/);
  assert.match(text, /Busiest day\s*\d+ unlocks/);

  // Both charts render bars; the hour chart labels every third hour.
  for (const title of ['By weekday', 'By hour']) {
    assert.ok(await card(title).locator('svg rect, svg path').count() > 0, `${title} draws bars`);
  }
  await card('By hour').getByText('21:00').waitFor();

  // Monthly focus: newest month first, and the main game opens its details.
  const focus = card('Top game each month').locator('tbody tr');
  assert.equal(await focus.count(), 12);
  assert.match(await focus.first().innerText(), /July 2026[\s\S]*RV There Yet\?[\s\S]*26%[\s\S]*12 of 46/);
  await focus.first().getByRole('button', { name: 'RV There Yet?' }).click();
  await p.getByRole('dialog').locator('[data-slot="dialog-title"]', { hasText: 'RV There Yet?' }).waitFor();
  await p.keyboard.press('Escape');

  assert.equal(await card('Busiest days').locator('tbody tr').count(), 5);
  const recent = card('Recent unlocks').locator('li');
  assert.equal(await recent.count(), 10);
  assert.match(await recent.first().innerText(), /Shard 7[\s\S]*Haste[\s\S]*Jul 9, 2026/);

  // Phone: no horizontal overflow.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await p.setViewportSize({ width: 1440, height: 900 });

  // A library without unlock times explains the empty page.
  const undated = { ...sample, games: sample.games.map(g => ({ ...g, achievements: g.achievements.map(a => ({ ...a, unlock_time: null })) })) };
  const file = path.join(await mkdtemp(path.join(os.tmpdir(), 'atlas-activity-')), 'undated.json');
  await writeFile(file, JSON.stringify(undated));
  await p.goto('/');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Open a data file' }).click()]);
  await chooser.setFiles(file);
  await p.getByRole('button', { name: 'Replace saved data' }).click();
  await p.getByRole('heading', { name: 'Overview', level: 1 }).waitFor();
  await nav('Activity');
  await main.getByText('This library has no dated achievement unlocks yet.').waitFor();

  assert.deepEqual(ui.errors, []);
  console.log('Activity: tiles, weekday and hour charts, monthly focus, busiest days, recent unlocks and empty state.');
} finally {
  await ui.close();
}
