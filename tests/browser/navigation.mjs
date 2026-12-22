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
        // Resolve the theme tokens the selected item should use, so a palette change keeps this check valid.
        const probe = document.createElement('span');
        document.body.append(probe);
        probe.style.backgroundColor = 'var(--secondary)';
        probe.style.color = 'var(--foreground)';
        const expected = getComputedStyle(probe);
        const tokens = { background: expected.backgroundColor, color: expected.color };
        probe.remove();
        return {
          background: style.backgroundColor,
          color: style.color,
          tokens,
          iconOffset: icon.left - element.getBoundingClientRect().left
        };
      });
      assert.equal(appearance.background, appearance.tokens.background, 'selected item uses the secondary surface');
      assert.equal(appearance.color, appearance.tokens.color, 'selected item uses the foreground text');
      assert.ok(appearance.iconOffset < 16, 'destination content is left-aligned');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (phone) {
        await p.keyboard.press('Escape');
        await nav.waitFor({ state: 'hidden' });
      }
    }
  }
  // Desktop rows: hover is quieter than selection, and focus draws one ring inside the row.
  await p.setViewportSize({ width: 1440, height: 900 });
  const row = nav.getByRole('button', { name: 'Backlog', exact: true });
  const background = locator => locator.evaluate(e => getComputedStyle(e).backgroundColor);
  await row.hover();
  await p.waitForTimeout(300);
  assert.notEqual(await background(row), await background(nav.locator('[aria-current="page"]')));
  await nav.getByRole('button', { name: 'Activity', exact: true }).focus();
  await p.keyboard.press('Tab');
  const focus = await row.evaluate(e => {
    const s = getComputedStyle(e);
    return { focused: e === document.activeElement, shadow: s.boxShadow, offset: parseFloat(s.outlineOffset) };
  });
  assert.deepEqual(focus, { focused: true, shadow: 'none', offset: -3 });

  // Controls are compact with a mouse and never below 44px on a phone, including in table rows.
  await nav.getByRole('button', { name: 'Library', exact: true }).click();
  const heights = () => p.locator('main').locator('[data-slot=button], [data-slot=input], [data-slot=select-trigger], [data-slot=toggle-group-item]')
    .evaluateAll(all => all.filter(e => e.offsetHeight).map(e => e.offsetHeight));
  await p.getByLabel('Search games', { exact: true }).waitFor();
  assert.ok(Math.max(...await heights()) <= 36, `desktop controls reach ${Math.max(...await heights())}px`);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(400); // Filters animate to their touch size when the window changes.
  assert.ok(Math.min(...await heights()) >= 44, `phone controls shrink to ${Math.min(...await heights())}px`);

  assert.deepEqual(ui.errors, []);
  console.log('Sidebar navigation: selection visible without hover; phone sheet opens, navigates and closes at 390px and 320px.');
} finally {
  await ui.close();
}
