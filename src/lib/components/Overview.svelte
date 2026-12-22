<script lang="ts">
  import * as Tooltip from '#lib/components/ui/tooltip/index.js';
  import Artwork from './Artwork.svelte';
  import MeanValue from './MeanValue.svelte';
  import { Progress } from '#lib/components/ui/progress/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import type { SteamData } from '../../types';
  import { averageCompletion, accountAgeYears, formatHours, flooredRate } from '../steam';
  import { flattenAchievements } from '../derive';
  import { projectAverage, type PlanItem } from '../plan';
  import { pctRate, formatDate } from '../format';
  let {
    data,
    items,
    onGame
  }: { data: SteamData; items: PlanItem[]; onGame: (appid: number) => void } = $props();
  const avg = $derived(averageCompletion(data.games));
  const projected = $derived(projectAverage(data.games, items));
  const age = $derived(accountAgeYears(data.player.account_created));
  const rarest = $derived(
    flattenAchievements(data)
      .filter((a) => a.unlocked && a.globalRate != null)
      .sort((a, b) => a.globalRate! - b.globalRate!)
      .slice(0, 8)
  );
  const almost = $derived(
    data.games
      .filter(
        (g) =>
          g.has_achievements &&
          g.achievements_unlocked > 0 &&
          g.achievements_unlocked < g.achievements_total
      )
      .sort(
        (a, b) =>
          a.achievements_total -
            a.achievements_unlocked -
            (b.achievements_total - b.achievements_unlocked) ||
          flooredRate(b.achievements_unlocked, b.achievements_total) -
            flooredRate(a.achievements_unlocked, a.achievements_total)
      )
      .slice(0, 6)
  );
  const stats = $derived([
    {
      label: 'Average completion',
      value: `${avg.mean.toFixed(2)}%`,
      detail: `${avg.countedGames} games`,
      accent: true
    },
    {
      label: 'Perfect games',
      value: avg.perfectGames.toLocaleString(),
      detail: ''
    },
    {
      label: 'Achievements',
      value: data.totals.total_achievements_unlocked.toLocaleString(),
      detail: `of ${data.totals.total_achievements.toLocaleString()} available`
    },
    {
      label: 'Time played',
      value: `${formatHours(data.totals.total_playtime_hours)}h`,
      detail: ''
    },
    {
      label: 'Owned games',
      value: data.totals.owned_games.toLocaleString(),
      detail: ''
    },
    {
      label: 'With achievements',
      value: data.totals.games_with_achievements.toLocaleString(),
      detail: ''
    }
  ]);
</script>

