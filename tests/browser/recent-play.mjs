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

  // Sample library: 11 games played in the fortnight before Jul 14, 2026.
  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await nav('Last two weeks');
  await p.getByRole('heading', { name: 'Last two weeks', level: 1 }).waitFor();
  await main.getByText('collected, on Jul 14, 2026').waitFor();
  const text = await main.innerText();
  assert.match(text, /Time played\s*43\.5h/);
  assert.match(text, /Games played\s*11/);
  assert.match(text, /Most played\s*Factorio\s*23% of your time/);
  const rows = main.locator('tbody tr');
  assert.equal(await rows.count(), 11);
  assert.match(await rows.first().innerText(), /Factorio[\s\S]*10\.2h[\s\S]*23%[\s\S]*124h[\s\S]*32%[\s\S]*Jul 7, 2026/);
  assert.match(await rows.filter({ hasText: 'Divide by Sheep' }).innerText(), /<1%/);

  // A game name opens its detail panel.
  await rows.first().getByRole('button', { name: 'Factorio' }).click();
  await p.getByRole('dialog').getByRole('heading', { name: 'Factorio', exact: true }).waitFor();
  await p.keyboard.press('Escape');

  // Phone: no horizontal overflow.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await p.setViewportSize({ width: 1440, height: 900 });

  // A library with no recent play explains why the list is empty.
  const quiet = { ...sample, games: sample.games.map(g => ({ ...g, playtime_2weeks_min: 0 })) };
  const file = path.join(await mkdtemp(path.join(os.tmpdir(), 'atlas-recent-')), 'quiet.json');
  await writeFile(file, JSON.stringify(quiet));
  await p.goto('/');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Open a data file' }).click()]);
  await chooser.setFiles(file);
  await p.getByRole('button', { name: 'Replace saved data' }).click();
  await p.getByRole('heading', { name: 'Overview', level: 1 }).waitFor();
  await nav('Last two weeks');
  await main.getByText('Steam recorded no play in the two weeks').waitFor();
  assert.match(await main.innerText(), /Most played\s*—/);

  assert.deepEqual(ui.errors, []);
  console.log('Last two weeks: totals, ranked games, shares, game detail, phone fit and empty state.');
} finally {
  await ui.close();
}
