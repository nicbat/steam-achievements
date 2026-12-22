<script lang="ts">
  import * as Card from '#lib/components/ui/card/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import * as Chart from '#lib/components/ui/chart/index.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Progress } from '#lib/components/ui/progress/index.js';
  import { BarChart } from 'layerchart';
  import Artwork from './Artwork.svelte';
  import type { SteamData } from '../../types';
  import { activity } from '#lib/companion.js';
  import { formatDate } from '#lib/format.js';

  let { data, onGame }: { data: SteamData; onGame: (appid: number) => void } = $props();

  const stats = $derived(activity(data));

  const chartConfig = { count: { label: 'Unlocks', color: 'var(--primary)' } };
  const weekdayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const weekdayData = $derived(
    stats.weekdays.map((count, i) => ({ label: weekdayNames[i], count }))
  );
  const hourData = $derived(stats.hours.map((count, hour) => ({ label: String(hour), count })));
  const rangeStart = $derived(
    new Date(Date.parse(data.collected_at) - 30 * 86400000).toISOString()
  );
  // 24 bars are too dense to label each one; show every third hour.
  const hourTick = (label: string) => (Number(label) % 3 === 0 ? `${label}:00` : '');
  // Round the axis up to a labelled step so no bar rises past the top gridline.
  function axisTop(rows: { count: number }[]) {
    const max = Math.max(1, ...rows.map((row) => row.count));
    const step = 10 ** Math.floor(Math.log10(max)) / 5;
    const nice = [1, 2.5, 5, 10].map((n) => n * step).find((n) => max / n <= 5) ?? max;
    return Math.ceil(max / nice) * nice;
  }
  const numberLabel = (value: number) => (Number.isInteger(value) ? value.toLocaleString() : '');

  // Day and month keys are local calendar dates; format them without a time-zone shift.
  function dayLabel(key: string | null) {
    if (!key) return '—';
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }
  function monthLabel(key: string) {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }
</script>

