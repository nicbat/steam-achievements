<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import Play from '@lucide/svelte/icons/play';
  import Calculator from '@lucide/svelte/icons/calculator';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import TrendingUp from '@lucide/svelte/icons/trending-up';
  import FileUp from '@lucide/svelte/icons/file-up';

  let {
    ondemo,
    onguide,
    onbrowse,
    ondropfile,
    importer
  }: {
    ondemo: () => void;
    onguide: () => void;
    onbrowse: () => void;
    ondropfile: (file: File | undefined) => void;
    /** The profile import, shown straight after the headline when it is available. */
    importer?: Snippet;
  } = $props();

  let dragging = $state(false);

  const features = [
    {
      icon: Calculator,
      title: 'Matches your Steam profile',
      text: 'Average completion is worked out the way Steam does it, with the decimals Steam hides.'
    },
    {
      icon: CalendarDays,
      title: 'Your habits and backlog',
      text: 'When you unlock, what you’ve played lately and what you left unfinished.'
    },
    {
      icon: TrendingUp,
      title: 'What to unlock next',
      text: 'The achievements that raise your average most, saved to a plan you can export.'
    }
  ];

  // Figures from the sample library behind "Explore demo", so the preview matches it.
  const previewTiles = [
    { value: '32.93%', label: 'Avg completion', tone: 'text-primary' },
    { value: '1,353', label: 'Achievements', tone: 'text-gold' },
    { value: '8', label: 'Perfect games', tone: 'text-success' },
    { value: '203', label: 'Owned games', tone: '' }
  ];
  const previewRows = [
    { name: 'Bomb Squad', rate: '1.1%' },
    { name: 'Plague-opoly', rate: '1.1%' },
    { name: 'INKvinsible', rate: '1.8%' }
  ];
</script>

<section class="welcome" aria-labelledby="welcome-title">
  <div class="welcome-hero">
    <div class="min-w-0">
      <h2 id="welcome-title" class="welcome-title">
        See where your Steam completion really stands.
      </h2>
      <p class="welcome-lede">
        A dashboard for your achievements: every unlock, your rarest wins, and the exact moves that
        raise your completion percentage the most.
      </p>
      <div class="welcome-cta">
        <Button size="lg" variant={importer ? 'outline' : 'default'} onclick={ondemo}><Play aria-hidden="true" />Explore demo</Button>
        <Button size="lg" variant="link" onclick={onguide}>Get your file in 3 steps →</Button>
      </div>
    </div>

    <div class="welcome-preview" aria-hidden="true">
      <Card.Root size="sm">
        <Card.Content class="space-y-3">
          <div class="grid grid-cols-2 gap-2">
            {#each previewTiles as tile (tile.label)}
              <div class="rounded-md bg-muted/40 p-2">
                <div class="text-lg font-semibold tabular-nums {tile.tone}">{tile.value}</div>
                <div class="text-xs text-muted-foreground">{tile.label}</div>
              </div>
            {/each}
          </div>
          <div class="space-y-1">
            <div class="text-xs font-medium text-muted-foreground">Your rarest unlocks</div>
            {#each previewRows as row (row.name)}
              <div class="flex items-center gap-2 text-sm">
                <span class="flex-1 truncate">{row.name}</span>
                <span class="text-gold tabular-nums">{row.rate}</span>
              </div>
            {/each}
          </div>
        </Card.Content>
      </Card.Root>
    </div>
  </div>

  {@render importer?.()}

  <div class="welcome-features strip">
    {#each features as feature (feature.title)}
      <Card.Root size="sm">
        <Card.Header>
          <feature.icon class="size-5 text-primary" aria-hidden="true" />
          <Card.Title><h3>{feature.title}</h3></Card.Title>
          <Card.Description>{feature.text}</Card.Description>
        </Card.Header>
      </Card.Root>
    {/each}
  </div>

  <button
    type="button"
    class="welcome-drop"
    class:dragging
    onclick={onbrowse}
    ondragover={(e) => {
      e.preventDefault();
      dragging = true;
    }}
    ondragleave={() => (dragging = false)}
    ondrop={(e) => {
      e.preventDefault();
      dragging = false;
      ondropfile(e.dataTransfer?.files?.[0]);
    }}
  >
    <FileUp class="size-5" aria-hidden="true" />
    <span><strong>Open a data file</strong> or drop it here.</span>
  </button>
  <p class="welcome-privacy">
    Your library and plans are saved only in this browser. There is no account.
  </p>
</section>
