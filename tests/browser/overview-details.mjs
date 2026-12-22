import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { launchUi } from './harness.mjs';
const sample = fileURLToPath(new URL('../../public/demo.json', import.meta.url));
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  const banner = p.getByText(/You’re exploring a sample library/);

  // Sample library: the banner says whose data it is and how to load your own.
  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await p.getByRole('heading', { name: 'Overview', level: 1 }).waitFor();
  await banner.waitFor();
  assert.match(await banner.innerText(), /Use my profile/);
  const stats = p.locator('main .stats');
  for (const label of ['Average completion', 'Perfect games', 'Achievements', 'Time played', 'Owned games', 'Games with achievements']) {
    await stats.getByRole('heading', { name: label, exact: true }).waitFor();
  }
  assert.equal(await stats.getByRole('heading', { name: 'Owned games', exact: true }).locator('xpath=..').locator('strong').innerText(), '203');
  assert.equal(await stats.getByRole('heading', { name: 'Games with achievements', exact: true }).locator('xpath=..').locator('strong').innerText(), '154');
  // Exact average: decimals shown (truncated, not rounded), with the full value in a tooltip.
  const mean = stats.locator('.mean').first();
  assert.equal(await mean.innerText(), '32.93%');
  await mean.hover();
  await p.locator('[data-slot="tooltip-content"]', { hasText: 'Exact mean 32.93457%. Steam floors it to 32%' }).waitFor();
  await p.mouse.move(0, 0);
  const note = await p.locator('.overview-note').innerText();
  assert.match(note, /each game is rounded down, then averaged/);
  assert.match(note, /\(32%\)/);
  const credit = p.locator('.site-footer').getByRole('link', { name: 'Nicholas' });
  assert.equal(await credit.getAttribute('href'), 'https://nicb.at');

  // Saved library: no sample banner.
  await p.goto('/');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Open a data file' }).click()]);
  await chooser.setFiles(sample);
  await p.getByRole('button', { name: 'Replace saved data' }).click();
  await p.getByRole('heading', { name: 'Overview', level: 1 }).waitFor();
  await p.locator('.overview-note').waitFor();
  assert.equal(await banner.count(), 0);

  assert.deepEqual(ui.errors, []);
  console.log('Overview: owned and achievement-game counts, visible rounding note, sample banner and footer credit restored.');
} finally {
  await ui.close();
}
