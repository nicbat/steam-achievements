<script lang="ts">
  import * as Tooltip from '#lib/components/ui/tooltip/index.js';

  /**
   * The exact average completion, e.g. 32.45%. Steam floors this to a whole number, so
   * the whole part shows in full ink and the decimals Steam discards are dimmed. Two
   * decimals show inline; the full precision and the flooring are explained in a tooltip.
   */
  let { value, dp = 2, fullDp = 5 }: { value: number; dp?: number; fullDp?: number } = $props();

  const whole = $derived(Math.floor(value));
  // Truncate rather than round, so the fraction never carries into the whole part and
  // always agrees with Steam's floor. The epsilon guards against float under-representation.
  const frac = (places: number) =>
    Math.floor((value - whole) * 10 ** places + 1e-6)
      .toString()
      .padStart(places, '0');
</script>

<Tooltip.Root>
  <Tooltip.Trigger>
    {#snippet child({ props })}
      <span {...props} class="mean">{whole}<span class="mean-frac">.{frac(dp)}</span>%</span>
    {/snippet}
  </Tooltip.Trigger>
  <Tooltip.Content>
    Exact mean {whole}.{frac(fullDp)}%. Steam floors it to {whole}%, so the decimals aren’t
    counted.
  </Tooltip.Content>
</Tooltip.Root>

<style>
  .mean {
    white-space: nowrap;
  }
  .mean-frac {
    color: var(--muted-foreground);
    font-weight: 400;
  }
</style>
