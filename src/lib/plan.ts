import type { Game, SteamData } from '../types';
import { flooredRate, averageCompletion, countedGames, type AverageResult } from './steam';

// A plan is a flat set of individual achievement moves. "Take a game to 100%"
// is just every one of its locked achievements added at once (see lockedItems),
// so a planned game shows each box ticked and any single one can be dropped.
export type PlanItem = {
  kind: 'achievement';
  appid: number;
  game: string;
  apiName: string;
  name: string;
};

export function itemKey(i: PlanItem): string {
  return `a:${i.appid}:${i.apiName}`;
}

/** Every locked achievement of a game as individual plan items — the "check all" set. */
export function lockedItems(g: Game): PlanItem[] {
  return g.achievements
    .filter((a) => !a.unlocked)
    .map((a) => ({
      kind: 'achievement' as const,
      appid: g.appid,
      game: g.name,
      apiName: a.api_name,
      name: a.name
    }));
}

// --- projection -----------------------------------------------------------

/** Resulting unlocked-count per appid once the plan is applied. */
function projectedUnlocked(games: Game[], items: PlanItem[]): Map<number, number> {
  const added = new Map<number, Set<string>>();
  for (const it of items) {
    let s = added.get(it.appid);
    if (!s) {
      s = new Set();
      added.set(it.appid, s);
    }
    s.add(it.apiName);
  }
  const out = new Map<number, number>();
  for (const g of games) {
    const targets = added.get(g.appid);
    const valid = g.achievements.filter((a) => !a.unlocked && targets?.has(a.api_name)).length;
    out.set(g.appid, Math.min(g.achievements_total, g.achievements_unlocked + valid));
  }
  return out;
}

export function projectGames(games: Game[], items: PlanItem[]): Game[] {
  if (items.length === 0) return games;
  const pu = projectedUnlocked(games, items);
  return games.map((g) => {
    const u = pu.get(g.appid);
    return u == null || u === g.achievements_unlocked ? g : { ...g, achievements_unlocked: u };
  });
}

export function projectAverage(games: Game[], items: PlanItem[]): AverageResult {
  return averageCompletion(projectGames(games, items));
}

/**
 * Marginal points added to the average by unlocking ONE more achievement in each
 * game, given the current plan. O(1) per game after one pass — this is what keeps
 * the Achievements list's Impact column live as the plan changes.
 */
export function computeImpactByApp(games: Game[], items: PlanItem[]): Map<number, number> {
  const projected = projectGames(games, items);
  const counted = projected.filter((g) => g.has_achievements && g.achievements_unlocked >= 1);
  const n = counted.length;
  let sum = 0;
  for (const g of counted) sum += flooredRate(g.achievements_unlocked, g.achievements_total);
  const mean = n ? sum / n : 0;

  const map = new Map<number, number>();
  for (const g of projected) {
    if (!g.has_achievements) continue;
    const pu = g.achievements_unlocked;
    const t = g.achievements_total;
    if (pu >= t) {
      map.set(g.appid, 0);
      continue;
    }
    if (pu >= 1) {
      const delta = flooredRate(pu + 1, t) - flooredRate(pu, t);
      map.set(g.appid, n ? delta / n : 0);
    } else {
      // Starting a new game adds it to the counted set (denominator + 1).
      const newMean = (sum + flooredRate(1, t)) / (n + 1);
      map.set(g.appid, newMean - mean);
    }
  }
  return map;
}

/** General marginal impact of adding one candidate move on top of the current plan. */
export function marginalImpact(games: Game[], items: PlanItem[], candidate: PlanItem): number {
  return marginalImpactMany(games, items, [candidate]);
}

/** Marginal impact of adding a whole set of moves on top of the current plan. */
export function marginalImpactMany(
  games: Game[],
  items: PlanItem[],
  candidates: PlanItem[]
): number {
  if (candidates.length === 0) return 0;
  const before = projectAverage(games, items).mean;
  const after = projectAverage(games, [...items, ...candidates]).mean;
  return after - before;
}

/**
 * Points added to the average by unlocking `added` more achievements in one game.
 * Totals the library once, so each call is constant time however many rows ask.
 */
export function impactCalculator(games: Game[]): (game: Game, added: number) => number {
  let sum = 0;
  let n = 0;
  for (const g of countedGames(games)) {
    sum += flooredRate(g.achievements_unlocked, g.achievements_total);
    n++;
  }
  return (game, added) => {
    if (!game.has_achievements || added <= 0) return 0;
    const unlocked = game.achievements_unlocked;
    const after = flooredRate(
      Math.min(game.achievements_total, unlocked + added),
      game.achievements_total
    );
    if (unlocked >= 1) return (after - flooredRate(unlocked, game.achievements_total)) / n;
    // Starting a game adds it to the average.
    return (sum + after) / (n + 1) - (n ? sum / n : 0);
  };
}

// --- export / import ------------------------------------------------------

