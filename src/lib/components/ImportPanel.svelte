<script lang="ts">
  import { untrack } from 'svelte';
  import { nextBatch } from '#lib/import-model.js';
  import ImportMonitor from './ImportMonitor.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import { Progress } from '#lib/components/ui/progress/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import * as Alert from '#lib/components/ui/alert/index.js';
  import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
  import { fly } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import Artwork from './Artwork.svelte';
  import CountUp from './CountUp.svelte';
  import { pctRate } from '#lib/format.js';
  import { Check, ChevronDown, CircleAlert, Clock } from '@lucide/svelte';
  import { averageCompletion } from '#lib/steam.js';
  import type { ImportView } from '#lib/import-controller.js';
  let {
    state: importState,
    enabled,
    capabilityKnown = true,
    profile = '',
    input = $bindable(''),
    oncheck,
    onresume,
    onpause,
    onskip,
    ondiscard,
    onallow,
    onretry,
    onexport,
    onfile,
    ondemo,
    oncollector,
    onsaved,
    onnew,
    hasSaved = false,
    unsaved = false,
    introduced = false
  }: {
    state: ImportView;
    enabled: boolean;
    capabilityKnown?: boolean;
    profile?: string;
    /** The typed profile, kept by the page so it survives moving between layouts. */
    input?: string;
    oncheck: (profile: string, mode: 'quick' | 'full') => void;
    onresume: () => void;
    onpause: () => void;
    onskip: () => void;
    ondiscard: () => void;
    onallow: () => void;
    onretry: () => void;
    onexport: () => void;
    onfile: () => void;
    ondemo: () => void;
    oncollector: () => void;
    onsaved: () => void;
    onnew: () => void;
    hasSaved?: boolean;
    unsaved?: boolean;
    /** The welcome above already offers the demo, a file drop and the collector steps. */
    introduced?: boolean;
  } = $props();
  // Start from the saved profile, without overwriting anything typed.
  $effect(() => {
    if (profile && !untrack(() => input)) input = profile;
  });
  let confirm = $state<'discard' | 'allow' | 'skip' | null>(null),
    now = $state(Date.now()),
    open = $state<'log' | 'details' | 'games' | null>(null);
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });
  const cp = $derived(importState.checkpoint);
  const pending = $derived(new Set(cp?.operations.map((o) => o.appid) ?? []).size);
  const total = $derived(cp?.selected.length ?? 0);
  const done = $derived(total - pending);
  const inProgress = $derived(['checking', 'running'].includes(importState.stage));
  const limited = $derived(!!cp && cp.retryAt > now);
  const budget = $derived(
    !!cp && cp.calls + (cp.phase === 'lookup' ? 3 : nextBatch(cp.operations).length) > cp.allowance
  );
  const complete = $derived(importState.stage === 'complete');
  const paused = $derived(['paused', 'failed'].includes(importState.stage));
  // Only a problem gets a notice; a pause the user asked for doesn't.
  const attention = $derived(paused && !!cp && (!!cp.blockedOperation || cp.retryAt > 0));
  const incomplete = $derived(new Set(cp?.failures.map((f) => f.appid) ?? []).size);

  // The rarest unlock seen so far, so there is something of yours to look at while waiting.
  const rarest = $derived.by(() => {
    let best: { name: string; icon: string | null; rate: number; game: string } | null = null;
    for (const game of cp?.candidate?.games ?? [])
      for (const a of game.achievements) {
        const rate = a.global_completion_rate_pct;
        if (a.unlocked && rate != null && rate > 0 && (!best || rate < best.rate))
          best = { name: a.name, icon: a.icon, rate, game: game.name };
      }
    return best;
  });

  // One line per game, however many of its checks were affected.
  const problems = $derived(
    [...new Set(cp?.failures.map((f) => f.appid) ?? [])].map((appid) => {
      const failures = cp!.failures.filter((f) => f.appid === appid);
      const messages = failures
        .filter((f) => f.code !== 'user_skipped')
        .map(
          (f) =>
            `${{ schema: 'details', progress: 'progress', rarity: 'rarity' }[f.kind] ?? f.kind}: ${f.message}`
        );
      if (failures.some((f) => f.code === 'user_skipped'))
        messages.push('You skipped this game after Steam denied access. Earlier results are kept.');
      return {
        appid,
        name: cp?.candidate?.games.find((g) => g.appid === appid)?.name ?? `Game ${appid}`,
        text: messages.join(' ')
      };
    })
  );

  const steps = ['Profile', 'Review', 'Import'];
  const step = $derived(
    complete ? 3 : cp?.phase === 'batch' ? 2 : importState.stage === 'review' ? 1 : 0
  );
  const title = $derived(
    {
      idle: 'Import paused',
      checking: 'Checking your profile',
      review: 'Ready to import',
      running: 'Importing your library',
      paused: 'Import paused',
      failed: 'Import paused',
      complete: 'Your library is ready'
    }[importState.stage]
  );
  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
  const stats = $derived.by(() => {
    const games = cp?.candidate?.games ?? [];
    if (importState.stage === 'review')
      return [
        { label: 'Library', value: plural(games.length, 'game') },
        { label: 'To check', value: plural(total, 'game') },
        { label: 'Estimated API calls', value: (cp?.operations.length ?? 0).toLocaleString() }
      ];
    if (cp?.candidate) {
      const average = averageCompletion(games);
      return [
        {
          label: 'Achievements unlocked',
          count: games.reduce((sum, g) => sum + g.achievements_unlocked, 0)
        },
        { label: 'Perfect games', count: average.perfectGames },
        {
          label: complete ? 'Average completion' : 'Average so far',
          count: average.mean,
          decimals: 2,
          suffix: '%'
        }
      ];
    }
    return [];
  });
