// Library summaries for the Last two weeks, Activity and Backlog pages.
// Every "recent" figure is measured from the library's collection time, not from
// today, so an older file still describes the fortnight it was collected in.
import type { Game, SteamData } from '../types';
import { flooredRate } from './steam';

const DAY = 86_400_000;

/** Floored completion percentage, or null for games without achievements. */
export function completionOf(game: Game): number | null {
  return game.has_achievements && game.achievements_total > 0
    ? flooredRate(game.achievements_unlocked, game.achievements_total)
    : null;
}

/** Whole days between a game's last play and the collection time; null when unknown. */
export function daysSincePlayed(game: Game, asOf: number): number | null {
  if (!game.last_played) return null;
  return Math.max(0, Math.floor((asOf - Date.parse(game.last_played)) / DAY));
}

// --- Last two weeks ---------------------------------------------------------

export interface RecentGame {
  game: Game;
  minutes: number;
  /** Share of all play in the two weeks, 0–100. */
  share: number;
  completion: number | null;
}

export interface RecentPlay {
  games: RecentGame[];
  totalMinutes: number;
}

export function recentPlay(data: SteamData): RecentPlay {
  const played = data.games.filter((g) => g.playtime_2weeks_min > 0);
  const totalMinutes = played.reduce((sum, g) => sum + g.playtime_2weeks_min, 0);
  const games = played
    .map((game) => ({
      game,
      minutes: game.playtime_2weeks_min,
      share: totalMinutes ? (100 * game.playtime_2weeks_min) / totalMinutes : 0,
      completion: completionOf(game)
    }))
    .sort((a, b) => b.minutes - a.minutes || a.game.name.localeCompare(b.game.name));
  return { games, totalMinutes };
}

// --- Achievement activity ---------------------------------------------------

export interface UnlockEvent {
  appid: number;
  game: string;
  name: string;
  icon: string | null;
  time: number;
}

export interface BusyDay {
  day: string; // YYYY-MM-DD, local time
  count: number;
  topGame: string;
  topAppid: number;
}

export interface MonthFocus {
  month: string; // YYYY-MM, local time
  total: number;
  topGame: string;
  topAppid: number;
  topCount: number;
  /** The top game's share of the month's unlocks, 0–100. */
  share: number;
}

export interface Streak {
  days: number;
  start: string | null;
  end: string | null;
}

export interface Activity {
  total: number;
  last30Days: number;
  activeDays: number;
  longestStreak: Streak;
  busiestDays: BusyDay[];
  /** Unlocks per weekday, Monday first. */
  weekdays: number[];
  /** Unlocks per hour of the day, 0–23. */
  hours: number[];
  focus: MonthFocus[];
  recent: UnlockEvent[];
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Local calendar day of a timestamp, as YYYY-MM-DD. */
export function dayKey(time: number): string {
  const d = new Date(time);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const dayNumber = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
};

export function unlockEvents(data: SteamData): UnlockEvent[] {
  return data.games
    .flatMap((g) =>
      g.achievements
        .filter((a) => a.unlocked && a.unlock_time)
        .map((a) => ({
          appid: g.appid,
          game: g.name,
          name: a.name,
          icon: a.icon,
          time: Date.parse(a.unlock_time!)
        }))
    )
    .filter((e) => Number.isFinite(e.time))
    .sort((a, b) => b.time - a.time);
}

function topEntry(counts: Map<string, number>): [string, number] {
  let best: [string, number] = ['', 0];
  for (const entry of counts) {
    if (entry[1] > best[1] || (entry[1] === best[1] && entry[0] < best[0])) best = entry;
  }
  return best;
}

export function activity(data: SteamData, recentCount = 10): Activity {
  const events = unlockEvents(data);
  const asOf = Date.parse(data.collected_at);
  const weekdays = Array(7).fill(0);
  const hours = Array(24).fill(0);
  const days = new Map<string, Map<string, number>>();
  const months = new Map<string, { total: number; games: Map<string, number> }>();
  const appids = new Map<string, number>();

  for (const e of events) {
    const d = new Date(e.time);
    weekdays[(d.getDay() + 6) % 7]++;
    hours[d.getHours()]++;
    const day = dayKey(e.time);
    const perDay = days.get(day) ?? new Map<string, number>();
    perDay.set(e.game, (perDay.get(e.game) ?? 0) + 1);
    days.set(day, perDay);
    const month = day.slice(0, 7);
    const perMonth = months.get(month) ?? { total: 0, games: new Map<string, number>() };
    perMonth.total++;
    perMonth.games.set(e.game, (perMonth.games.get(e.game) ?? 0) + 1);
    months.set(month, perMonth);
    appids.set(e.game, e.appid);
  }

  // Longest run of consecutive days with at least one unlock.
  const sortedDays = [...days.keys()].sort();
  let longestStreak: Streak = { days: 0, start: null, end: null };
  let runStart = 0;
  for (let i = 0; i < sortedDays.length; i++) {
    if (i > 0 && dayNumber(sortedDays[i]) - dayNumber(sortedDays[i - 1]) !== 1) runStart = i;
    const length = i - runStart + 1;
    if (length > longestStreak.days) {
      longestStreak = { days: length, start: sortedDays[runStart], end: sortedDays[i] };
    }
  }

  const busiestDays = [...days]
    .map(([day, games]) => {
      const topGame = topEntry(games)[0];
      return {
        day,
        count: [...games.values()].reduce((a, b) => a + b, 0),
        topGame,
        topAppid: appids.get(topGame)!
      };
    })
    .sort((a, b) => b.count - a.count || b.day.localeCompare(a.day))
    .slice(0, 5);

  const focus = [...months]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 12)
    .map(([month, { total, games }]) => {
      const [topGame, topCount] = topEntry(games);
      return {
        month,
        total,
        topGame,
        topAppid: appids.get(topGame)!,
        topCount,
        share: (100 * topCount) / total
      };
    });

