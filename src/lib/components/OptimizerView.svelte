<script lang="ts">
  import * as Collapsible from "#lib/components/ui/collapsible/index.js";
  import * as Card from "#lib/components/ui/card/index.js";
  import { Slider } from "#lib/components/ui/slider/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import MeanValue from "./MeanValue.svelte";
  import * as Table from "#lib/components/ui/table/index.js";

  import { onDestroy, untrack } from "svelte";
  import type { SteamData, Game, Achievement } from "../../types";
  import { optimize } from "../optimizer";
  import {
    impactCalculator,
    itemKey,
    lockedItems,
    projectAverage,
    type PlanItem,
  } from "../plan";
  import { averageCompletion, flooredRate } from "../steam";
  import { compareNames } from "../derive";
  let {
    data,
    items,
    onAdd,
    onGame,
    preferences = {},
    onPreferences = () => {},
  }: {
    data: SteamData;
    items: PlanItem[];
    onAdd: (items: PlanItem[]) => void;
    onGame: (appid: number) => void;
    preferences?: { optimizerFloor?: number; optimizerTarget?: number };
    onPreferences?: (patch: {
      optimizerFloor: number;
      optimizerTarget: number;
    }) => void;
  } = $props();
  const base = $derived(averageCompletion(data.games));
  const projection = $derived(projectAverage(data.games, items));
  const opt = $derived(optimize(data.games));
  const keys = $derived(new Set(items.map(itemKey)));
  const gameMap = $derived(
    new Map(data.games.map((game) => [game.appid, game])),
  );
  // Saving writes the whole library, so slider moves stay here until they settle.
  type Settings = { optimizerFloor: number; optimizerTarget: number };
  let moved = $state.raw<Settings | null>(null);
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  const floor = $derived(
    moved?.optimizerFloor ?? preferences.optimizerFloor ?? 25,
  );
  const target = $derived(
    moved?.optimizerTarget ?? preferences.optimizerTarget ?? base.displayed,
  );
  function move(patch: Partial<Settings>) {
    moved = { optimizerFloor: floor, optimizerTarget: target, ...patch };
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    if (moved) onPreferences(moved);
  }
  $effect(() => {
    // Saved settings take over again once they arrive, unless a newer move is waiting.
    void preferences;
    untrack(() => {
      if (saveTimer === undefined) moved = null;
    });
  });
  onDestroy(() => {
    if (saveTimer !== undefined) save();
  });
  function asItems(game: Game, achievements: Achievement[]): PlanItem[] {
    return achievements.map((a) => ({
      kind: "achievement",
      appid: game.appid,
      game: game.name,
      apiName: a.api_name,
      name: a.name,
    }));
  }
  function planned(candidates: PlanItem[]) {
    return (
      candidates.length > 0 &&
      candidates.every((item) => keys.has(itemKey(item)))
    );
  }
  function add(candidates: PlanItem[]) {
    onAdd(candidates.filter((item) => !keys.has(itemKey(item))));
  }
  const impactOf = $derived(impactCalculator(data.games));
  function impact(game: Game, added: number) {
    const n = impactOf(game, added);
    return `${n >= 0 ? "+" : ""}${n.toFixed(2)}`;
  }
  const finder = $derived.by(() =>
    data.games
      .filter((g) => g.has_achievements && g.achievements_total > 0)
      .map((game) => {
        const candidates = game.achievements.filter(
          (a) =>
            !a.unlocked &&
            a.global_completion_rate_pct != null &&
            a.global_completion_rate_pct >= floor,
        );
        return {
          game,
          candidates: asItems(game, candidates),
          current: flooredRate(
            game.achievements_unlocked,
            game.achievements_total,
          ),
          reach: flooredRate(
            game.achievements_unlocked + candidates.length,
            game.achievements_total,
          ),
        };
      })
      .filter(
        (row) =>
          row.current < target && row.reach >= target && row.candidates.length,
      )
      .sort(
        (a, b) => b.reach - a.reach || compareNames(a.game.name, b.game.name),
      ),
  );
  // Most libraries match dozens of games; start with the best and let the rest be opened.
  const FINDER_ROWS = 10;
  let showAll = $state(false);
  const shownMatches = $derived(
    showAll ? finder : finder.slice(0, FINDER_ROWS),
  );
  const nextUnlocks = $derived(
    opt.started.slice(0, 18).flatMap((suggestion) => {
      const game = gameMap.get(suggestion.appid)!;
      const achievement =
        game.achievements.find((a) => a.api_name === suggestion.easiestApi) ??
        game.achievements.find((a) => !a.unlocked);
      return achievement
        ? [{ game, achievement, suggestion, candidates: asItems(game, [achievement]) }]
        : [];
    }),
  );
  const easy = $derived(
    data.games
      .flatMap((game) =>
        game.achievements
          .filter((a) => !a.unlocked && a.global_completion_rate_pct != null)
          .map((achievement) => ({ game, achievement })),
      )
      .sort(
        (a, b) =>
          b.achievement.global_completion_rate_pct! -
          a.achievement.global_completion_rate_pct!,
      )
      .slice(0, 24),
  );
