<script lang="ts">
  import * as Tooltip from '#lib/components/ui/tooltip/index.js';
  import type { LibrarySort as Sort, LibraryFilter as Filter } from '../view-state';
  import type { Freshness } from '#lib/backup.js';
  import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
  import * as Pagination from '#lib/components/ui/pagination/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import { Progress } from '#lib/components/ui/progress/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import * as Select from '#lib/components/ui/select/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import type { SteamData, Game } from '../../types';
  import { flooredRate } from '../steam';
  import { compareNames } from '../derive';
  import { formatDate, hoursFromMin } from '../format';
  import { itemKey, lockedItems, type PlanItem } from '../plan';
  let {
    query = $bindable(''),
    filter = $bindable<Filter>('all'),
    sort = $bindable<Sort>('playtime'),
    ascending = $bindable(false),
    page = $bindable(0),
    data,
    items,
    freshness = {},
    onToggle,
    onGame
  }: {
    query?: string;
    filter?: Filter;
    sort?: Sort;
    ascending?: boolean;
    page?: number;
    data: SteamData;
    items: PlanItem[];
    /** Check dates per game; null when they are not tracked (the sample library). */
    freshness?: Freshness[string] | null;
    onToggle: (item: PlanItem) => void;
    onGame: (appid: number) => void;
  } = $props();
  const sortOptions: { value: Sort; label: string }[] = [
    { value: 'playtime', label: 'Playtime' },
    { value: 'completion', label: 'Completion' },
    { value: 'name', label: 'Game name' },
    { value: 'last', label: 'Last played' }
  ];
  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'achievements', label: 'With achievements' },
    { value: 'almost', label: 'Almost finished' },
    { value: 'planned', label: 'In my plan' },
    { value: 'completed', label: 'Completed' }
  ];
  const pageSize = 50;
  let planned = $derived(new Set(items.map(itemKey)));
  let plannedGames = $derived(new Set(items.map((item) => item.appid)));
  let rows = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return data.games
      .filter(
        (g) =>
          (!q || g.name.toLowerCase().includes(q)) &&
          (filter === 'all' ||
            (filter === 'achievements' && g.has_achievements) ||
            (filter === 'almost' && completion(g) >= 80 && completion(g) < 100) ||
            (filter === 'planned' && plannedGames.has(g.appid)) ||
            (filter === 'completed' && completion(g) === 100))
      )
      .sort((a, b) => {
        let value = 0;
        if (sort === 'name') value = compareNames(a.name, b.name);
        if (sort === 'playtime') value = a.playtime_forever_min - b.playtime_forever_min;
        if (sort === 'completion') value = completion(a) - completion(b);
        if (sort === 'last')
          value = (Date.parse(a.last_played ?? '') || 0) - (Date.parse(b.last_played ?? '') || 0);
        return (ascending ? value : -value) || compareNames(a.name, b.name);
      });
  });
  let pages = $derived(Math.max(1, Math.ceil(rows.length / pageSize)));
  let currentPage = $derived(Math.min(page, pages - 1));
  let visible = $derived(rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize));
  function completion(game: Game) {
    return game.has_achievements
      ? flooredRate(game.achievements_unlocked, game.achievements_total)
      : -1;
  }
  function toggleGame(game: Game) {
    const locked = lockedItems(game);
    const allPlanned = locked.every((item) => planned.has(itemKey(item)));
    const changes = allPlanned ? locked : locked.filter((item) => !planned.has(itemKey(item)));
    for (const item of changes) onToggle(item);
  }
</script>

