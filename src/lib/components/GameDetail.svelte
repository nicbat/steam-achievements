<script lang="ts">
  import type { Freshness } from '#lib/backup.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import * as Dialog from '#lib/components/ui/dialog/index.js';
  import { Badge } from '#lib/components/ui/badge/index.js';
  import * as Select from '#lib/components/ui/select/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import * as Tooltip from '#lib/components/ui/tooltip/index.js';
  import { formatDate, signed2, signed5 } from '#lib/format.js';
  import type { Game, Achievement } from '../../types';
  import { itemKey, type PlanItem } from '../plan';
  let {
    game,
    items,
    freshness = {},
    impact = null,
    onToggle,
    onClose
  }: {
    game: Game | null;
    items: PlanItem[];
    /** Check dates per game; null when they are not tracked (the sample library). */
    freshness?: Freshness[string] | null;
    /** Points one more unlock in this game adds to the average, given the plan. */
    impact?: number | null;
    onToggle: (item: PlanItem) => void;
    onClose: () => void;
  } = $props();

  let closeButton = $state<HTMLElement | null>(null);
  let query = $state('');
  let status = $state('all');
  const statusOptions = [
    { value: 'all', label: 'All achievements' },
    { value: 'locked', label: 'Locked' },
    { value: 'unlocked', label: 'Unlocked' }
  ];
  let page = $state(0);
  $effect(() => {
    game?.appid;
    query = '';
    status = 'all';
  });
  const pageSize = 50;
  const keys = $derived(new Set(items.map(itemKey)));
  const achievements = $derived(
    (game?.achievements ?? []).filter(
      (a) =>
        (status === 'all' || (status === 'locked' ? !a.unlocked : a.unlocked)) &&
        `${a.name} ${a.description ?? ''}`.toLowerCase().includes(query.toLowerCase())
    )
  );
  const pageCount = $derived(Math.max(1, Math.ceil(achievements.length / pageSize)));
  const visibleAchievements = $derived(achievements.slice(page * pageSize, (page + 1) * pageSize));
  const hoursPlayed = $derived(((game?.playtime_forever_min ?? 0) / 60).toFixed(1));
  $effect(() => {
    query;
    status;
    game?.appid;
    page = 0;
  });
  function item(a: Achievement): PlanItem {
    return {
      kind: 'achievement',
      appid: game!.appid,
      game: game!.name,
      apiName: a.api_name,
      name: a.name
    };
  }
</script>

<Dialog.Root
  open={!!game}
  onOpenChange={(open) => {
    if (!open) onClose();
  }}
