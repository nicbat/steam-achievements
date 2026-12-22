<script lang="ts">
  import * as Tooltip from '#lib/components/ui/tooltip/index.js';
  import { tick, untrack } from 'svelte';
  import Artwork from './Artwork.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import type { ImportView } from '#lib/import-controller.js';
  let { state: importState }: { state: ImportView } = $props();
  const cp = $derived(importState.checkpoint);
  const pending = $derived(new Set(cp?.operations.map((op) => op.appid) ?? []));
  const active = $derived(new Set(importState.activeGames ?? []));
  const failed = $derived(new Set(cp?.failures.map((f) => f.appid) ?? []));
  const skipped = $derived(
    new Set(cp?.failures.filter((f) => f.code === 'user_skipped').map((f) => f.appid) ?? [])
  );
  const games = $derived(new Map(cp?.candidate?.games.map((game) => [game.appid, game]) ?? []));
  // The wall is a grid of equal rows, so only the rows near the viewport need rendering.
  const GAP = 10;
  const CAPTION = 42;
  let width = $state(0);
  const columns = $derived(Math.max(2, Math.floor((width + GAP) / (116 + GAP))));
  const art = $derived(Math.round((((width || 700) - GAP * (columns - 1)) / columns) * (69 / 184)));
  const row = $derived(art + CAPTION + GAP);
  const rowCount = $derived(Math.ceil((cp?.selected.length ?? 0) / columns));
  const shownRows = $derived(Math.min(rowCount, 3));
  let viewport: HTMLDivElement | undefined = $state();
  let following = $state(true);
  let now = $state(Date.now());
  $effect(() => {
    if (importState.batchStartedAt) {
      now = Date.now();
      const timer = setInterval(() => (now = Date.now()), 1000);
      return () => clearInterval(timer);
    }
  });
  const elapsed = $derived(
    importState.batchStartedAt
      ? Math.max(0, Math.floor((now - importState.batchStartedAt) / 1000))
      : 0
  );
  let scrollTop = $state(0);
  const startRow = $derived(Math.max(0, Math.floor(scrollTop / row) - 1));
  const start = $derived(startRow * columns);
  const visible = $derived(cp?.selected.slice(start, start + (shownRows + 3) * columns) ?? []);
  // Where the games being checked sit in the wall, or null when there are none.
  const current = $derived.by(() => {
    if (!cp || !active.size) return null;
    const places = [...active].map((id) => cp.selected.indexOf(id)).filter((i) => i >= 0);
    if (!places.length) return null;
    return {
      top: Math.floor(Math.min(...places) / columns) * row,
      bottom: (Math.floor(Math.max(...places) / columns) + 1) * row - GAP
    };
  });
  // Covers flash as they finish. Remembered here so scrolling back doesn't replay it.
  let lit = $state(new Set<number>());
  let before = new Set<number>();
  $effect(() => {
    const done = [...before].filter((id) => !active.has(id) && !pending.has(id));
    before = active;
    if (done.length) lit = new Set([...untrack(() => lit), ...done]);
  });
  const height = $derived(shownRows * row - GAP);
  const currentHidden = $derived(
    !!current && (current.top < scrollTop - 1 || current.bottom > scrollTop + height + 1)
  );
  async function follow() {
    following = true;
    await tick();
    if (!current || !viewport) return;
    // Keep the wall still while the current group remains fully visible.
    if (current.top < viewport.scrollTop) viewport.scrollTop = current.top;
    else if (current.bottom > viewport.scrollTop + height)
      viewport.scrollTop = current.bottom - height;
  }
  $effect(() => {
    if (current && following) void follow();
  });
  function status(id: number) {
    if (cp?.blockedOperation?.appid === id) return 'Needs attention';
    if (active.has(id)) return 'Checking';
    if (pending.has(id)) return importState.stage === 'paused' ? 'Waiting to resume' : 'Waiting';
    if (skipped.has(id)) return 'Skipped';
    if (cp?.freshness[id]?.noAchievementSchema) return 'No achievements';
    if (failed.has(id) || cp?.freshness[id]?.progressUnavailable) return 'Some data unavailable';
    return 'Checked';
  }
  function progress(id: number) {
    const game = games.get(id);
    return game?.achievements_total
      ? `${game.achievements_unlocked} / ${game.achievements_total}`
      : 'Checked';
  }
</script>

