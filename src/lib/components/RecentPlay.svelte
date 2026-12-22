<script lang="ts">
  import * as Card from '#lib/components/ui/card/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Progress } from '#lib/components/ui/progress/index.js';
  import type { SteamData } from '../../types';
  import { recentPlay } from '#lib/companion.js';
  import { formatDate, hoursFromMin } from '#lib/format.js';

  let { data, onGame }: { data: SteamData; onGame: (appid: number) => void } = $props();

  const recent = $derived(recentPlay(data));
  const top = $derived(recent.games[0]);
  const shareLabel = (share: number) => (share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`);
</script>

<section class="companion">
  <p class="as-of">
    Steam reports play time for the two weeks before this library was collected, on
    {formatDate(data.collected_at)}.
  </p>

  <div class="strip">
    <Card.Root size="sm">
      <Card.Header>
        <Card.Description>Time played</Card.Description>
        <Card.Title class="tile-value">{hoursFromMin(recent.totalMinutes)}h</Card.Title>
      </Card.Header>
    </Card.Root>
    <Card.Root size="sm">
      <Card.Header>
        <Card.Description>Games played</Card.Description>
        <Card.Title class="tile-value">{recent.games.length}</Card.Title>
      </Card.Header>
    </Card.Root>
    <Card.Root size="sm">
      <Card.Header>
        <Card.Description>Most played</Card.Description>
        <Card.Title class="tile-value truncate">{top ? top.game.name : '—'}</Card.Title>
        {#if top}<p class="tile-detail">{shareLabel(top.share)} of your time</p>{/if}
      </Card.Header>
    </Card.Root>
  </div>

  <Card.Root>
    <Card.Header>
      <Card.Title><h2>What you played</h2></Card.Title>
      <Card.Description>Ranked by hours in the last two weeks.</Card.Description>
    </Card.Header>
    <Card.Content class="responsive-data">
      {#if recent.games.length}
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>Game</Table.Head>
              <Table.Head class="text-right">Two weeks</Table.Head>
              <Table.Head>Share of your time</Table.Head>
              <Table.Head class="text-right">All time</Table.Head>
              <Table.Head class="text-right">Completion</Table.Head>
              <Table.Head class="text-right">Last played</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each recent.games as row (row.game.appid)}
              <Table.Row>
                <Table.Cell>
                  <Button variant="link" class="text-button" onclick={() => onGame(row.game.appid)}
                    >{row.game.name}</Button
                  >
                </Table.Cell>
                <Table.Cell data-label="Two weeks" class="text-right tabular-nums"
                  >{hoursFromMin(row.minutes)}h</Table.Cell
                >
                <Table.Cell data-label="Share of your time">
                  <div class="share">
                    <Progress
                      max={100}
                      value={row.share}
                      aria-label={`${row.game.name} share of recent play`}
                    />
                    <span>{shareLabel(row.share)}</span>
                  </div>
                </Table.Cell>
                <Table.Cell data-label="All time" class="text-right tabular-nums"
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
      {:else}
        <p class="empty">
          Steam recorded no play in the two weeks before this library was collected. Refresh your
          library after playing to see it here.
        </p>
      {/if}
    </Card.Content>
  </Card.Root>
</section>
