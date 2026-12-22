<script lang="ts">
  import * as Tooltip from '#lib/components/ui/tooltip/index.js';
  import { tick } from 'svelte';
  import { Check, CircleAlert, CircleDashed, LoaderCircle, Minus } from '@lucide/svelte';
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
  const ROW = 40;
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
  const start = $derived(Math.max(0, Math.floor(scrollTop / ROW) - 3));
  const visible = $derived(cp?.selected.slice(start, start + 14) ?? []);
  const firstActive = $derived(importState.activeGames?.[0]);
  async function follow() {
    following = true;
    await tick();
    const index = cp?.selected.indexOf(firstActive ?? -1) ?? -1;
    if (index >= 0 && viewport) {
      const top = index * ROW,
        bottom = (index + Math.max(1, active.size)) * ROW;
      // Keep the list still while the current group remains fully visible.
      if (top < viewport.scrollTop) viewport.scrollTop = top;
      else if (bottom > viewport.scrollTop + viewport.clientHeight)
        viewport.scrollTop = bottom - viewport.clientHeight;
    }
  }
  $effect(() => {
    if (firstActive && following) void follow();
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
</script>

{#if cp?.selected.length}
  <section aria-label="Game progress" class="import-monitor">
    <div class="flex min-h-8 items-center justify-between gap-2">
      <h3 class="text-sm font-medium">Games</h3>
      {#if firstActive && !following}<Button variant="ghost" size="sm" onclick={follow}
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
      class="import-games relative overflow-y-auto border-t border-border overscroll-contain"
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
      <ul>
        {#if start}<li
            aria-hidden="true"
            class="border-0!"
            style:height={`${start * ROW}px`}
          ></li>{/if}
        {#each visible as id, index (id)}
          {@const label = status(id)}
          <li
            aria-posinset={start + index + 1}
            aria-setsize={cp.selected.length}
            data-game-id={id}
            class={['flex items-center gap-3 px-2', active.has(id) && 'bg-primary/10']}
            style:height={`${ROW}px`}
          >
            <span
              class="shrink-0"
              class:text-primary={active.has(id)}
              class:text-success={label === 'Checked'}
              class:text-gold={label === 'Needs attention'}
              class:text-muted-foreground={!active.has(id) &&
                !['Checked', 'Needs attention'].includes(label)}
              aria-hidden="true"
            >
              {#if active.has(id)}<LoaderCircle
                  class="size-4 animate-spin"
                />{:else if label === 'Checked'}<Check
                  class="size-4"
                />{:else if label === 'Needs attention'}<CircleAlert
                  class="size-4"
                />{:else if pending.has(id)}<CircleDashed class="size-4" />{:else}<Minus
                  class="size-4"
                />{/if}
            </span>
            <div class="flex min-w-0 flex-1 items-baseline justify-between gap-4">
              <Tooltip.Root>
                <Tooltip.Trigger>
                  {#snippet child({ props })}
                    <p {...props} class="min-w-0 truncate text-sm">
                      {games.get(id)?.name ?? `Game ${id}`}
                    </p>
                  {/snippet}
                </Tooltip.Trigger>
                <Tooltip.Content>{games.get(id)?.name ?? `Game ${id}`}</Tooltip.Content>
              </Tooltip.Root>
              <p class="shrink-0 text-xs text-muted-foreground">{label}</p>
            </div>
          </li>
        {/each}
        {#if cp.selected.length > start + visible.length}<li
            aria-hidden="true"
            class="border-0!"
            style:height={`${(cp.selected.length - start - visible.length) * ROW}px`}
          ></li>{/if}
      </ul>
    </div>
  </section>
{/if}

<style>
  /* A whole number of rows, so none is cut in half. */
  .import-monitor {
    margin-bottom: -20px;
  }
  .import-games {
    box-sizing: content-box;
    height: 240px;
  }
  @media (max-width: 600px) {
    .import-games {
      height: 160px;
    }
  }
</style>
