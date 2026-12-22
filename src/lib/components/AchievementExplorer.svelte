<script lang="ts">
  import * as Tooltip from '#lib/components/ui/tooltip/index.js';
  import type { AchievementSort as Sort, AchievementFilter as Filter } from '../view-state';
  import * as Collapsible from '#lib/components/ui/collapsible/index.js';
  import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
  import * as Pagination from '#lib/components/ui/pagination/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import * as Select from '#lib/components/ui/select/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import type { SteamData } from '../../types';
  import { compareNames, flattenAchievements, type AchievementRow } from '../derive';
  import { computeImpactByApp, itemKey, type PlanItem } from '../plan';
  import { formatDate, pctRate, signed2, signed5 } from '../format';

  let {
    query = $bindable(''),
    filter = $bindable<Filter>('all'),
    sort = $bindable<Sort>('rarity'),
    ascending = $bindable(false),
    page = $bindable(0),
    data,
    items,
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
    onToggle: (item: PlanItem) => void;
    onGame: (appid: number) => void;
  } = $props();
  const pageSize = 50;
  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'unlocked', label: 'Unlocked' },
    { value: 'locked', label: 'Locked' },
    { value: 'rare', label: 'Under 5%' },
    { value: 'recent', label: 'Recent unlocks' }
  ];
  let all = $derived(flattenAchievements(data));
  let impact = $derived(computeImpactByApp(data.games, items));
  let planned = $derived(new Set(items.map(itemKey)));
  // Sorting thousands of rows is the slow part, so searching and filtering reuse the order.
  let sorted = $derived.by(() => {
    // Read reactive values once; the comparator below runs tens of thousands of times.
    const order = sort;
    const direction = ascending ? 1 : -1;
    const impacts = order === 'impact' ? impact : new Map<number, number>();
    return all
      .map((row) => ({
        row,
        text: `${row.name}\n${row.game}\n${row.description ?? ''}`.toLowerCase(),
        time: Date.parse(row.unlockTime ?? '') || 0
      }))
      .sort((x, y) => {
        const a = x.row;
        const b = y.row;
        let value = 0;
        if (order === 'game') value = compareNames(a.game, b.game);
        if (order === 'name') value = compareNames(a.name, b.name);
        if (order === 'rarity') {
          if (a.globalRate == null && b.globalRate != null) return 1;
          if (b.globalRate == null && a.globalRate != null) return -1;
          value = (a.globalRate ?? 0) - (b.globalRate ?? 0);
        }
        if (order === 'impact')
          value =
            (a.unlocked ? -Infinity : (impacts.get(a.appid) ?? -Infinity)) -
            (b.unlocked ? -Infinity : (impacts.get(b.appid) ?? -Infinity));
        if (order === 'date') value = x.time - y.time;
        return direction * value || compareNames(a.game, b.game) || compareNames(a.name, b.name);
      });
  });
  let rows = $derived.by(() => {
    const q = query.trim().toLowerCase();
    const shown = filter;
    return sorted
      .filter(
        ({ row: a, text }) =>
          (!q || text.includes(q)) &&
          (shown === 'all' ||
            (shown === 'unlocked' && a.unlocked) ||
            (shown === 'locked' && !a.unlocked) ||
            (shown === 'rare' && a.globalRate != null && a.globalRate < 5) ||
            (shown === 'recent' && a.unlocked && !!a.unlockTime))
      )
      .map(({ row }) => row);
  });
  let pages = $derived(Math.max(1, Math.ceil(rows.length / pageSize)));
  let currentPage = $derived(Math.min(page, pages - 1));
  let visible = $derived(rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize));
  function planItem(a: AchievementRow): PlanItem {
    return {
      kind: 'achievement',
      appid: a.appid,
      game: a.game,
      apiName: a.apiName,
      name: a.name
    };
  }
  function chooseFilter(value: Filter) {
    filter = value;
    page = 0;
    if (value === 'recent') {
      sort = 'date';
      ascending = false;
    }
  }
  const sortOptions: { value: Sort; label: string }[] = [
    { value: 'rarity', label: 'Global unlock rate' },
    { value: 'impact', label: 'Completion impact' },
    { value: 'name', label: 'Achievement name' },
    { value: 'game', label: 'Game' },
    { value: 'date', label: 'Unlock date' }
  ];
</script>

