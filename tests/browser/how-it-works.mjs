import assert from 'node:assert/strict';
import { launchUi } from './harness.mjs';
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  const open = () => p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'How it works', exact: true }).click();
  // Without a library only the app explanation is shown.
  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo', exact: true }).first().waitFor();
  await open();
  await p.getByText('About this app').waitFor();
  assert.equal(await p.getByText('Worked from your own library').count(), 0);
  // With the sample library, the calculation is explained from the user's own games.
  await p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Get started' }).click();
  await p.getByRole('button', { name: 'Explore demo' }).click();
  // The demo opens Overview once loaded; navigating sooner would be overridden.
  await p.getByRole('heading', { name: 'Overview', level: 1 }).waitFor();
  await open();
  for (const t of ['Steam’s method, in three steps', 'Worked from your own library', 'Good to know', 'About this app']) await p.getByText(t, { exact: true }).waitFor();
  assert.equal(await p.locator('main table tbody tr').count(), 3);
  assert.ok((await p.locator('main').innerText()).includes('107 of yours count right now'));
  assert.deepEqual(ui.errors, []);
  console.log('How it works: calculation steps, worked example and tips restored; app details retained.');
} finally {
  await ui.close();
}
