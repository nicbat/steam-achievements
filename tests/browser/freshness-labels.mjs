import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { launchUi } from './harness.mjs';
const sample = fileURLToPath(new URL('../../public/demo.json', import.meta.url));
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  const nav = name => p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();

  // Sample library: check dates are not tracked, so no status labels appear.
  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo' }).click();
  await nav('Library');
  await p.getByRole('heading', { name: 'Library' }).waitFor();
  assert.equal(await p.locator('main').getByText(/^Not checked/).count(), 0, 'no labels in library');
  await p.getByRole('button', { name: /^Subnautica/ }).first().click();
  await p.getByRole('dialog').waitFor();
  assert.equal(await p.getByRole('dialog').getByText(/Not checked with Steam/).count(), 0, 'no label in detail');
  await p.keyboard.press('Escape');

  // Saved library from a file: check dates are tracked and unknown until verified.
  await p.goto('/');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Open a data file' }).click()]);
  await chooser.setFiles(sample);
  await p.getByRole('button', { name: 'Replace saved data' }).click();
  await p.getByRole('heading', { name: 'Overview' }).waitFor();
  await nav('Library');
  assert.ok(await p.locator('main').getByText(/^Not checked$/).count() > 0, 'saved library shows unchecked state');
  await p.getByRole('button', { name: /^Subnautica/ }).first().click();
  await p.getByRole('dialog').getByText('Not checked with Steam').waitFor();

  assert.deepEqual(ui.errors, []);
  console.log('Check-date labels: hidden for the sample library, shown for a saved library.');
} finally {
  await ui.close();
}
