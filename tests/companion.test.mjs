// Day keys, weekdays and hours use local time; pin it so results are stable.
process.env.TZ = 'UTC';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
async function moduleUrl(file, deps = {}) {
  let { outputText } = ts.transpileModule(await readFile(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
  });
  for (const [name, url] of Object.entries(deps)) outputText = outputText.replace(`'${name}'`, JSON.stringify(url));
  return `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`;
}
const steam = await moduleUrl('../src/lib/steam.ts');
const { recentPlay, activity, backlog, daysSincePlayed } = await import(await moduleUrl('../src/lib/companion.ts', { './steam': steam }));

const asOf = '2026-07-14T12:00:00Z';
const ach = (name, unlock_time) => ({ api_name: name, name, description: null, unlocked: !!unlock_time, unlock_time, global_completion_rate_pct: 10, icon: null, icon_gray: null });
function game(appid, name, fields = {}) {
  return {
    appid, name, playtime_forever_min: 0, playtime_forever_hours: 0, playtime_2weeks_min: 0,
    playtime_windows_min: 0, playtime_mac_min: 0, playtime_linux_min: 0, last_played: null,
    has_achievements: false, achievements_total: 0, achievements_unlocked: 0, completion_rate_pct: null,
    achievements: [], ...fields
  };
}
const library = games => ({ collected_at: asOf, steamid64: '1', player: {}, totals: {}, games });

test('last two weeks ranks games by minutes and shares the total', () => {
  const r = recentPlay(library([
    game(1, 'A', { playtime_2weeks_min: 30 }),
    game(2, 'B', { playtime_2weeks_min: 90, has_achievements: true, achievements_total: 3, achievements_unlocked: 2 }),
    game(3, 'C')
  ]));
  assert.equal(r.totalMinutes, 120);
  assert.deepEqual(r.games.map(g => g.game.name), ['B', 'A']);
  assert.equal(r.games[0].share, 75);
  assert.equal(r.games[0].completion, 66);
  assert.equal(r.games[1].completion, null);
});

test('activity finds streaks, busiest days, weekday/hour patterns and monthly focus', () => {
  const a = activity(library([
    game(1, 'Alpha', { achievements: [
      ach('a1', '2026-07-01T09:00:00Z'), ach('a2', '2026-07-02T09:30:00Z'), ach('a3', '2026-07-03T21:00:00Z'),
      ach('a4', '2026-07-03T22:00:00Z'), ach('locked', null)
    ] }),
    game(2, 'Beta', { achievements: [ach('b1', '2026-07-03T23:00:00Z'), ach('b2', '2026-05-10T10:00:00Z'), ach('b3', '2026-05-12T10:00:00Z')] })
  ]));
  assert.equal(a.total, 7);
  assert.equal(a.last30Days, 5);
  assert.equal(a.activeDays, 5);
  assert.deepEqual(a.longestStreak, { days: 3, start: '2026-07-01', end: '2026-07-03' });
  assert.deepEqual(a.busiestDays[0], { day: '2026-07-03', count: 3, topGame: 'Alpha', topAppid: 1 });
  // 2026-07-01 is a Wednesday; weekdays are Monday first.
  assert.equal(a.weekdays[2], 1);
  assert.equal(a.weekdays.reduce((s, n) => s + n), 7);
  assert.equal(a.hours[9], 2);
  assert.deepEqual(a.focus.map(f => [f.month, f.topGame, f.total]), [['2026-07', 'Alpha', 5], ['2026-05', 'Beta', 2]]);
  assert.equal(a.focus[0].share, 80);
  assert.equal(a.recent[0].name, 'b1');
});

test('activity is empty without dated unlocks', () => {
  const a = activity(library([game(1, 'A')]));
  assert.equal(a.total, 0);
  assert.deepEqual(a.longestStreak, { days: 0, start: null, end: null });
  assert.deepEqual(a.focus, []);
});

test('backlog sorts games into never launched, brief, close but cold and abandoned', () => {
  const day = n => new Date(Date.parse(asOf) - n * 86_400_000).toISOString();
  const b = backlog(library([
    game(1, 'Unplayed'),
    game(2, 'Brief', { playtime_forever_min: 20, last_played: day(400) }),
    game(3, 'Close', { playtime_forever_min: 600, last_played: day(120), has_achievements: true, achievements_total: 10, achievements_unlocked: 8 }),
    game(4, 'Dropped', { playtime_forever_min: 300, last_played: day(365), has_achievements: true, achievements_total: 10, achievements_unlocked: 2 }),
    game(5, 'Done', { playtime_forever_min: 300, last_played: day(365), has_achievements: true, achievements_total: 2, achievements_unlocked: 2 }),
    game(6, 'Current', { playtime_forever_min: 300, last_played: day(3) }),
    game(7, 'Undated', { playtime_forever_min: 300 })
  ]));
  assert.deepEqual(b.neverLaunched.map(r => r.game.name), ['Unplayed']);
  assert.deepEqual(b.triedBriefly.map(r => r.game.name), ['Brief']);
  assert.deepEqual(b.closeButCold.map(r => r.game.name), ['Close']);
  assert.deepEqual(b.abandoned.map(r => r.game.name), ['Dropped']);
  assert.equal(b.unknownLastPlayed, 1);
  assert.equal(daysSincePlayed(game(8, 'x', { last_played: day(10) }), Date.parse(asOf)), 10);
});
