import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { launchUi } from './harness.mjs';
const sample = fileURLToPath(new URL('../../public/demo.json', import.meta.url));
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  const toast = text => p.locator('[data-sonner-toast]', { hasText: text });

  // Opening a library file confirms it in a toast, inside a polite live region.
  await p.goto('/');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Open a data file' }).click()]);
  await chooser.setFiles(sample);
  await p.getByRole('button', { name: 'Replace saved data' }).click();
  await toast('Library file opened.').waitFor();
  assert.equal(await p.locator('section[aria-live="polite"]').count() > 0, true);
  await ui.shoot('toast-file-opened');

  // The close button dismisses it.
  await toast('Library file opened.').getByRole('button', { name: /close/i }).click();
  await toast('Library file opened.').waitFor({ state: 'detached' });

  // A download also confirms in a toast, and the old inline notice is gone.
  await p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Data & backups', exact: true }).click();
  const [download] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /^Export (combined )?backup/ }).first().click()]);
  assert.ok(download);
  await toast('Download started.').waitFor();
  assert.equal(await p.getByRole('button', { name: 'Dismiss notification' }).count(), 0);

  assert.deepEqual(ui.errors, []);
  console.log('Toasts: file-open and download confirmations appear as dismissible toasts in a live region.');
} finally {
  await ui.close();
}
