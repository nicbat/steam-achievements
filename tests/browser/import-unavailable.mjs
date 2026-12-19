import assert from 'node:assert/strict';
import { launchUi } from './harness.mjs';
const ui = await launchUi();
try {
  const p = ui.page;
  let steamPosts = 0;
  p.on('request', request => { if (request.method() === 'POST' && request.url().includes('/api/steam/')) steamPosts++; });

  // Imports off: explain why and offer the working paths instead of a disabled form.
  await p.route('**/api/steam/start', route => route.fulfill({ json: { enabled: false } }));
  await p.goto('/');
  await p.getByText("Live Steam import isn't available here").waitFor();
  assert.equal(await p.getByLabel('Steam profile link or SteamID').count(), 0, 'no disabled profile box');
  assert.equal(await p.getByRole('button', { name: 'Check profile' }).count(), 0, 'no disabled check button');
  for (const width of [390, 320]) {
    await p.setViewportSize({ width, height: 800 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `fits at ${width}px`);
  }
  await ui.shoot('import-unavailable-320');
  await p.setViewportSize({ width: 1440, height: 900 });
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Open a data file' }).click()]);
  assert.ok(chooser, 'Open a data file opens the file chooser');
  await p.getByRole('button', { name: 'Collector instructions' }).click();
  await p.getByRole('heading', { name: 'Collector instructions' }).waitFor();
  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo' }).click();
  await p.getByRole('heading', { name: 'Overview' }).waitFor();

  // Imports on: the profile form is usable.
  await p.unroute('**/api/steam/start');
  await p.route('**/api/steam/start', route => route.fulfill({ json: { enabled: true } }));
  await p.goto('/');
  const box = p.getByLabel('Steam profile link or SteamID');
  await box.waitFor();
  assert.equal(await box.isEnabled(), true);
  assert.equal(await p.getByText("Live Steam import isn't available here").count(), 0);
  await box.fill('https://steamcommunity.com/id/example');
  assert.equal(await p.getByRole('button', { name: 'Check profile' }).isEnabled(), true);

  assert.equal(steamPosts, 0, 'no Steam requests');
  assert.deepEqual(ui.errors, []);
  console.log(JSON.stringify({ result: 'Unavailable import explains why and offers file, collector and demo paths; enabled import shows a usable form; no Steam requests.', shots: ui.shots }));
} finally {
  await ui.close();
}