</script>

<section class="optimizer">
  <Card.Root layout="padded" class="optimizer-summary">
    <div><small>Current average</small><strong>{base.displayed}%</strong></div>
    <span class="arrow" aria-hidden="true">→</span>
    <div>
      <small>With your plan</small><strong class="accent"
        >{projection.displayed}%</strong
      >
    </div>
    <p>
      Exact mean <MeanValue value={base.mean} /> →
      <strong class="inline"><MeanValue value={projection.mean} /></strong><br /><span
        >{projection.mean - base.mean >= 0 ? "+" : ""}{(
          projection.mean - base.mean
        ).toFixed(2)} points · {items.length} planned achievement{items.length === 1
          ? ""
          : "s"}</span
      >
    </p>
  </Card.Root>

  <div class="columns">
    <Card.Root>
      <Card.Header>
        <Card.Title><h2>Almost perfect</h2></Card.Title>
        <Card.Description>Games a few unlocks from 100%.</Card.Description>
        <Card.Action class="count">{opt.nearPerfect.length} games</Card.Action>
      </Card.Header>
      <Card.Content>
        {#each opt.nearPerfect as suggestion (suggestion.appid)}
          {@const game = gameMap.get(suggestion.appid)!}
          {@const candidates = lockedItems(game)}
          <article class="suggestion">
            <div class="suggestion-head">
              <div class="body">
                <Button
                  variant="link"
                  class="game"
                  onclick={() => onGame(game.appid)}>{game.name}</Button
                >
                <p>{suggestion.remaining} left · {suggestion.nowPct}% complete</p>
              </div>
              <span class="impact">{impact(game, candidates.length)}</span>
              <Button
                variant="outline"
                disabled={planned(candidates) || !candidates.length}
                onclick={() => add(candidates)}
                >{planned(candidates) ? "✓ Planned" : "+ Finish"}</Button
              >
            </div>
            <Table.Root class="remaining">
              <Table.Header class="sr-only">
                <Table.Row>
                  <Table.Head>Locked achievement</Table.Head>
                  <Table.Head>Global unlock rate</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {#each game.achievements.filter((a) => !a.unlocked) as a (a.api_name)}
                  <Table.Row>
                    <Table.Cell>{a.name}</Table.Cell>
                    <Table.Cell class="text-right"
                      >{a.global_completion_rate_pct == null
                        ? "—"
                        : `${a.global_completion_rate_pct.toFixed(1)}%`}</Table.Cell
                    >
                  </Table.Row>
                {/each}
              </Table.Body>
            </Table.Root>
          </article>
        {:else}<p class="empty">No almost-perfect games.</p>{/each}
      </Card.Content>
    </Card.Root>

    <Card.Root>
      <Card.Header>
        <Card.Title><h2>Best next unlocks</h2></Card.Title>
        <Card.Description>The easiest next achievement in games you’ve started.</Card.Description>
      </Card.Header>
      <Card.Content class="responsive-data">
        {#if nextUnlocks.length}
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Game</Table.Head>
                <Table.Head class="text-right">Impact</Table.Head>
                <Table.Head><span class="sr-only">Plan</span></Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each nextUnlocks as { game, achievement, suggestion, candidates } (game.appid)}
                <Table.Row>
                  <Table.Cell>
                    <Button
                      variant="link"
                      class="game"
                      onclick={() => onGame(game.appid)}>{game.name}</Button
                    >
                    <p class="detail">
                      {achievement.name} · {suggestion.unlocked}/{suggestion.total}
                    </p>
                  </Table.Cell>
                  <Table.Cell data-label="Impact" class="impact text-right"
                    >{impact(game, candidates.length)}</Table.Cell
                  >
                  <Table.Cell class="text-right">
                    <Button
                      variant="outline"
                      disabled={planned(candidates)}
                      onclick={() => add(candidates)}
                      >{planned(candidates) ? "✓ Planned" : "Add to plan"}</Button
                    >
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        {:else}<p class="empty">No next unlocks found.</p>{/if}
      </Card.Content>
    </Card.Root>
  </div>

  <Card.Root>
    <Card.Header>
      <Card.Title><h2>Find your next game</h2></Card.Title>
      <Card.Description
        >Global unlock rates are a guide, not a difficulty rating.</Card.Description
      >
      <Card.Action class="count">{finder.length} matches</Card.Action>
    </Card.Header>
    <Card.Content class="responsive-data">
      <div class="sliders">
        <div class="slider-field">
          <Label>Minimum global unlock rate <b>{floor}%</b></Label><Slider
            type="single"
            id="rarity-floor"
            aria-label="Minimum global unlock rate"
            min={0}
            max={100}
            value={floor}
            onValueChange={(value: number) => move({ optimizerFloor: value })}
            class="min-h-(--control) mt-2"
          />
        </div>
        <div class="slider-field">
          <Label>Target game completion <b>{target}%</b></Label><Slider
            type="single"
            id="completion-target"
            aria-label="Target game completion"
            min={0}
            max={100}
            value={target}
            onValueChange={(value: number) => move({ optimizerTarget: value })}
            class="min-h-(--control) mt-2"
          />
        </div>
        <Button variant="outline" onclick={() => move({ optimizerTarget: base.displayed })}
          >Use my average</Button
        >
      </div>
      {#if finder.length}
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>Game</Table.Head>
              <Table.Head class="text-right">Impact</Table.Head>
              <Table.Head><span class="sr-only">Plan</span></Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each shownMatches as { game, candidates, current, reach } (game.appid)}
              <Table.Row>
                <Table.Cell>
                  <Button
                    variant="link"
                    class="game"
                    onclick={() => onGame(game.appid)}>{game.name}</Button
                  >
                  <p class="detail">
                    {current}% → {reach}% · {candidates.length} qualifying achievements
                  </p>
                </Table.Cell>
                <Table.Cell data-label="Impact" class="impact text-right"
                  >{impact(game, candidates.length)}</Table.Cell
                >
                <Table.Cell>
                  <div class="controls">
                    <Button
                      variant="outline"
                      disabled={planned(candidates)}
                      onclick={() => add(candidates)}
                      >{planned(candidates) ? "✓ Planned" : "+ Reach target"}</Button
                    ><Button
                      variant="outline"
                      disabled={planned(lockedItems(game))}
                      onclick={() => add(lockedItems(game))}>Plan 100%</Button
                    >
                  </div>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
        {#if finder.length > FINDER_ROWS}
          <Button
            variant="outline"
            class="mt-3"
            aria-expanded={showAll}
            onclick={() => (showAll = !showAll)}
            >{showAll ? "Show fewer" : `Show all ${finder.length}`}</Button
          >
        {/if}
      {:else}<p class="empty">Lower either threshold to find more games.</p>{/if}
    </Card.Content>
  </Card.Root>

  <Card.Root>
    <Card.Header>
      <Card.Title><h2>Common achievements still locked</h2></Card.Title>
      <Card.Description>Achievements most players have, that you don’t yet.</Card.Description>
      <Card.Action class="count">Top {easy.length}</Card.Action>
    </Card.Header>
    <Card.Content class="responsive-data">
      {#if easy.length}
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>Achievement</Table.Head>
              <Table.Head class="text-right">Players</Table.Head>
              <Table.Head class="text-right">Impact</Table.Head>
              <Table.Head><span class="sr-only">Plan</span></Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each easy as { game, achievement } (`${game.appid}:${achievement.api_name}`)}
              {@const candidates = asItems(game, [achievement])}
              <Table.Row>
                <Table.Cell>
                  <strong class="achievement-name">{achievement.name}</strong>
                  <Button
                    variant="link"
                    class="game secondary"
                    onclick={() => onGame(game.appid)}>{game.name}</Button
                  >
                </Table.Cell>
                <Table.Cell data-label="Players" class="text-right"
                  >{achievement.global_completion_rate_pct!.toFixed(1)}%</Table.Cell
                >
                <Table.Cell data-label="Impact" class="impact text-right"
                  >{impact(game, candidates.length)}</Table.Cell
                >
                <Table.Cell class="text-right">
                  <Button
                    variant="outline"
                    disabled={planned(candidates)}
                    onclick={() => add(candidates)}
                    >{planned(candidates) ? "✓ Planned" : "Add to plan"}</Button
                  >
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      {:else}<p class="empty">No locked achievements with global rates.</p>{/if}
    </Card.Content>
  </Card.Root>

  <Collapsible.Root
    ><Collapsible.Trigger class="min-h-(--control) text-sm text-primary underline"
      >How projections work</Collapsible.Trigger
    ><Collapsible.Content class="muted text-sm"
      >Individual impacts use your current library. The projection combines your
      plan using Steam’s rounded-down game averages.</Collapsible.Content
    ></Collapsible.Root
  >
</section>

<style>
  .optimizer {
    display: grid;
    gap: 16px;
  }
  :global(.optimizer-summary) {
    display: flex;
    align-items: center;
    gap: 24px;
    flex-direction: row;
    flex-wrap: wrap;
  }
  :global(.optimizer-summary) small {
    display: block;
    font-size: 14px;
    letter-spacing: normal;
    color: var(--muted-foreground);
  }
  :global(.optimizer-summary) strong {
    display: block;
    font-size: 24px;
    letter-spacing: -0.5px;
    margin-top: 2px;
  }
  :global(.optimizer-summary) p {
    margin-left: auto;
    font-size: 14px;
    line-height: 1.8;
  }
  :global(.optimizer-summary) p strong.inline {
    display: inline;
    font-size: inherit;
    letter-spacing: normal;
    margin: 0;
  }
  :global(.optimizer-summary) p span {
    color: var(--muted-foreground);
  }
  :global(.accent),
  .optimizer :global(.impact) {
    color: var(--primary);
    font-variant-numeric: tabular-nums;
  }
  .arrow {
    color: var(--muted-foreground);
    font-size: 20px;
  }
  .columns {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    align-items: start;
  }
  .optimizer :global(.count) {
    font-size: 14px;
    color: var(--muted-foreground);
  }
  .suggestion {
    padding: 10px 0;
    border-top: 1px solid var(--border);
  }
  .suggestion-head {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .body {
    flex: 1;
    min-width: 0;
  }
  .optimizer :global(.game) {
    padding: 0;
    height: auto;
    min-height: 0;
    color: inherit;
    font-size: 14px;
    font-weight: 600;
    text-align: left;
    justify-content: flex-start;
  }
  .optimizer :global(.game.secondary) {
    display: block;
    font-weight: 400;
    color: var(--muted-foreground);
  }
  .body p,
  .detail {
    font-size: 14px;
    line-height: 1.5;
    color: var(--muted-foreground);
    margin: 2px 0 0;
    white-space: normal;
  }
  .achievement-name {
    display: block;
    font-size: 14px;
  }
  .optimizer :global(.remaining) {
    margin-top: 4px;
    color: var(--muted-foreground);
  }
  .optimizer :global(.remaining tr) {
    border: 0;
  }
  .optimizer :global(.remaining td) {
    padding-block: 2px;
  }
  .sliders {
    display: flex;
    gap: 28px;
    align-items: center;
    margin-bottom: 16px;
  }
  .slider-field {
    flex: 1;
    min-width: 0;
  }
  .sliders :global(label) {
    font-size: 14px;
  }
  .sliders b {
    margin-left: auto;
  }
  .controls {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }
  .empty {
    font-size: 14px;
    color: var(--muted-foreground);
    padding: 20px 0;
  }

  @media (max-width: 1000px) {
    .columns {
      grid-template-columns: 1fr;
    }
  }
  /* Matches the global breakpoint where .responsive-data rows stack. */
  @media (max-width: 700px) {
    .optimizer :global(.responsive-data td) {
      text-align: left;
    }
  }
  @media (max-width: 650px) {
    :global(.optimizer-summary) {
      gap: 16px;
    }
    :global(.optimizer-summary) p {
      width: 100%;
      margin: 0;
    }
    .sliders {
      align-items: stretch;
      flex-direction: column;
    }
    .controls {
      justify-content: flex-start;
      flex-wrap: wrap;
    }
  }
</style>