  return {
    total: events.length,
    last30Days: events.filter((e) => e.time <= asOf && asOf - e.time < 30 * DAY).length,
    activeDays: days.size,
    longestStreak,
    busiestDays,
    weekdays,
    hours,
    focus,
    recent: events.slice(0, recentCount)
  };
}

// --- Backlog ------------------------------------------------------------------

export interface BacklogGame {
  game: Game;
  hours: number;
  completion: number | null;
  daysSince: number | null;
}

export interface Backlog {
  owned: number;
  neverLaunched: BacklogGame[];
  triedBriefly: BacklogGame[];
  closeButCold: BacklogGame[];
  abandoned: BacklogGame[];
  /** Played games Steam reports no last-played date for; left out of the time-based lists. */
  unknownLastPlayed: number;
}

/** Thresholds for the backlog lists, in minutes, days and percent. */
export const BACKLOG_RULES = {
  briefMinutes: 60,
  abandonedMinutes: 120,
  abandonedDays: 180,
  closePercent: 75,
  coldDays: 90
} as const;

export function backlog(data: SteamData): Backlog {
  const asOf = Date.parse(data.collected_at);
  const row = (game: Game): BacklogGame => ({
    game,
    hours: game.playtime_forever_min / 60,
    completion: completionOf(game),
    daysSince: daysSincePlayed(game, asOf)
  });
  const rows = data.games.map(row);
  const byName = (a: BacklogGame, b: BacklogGame) => a.game.name.localeCompare(b.game.name);
  const played = rows.filter((r) => r.game.playtime_forever_min > 0);

  const closeButCold = played
    .filter(
      (r) =>
        r.completion != null &&
        r.completion >= BACKLOG_RULES.closePercent &&
        r.completion < 100 &&
        r.daysSince != null &&
        r.daysSince >= BACKLOG_RULES.coldDays
    )
    .sort((a, b) => b.completion! - a.completion! || byName(a, b));
  const cold = new Set(closeButCold.map((r) => r.game.appid));

  const abandoned = played
    .filter(
      (r) =>
        !cold.has(r.game.appid) &&
        r.game.playtime_forever_min >= BACKLOG_RULES.abandonedMinutes &&
        r.completion !== 100 &&
        r.daysSince != null &&
        r.daysSince >= BACKLOG_RULES.abandonedDays
    )
    .sort((a, b) => b.hours - a.hours || byName(a, b));

  return {
    owned: data.games.length,
    neverLaunched: rows.filter((r) => r.game.playtime_forever_min === 0).sort(byName),
    triedBriefly: played
      .filter((r) => r.game.playtime_forever_min < BACKLOG_RULES.briefMinutes)
      .sort((a, b) => a.hours - b.hours || byName(a, b)),
    closeButCold,
    abandoned,
    unknownLastPlayed: played.filter((r) => r.daysSince == null).length
  };
}