<Card.Root layout="padded" class="achievement-explorer">
  <header class="section-heading">
    <span class="muted" aria-live="polite"
      >{rows.length.toLocaleString()} of {all.length.toLocaleString()}</span
    >
  </header>
  <div class="toolbar">
    <div class="field grow min-w-0">
      <Label for="achievements-search">Search achievements</Label>
      <Input
        id="achievements-search"
        type="search"
        aria-label="Search achievements, descriptions, or games"
        placeholder="Search achievements or games"
        bind:value={query}
        oninput={() => (page = 0)}
      />
    </div>
    <div class="field">
      <Label for="achievements-sort">Sort achievements</Label>
      <Select.Root
        type="single"
        value={sort}
        onValueChange={(value) => {
          sort = value as Sort;
          ascending = sort === 'name' || sort === 'game';
          page = 0;
        }}
      >
        <Select.Trigger id="achievements-sort" aria-label="Sort achievements" class="w-full">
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
        chooseFilter(value as Filter);
      }
    }}
    variant="outline"
    class="chips !w-full !flex-wrap !justify-start"
    aria-label="Filter achievements"
  >
    {#each filters as f}<ToggleGroup.Item value={f.value}>{f.label}</ToggleGroup.Item>{/each}
  </ToggleGroup.Root>
  <Collapsible.Root
    ><Collapsible.Trigger class="min-h-(--control) text-sm text-primary underline"
      >What is impact?</Collapsible.Trigger
    ><Collapsible.Content class="text-sm muted"
      >The change in your completion average from one more unlock, including your plan.</Collapsible.Content
    ></Collapsible.Root
  >
  <div class="table-scroll responsive-data">
    <Table.Root class="data-table">
      <Table.Header
        ><Table.Row
          ><Table.Head>Achievement</Table.Head><Table.Head>Game</Table.Head><Table.Head
            >Global</Table.Head
          ><Table.Head>Unlocked / impact</Table.Head><Table.Head
            ><span class="sr-only">Plan</span></Table.Head
          ></Table.Row
        ></Table.Header
      ><Table.Body>
        {#each visible as a (a.id)}
          {@const item = planItem(a)}
          {@const selected = planned.has(itemKey(item))}
          {@const change = impact.get(a.appid)}
          <Table.Row>
            <Table.Cell
              ><div class="achievement-cell">
                {#if a.icon}<img
                    class="achievement-icon"
                    class:locked={!a.unlocked}
                    src={a.icon}
                    alt=""
                    loading="lazy"
                    width="36"
                    height="36"
                  />{/if}
                <div>
                  <strong>{a.name}</strong>{#if a.description}<Tooltip.Root>
                      <Tooltip.Trigger>
                        {#snippet child({ props })}
                          <small {...props} class="muted achievement-description line-clamp-1"
                            >{a.description}</small
                          >
                        {/snippet}
                      </Tooltip.Trigger>
                      <Tooltip.Content class="max-w-xs">{a.description}</Tooltip.Content>
                    </Tooltip.Root>{/if}
                </div>
              </div></Table.Cell
            >
            <Table.Cell data-label="Game"
              ><Button variant="link" class="text-button" onclick={() => onGame(a.appid)}
                >{a.game}</Button
              ></Table.Cell
            >
            <Table.Cell
              data-label="Global unlock rate"
              class={a.globalRate != null && a.globalRate < 5 ? 'rare' : undefined}
              >{pctRate(a.globalRate)}</Table.Cell
            >
            <Table.Cell data-label={a.unlocked ? 'Unlocked' : 'Completion impact'}
              >{#if a.unlocked}<span class="positive">✓ {formatDate(a.unlockTime)}</span
                >{:else if change != null}<Tooltip.Root>
                  <Tooltip.Trigger
                    class={change >= 0.005 ? 'positive' : change <= -0.005 ? 'negative' : ''}
                    >{Math.abs(change) < 0.005 ? '0.00' : signed2(change)} pts</Tooltip.Trigger
                  >
                  <Tooltip.Content
                    >Exact: {signed5(change)} points on your average{#if change < 0}. This would
                      be your first unlock in the game, so it joins your average at a low
                      percentage and pulls it down until you unlock more.{/if}</Tooltip.Content
                  >
                </Tooltip.Root>{:else}—{/if}</Table.Cell
            >
            <Table.Cell
              >{#if !a.unlocked}<Button
                  size="sm"
                  variant={selected ? 'secondary' : 'outline'}
                  aria-pressed={selected}
                  aria-label={`${selected ? 'Remove' : 'Add'} ${a.name} ${selected ? 'from' : 'to'} plan`}
                  onclick={() => onToggle(item)}>{selected ? '✓ Planned' : 'Add to plan'}</Button
                >{/if}</Table.Cell
            >
          </Table.Row>
        {:else}<Table.Row
            ><Table.Cell colspan={5} class="empty-state"
              >No achievements match these filters. <Button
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
    aria-label="Achievements pages"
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