<section class="companion">
  {#if stats.total}
    <div class="strip">
      <Card.Root size="sm">
        <Card.Header>
          <Card.Description>Last 30 days</Card.Description>
          <Card.Title class="tile-value">{stats.last30Days.toLocaleString()}</Card.Title>
          <p class="tile-detail">{formatDate(rangeStart)} – {formatDate(data.collected_at)}</p>
        </Card.Header>
      </Card.Root>
      <Card.Root size="sm">
        <Card.Header>
          <Card.Description>Days with an unlock</Card.Description>
          <Card.Title class="tile-value">{stats.activeDays.toLocaleString()}</Card.Title>
          <p class="tile-detail">{stats.total.toLocaleString()} dated unlocks</p>
        </Card.Header>
      </Card.Root>
      <Card.Root size="sm">
        <Card.Header>
          <Card.Description>Longest streak</Card.Description>
          <Card.Title class="tile-value"
            >{stats.longestStreak.days} day{stats.longestStreak.days === 1 ? '' : 's'}</Card.Title
          >
          <p class="tile-detail">
            {stats.longestStreak.days > 1
              ? `${dayLabel(stats.longestStreak.start)} – ${dayLabel(stats.longestStreak.end)}`
              : dayLabel(stats.longestStreak.start)}
          </p>
        </Card.Header>
      </Card.Root>
      <Card.Root size="sm">
        <Card.Header>
          <Card.Description>Busiest day</Card.Description>
          <Card.Title class="tile-value">{stats.busiestDays[0].count} unlocks</Card.Title>
          <p class="tile-detail">{dayLabel(stats.busiestDays[0].day)}</p>
        </Card.Header>
      </Card.Root>
    </div>

    <div class="activity-charts">
      <Card.Root>
        <Card.Header>
          <Card.Title><h2>By weekday</h2></Card.Title>
          <Card.Description>All dated unlocks, in your local time.</Card.Description>
        </Card.Header>
        <Card.Content>
          <Chart.Container config={chartConfig} class="!aspect-auto activity-chart">
            <BarChart
              padding={{ left: 40, right: 12, top: 12, bottom: 28 }}
              data={weekdayData}
              x="label"
              y="count"
              yDomain={[0, axisTop(weekdayData)]}
              series={[{ key: 'count', label: 'Unlocks', value: 'count', color: 'var(--primary)' }]}
              rule={false}
              grid={{ x: false, y: true }}
              props={{ yAxis: { format: numberLabel }, bars: { radius: 2 } }}
            >
              {#snippet tooltip()}<Chart.Tooltip />{/snippet}
            </BarChart>
          </Chart.Container>
        </Card.Content>
      </Card.Root>
      <Card.Root>
        <Card.Header>
          <Card.Title><h2>By hour</h2></Card.Title>
          <Card.Description>When in the day your unlocks happen.</Card.Description>
        </Card.Header>
        <Card.Content>
          <Chart.Container config={chartConfig} class="!aspect-auto activity-chart">
            <BarChart
              padding={{ left: 40, right: 12, top: 12, bottom: 28 }}
              data={hourData}
              x="label"
              y="count"
              yDomain={[0, axisTop(hourData)]}
              series={[{ key: 'count', label: 'Unlocks', value: 'count', color: 'var(--primary)' }]}
              rule={false}
              grid={{ x: false, y: true }}
              props={{
                xAxis: { format: hourTick },
                yAxis: { format: numberLabel },
                bars: { radius: 2 }
              }}
            >
              {#snippet tooltip()}<Chart.Tooltip />{/snippet}
            </BarChart>
          </Chart.Container>
        </Card.Content>
      </Card.Root>
    </div>

    <Card.Root>
      <Card.Header>
        <Card.Title><h2>Top game each month</h2></Card.Title>
        <Card.Description
          >The game with the most unlocks in each of your last {stats.focus.length} active months.</Card.Description
        >
      </Card.Header>
      <Card.Content class="responsive-data">
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>Month</Table.Head>
              <Table.Head>Main game</Table.Head>
              <Table.Head>Share of the month’s unlocks</Table.Head>
              <Table.Head class="text-right">Unlocks</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each stats.focus as month (month.month)}
              <Table.Row>
                <Table.Cell>{monthLabel(month.month)}</Table.Cell>
                <Table.Cell data-label="Main game">
                  <Button variant="link" class="text-button" onclick={() => onGame(month.topAppid)}
                    >{month.topGame}</Button
                  >
                </Table.Cell>
                <Table.Cell data-label="Share of the month’s unlocks">
                  <div class="share">
                    <Progress
                      max={100}
                      value={month.share}
                      aria-label={`${month.topGame} share of ${monthLabel(month.month)}`}
                    />
                    <span>{Math.round(month.share)}%</span>
                  </div>
                </Table.Cell>
                <Table.Cell data-label="Unlocks" class="text-right tabular-nums"
                  >{month.topCount} of {month.total}</Table.Cell
                >
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </Card.Content>
    </Card.Root>

    <div class="activity-lists">
      <Card.Root>
        <Card.Header>
          <Card.Title><h2>Busiest days</h2></Card.Title>
        </Card.Header>
        <Card.Content class="responsive-data">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Day</Table.Head>
                <Table.Head>Mostly</Table.Head>
                <Table.Head class="text-right">Unlocks</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each stats.busiestDays as day (day.day)}
                <Table.Row>
                  <Table.Cell>{dayLabel(day.day)}</Table.Cell>
                  <Table.Cell data-label="Mostly">
                    <Button
                      variant="link"
                      class="text-button"
                      onclick={() => onGame(day.topAppid)}>{day.topGame}</Button
                    >
                  </Table.Cell>
                  <Table.Cell data-label="Unlocks" class="text-right tabular-nums"
                    >{day.count}</Table.Cell
                  >
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </Card.Content>
      </Card.Root>

      <Card.Root>
        <Card.Header>
          <Card.Title><h2>Recent unlocks</h2></Card.Title>
        </Card.Header>
        <Card.Content>
          <ul class="recent-unlocks">
            {#each stats.recent as unlock (`${unlock.appid}:${unlock.name}:${unlock.time}`)}
              <li>
                <Artwork class="achievement-artwork" src={unlock.icon} />
                <div class="min-w-0">
                  <strong>{unlock.name}</strong>
                  <Button variant="link" class="text-button" onclick={() => onGame(unlock.appid)}
                    >{unlock.game}</Button
                  >
                </div>
                <time datetime={new Date(unlock.time).toISOString()}
                  >{formatDate(new Date(unlock.time).toISOString())}</time
                >
              </li>
            {/each}
          </ul>
        </Card.Content>
      </Card.Root>
    </div>
  {:else}
    <p class="empty">
      This library has no dated achievement unlocks yet. Unlock times come from Steam when you
      import or refresh.
    </p>
  {/if}
</section>

<style>
  .activity-charts,
  .activity-lists {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    align-items: start;
  }
  :global(.activity-chart) {
    height: 220px;
  }
  .recent-unlocks {
    display: grid;
  }
  .recent-unlocks li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
  .recent-unlocks li:last-child {
    border-bottom: 0;
  }
  .recent-unlocks strong {
    display: block;
    font-size: 14px;
    font-weight: 550;
  }
  .recent-unlocks :global(.text-button) {
    min-height: 0;
    font-size: 13px;
    color: var(--muted-foreground);
  }
  .recent-unlocks time {
    margin-left: auto;
    font-size: 13px;
    white-space: nowrap;
    color: var(--muted-foreground);
  }
  .recent-unlocks :global(.achievement-artwork) {
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    border-radius: 3px;
  }
  @media (max-width: 1000px) {
    .activity-charts,
    .activity-lists {
      grid-template-columns: 1fr;
    }
  }
</style>