export function toMarkdown(data: SteamData, items: PlanItem[]): string {
  const base = averageCompletion(data.games);
  const proj = projectAverage(data.games, items);
  const gameById = new Map(data.games.map((g) => [g.appid, g]));

  const groups = new Map<number, PlanItem[]>();
  for (const it of items) {
    const arr = groups.get(it.appid) ?? [];
    arr.push(it);
    groups.set(it.appid, arr);
  }

  const persona = data.player.persona_name ?? data.steamid64;
  const pts = proj.mean - base.mean;
  const lines: string[] = [
    `# Achievement plan — ${persona}`,
    '',
    `Current average: ${base.displayed}%  →  Projected: ${proj.displayed}%  ` +
      `(${pts >= 0 ? '+' : ''}${pts.toFixed(2)} pts, ${items.length} move${items.length === 1 ? '' : 's'})`,
    ''
  ];

  for (const [appid, its] of groups) {
    const g = gameById.get(appid);
    if (!g) continue;
    const apis = new Set(its.map((i) => i.apiName));
    const targets = g.achievements.filter((a) => !a.unlocked && apis.has(a.api_name));
    const from = g.achievements_unlocked;
    const to = Math.min(g.achievements_total, from + targets.length);
    const target =
      to === g.achievements_total
        ? '100%'
        : `${from}/${g.achievements_total} → ${to}/${g.achievements_total}`;
    lines.push(`## ${g.name} — ${target}`);
    for (const a of targets) {
      const r = a.global_completion_rate_pct;
      lines.push(`- [ ] **${a.name}**${r != null ? `   (${Number(r.toFixed(1))}% global)` : ''}`);
      const desc = a.description?.trim();
      if (desc) lines.push(`      ${desc}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function toJson(data: SteamData, items: PlanItem[]): string {
  return JSON.stringify(
    { app: 'achievement-atlas', version: 1, steamid64: data.steamid64, items },
    null,
    2
  );
}

export function parsePlanJson(text: string, expectedSteamID?: string): PlanItem[] {
  const obj: unknown = JSON.parse(text);
  if (expectedSteamID !== undefined) {
    if (!obj || typeof obj !== 'object') throw new Error('Not an Achievement Atlas plan file.');
    const wrapper = obj as Record<string, unknown>;
    if (
      wrapper.app !== 'achievement-atlas' ||
      wrapper.version !== 1 ||
      wrapper.steamid64 !== expectedSteamID
    )
      throw new Error('This plan is for a different profile or an unsupported version.');
    return validatePlanItems(wrapper.items);
  }
  const items = obj && typeof obj === 'object' ? (obj as { items?: unknown }).items : undefined;
  if (!Array.isArray(items)) throw new Error('Not an Achievement Atlas plan file.');
  const valid: PlanItem[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const i = raw as Record<string, unknown>;
    if (!Number.isSafeInteger(i.appid) || (i.appid as number) <= 0 || typeof i.game !== 'string')
      continue;
    if (i.kind === 'achievement' && typeof i.apiName === 'string' && typeof i.name === 'string')
      valid.push({
        kind: 'achievement',
        appid: i.appid as number,
        game: i.game,
        apiName: i.apiName,
        name: i.name
      });
  }
  return valid;
}

// --- storage --------------------------------------------------------------

const storageKey = (sid: string) => `achievement-atlas:plan:${sid}`;

export function loadPlan(sid: string): PlanItem[] {
  try {
    const raw = localStorage.getItem(storageKey(sid));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsePlanJson(JSON.stringify({ items: parsed })) : [];
  } catch {
    return [];
  }
}

export function savePlan(sid: string, items: PlanItem[]): void {
  try {
    localStorage.setItem(storageKey(sid), JSON.stringify(items));
  } catch {
    /* ignore quota */
  }
}

/** Strict parser for versioned backups; the permissive legacy parser remains explicit. */
export function validatePlanItems(value: unknown): PlanItem[] {
  if (!Array.isArray(value) || value.length > 50000) throw new Error('Invalid plan entries.');
  const seen = new Set<string>();
  return value.map((raw) => {
    if (!raw || typeof raw !== 'object') throw new Error('Invalid plan target.');
    const i = raw as Record<string, unknown>;
    if (
      i.kind !== 'achievement' ||
      !Number.isSafeInteger(i.appid) ||
      (i.appid as number) <= 0 ||
      (i.appid as number) > 2147483647 ||
      typeof i.game !== 'string' ||
      i.game.length > 2048 ||
      typeof i.name !== 'string' ||
      i.name.length > 2048 ||
      typeof i.apiName !== 'string' ||
      !i.apiName.length ||
      i.apiName.length > 512
    )
      throw new Error('Invalid plan target.');
    const item: PlanItem = {
      kind: 'achievement',
      appid: i.appid as number,
      game: i.game,
      name: i.name,
      apiName: i.apiName
    };
    const key = itemKey(item);
    if (seen.has(key)) throw new Error('Duplicate plan target.');
    seen.add(key);
    return item;
  });
}
export function planItemStatus(
  data: SteamData,
  item: PlanItem
): 'active' | 'completed' | 'inactive' {
  const achievement = data.games
    .find((g) => g.appid === item.appid)
    ?.achievements.find((a) => a.api_name === item.apiName);
  return !achievement ? 'inactive' : achievement.unlocked ? 'completed' : 'active';
}