<Card.Root layout="padded" class="game-library">
  <header class="section-heading">
    <span class="muted" aria-live="polite"
      >{rows.length.toLocaleString()} {rows.length === 1 ? 'game' : 'games'}</span
    >
  </header>
  <div class="toolbar">
    <div class="field grow min-w-0">
      <Label for="games-search">Search games</Label>
      <Input
        id="games-search"
        type="search"
        aria-label="Search games"
        placeholder="Search your library"
        bind:value={query}
        oninput={() => (page = 0)}
      />
    </div>
    <div class="field">
      <Label for="games-sort">Sort games</Label>
      <Select.Root
        type="single"
        value={sort}
        onValueChange={(value) => {
          sort = value as Sort;
          ascending = sort === 'name';
          page = 0;
        }}
      >
        <Select.Trigger id="games-sort" aria-label="Sort games" class="w-full">
          {sortOptions.find((o) => o.value === sort)?.label}
        </Select.Trigger>
        <Select.Content>
          {#each sortOptions as option (option.value)}
            <Select.Item value={option.value} label={option.label} />
          {/each}
        </Select.Content>
      </Select.Root>
    </div>
    <Button
      variant="outline"
      onclick={() => {
        ascending = !ascending;
        page = 0;
      }}
      aria-label={ascending ? 'Sort descending' : 'Sort ascending'}
      >{ascending ? '↑ Ascending' : '↓ Descending'}</Button
    >
  </div>
  <ToggleGroup.Root
    spacing={2}
    type="single"
    value={filter}
    onValueChange={(value) => {
      if (value) {
        filter = value as Filter;
        page = 0;
      }
    }}
    variant="outline"
    class="chips !w-full !flex-wrap !justify-start"
    aria-label="Filter games"
  >
    {#each filters as f}<ToggleGroup.Item value={f.value}>{f.label}</ToggleGroup.Item>{/each}
  </ToggleGroup.Root>
  <div class="table-scroll responsive-data">
    <Table.Root class="data-table">
      <Table.Header
        ><Table.Row
          ><Table.Head>Game</Table.Head><Table.Head>Playtime</Table.Head><Table.Head
            >Completion</Table.Head
          ><Table.Head>Last played</Table.Head><Table.Head
            ><span class="sr-only">Plan</span></Table.Head
          ></Table.Row
        ></Table.Header
      ><Table.Body>
        {#each visible as game (game.appid)}
          {@const rate = completion(game)}
          {@const locked = lockedItems(game)}
          {@const allPlanned =
            locked.length > 0 && locked.every((item) => planned.has(itemKey(item)))}
          <Table.Row
            ><Table.Cell
              ><Button
                variant="link"
                class="text-button game-name"
                onclick={() => onGame(game.appid)}
                >{game.name} <span aria-hidden="true">↗</span></Button
              >{#if freshness}{@const checkedAt =
                  freshness[game.appid]?.noAchievementSchema ??
                  freshness[game.appid]?.progressUnavailable ??
                  freshness[game.appid]?.progress}<Tooltip.Root disabled={!checkedAt}>
                  <Tooltip.Trigger>
                    {#snippet child({ props })}
                      <small {...props} class="block muted"
                        >{freshness[game.appid]?.noAchievementSchema
                          ? `No achievement schema · Checked ${formatDate(freshness[game.appid].noAchievementSchema!)}`
                          : freshness[game.appid]?.progressUnavailable
                            ? `Progress unavailable · Checked ${formatDate(freshness[game.appid].progressUnavailable!)}`
                            : freshness[game.appid]?.progress
                              ? `Checked ${formatDate(freshness[game.appid].progress!)}${Date.now() - Date.parse(freshness[game.appid].progress!) > 7 * 86400000 ? ' · Overdue' : ''}`
                              : 'Not checked'}</small
                      >
                    {/snippet}
                  </Tooltip.Trigger>
                  <Tooltip.Content
                    >Checked {checkedAt
                      ? new Date(checkedAt).toLocaleString()
                      : ''}</Tooltip.Content
                  >
                </Tooltip.Root>{/if}</Table.Cell
            ><Table.Cell data-label="Playtime"
              >{hoursFromMin(game.playtime_forever_min)}h</Table.Cell
            >
            <Table.Cell data-label="Completion"
              >{#if rate < 0}<span class="muted">No achievements</span>{:else}<div
                  class="completion-cell"
                >
                  <Progress max={100} value={rate} aria-label={`${game.name} completion`}
                  ></Progress><span class:positive={rate === 100}
                    >{rate}%
                    <small class="muted"
                      >{game.achievements_unlocked}/{game.achievements_total}</small
                    ></span
                  >
                </div>{/if}</Table.Cell
            >
            <Table.Cell data-label="Last played" class="muted"
              >{formatDate(game.last_played)}</Table.Cell
            ><Table.Cell
              >{#if locked.length}<Button
                  size="sm"
                  variant={allPlanned ? 'secondary' : 'outline'}
                  aria-pressed={allPlanned}
                  aria-label={`${allPlanned ? 'Remove' : 'Plan'} remaining achievements for ${game.name}`}
                  onclick={() => toggleGame(game)}>{allPlanned ? '✓ Planned' : 'Plan 100%'}</Button
                >{/if}</Table.Cell
            >
          </Table.Row>
        {:else}<Table.Row
            ><Table.Cell colspan={5} class="empty-state"
              >No games match these filters. <Button
                variant="outline"
                class="mt-3"
                onclick={() => {
                  query = '';
                  filter = 'all';
                  page = 0;
                }}>Clear filters</Button
              ></Table.Cell
            ></Table.Row
          >{/each}
      </Table.Body>
    </Table.Root>
  </div>
  <Pagination.Root
    count={rows.length}
    perPage={pageSize}
    page={currentPage + 1}
    onPageChange={(value) => (page = value - 1)}
    class="pagination"
    aria-label="Games pages"
  >
    <Pagination.Content class="w-full justify-between flex-wrap gap-2">
      <Pagination.Item><Pagination.Previous /></Pagination.Item>
      <Pagination.Item
        ><span class="muted" aria-live="polite">Page {currentPage + 1} of {pages}</span
        ></Pagination.Item
      >
      <Pagination.Item><Pagination.Next /></Pagination.Item>
    </Pagination.Content>
  </Pagination.Root>
</Card.Root>