{#if cp?.selected.length}
  <section aria-label="Game progress" class="import-monitor">
    <div class="flex min-h-8 items-center justify-between gap-2">
      <h3 class="text-sm font-medium">Games</h3>
      {#if currentHidden && !following}<Button variant="ghost" size="sm" onclick={follow}
          >Show current games</Button
        >{:else}<span class="text-xs text-muted-foreground"
          >{importState.stage === 'running'
            ? active.size
              ? `Checking ${active.size} games${elapsed >= 5 ? ` (${elapsed}s)` : ''}`
              : importState.pauseRequested
                ? 'Finishing…'
                : 'Saving progress…'
            : importState.stage === 'complete'
              ? 'Finished'
              : 'Saved progress'}</span
        >{/if}
    </div>
    <!-- Keyboard focus lets keyboard users scroll the game list. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      bind:this={viewport}
      class="import-games"
      style:height={`${height}px`}
      onpointerdown={() => (following = false)}
      onwheel={() => (following = false)}
      ontouchmove={() => (following = false)}
      onkeydown={(event) => {
        if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key))
          following = false;
      }}
      onscroll={(event) => (scrollTop = event.currentTarget.scrollTop)}
      tabindex="0"
      role="region"
      aria-label="Selected games"
    >
      <ul
        bind:clientWidth={width}
        style:height={`${Math.max(0, rowCount * row - GAP)}px`}
        style:grid-template-columns={`repeat(${columns}, minmax(0, 1fr))`}
        style:grid-auto-rows={`${art + CAPTION}px`}
        style:gap={`${GAP}px`}
        style:padding-top={`${startRow * row}px`}
      >
        {#each visible as id, index (id)}
          {@const label = status(id)}
          {@const name = games.get(id)?.name ?? `Game ${id}`}
          <li
            aria-posinset={start + index + 1}
            aria-setsize={cp.selected.length}
            data-game-id={id}
            onanimationend={(event) => {
              if (event.animationName.endsWith('light-up'))
                lit = new Set([...lit].filter((other) => other !== id));
            }}
            class={{
              active: active.has(id),
              lit: lit.has(id),
              waiting: pending.has(id) && !active.has(id),
              attention: label === 'Needs attention',
              quiet: ['No achievements', 'Skipped'].includes(label)
            }}
          >
            <div class="cover" style:height={`${art}px`}>
              <Artwork
                class="cover-art"
                src={`https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/capsule_184x69.jpg`}
              />
            </div>
            <Tooltip.Root>
              <Tooltip.Trigger>
                {#snippet child({ props })}
                  <p {...props} class="game-title truncate">{name}</p>
                {/snippet}
              </Tooltip.Trigger>
              <Tooltip.Content>{name}</Tooltip.Content>
            </Tooltip.Root>
            <p class="game-state truncate">
              {#if label === 'Checked'}{progress(id)}<span class="sr-only">
                  unlocked</span
                >{:else}{label}{/if}
            </p>
          </li>
        {/each}
      </ul>
    </div>
  </section>
{/if}

<style>
  .import-games {
    position: relative;
    overflow-y: auto;
    overscroll-behavior: contain;
    scroll-behavior: smooth;
    margin-top: 6px;
  }
  .import-games ul {
    display: grid;
    box-sizing: border-box;
  }
  li {
    min-width: 0;
  }
  .cover {
    position: relative;
    overflow: hidden;
    border-radius: 3px;
  }
  .cover :global(.cover-art) {
    width: 100%;
    height: 100%;
    transition:
      filter 900ms ease-out,
      opacity 900ms ease-out;
  }
  /* Games start unlit, brighten while they are checked, and stay lit once done. */
  .waiting :global(.cover-art) {
    filter: grayscale(1) brightness(0.55);
    opacity: 0.55;
  }
  .quiet :global(.cover-art) {
    filter: grayscale(0.85) brightness(0.8);
    opacity: 0.75;
  }
  .active .cover {
    outline: 2px solid var(--primary);
    outline-offset: -2px;
  }
  .active :global(.cover-art) {
    filter: grayscale(0.4);
  }
  .active .cover::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      100deg,
      transparent 30%,
      color-mix(in srgb, var(--primary) 55%, transparent) 50%,
      transparent 70%
    );
    animation: scan 1.3s ease-in-out infinite;
  }
  .lit .cover {
    animation: light-up 700ms ease-out;
  }
  .attention .cover {
    outline: 2px solid var(--gold);
    outline-offset: -2px;
  }
  .attention :global(.cover-art) {
    filter: none;
    opacity: 1;
  }
  .game-title {
    margin-top: 5px;
    font-size: 12px;
    line-height: 18px;
  }
  .game-state {
    font-size: 12px;
    line-height: 17px;
    color: var(--muted-foreground);
    font-variant-numeric: tabular-nums;
  }
  .waiting .game-title {
    color: var(--muted-foreground);
  }
  .active .game-state {
    color: var(--primary);
  }
  .attention .game-state {
    color: var(--gold);
  }
  @keyframes light-up {
    from {
      filter: brightness(2);
      transform: scale(1.05);
    }
    to {
      filter: none;
      transform: none;
    }
  }
  @keyframes scan {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(100%);
    }
  }
</style>
