import assert from 'node:assert/strict';
import { launchUi } from './harness.mjs';
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  const nav = name => p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();
  const planCount = async () => Number((await p.getByRole('button', { name: /^Plan \(\d+\)$/ }).innerText()).match(/\d+/)[0]);
  const card = title => p.locator('[data-slot="card"]', { has: p.getByRole('heading', { name: title, exact: true }) });
  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await nav('Optimizer');

  // Each section is a shadcn Card with a heading; the lists are tables.
  for (const title of ['Almost perfect', 'Best next unlocks', 'Find your next game', 'Common achievements still locked']) {
    await card(title).waitFor();
  }
  for (const title of ['Best next unlocks', 'Find your next game', 'Common achievements still locked']) {
    assert.ok(await card(title).locator('tbody tr').count() > 0, `${title} has rows`);
  }

  // + Finish plans every locked achievement of the game.
  assert.equal(await planCount(), 0);
  const opus = card('Almost perfect').locator('article', { hasText: 'Opus Magnum' });
  await opus.getByRole('button', { name: '+ Finish' }).click();
  await opus.getByRole('button', { name: '✓ Planned' }).waitFor();
  assert.equal(await planCount(), 1);
  // The summary keeps Steam's whole numbers and the exact mean with decimals.
  assert.match(await p.locator('.optimizer-summary').innerText(), /Exact mean 32\.93% → 33\.09%[\s\S]*\+0\.16 points · 1 planned achievement$/m);

  // Add to plan in Best next unlocks adds that one achievement; Opus Magnum's is already planned.
  const next = card('Best next unlocks');
  await next.locator('tr', { hasText: 'Opus Magnum' }).getByRole('button', { name: '✓ Planned' }).waitFor();
  await next.locator('tr', { hasText: 'SHENZHEN I/O' }).getByRole('button', { name: 'Add to plan' }).click();
  assert.equal(await planCount(), 2);

  // Reach target and Plan 100% in the finder.
  const finder = card('Find your next game');
  const row = finder.locator('tbody tr').first();
  const before = await planCount();
  await row.getByRole('button', { name: '+ Reach target' }).click();
  assert.ok(await planCount() > before, 'reach target adds achievements');
  await row.getByRole('button', { name: '✓ Planned' }).waitFor();

  // Use my average sets the target to the current average.
  await finder.getByRole('button', { name: 'Use my average' }).click();
  await finder.getByText(/Target game completion\s*32%/).waitFor();

  // The finder starts short and opens on request.
  const matches = Number((await finder.locator('.count').innerText()).match(/\d+/)[0]);
  assert.ok(matches > 10, 'the sample has enough matches to shorten');
  assert.equal(await finder.locator('tbody tr').count(), 10);
  await finder.getByRole('button', { name: `Show all ${matches}` }).click();
  assert.equal(await finder.locator('tbody tr').count(), matches);
  await finder.getByRole('button', { name: 'Show fewer' }).click();

  // Slider moves show at once, survive leaving before they are saved, and keep the plan pinned.
  await nav('My plan');
  await p.getByRole('button', { name: 'Pin on desktop' }).click();
  await nav('Optimizer');
  await p.getByRole('slider', { name: 'Minimum global unlock rate' }).focus();
  for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight');
  await finder.getByText(/Minimum global unlock rate\s*30%/).waitFor();
  await nav('Library');
  await nav('Optimizer');
  await finder.getByText(/Minimum global unlock rate\s*30%/).waitFor();
  await p.getByRole('button', { name: 'Unpin plan' }).click();

  // Common achievements: add one.
  const common = card('Common achievements still locked');
  const c = await planCount();
  await common.locator('tbody tr').first().getByRole('button', { name: 'Add to plan' }).click();
  assert.equal(await planCount(), c + 1);

  // Phone: rows stack without horizontal overflow.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await ui.shoot('optimizer-390');

  assert.deepEqual(ui.errors, []);
  console.log('Optimizer: card sections and tables; Finish, Add to plan, Reach target, Use my average and phone layout work.');
} finally {
  await ui.close();
}
