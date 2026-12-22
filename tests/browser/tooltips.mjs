import assert from 'node:assert/strict';
import { launchUi } from './harness.mjs';
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  const nav = name => p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();
  const tip = p.locator('[data-slot="tooltip-content"]');
  const away = () => p.mouse.move(0, 0);
  // The page scrolls smoothly, so settle the scroll before hovering.
  const hover = async locator => {
    await locator.scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    await locator.hover();
  };
  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await p.getByRole('heading', { name: 'Overview', level: 1 }).waitFor();

  // No hints rely on the native title attribute any more.
  const titled = async () => p.locator('main [title]').count();
  assert.equal(await titled(), 0, 'overview has no title attributes');

  // Overview: a rarest unlock shows its description.
  await hover(p.locator('.rare-description').first());
  await tip.first().waitFor();
  assert.ok((await tip.first().innerText()).length > 0);
  await away();

  // Achievements: the exact impact of a locked achievement, by hover and by keyboard focus.
  await nav('Achievements');
  const impact = p.locator('main [data-slot="tooltip-trigger"]', { hasText: / pts$/ }).first();
  await hover(impact);
  await tip.filter({ hasText: /Exact: [+-]\d\.\d{5} points on your average/ }).waitFor();
  await away();
  await impact.focus();
  await tip.filter({ hasText: /Exact: / }).waitFor();
  await p.keyboard.press('Escape');
  // A negative impact explains why unlocking would lower the average.
  const negative = p.locator('main [data-slot="tooltip-trigger"]', { hasText: /^-\d\.\d{2} pts$/ }).first();
  // It may be the row already focused above, which would not reopen its tooltip.
  await p.evaluate(() => document.activeElement.blur());
  await negative.focus();
  await tip.filter({ hasText: /first unlock in the game/ }).waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await titled(), 0, 'achievements has no title attributes');

  // Trends: a heatmap cell names its month and count.
  await nav('Trends');
  await hover(p.locator('.heat-cell').first());
  await tip.filter({ hasText: /^[A-Z][a-z]{2} \d{4}: \d+ unlocks/ }).waitFor();
  assert.equal(await titled(), 0, 'trends has no title attributes');

  assert.deepEqual(ui.errors, []);
  console.log('Tooltips: descriptions, exact impact (hover and focus) and heatmap counts use shadcn Tooltip; no title attributes remain.');
} finally {
  await ui.close();
}