<section class="overview">
  <header class="profile">
    <Artwork class="avatar" src={data.player.avatar} />
    <div>
      <h2>{data.player.persona_name ?? data.steamid64}</h2>
      <p>
        {#if data.player.steam_level != null}Level {data.player
            .steam_level}{/if}{#if age != null}<span>{age} year account</span
          >{/if}{#if data.player.country}<span>{data.player.country}</span>{/if}
      </p>
    </div>
    <Button
      variant="outline"
      class="steam-link"
      href={`https://steamcommunity.com/profiles/${data.steamid64}`}
      target="_blank"
      rel="noreferrer">Steam profile ↗</Button
    >
  </header>
  <div class="stats strip">
    {#each stats as stat}<Card.Root layout="padded" class={stat.accent ? 'stat accent' : 'stat'}>
        <h2>{stat.label}</h2>
        <strong
          >{#if stat.label === 'Average completion'}<MeanValue value={avg.mean} />{:else}{stat.value}{/if}</strong
        >
        {#if stat.detail}<p>{stat.detail}</p>{/if}
      </Card.Root>{/each}
  </div>
  <p class="overview-note">
    Average completion uses Steam’s method: each game is rounded down, then averaged. Steam shows
    the result as a whole number (<strong>{avg.displayed}%</strong>); the dimmed decimals above
    are the exact figure. Data collected {formatDate(data.collected_at)}.
  </p>
  {#if items.length}<Card.Root layout="padded" class="overview-projection">
      <div>
        <strong>Your plan</strong>
        <p>
          {items.length} achievement{items.length === 1 ? '' : 's'} across {new Set(
            items.map((i) => i.appid)
          ).size} games
        </p>
      </div>
      <div class="projection-value">
        <MeanValue value={avg.mean} /> <span>→</span>
        <b><MeanValue value={projected.mean} /></b><small
          >{projected.mean - avg.mean >= 0 ? '+' : ''}{(projected.mean - avg.mean).toFixed(2)} points</small
        >
      </div>
    </Card.Root>{/if}
  <section class="block">
    <div class="section-head">
      <div>
        <h2>Close to the finish</h2>
      </div>
    </div>
    {#if almost.length}<div class="almost-grid">
        {#each almost as game}<Button
            variant="ghost"
            class="game-card !h-auto !block !whitespace-normal"
            onclick={() => onGame(game.appid)}
            ><Artwork
              class="game-artwork"
              src={`https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/header.jpg`}
            />
            <div class="game-info">
              <strong>{game.name}</strong>
              <div class="game-detail">
                <span>{game.achievements_total - game.achievements_unlocked} left</span><span
                  >{flooredRate(game.achievements_unlocked, game.achievements_total)}%</span
                >
              </div>
              <Progress
                value={(100 * game.achievements_unlocked) / game.achievements_total}
                aria-label={`${game.name} completion`}
              />
            </div></Button
          >{/each}
      </div>{:else}<p class="empty">
        Start earning achievements in a game to see your next finish here.
      </p>{/if}
  </section>
  <Card.Root>
    <Card.Header>
      <Card.Title><h2>Your rarest unlocks</h2></Card.Title>
      <Card.Description>Achievements you’ve earned that few other players have.</Card.Description>
    </Card.Header>
    <Card.Content class="responsive-data">
      {#if rarest.length}
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>Achievement</Table.Head>
              <Table.Head>Game</Table.Head>
              <Table.Head class="text-right">Players</Table.Head>
              <Table.Head class="text-right">Unlocked</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each rarest as achievement (achievement.id)}
              <Table.Row>
                <Table.Cell>
                  <div class="rare-achievement">
                    <Artwork class="achievement-artwork" src={achievement.icon} />
                    <div class="min-w-0">
                      <strong>{achievement.name}</strong>
                      {#if achievement.description}
                        <Tooltip.Root>
                          <Tooltip.Trigger>
                            {#snippet child({ props })}
                              <small {...props} class="rare-description line-clamp-1"
                                >{achievement.description}</small
                              >
                            {/snippet}
                          </Tooltip.Trigger>
                          <Tooltip.Content class="max-w-xs">{achievement.description}</Tooltip.Content>
                        </Tooltip.Root>
                      {/if}
                    </div>
                  </div>
                </Table.Cell>
                <Table.Cell data-label="Game">
                  <Button
                    variant="link"
                    class="text-button"
                    onclick={() => onGame(achievement.appid)}>{achievement.game}</Button
                  >
                </Table.Cell>
                <Table.Cell data-label="Players" class="rare-rate text-right"
                  >{pctRate(achievement.globalRate)}</Table.Cell
                >
                <Table.Cell data-label="Unlocked" class="rare-date text-right"
                  >{formatDate(achievement.unlockTime)}</Table.Cell
                >
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      {:else}<p class="empty">
          Unlock achievements with global rarity data to see your collection here.
        </p>{/if}
    </Card.Content>
  </Card.Root>
</section>

<style>
  .overview {
    display: grid;
    gap: 16px;
    /* The docked plan narrows this page without narrowing the window. */
    container-type: inline-size;
  }
  .profile {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  :global(.avatar) {
    width: 48px;
    height: 48px;
    border-radius: var(--radius);
  }
  .profile h2 {
    margin: 0;
    font-size: 18px;
    font-weight: 650;
  }
  .profile p {
    margin: 2px 0 0;
    color: var(--muted-foreground);
    font-size: 14px;
  }
  .profile p span {
    margin-left: 14px;
  }
  :global(.steam-link) {
    margin-left: auto;
  }
  .stats :global(.stat) {
    gap: 4px;
    padding: 14px 16px;
  }
  .stats h2 {
    font-size: 13px;
    font-weight: 500;
    color: var(--muted-foreground);
    margin: 0;
  }
  .stats strong {
    font-size: 24px;
    letter-spacing: -0.5px;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }
  .stats :global(.accent strong) {
    color: var(--primary);
  }
  .overview-note {
    margin: -4px 0 0;
    font-size: 13px;
    color: var(--muted-foreground);
  }
  .stats p {
    font-size: 13px;
    color: var(--muted-foreground);
    margin: 0;
  }
  :global(.overview-projection) {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    align-items: center;
    flex-direction: row;
    flex-wrap: wrap;
  }
  :global(.overview-projection) p {
    font-size: 14px;
    color: var(--muted-foreground);
    margin: 5px 0 0;
  }
  .projection-value {
    font-size: 22px;
    font-variant-numeric: tabular-nums;
  }
  .projection-value span {
    margin: 0 8px;
    color: var(--muted-foreground);
  }
  .projection-value b {
    color: var(--primary);
  }
  .projection-value small {
    display: block;
    font-size: 14px;
    text-align: right;
    color: var(--muted-foreground);
    margin-top: 4px;
  }
  .section-head {
    display: flex;
    justify-content: space-between;
    margin: 8px 0 12px;
  }
  .almost-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  :global(.game-card) {
    overflow: hidden;
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: 0;
    text-align: left;
    color: inherit;
    cursor: pointer;
    font: inherit;
  }
  :global(.game-artwork) {
    width: 100%;
    aspect-ratio: 460/160;
    object-fit: cover;
    display: flex;
  }
  .game-info {
    padding: 12px;
  }
  .game-info strong {
    display: block;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
    font-size: 14px;
    font-weight: 550;
  }
  .game-detail {
    display: flex;
    justify-content: space-between;
    font-size: 14px;
    color: var(--muted-foreground);
    margin: 4px 0 8px;
  }
  :global(.achievement-artwork) {
    width: 36px;
    height: 36px;
    flex-shrink: 0;
    border-radius: 3px;
    object-fit: cover;
  }
  .rare-achievement {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .rare-achievement strong {
    display: block;
    font-size: 14px;
    font-weight: 550;
  }
  .rare-description {
    margin-top: 2px;
    font-size: 13px;
    color: var(--muted-foreground);
    white-space: normal;
  }
  .overview :global(.rare-rate) {
    color: var(--primary);
  }
  .overview :global(.rare-date) {
    color: var(--muted-foreground);
  }
  @media (max-width: 700px) {
    .overview :global(.responsive-data td) {
      text-align: left;
    }
  }
  .empty {
    color: var(--muted-foreground);
    padding: 24px;
    border: 1px dashed var(--border);
    border-radius: var(--radius-lg);
    font-size: 14px;
  }
  @container (max-width: 960px) {
    .stats {
      grid-auto-flow: row;
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @container (max-width: 560px) {
    .stats {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 800px) {
    .almost-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 500px) {
    .profile {
      flex-wrap: wrap;
    }
    :global(.steam-link) {
      margin-left: 64px;
    }
    .almost-grid {
      grid-template-columns: 1fr;
    }
    :global(.overview-projection) {
      align-items: flex-start;
      flex-direction: column;
    }
    .projection-value small {
      text-align: left;
    }
  }
</style>
