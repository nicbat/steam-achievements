<script lang="ts">
  import { Button } from '#lib/components/ui/button/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import Play from '@lucide/svelte/icons/play';
  import Calculator from '@lucide/svelte/icons/calculator';
  import Gem from '@lucide/svelte/icons/gem';
  import TrendingUp from '@lucide/svelte/icons/trending-up';
  import FileUp from '@lucide/svelte/icons/file-up';

  let {
    ondemo,
    onguide,
    onbrowse,
    ondropfile
  }: {
    ondemo: () => void;
    onguide: () => void;
    onbrowse: () => void;
    ondropfile: (file: File | undefined) => void;
  } = $props();

  let dragging = $state(false);

  const features = [
    {
      icon: Calculator,
      title: 'Steam-exact math',
      text: 'Completion figured the way Steam does it, so the number here matches your profile.'
    },
    {
      icon: Gem,
      title: 'Your rarest unlocks',
      text: 'Surface the achievements almost nobody else managed to earn.'
    },
    {
      icon: TrendingUp,
      title: 'The optimizer',
      text: 'The exact moves that raise your average most, planned and exportable.'
    }
  ];

  // Figures from the sample library behind "Explore the live demo", so the preview matches it.
  const previewTiles = [
    { value: '32.93', label: 'Avg completion', tone: 'text-primary' },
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
        <Button size="lg" onclick={ondemo}><Play aria-hidden="true" />Explore the live demo</Button>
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
                <span class="size-5 rounded bg-muted"></span>
                <span class="flex-1 truncate">{row.name}</span>
                <span class="text-gold tabular-nums">{row.rate}</span>
              </div>
            {/each}
          </div>
        </Card.Content>
      </Card.Root>
    </div>
  </div>

  <div class="welcome-features">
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
    <span><strong>Already have a data file?</strong> Drop it here, or click to browse.</span>
  </button>
  <p class="welcome-privacy">
    Your library and plans are saved only in this browser. There is no account.
  </p>
</section>
