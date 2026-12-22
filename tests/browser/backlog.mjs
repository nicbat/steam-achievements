import assert from 'node:assert/strict';
import { launchUi } from './harness.mjs';
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  const nav = name => p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();
  const main = p.locator('main');
  const card = title => main.locator('[data-slot="card"]', { has: p.getByRole('heading', { name: title, exact: true }) });
  const planCount = async () => Number((await p.getByRole('button', { name: /^Plan \(\d+\)$/ }).innerText()).match(/\d+/)[0]);

  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await nav('Backlog');
  await p.getByRole('heading', { name: 'Backlog', level: 1 }).waitFor();

  // Summary tiles for the sample library (203 owned games, collected Jul 14, 2026).
  const text = await main.innerText();
  assert.match(text, /Never launched\s*47\s*23% of 203 owned/);
  assert.match(text, /Tried briefly\s*22/);
  assert.match(text, /Nearly finished\s*3/);
  assert.match(text, /Set aside\s*93/);

  // Nearly finished: most complete first, and Plan 100% adds the remaining achievements.
  const cold = card('Nearly finished').locator('tbody tr');
  assert.equal(await cold.count(), 3);
  assert.match(await cold.first().innerText(), /Keep Talking and Nobody Explodes[\s\S]*90%[\s\S]*1/);
  await cold.first().getByRole('button', { name: 'Plan 100%' }).click();
  await cold.first().getByRole('button', { name: '✓ Planned' }).waitFor();
  assert.equal(await planCount(), 1);

  // Long lists show ten rows until expanded, and collapse again.
  const aside = card('Set aside');
  assert.equal(await aside.locator('tbody tr').count(), 10);
  assert.match(await aside.locator('tbody tr').first().innerText(), /Spore[\s\S]*248h[\s\S]*No achievements/);
  await aside.getByRole('button', { name: 'Show all 93' }).click();
  assert.equal(await aside.locator('tbody tr').count(), 93);
  await aside.getByRole('button', { name: 'Show fewer' }).click();
  assert.equal(await aside.locator('tbody tr').count(), 10);
  await card('Never launched').getByRole('button', { name: 'Show all 47' }).click();
  assert.equal(await card('Never launched').locator('tbody tr').count(), 47);
  assert.match(await card('Tried briefly').locator('tbody tr').first().innerText(), /Cuphead[\s\S]*8 min/);

  // A game name opens its details.
  await card('Never launched').getByRole('button', { name: 'BioShock Infinite', exact: true }).click();
  await p.getByRole('dialog').locator('[data-slot="dialog-title"]', { hasText: 'BioShock Infinite' }).waitFor();
  await p.keyboard.press('Escape');

  // Phone: no horizontal overflow.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  // Phone rows are compact: the name, then its details on wrapped lines, not one block per value.
  const rowHeight = (await card('Set aside').locator('tbody tr').first().boundingBox()).height;
  assert.ok(rowHeight < 130, `phone row is ${rowHeight}px tall`);

  assert.deepEqual(ui.errors, []);
  console.log('Backlog: tiles, close-but-cold planning, expandable lists, game details and phone fit.');
} finally {
  await ui.close();
}