</script>

<div class="stack import-stack" class:introduced>
  {#if !cp && importState.stage !== 'complete' && capabilityKnown && !enabled}
    <Card.Root>
      <Card.Header>
        <Card.Title
          >{hasSaved ? 'Update your library from a file' : 'Open your Steam library'}</Card.Title
        >
        <Card.Description>Use a collector file, a backup or the sample library.</Card.Description>
      </Card.Header>
      <Card.Content class="stack">
        <Alert.Root>
          <Alert.Title>Live Steam import isn't available here</Alert.Title>
          <Alert.Description>
            This server isn't set up to contact Steam, so profile checks are turned off. Run the
            collector script on your computer and open the file it creates, or explore the sample
            library.
          </Alert.Description>
        </Alert.Root>
        {#if introduced}
          <div class="row flex-wrap">
            <Button variant="outline" onclick={oncollector}>Collector instructions</Button>
          </div>
        {:else}
          <div class="row flex-wrap">
            <Button onclick={onfile}>Open a data file</Button>
            <Button variant="outline" onclick={oncollector}>Collector instructions</Button>
            <Button variant="ghost" onclick={ondemo}>Explore demo</Button>
          </div>
        {/if}
      </Card.Content>
    </Card.Root>
  {:else if !cp && importState.stage !== 'complete'}
    <Card.Root
      ><Card.Header
        ><Card.Title
          >{hasSaved ? 'Refresh your Steam library' : 'Import your Steam library'}</Card.Title
        ><Card.Description
          >{hasSaved
            ? 'Choose a refresh to review before importing.'
            : 'Paste your public profile to get started.'}</Card.Description
        ></Card.Header
      ><Card.Content>
        <form
          onsubmit={(e) => {
            e.preventDefault();
            oncheck(input, e.submitter?.getAttribute('data-mode') === 'full' ? 'full' : 'quick');
          }}
          class="stack"
        >
          <div class="space-y-2">
            <Label for="steam-profile">Steam profile link or SteamID</Label><Input
              id="steam-profile"
              bind:value={input}
              placeholder="https://steamcommunity.com/id/yourname"
              required
              disabled={!enabled || inProgress}
              aria-describedby="profile-help"
            />
            <p id="profile-help" class="muted">Profile and Game details must be public.</p>
          </div>
          {#if hasSaved}<p class="muted text-sm">
              Quick refresh checks new, changed and recently played games. Full recheck checks every
              game.
            </p>{/if}
          <div class="row flex-wrap">
            {#if hasSaved}<Button type="submit" data-mode="quick" disabled={!enabled || inProgress}
                >Quick refresh</Button
              ><Button
                type="submit"
                data-mode="full"
                variant="outline"
                disabled={!enabled || inProgress}>Full recheck</Button
              >{:else}<Button type="submit" disabled={!enabled || inProgress}
                >{importState.stage === 'checking' ? 'Checking profile…' : 'Check profile'}</Button
              >{/if}
          </div>
        </form>
      </Card.Content></Card.Root
    >
  {:else if cp}
    <Card.Root class="import-card">
      <Card.Content class="import-flow">
        <ol class="import-steps" aria-label="Import steps">
          {#each steps as name, index (name)}
            <li class:done={index < step} aria-current={index === step ? 'step' : undefined}>
              <span aria-hidden="true"
                >{#if index < step}<Check class="size-3" />{:else}{index + 1}{/if}</span
              >{name}
            </li>
          {/each}
        </ol>

        <header class="import-head">
          {#if cp.candidate}<Artwork
              class="import-avatar"
              src={cp.candidate.player.avatar}
            />{:else if importState.stage === 'checking'}<span
              class="artwork-placeholder"
              aria-hidden="true"
            ></span>{/if}
          <div class="min-w-0">
            <Card.Title><h2>{title}</h2></Card.Title>
            <p class="muted truncate">{cp.candidate?.player.persona_name ?? cp.profile}</p>
          </div>
        </header>

        {#if attention}
          <Alert.Root role="status" class="import-notice">
            {#if limited}<Clock aria-hidden="true" />{:else}<CircleAlert aria-hidden="true" />{/if}
            <Alert.Description>
              {importState.reason}
              {#if cp.retryAt > 0}<span class="block"
                  >{limited
                    ? `Resume after ${new Date(cp.retryAt).toLocaleTimeString()}.`
                    : 'Ready to resume.'}</span
                >{/if}
            </Alert.Description>
          </Alert.Root>
        {:else if paused && !cp.candidate}
          <p role="status">{importState.reason}</p>
        {:else if importState.stage === 'checking'}
          <p class="muted">Reading your public profile and game list from Steam.</p>
        {:else if importState.stage === 'review'}
          <p class="muted">
            {!hasSaved
              ? 'Next, Atlas checks your achievements game by game. You can pause at any time.'
              : cp.mode === 'full'
                ? 'Full recheck checks every game. Review the work below before starting.'
                : 'Quick refresh checks new, changed and recently played games. Review the work below before starting.'}
          </p>
        {/if}

        {#if importState.stage === 'review' && cp.candidate && !cp.candidate.games.length}
          <Alert.Root>
            <Alert.Title>Empty Steam library</Alert.Title>
            <Alert.Description
              >Continuing replaces your saved library with an empty one. Your plans stay saved.</Alert.Description
            >
          </Alert.Root>
        {/if}

        {#if cp.candidate && importState.stage !== 'review' && !complete}
          <div class={['space-y-2', importState.stage === 'running' && 'import-live']}>
            <div class="flex items-baseline justify-between gap-3">
              <strong class="tabular-nums">{done} of {total} games</strong>
              <span class="muted tabular-nums"
                >{total ? Math.floor((done / total) * 100) : 100}%</span
              >
            </div>
            <Progress
              value={done}
              max={Math.max(total, 1)}
              class="import-bar h-2 motion-reduce:[&_[data-slot=progress-indicator]]:transition-none"
              aria-label="Processed selected games"
            />
          </div>
        {/if}
        {#if cp.candidate && importState.stage !== 'review'}
          <p class="import-saved" role="status">
            {unsaved
              ? 'Not saved. Keep this tab open.'
              : complete
                ? `Library saved in this browser.${incomplete ? ` ${plural(incomplete, 'game')} could not be fully checked; see Import details.` : ''}`
                : importState.pauseRequested
                  ? 'Finishing the current group before pausing.'
                  : inProgress
                    ? 'Keep this tab open. Progress saves as it goes.'
                    : attention
                      ? 'Progress is saved in this browser.'
                      : importState.reason.replace(/^Import paused\.\s*/, '')}
          </p>
        {/if}

        {#if cp.candidate && stats.length}
          <dl class="import-stats">
            {#each stats as stat (stat.label)}
              <div>
                <dt>{stat.label}</dt>
                <dd>
                  {#if 'count' in stat}<CountUp
                      value={stat.count ?? 0}
                      decimals={stat.decimals}
                      suffix={stat.suffix}
                    />{:else}{stat.value}{/if}
                </dd>
              </div>
            {/each}
          </dl>
        {/if}

        <div class="import-actions">
          {#if inProgress}<Button
              variant="outline"
              onclick={onpause}
              disabled={importState.pauseRequested}
              >{importState.pauseRequested ? 'Pausing…' : 'Pause import'}</Button
            >
          {:else if unsaved}<Button onclick={onretry}>Retry saving</Button><Button
              variant="outline"
              onclick={onexport}>Export unsaved results</Button
            >
          {:else if complete}<Button onclick={onsaved}>View library</Button><Button
              variant="outline"
              onclick={onnew}>Check another profile</Button
            >
          {:else if budget}<Button onclick={() => (confirm = 'allow')}
              >Allow up to 1,000 more calls</Button
            >
          {:else}<Button onclick={onresume} disabled={limited || !enabled}
              >{importState.stage === 'review'
                ? 'Start import'
                : cp.phase === 'lookup'
                  ? 'Try again'
                  : 'Resume import'}</Button
            >{/if}
          {#if cp.blockedOperation && importState.stage === 'paused' && !unsaved}<Button
              variant="outline"
              disabled={importState.saving}
              onclick={() => (confirm = 'skip')}>Skip this game</Button
            >{/if}
          {#if hasSaved && !complete}<Button variant="ghost" onclick={onsaved}
              >View saved library</Button
            >{/if}
          {#if !complete}<Button
              variant="ghost"
              class="import-discard"
              onclick={() => (confirm = 'discard')}
              disabled={importState.saving}>Discard import progress</Button
            >{/if}
        </div>

        {#if cp.candidate && importState.stage !== 'review'}
          <div class="import-find">
            {#key rarest?.name}
              <div in:fly={{ y: 10, duration: prefersReducedMotion.current ? 0 : 350 }}>
                {#if rarest}
                  <Artwork class="import-find-icon" src={rarest.icon} />
                  <p class="min-w-0">
                    <span class="muted"
                      >{complete ? 'Your rarest unlock' : 'Rarest find so far'}</span
                    >
                    <strong class="truncate">{rarest.name}</strong>
                  </p>
                  <p class="import-find-rate">
                    <strong>{pctRate(rarest.rate)}</strong>
                    <span class="muted truncate">of {rarest.game} players</span>
                  </p>
                {:else}
                  <span class="muted"
                    >{complete
                      ? 'No rare unlocks in this library yet.'
                      : 'Your rarest find will show up here.'}</span
                  >
                {/if}
              </div>
            {/key}
          </div>
        {/if}
        {#if importState.stage === 'checking' && !cp.candidate}
          <div class="import-skeleton" aria-hidden="true">
            {#each { length: 12 }, index}<span style:animation-delay={`${index * 90}ms`}
              ></span>{/each}
          </div>
        {/if}

        {#if cp.candidate && importState.stage !== 'review' && !complete}<ImportMonitor
            state={importState}
          />{/if}

        <footer class="import-more">
          <div>
            {#if complete && total}{@render toggle('games', 'Checked games')}{/if}
            {@render toggle(
              'details',
              `Import details${incomplete ? ` · ${incomplete} unavailable` : ''}`
            )}
            {#if cp.log?.length}{@render toggle('log', 'Diagnostic log')}{/if}
          </div>
          {#if open === 'games' && complete}
            <ImportMonitor state={importState} />
          {:else if open === 'log' && cp.log?.length}
            <section aria-label="Import activity" class="space-y-2">
              <p class="muted text-xs">
                Latest {cp.log.length} events, oldest first. Updates arrive after each group of games.
              </p>
              <ol class="import-log" aria-label="Recent import events">
                {#each cp.log as entry}<li>
                    <time datetime={entry.at}>{new Date(entry.at).toLocaleTimeString()}</time>
                    <span>{entry.message}</span>
                  </li>{/each}
              </ol>
            </section>
          {:else if open === 'details'}
            <div class="space-y-2 text-sm text-muted-foreground">
              <p>
                {cp.calls.toLocaleString()} / {cp.allowance.toLocaleString()} API calls accounted for.
                Unconfirmed requests stay counted; retries require your action.
              </p>
              {#if hasSaved && !complete}<p>
                  {cp.mode === 'quick'
                    ? 'Quick refresh checks new, changed and recently played games.'
                    : 'Full recheck checks every game.'} Your saved library stays available until the
                  import finishes.
                </p>{/if}
              {#if cp.candidate}<p>SteamID: {cp.candidate.steamid64}</p>{/if}
              {#each problems as problem (problem.appid)}<p>
                  <strong class="text-foreground">{problem.name}</strong> · {problem.text}
                </p>{/each}
            </div>
          {/if}
        </footer>
      </Card.Content>
    </Card.Root>
  {/if}
  {#if importState.reason && !cp}<Alert.Root
      ><Alert.Title>Import status</Alert.Title><Alert.Description
        >{importState.reason}</Alert.Description
      ></Alert.Root
    >{/if}
  {#if !cp && enabled}
    <p class="muted text-sm">
      Checking a profile uses up to 3 API calls. Files stay in this browser.
    </p>
    {#if !introduced}
      <div class="import-alternatives">
        <span class="muted">Or</span>
        <Button variant="link" onclick={onfile}>Open a data file</Button>
        <Button variant="link" onclick={oncollector}>Collector instructions</Button>
        <Button variant="link" onclick={ondemo}>Explore demo</Button>
      </div>
    {/if}
  {/if}
</div>

{#snippet toggle(id: 'log' | 'details' | 'games', label: string)}
  <Button
    variant="ghost"
    size="sm"
    aria-expanded={open === id}
    onclick={() => (open = open === id ? null : id)}
    ><ChevronDown class={open === id ? 'rotate-180' : ''} aria-hidden="true" />{label}</Button
  >
{/snippet}
<AlertDialog.Root
  open={confirm !== null}
  onOpenChange={(v) => {
    if (!v) confirm = null;
  }}
  ><AlertDialog.Content
    ><AlertDialog.Header
      ><AlertDialog.Title
        >{confirm === 'allow'
          ? 'Allow another 1,000 calls?'
          : confirm === 'skip'
            ? 'Skip this game?'
            : 'Discard unfinished import?'}</AlertDialog.Title
      ><AlertDialog.Description
        >{confirm === 'allow'
          ? `${cp?.calls ?? 0} calls remain counted. The total allowance will become ${(cp?.allowance ?? 1000) + 1000}. Estimated unfinished work: ${cp?.operations.length ?? 0} calls.`
          : confirm === 'skip'
            ? `Skip the remaining checks for ${cp?.candidate?.games.find((g) => g.appid === cp.blockedOperation?.appid)?.name ?? 'this game'}. Keep existing results and continue with other games.`
            : 'The last complete library and all plans stay unchanged. The unfinished import checkpoint will be removed. A dispatched request may still finish.'}</AlertDialog.Description
      ></AlertDialog.Header
    ><AlertDialog.Footer
      ><AlertDialog.Cancel>Go back</AlertDialog.Cancel><AlertDialog.Action
        onclick={() => {
          const action = confirm;
          confirm = null;
          if (action === 'allow') onallow();
          else if (action === 'skip') onskip();
          else ondiscard();
        }}
        >{confirm === 'allow'
          ? 'Add allowance and resume'
          : confirm === 'skip'
            ? 'Skip game'
            : 'Discard import progress'}</AlertDialog.Action
      ></AlertDialog.Footer
    ></AlertDialog.Content
  ></AlertDialog.Root
>

<style>
  /* Long rows and bars are hard to scan at full width. */
  .import-stack:not(.introduced) {
    max-width: 820px;
  }
  .import-stack {
    gap: 12px;
  }
  .import-alternatives {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    font-size: 14px;
  }
  .import-alternatives :global([data-slot='button']) {
    color: var(--primary);
  }
  .import-stack :global(.import-flow) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }
  .import-steps {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 24px;
    font-size: 13px;
    color: var(--muted-foreground);
  }
  .import-steps li {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .import-steps span {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border: 1px solid var(--input);
    border-radius: 4px;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .import-steps [aria-current] {
    color: var(--foreground);
    font-weight: 600;
  }
  .import-steps [aria-current] span {
    border-color: var(--primary);
    background: var(--primary);
    color: var(--primary-foreground);
  }
  .import-steps .done span {
    border-color: transparent;
    background: var(--secondary);
    color: var(--primary);
  }
  .import-head {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .import-head h2 {
    line-height: 1.25;
  }
  .import-head :global(.import-avatar) {
    width: 48px;
    height: 48px;
    flex-shrink: 0;
    border-radius: 4px;
  }
  .import-stack :global(.import-notice) {
    border-color: var(--gold);
  }
  .import-stack :global(.import-notice svg) {
    color: var(--gold);
  }
  .import-stack :global(.import-notice [data-slot='alert-description']) {
    color: var(--foreground);
  }
  .artwork-placeholder,
  .import-skeleton span {
    border-radius: 3px;
    background: var(--secondary);
    animation: breathe 1.4s ease-in-out infinite alternate;
  }
  .artwork-placeholder {
    width: 48px;
    height: 48px;
    flex-shrink: 0;
  }
  .import-skeleton {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(116px, 1fr));
    gap: 10px;
  }
  .import-skeleton span {
    aspect-ratio: 184 / 69;
  }
  @keyframes breathe {
    from {
      opacity: 0.25;
    }
    to {
      opacity: 0.9;
    }
  }
  /* A highlight travels along the filled part of the bar while work is happening. */
  .import-live :global([data-slot='progress-indicator']) {
    background: linear-gradient(
        90deg,
        transparent,
        color-mix(in srgb, white 55%, transparent),
        transparent
      )
      0 0 / 140px 100% no-repeat var(--primary);
    animation: flow 1.8s linear infinite;
  }
  @keyframes -global-flow {
    from {
      background-position-x: -140px;
    }
    to {
      background-position-x: 820px;
    }
  }
  .import-find {
    min-height: 60px;
    display: grid;
    align-items: center;
    padding: 8px 12px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--gold) 8%, transparent);
    font-size: 14px;
  }
  .import-find > div {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .import-find strong,
  .import-find p > span {
    display: block;
  }
  .import-find p > span {
    font-size: 13px;
    white-space: nowrap;
  }
  .import-find :global(.import-find-icon) {
    width: 44px;
    height: 44px;
    border-radius: 3px;
  }
  .import-find-rate {
    min-width: 0;
    max-width: 45%;
    margin-left: auto;
    text-align: right;
  }
  .import-find-rate strong {
    color: var(--gold);
    font-variant-numeric: tabular-nums;
  }
  .import-stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border-block: 1px solid var(--border);
  }
  .import-stats div {
    padding: 14px 18px;
    border-left: 1px solid var(--border);
  }
  .import-stats div:first-child {
    padding-left: 0;
    border-left: 0;
  }
  .import-stats dt {
    font-size: 13px;
    color: var(--muted-foreground);
  }
  .import-stats dd {
    font-size: 22px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  .import-saved {
    margin-top: -10px;
    font-size: 13px;
    color: var(--muted-foreground);
  }
  .import-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .import-actions :global(button:first-child) {
    min-width: 144px;
  }
  /* The destructive action sits apart from the way forward. */
  .import-actions :global(.import-discard) {
    margin-left: auto;
    color: var(--muted-foreground);
  }
  .import-more {
    display: grid;
    gap: 12px;
    padding-top: 8px;
    border-top: 1px solid var(--border);
  }
  .import-more > div:first-child {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-inline: -10px;
  }
  .import-more :global([data-slot='button']) {
    color: var(--muted-foreground);
  }
  .import-log {
    max-height: 256px;
    overflow-y: auto;
    font-size: 13px;
  }
  .import-log li {
    display: flex;
    gap: 14px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
  .import-log time {
    flex-shrink: 0;
    color: var(--muted-foreground);
    font-variant-numeric: tabular-nums;
  }
  .import-log span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  @media (max-width: 600px) {
    .import-stats div {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 10px;
    }
    .import-stats dt {
      font-size: 12px;
      line-height: 1.3;
    }
    .import-stats dd {
      font-size: 17px;
    }
    .import-actions :global(button) {
      flex: 1 1 100%;
      margin-left: 0;
    }
  }
</style>
