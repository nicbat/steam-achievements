import assert from 'node:assert/strict';
import { launchUi } from './harness.mjs';
const ui = await launchUi();
try {
  const p = ui.page;
  await p.route('**/api/steam/**', route => route.fulfill({ json: { enabled: false } }));
  await p.goto('/');
  await p.getByRole('button', { name: 'Explore demo', exact: true }).click();
  const nav = p.getByRole('navigation', { name: 'Main navigation' });
  const trigger = p.getByRole('button', { name: 'Toggle Sidebar' });
  for (const width of [1440, 390, 320]) {
    await p.setViewportSize({ width, height: 900 });
    const phone = width < 768;
    // The phone layout hides navigation behind the sidebar trigger.
    assert.equal(await trigger.isVisible(), phone);
    for (const name of ['Library', 'Overview']) {
      if (phone) await trigger.click();
      await nav.getByRole('button', { name, exact: true }).click();
      await p.getByRole('heading', { name, exact: true }).waitFor();
      if (phone) {
        // Choosing a destination closes the sheet so the view is visible.
        await nav.waitFor({ state: 'hidden' });
        await trigger.click();
      }
      // Move away: hover previously masked the missing selected appearance.
      await p.mouse.move(width - 5, 880);
      await p.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))));
      assert.equal(await nav.locator('[aria-current="page"]').count(), 1);
      const item = nav.getByRole('button', { name, exact: true });
      assert.equal(await item.getAttribute('aria-current'), 'page');
      const appearance = await item.evaluate(element => {
        const style = getComputedStyle(element);
        const icon = element.querySelector('svg').getBoundingClientRect();
        return { background: style.backgroundColor, color: style.color, iconOffset: icon.left - element.getBoundingClientRect().left };
      });
      assert.equal(appearance.background, 'rgb(52, 71, 95)');
      assert.equal(appearance.color, 'rgb(240, 244, 248)');
      assert.ok(appearance.iconOffset < 16, 'destination content is left-aligned');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (phone) {
        await p.keyboard.press('Escape');
        await nav.waitFor({ state: 'hidden' });
      }
    }
  }
  assert.deepEqual(ui.errors, []);
  console.log('Sidebar navigation: selection visible without hover; phone sheet opens, navigates and closes at 390px and 320px.');
} finally {
  await ui.close();
}
