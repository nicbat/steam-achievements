import assert from 'node:assert/strict';
import { launchUi } from './harness.mjs';
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  const nav = name => p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();
  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await nav('Library');

  // Subnautica (15 of 17) in the sample library: 94% − 88% across 107 counted games.
  await p.getByRole('button', { name: /^Subnautica/ }).first().click();
  const dialog = p.getByRole('dialog');
  const line = dialog.locator('.game-impact');
  await line.waitFor();
  // Opening focuses the close button, not the tooltip, so Escape still closes the dialog.
  assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Close game details');
  assert.match(await line.innerText(), /Each unlock ≈\s*\+0\.06\s*points on your average/);

  // Blurring the page behind makes the browser redo it on every scrolled frame.
  assert.equal(
    await p.locator('[data-slot=dialog-overlay]').evaluate(e => getComputedStyle(e).backdropFilter),
    'none'
  );

  // The exact figure is available from a tooltip.
  await line.locator('.impact-up').hover();
  await p.getByText('Exact: +0.05607 points').waitFor();
  await p.keyboard.press('Escape');

  // A finished game shows no impact line.
  await p.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await p.getByRole('radio', { name: 'Completed' }).click();
  await p.getByRole('button', { name: /^Hook/ }).first().click();
  await dialog.getByText(/unlocked ·/).waitFor();
  assert.equal(await line.count(), 0);
  assert.deepEqual(ui.errors, []);
  console.log('Game detail: per-unlock impact shown with its exact value in a tooltip.');
} finally {
  await ui.close();
}
