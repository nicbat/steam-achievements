<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { SteamData } from '../../types';
  import { averageCompletion, countedGames, flooredRate } from '#lib/steam.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import MeanValue from './MeanValue.svelte';
  import * as Table from '#lib/components/ui/table/index.js';

  let { data, about }: { data: SteamData | null; about: Snippet } = $props();

  const avg = $derived(data ? averageCompletion(data.games) : null);
  // A worked example pulled from the user's own partly finished games.
  const sample = $derived(
    data
      ? countedGames(data.games)
          .filter((g) => g.achievements_unlocked < g.achievements_total)
          .slice(0, 3)
          .map((g) => ({
            name: g.name,
            u: g.achievements_unlocked,
            t: g.achievements_total,
            raw: (100 * g.achievements_unlocked) / g.achievements_total,
            floored: flooredRate(g.achievements_unlocked, g.achievements_total)
          }))
      : []
  );
</script>

<div class="stack">
  {#if avg}
    <Card.Root>
      <Card.Header><Card.Title>Steam’s method, in three steps</Card.Title></Card.Header>
      <Card.Content>
        <ol class="list-decimal space-y-3 pl-5">
          <li>
            <strong>Only games you’ve started count.</strong> A game enters the average once you
            unlock at least one achievement in it. Games you own but never played are ignored —
            <strong>{avg.countedGames.toLocaleString()}</strong> of yours count right now.
          </li>
          <li>
            <strong>Each game’s percentage is rounded down.</strong> A game at
            {sample[0] ? `${sample[0].u}/${sample[0].t}` : '7/9'} is
            {sample[0] ? sample[0].raw.toFixed(2) : '77.78'}%, which Steam counts as
            <strong>{sample[0] ? sample[0].floored : 77}%</strong> — decimals are always dropped.
          </li>
          <li>
            <strong>Those rounded percentages are averaged</strong>, then rounded down again for the
            badge. Your exact average is <strong><MeanValue value={avg.mean} /></strong>, shown by Steam as
            <strong>{avg.displayed}%</strong>.
          </li>
        </ol>
      </Card.Content>
    </Card.Root>

    {#if sample.length}
      <Card.Root>
        <Card.Header><Card.Title>Worked from your own library</Card.Title></Card.Header>
        <Card.Content class="space-y-3">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Game</Table.Head>
                <Table.Head class="text-right">Unlocked</Table.Head>
                <Table.Head class="text-right">Raw %</Table.Head>
                <Table.Head class="text-right">Counts as</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each sample as s (s.name)}
                <Table.Row>
                  <Table.Cell>{s.name}</Table.Cell>
                  <Table.Cell class="text-right tabular-nums">{s.u}/{s.t}</Table.Cell>
                  <Table.Cell class="text-right tabular-nums muted">{s.raw.toFixed(2)}%</Table.Cell>
                  <Table.Cell class="text-right tabular-nums"
                    ><strong>{s.floored}%</strong></Table.Cell
                  >
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
          <p class="muted text-sm">
            Each game contributes its rounded-down value, so the decimals never reach the average.
            That’s why your badge can sit a point below the exact math.
          </p>
        </Card.Content>
      </Card.Root>
    {/if}

    <Card.Root>
      <Card.Header><Card.Title>Good to know</Card.Title></Card.Header>
      <Card.Content>
        <ul class="list-disc space-y-3 pl-5">
          <li>
            <strong>Starting a new game lowers your average.</strong> It joins at a low percentage and
            pulls the number down. Finishing it brings you back up, but the dip is real. (See “Average
            completion over time” in Trends.)
          </li>
          <li>
            <strong>One unlock might not move the number.</strong> Unlocking 1 of 80 achievements is
            only +1.25% for that game, and averaged across {avg.countedGames.toLocaleString()} games it
            can round to no visible change.
          </li>
          <li>
            <strong>Only the percentage matters, not the count.</strong> A 100% game with 5 achievements
            counts the same as a 100% game with 500.
          </li>
          <li>
            <strong>Perfect games only help.</strong> You have <strong>{avg.perfectGames}</strong>
            game{avg.perfectGames === 1 ? '' : 's'} at 100% — each adds a full 100 to the average.
          </li>
          <li>
            <strong>Finishing a nearly-done game beats spreading unlocks around.</strong> Going 96% →
            100% adds a clean +4 to that game; one unlock each across four fresh games can even lower
            your average. The Optimizer ranks moves by this.
          </li>
        </ul>
      </Card.Content>
    </Card.Root>
  {/if}
  {@render about()}
</div>
