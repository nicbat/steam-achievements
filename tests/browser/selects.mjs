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

  // Keyboard: focus the sort control, open it, move to an option and choose it.
  const sort = p.getByLabel('Sort games', { exact: true });
  await sort.focus();
  await p.keyboard.press('Enter');
  await p.getByRole('listbox').waitFor();
  await p.keyboard.type('Game');
  await p.keyboard.press('Enter');
  await p.getByRole('listbox').waitFor({ state: 'detached' });
  assert.equal((await sort.innerText()).trim(), 'Game name');
  const names = (await p.locator('main .game-name').allInnerTexts()).slice(0, 6).map(n => n.replace('↗', '').trim());
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)), `sorted by name: ${names}`);

  // The label is associated with the control: clicking it focuses the trigger, like a native select.
  await p.locator('main h1').click();
  await p.locator('label[for="games-sort"]').click();
  assert.equal(await p.evaluate(() => document.activeElement?.id), 'games-sort');

  // Game panel status filter narrows the list to locked achievements.
  await p.getByLabel('Search games', { exact: true }).fill('Subnautica');
  await p.getByRole('button', { name: /^Subnautica/ }).first().click();
  const dialog = p.getByRole('dialog');
  const all = await dialog.getByRole('article').count();
  await dialog.getByLabel('Achievement status', { exact: true }).click();
  await p.getByRole('option', { name: 'Locked', exact: true }).click();
  await dialog.getByLabel('Achievement status', { exact: true }).filter({ hasText: 'Locked' }).waitFor();
  assert.equal(await dialog.getByRole('article').count(), 2, `locked count (all was ${all})`);
  // Escape closes the open list first, then the dialog.
  await dialog.getByLabel('Achievement status', { exact: true }).click();
  await p.getByRole('listbox').waitFor();
  await p.keyboard.press('Escape');
  await p.getByRole('listbox').waitFor({ state: 'detached' });
  assert.equal(await dialog.count(), 1);
  await p.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });

  // Phone: the open list stays within the screen.
  await p.setViewportSize({ width: 390, height: 844 });
  await nav('Achievements').catch(async () => {
    await p.getByRole('button', { name: 'Toggle Sidebar' }).click();
    await nav('Achievements');
  });
  await p.getByLabel('Sort achievements', { exact: true }).click();
  const box = await p.getByRole('listbox').boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390, `listbox fits: ${JSON.stringify(box)}`);
  await ui.shoot('select-open-390');
  await p.keyboard.press('Escape');

  assert.deepEqual(ui.errors, []);
  console.log('Selects: keyboard choice, label association, game status filter, Escape order and phone fit.');
} finally {
  await ui.close();
}