>
  <Dialog.Content
    class="game-dialog max-h-[85dvh] overflow-y-auto sm:max-w-3xl"
    showCloseButton={false}
    onOpenAutoFocus={(e) => {
      // Start on the close button so the impact tooltip doesn't open and take Escape.
      e.preventDefault();
      closeButton?.focus();
    }}
  >
    {#if game}
      <header>
        <div>
          <Dialog.Title>{game.name}</Dialog.Title>
          <Dialog.Description>
            {game.achievements_unlocked} / {game.achievements_total} unlocked · {hoursPlayed}
            hours played
          </Dialog.Description>
          {#if impact != null && game.achievements_unlocked < game.achievements_total}
            <p class="game-impact">
              Each unlock ≈
              <Tooltip.Root>
                <Tooltip.Trigger class={impact >= 0 ? 'impact-up' : 'impact-down'}
                  >{signed2(impact)}</Tooltip.Trigger
                >
                <Tooltip.Content
                  >Exact: {signed5(impact)} points on your average{#if impact < 0}. Your first unlock
                    adds this game to your average at a low percentage.{/if}</Tooltip.Content
                >
              </Tooltip.Root>
              points on your average completion
            </p>
          {/if}
          {#if freshness}
            {@const checkedAt =
              freshness[game.appid]?.noAchievementSchema ??
              freshness[game.appid]?.progressUnavailable ??
              freshness[game.appid]?.progress}
            <Tooltip.Root disabled={!checkedAt}>
              <Tooltip.Trigger>
                {#snippet child({ props })}
                  <p {...props} class="muted">
                    {freshness[game.appid]?.noAchievementSchema
                      ? `No achievement schema · Checked ${formatDate(freshness[game.appid].noAchievementSchema!)}`
                      : freshness[game.appid]?.progressUnavailable
                        ? `Progress unavailable · Checked ${formatDate(freshness[game.appid].progressUnavailable!)}`
                        : freshness[game.appid]?.progress
                          ? `Checked with Steam ${formatDate(freshness[game.appid].progress!)}`
                          : 'Not checked with Steam'}
                  </p>
                {/snippet}
              </Tooltip.Trigger>
              <Tooltip.Content
                >Checked {checkedAt ? new Date(checkedAt).toLocaleString() : ''}</Tooltip.Content
              >
            </Tooltip.Root>
          {/if}
        </div>
        <Button
          bind:ref={closeButton}
          variant="outline"
          onclick={onClose}
          aria-label="Close game details">×</Button
        >
      </header>
      <div class="filters">
        <div class="field grow">
          <Label for="game-achievement-search">Search achievements</Label><Input
            id="game-achievement-search"
            aria-label="Search game achievements"
            placeholder="Find an achievement…"
            bind:value={query}
          />
        </div>
        <div class="field">
          <Label for="game-achievement-status">Achievement status</Label><Select.Root type="single" bind:value={status}>
            <Select.Trigger
              id="game-achievement-status"
              aria-label="Achievement status"
              class="w-full"
            >
              {statusOptions.find((o) => o.value === status)?.label}
            </Select.Trigger>
            <Select.Content>
              {#each statusOptions as option (option.value)}
                <Select.Item value={option.value} label={option.label} />
              {/each}
            </Select.Content>
          </Select.Root>
        </div>
      </div>
      <div class="achievements">
        {#each visibleAchievements as achievement (achievement.api_name)}
          {@const planned = keys.has(itemKey(item(achievement)))}
          <article>
            {#if achievement.icon}<img
                src={achievement.unlocked
                  ? achievement.icon
                  : (achievement.icon_gray ?? achievement.icon)}
                alt=""
                width="40"
                height="40"
                loading="lazy"
              />{:else}<div class="icon" aria-hidden="true">◇</div>{/if}
            <div class="body">
              <h3>{achievement.name}</h3>
              {#if achievement.description}<p>{achievement.description}</p>{/if}
              <small
                >{achievement.global_completion_rate_pct == null
                  ? 'Global rate unavailable'
                  : `${achievement.global_completion_rate_pct.toFixed(1)}% of players`}{achievement.unlock_time
                  ? ` · ${new Date(achievement.unlock_time).toLocaleDateString()}`
                  : ''}</small
              >
            </div>
            {#if achievement.unlocked}<Badge variant="secondary">Unlocked</Badge>{:else}<Button
                variant="outline"
                aria-pressed={planned}
                aria-label={`${planned ? 'Remove' : 'Add'} ${achievement.name} ${planned ? 'from' : 'to'} plan`}
                onclick={() => onToggle(item(achievement))}
                >{planned ? '✓ Planned' : 'Add to plan'}</Button
              >{/if}
          </article>
        {:else}{#if query || status !== 'all'}<div class="empty">
              <p>No matching achievements.</p>
              <Button
                variant="outline"
                onclick={() => {
                  query = '';
                  status = 'all';
                }}>Clear filters</Button
              >
            </div>{:else}<p class="empty">
              No achievement details are available for this game.
            </p>{/if}{/each}
      </div>
      {#if achievements.length > pageSize}
        <nav class="pagination" aria-label="Achievement pages">
          <Button variant="outline" disabled={page === 0} onclick={() => (page -= 1)}
            >Previous</Button
          ><span aria-live="polite"
            >Page {page + 1} of {pageCount} · {achievements.length} achievements</span
          ><Button variant="outline" disabled={page + 1 >= pageCount} onclick={() => (page += 1)}
            >Next</Button
          >
        </nav>
      {/if}
    {/if}
  </Dialog.Content>
</Dialog.Root>

<style>
  .pagination {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    margin-top: 16px;
    font-size: 14px;
    color: var(--muted-foreground);
  }
  header {
    display: flex;
    justify-content: space-between;
    gap: 20px;
    align-items: flex-start;
  }
  p,
  small {
    color: var(--muted-foreground);
    line-height: 1.5;
  }
  .filters {
    display: flex;
    gap: 10px;
    margin: 14px 0;
  }
  .filters :global(input) {
    flex: 1;
    min-width: 0;
  }
  .achievements {
    display: grid;
  }
  article {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 0;
    border-top: 1px solid var(--border);
  }
  img,
  .icon {
    border-radius: 3px;
    flex-shrink: 0;
  }
  .icon {
    width: 40px;
    height: 40px;
    display: grid;
    place-items: center;
    background: var(--secondary);
  }
  .body {
    flex: 1;
    min-width: 0;
  }
  h3 {
    font-size: 14px;
    margin: 0;
  }
  article p {
    font-size: 14px;
    margin: 1px 0;
  }
  small {
    font-size: 14px;
  }
  .empty {
    padding: 24px 0;
  }
  @media (max-width: 520px) {
    .filters {
      flex-direction: column;
    }
    article {
      gap: 9px;
    }
    article img,
    .icon {
      display: none;
    }
  }
</style>
