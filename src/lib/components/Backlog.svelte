<script lang="ts">
  import * as Card from '#lib/components/ui/card/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import type { SteamData } from '../../types';
  import { backlog, BACKLOG_RULES, type BacklogGame } from '#lib/companion.js';
  import { itemKey, lockedItems, type PlanItem } from '#lib/plan.js';
  import { formatDate, hoursFromMin } from '#lib/format.js';

  let {
    data,
    items,
    onAdd,
    onGame
  }: {
    data: SteamData;
    items: PlanItem[];
    onAdd: (items: PlanItem[]) => void;
    onGame: (appid: number) => void;
  } = $props();

  const lists = $derived(backlog(data));
  const keys = $derived(new Set(items.map(itemKey)));
  const preview = 10;
  let expanded = $state<Record<string, boolean>>({});

  const shown = (key: string, rows: BacklogGame[]) =>
    expanded[key] ? rows : rows.slice(0, preview);
  const share = (n: number) => (lists.owned ? Math.round((100 * n) / lists.owned) : 0);
  function planned(row: BacklogGame) {
    const locked = lockedItems(row.game);
    return locked.length > 0 && locked.every((i) => keys.has(itemKey(i)));
  }
</script>

{#snippet more(key: string, rows: BacklogGame[])}
  {#if rows.length > preview}
    <Button
      variant="outline"
      class="mt-3"
      aria-expanded={!!expanded[key]}
      onclick={() => (expanded[key] = !expanded[key])}
      >{expanded[key] ? 'Show fewer' : `Show all ${rows.length}`}</Button
    >
  {/if}
{/snippet}

{#snippet gameButton(row: BacklogGame)}
  <Button variant="link" class="text-button" onclick={() => onGame(row.game.appid)}
    >{row.game.name}</Button
  >
{/snippet}

<section class="companion">
  <p class="as-of">
    Owned games sorted by how you’ve left them, as of {formatDate(data.collected_at)}.
  </p>

  <div class="strip">
    <Card.Root size="sm">
      <Card.Header>
        <Card.Description>Never launched</Card.Description>
        <Card.Title class="tile-value">{lists.neverLaunched.length}</Card.Title>
        <p class="tile-detail">{share(lists.neverLaunched.length)}% of {lists.owned} owned</p>
      </Card.Header>
    </Card.Root>
    <Card.Root size="sm">
      <Card.Header>
        <Card.Description>Tried briefly</Card.Description>
        <Card.Title class="tile-value">{lists.triedBriefly.length}</Card.Title>
        <p class="tile-detail">under an hour played</p>
      </Card.Header>
    </Card.Root>
    <Card.Root size="sm">
      <Card.Header>
        <Card.Description>Nearly finished</Card.Description>
        <Card.Title class="tile-value">{lists.closeButCold.length}</Card.Title>
        <p class="tile-detail">{BACKLOG_RULES.closePercent}%+ done, not played lately</p>
      </Card.Header>
    </Card.Root>
    <Card.Root size="sm">
      <Card.Header>
        <Card.Description>Set aside</Card.Description>
        <Card.Title class="tile-value">{lists.setAside.length}</Card.Title>
        <p class="tile-detail">
          {hoursFromMin(lists.setAside.reduce((sum, r) => sum + r.game.playtime_forever_min, 0))}h
          already played
        </p>
      </Card.Header>
    </Card.Root>
  </div>

  <Card.Root>
    <Card.Header>
      <Card.Title><h2>Nearly finished</h2></Card.Title>
      <Card.Description>
        At least {BACKLOG_RULES.closePercent}% complete and not played for
        {BACKLOG_RULES.coldDays} days or more.
      </Card.Description>
    </Card.Header>
    <Card.Content class="responsive-data">
      {#if lists.closeButCold.length}
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>Game</Table.Head>
              <Table.Head class="text-right">Completion</Table.Head>
              <Table.Head class="text-right">Achievements left</Table.Head>
              <Table.Head class="text-right">Last played</Table.Head>
              <Table.Head class="text-right">Plan</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each shown('cold', lists.closeButCold) as row (row.game.appid)}
              <Table.Row>
                <Table.Cell>{@render gameButton(row)}</Table.Cell>
                <Table.Cell data-label="Completion" class="text-right tabular-nums"
                  >{row.completion}%</Table.Cell
                >
                <Table.Cell data-label="Achievements left" class="text-right tabular-nums"
                  >{row.game.achievements_total - row.game.achievements_unlocked}</Table.Cell
                >
                <Table.Cell data-label="Last played" class="text-right"
                  >{formatDate(row.game.last_played)}</Table.Cell
                >
                <Table.Cell class="text-right">
                  <Button
                    variant="outline"
                    disabled={planned(row)}
                    onclick={() =>
                      onAdd(lockedItems(row.game).filter((i) => !keys.has(itemKey(i))))}
                    >{planned(row) ? '✓ Planned' : 'Plan 100%'}</Button
                  >
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
        {@render more('cold', lists.closeButCold)}
      {:else}<p class="empty">Nothing nearly finished is gathering dust.</p>{/if}
    </Card.Content>
  </Card.Root>

  <Card.Root>
    <Card.Header>
      <Card.Title><h2>Set aside</h2></Card.Title>
      <Card.Description>
        Played for {BACKLOG_RULES.setAsideMinutes / 60} hours or more, not finished, and untouched
        for {BACKLOG_RULES.setAsideDays} days or more. Most played first.
      </Card.Description>
    </Card.Header>
    <Card.Content class="responsive-data">
      {#if lists.setAside.length}
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>Game</Table.Head>
              <Table.Head class="text-right">Played</Table.Head>
              <Table.Head class="text-right">Completion</Table.Head>
              <Table.Head class="text-right">Last played</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each shown('aside', lists.setAside) as row (row.game.appid)}
              <Table.Row>
                <Table.Cell>{@render gameButton(row)}</Table.Cell>
                <Table.Cell data-label="Played" class="text-right tabular-nums"
                  >{hoursFromMin(row.game.playtime_forever_min)}h</Table.Cell
                >
                <Table.Cell data-label="Completion" class="text-right tabular-nums"
                  >{row.completion == null ? 'No achievements' : `${row.completion}%`}</Table.Cell
                >
                <Table.Cell data-label="Last played" class="text-right"
                  >{formatDate(row.game.last_played)}</Table.Cell
                >
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
        {@render more('aside', lists.setAside)}
      {:else}<p class="empty">No long-played games have been left behind.</p>{/if}
    </Card.Content>
  </Card.Root>

  <div class="backlog-pair">
    <Card.Root>
      <Card.Header>
        <Card.Title><h2>Tried briefly</h2></Card.Title>
        <Card.Description
          >Launched, but played for less than {BACKLOG_RULES.briefMinutes} minutes.</Card.Description
        >
      </Card.Header>
      <Card.Content class="responsive-data">
        {#if lists.triedBriefly.length}
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Game</Table.Head>
                <Table.Head class="text-right">Played</Table.Head>
                <Table.Head class="text-right">Last played</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each shown('brief', lists.triedBriefly) as row (row.game.appid)}
                <Table.Row>
                  <Table.Cell>{@render gameButton(row)}</Table.Cell>
                  <Table.Cell data-label="Played" class="text-right tabular-nums"
                    >{row.game.playtime_forever_min} min</Table.Cell
                  >
                  <Table.Cell data-label="Last played" class="text-right"
                    >{formatDate(row.game.last_played)}</Table.Cell
                  >
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
          {@render more('brief', lists.triedBriefly)}
        {:else}<p class="empty">Every game you’ve launched got at least an hour.</p>{/if}
      </Card.Content>
    </Card.Root>

    <Card.Root>
      <Card.Header>
        <Card.Title><h2>Never launched</h2></Card.Title>
        <Card.Description>Owned, with no play time recorded by Steam.</Card.Description>
      </Card.Header>
      <Card.Content class="responsive-data">
        {#if lists.neverLaunched.length}
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Game</Table.Head>
                <Table.Head class="text-right">Achievements</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each shown('never', lists.neverLaunched) as row (row.game.appid)}
                <Table.Row>
                  <Table.Cell>{@render gameButton(row)}</Table.Cell>
                  <Table.Cell data-label="Achievements" class="text-right tabular-nums"
                    >{row.game.has_achievements ? row.game.achievements_total : 'None'}</Table.Cell
                  >
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
          {@render more('never', lists.neverLaunched)}
        {:else}<p class="empty">You’ve launched every game you own.</p>{/if}
      </Card.Content>
    </Card.Root>
  </div>

  {#if lists.unknownLastPlayed}
    <p class="as-of">
      {lists.unknownLastPlayed} played game{lists.unknownLastPlayed === 1 ? ' has' : 's have'} no
      last-played date from Steam, so {lists.unknownLastPlayed === 1 ? 'it is' : 'they are'} left
      out of Nearly finished and Set aside.
    </p>
  {/if}
</section>

<style>
  .backlog-pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    align-items: start;
  }
  @media (max-width: 1000px) {
    .backlog-pair {
      grid-template-columns: 1fr;
    }
  }
</style>
