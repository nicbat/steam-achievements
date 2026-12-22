<script lang="ts">
  import { untrack } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { Tween, prefersReducedMotion } from 'svelte/motion';

  /** A number that climbs to each new value. Assistive technology reads only the real value. */
  let {
    value,
    decimals = 0,
    suffix = ''
  }: { value: number; decimals?: number; suffix?: string } = $props();

  const shown = new Tween(
    untrack(() => value),
    { duration: 700, easing: cubicOut }
  );
  $effect(() => {
    void shown.set(value, prefersReducedMotion.current ? { duration: 0 } : undefined);
  });
  const format = (n: number) =>
    n.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    }) + suffix;
</script>

<span aria-hidden="true">{format(shown.current)}</span><span class="sr-only">{format(value)}</span>
