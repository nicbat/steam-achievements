import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launchUi } from './harness.mjs';
const sampleText = await readFile(new URL('../../public/demo.json', import.meta.url), 'utf8');
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  const nav = name => p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();
  const hero = p.getByRole('heading', { name: 'See where your Steam completion really stands.' });

  // First visit: the welcome introduces the app above the import options.
  await p.goto('/');
  await hero.waitFor();
  for (const t of ['Steam-exact math', 'Your rarest unlocks', 'The optimizer']) await p.getByRole('heading', { name: t }).waitFor();
  await p.getByRole('button', { name: 'Open a data file' }).waitFor();

  // "Get your file in 3 steps" opens the collector instructions.
  await p.getByRole('button', { name: 'Get your file in 3 steps' }).click();
  await p.getByRole('heading', { name: 'Collector instructions', level: 1 }).waitFor();
  await p.goto('/');

  // The drop area browses for a file when clicked…
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: /Already have a data file/ }).click()]);
  assert.ok(chooser);

  // …and opens a dropped file.
  await p.evaluate(text => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], 'steam_data.json', { type: 'application/json' }));
    const target = document.querySelector('.welcome-drop');
    target.dispatchEvent(new DragEvent('dragover', { dataTransfer: transfer, bubbles: true, cancelable: true }));
    target.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
  }, sampleText);
  await p.getByRole('dialog').getByText('Review library file').waitFor();
  await p.getByRole('button', { name: 'Replace saved data' }).click();
  await p.getByRole('heading', { name: 'Overview', level: 1 }).waitFor();
  assert.equal(await hero.count(), 0, 'welcome hidden once a library is open');

  // "Explore the live demo" opens the sample library in a fresh browser.
  const fresh = await ui.context.browser().newContext({ baseURL: process.env.UI_BASE_URL || 'http://127.0.0.1:5188' });
  const q = await fresh.newPage();
  await q.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  await q.goto('/');
  await q.getByRole('button', { name: 'Explore the live demo' }).click();
  await q.getByRole('heading', { name: 'Overview', level: 1 }).waitFor();
  await fresh.close();

  // With a library open, Import / refresh shows only the import tools.
  await nav('Import / refresh');
  await p.getByRole('heading', { name: 'Import / refresh', level: 1 }).waitFor();
  assert.equal(await hero.count(), 0);

  assert.deepEqual(ui.errors, []);
  console.log('Welcome: shown before a library exists; demo, guide, browse and drop all work; hidden afterwards.');
} finally {
  await ui.close();
}
