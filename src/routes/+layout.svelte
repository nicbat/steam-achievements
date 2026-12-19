<script lang="ts">
  import '../app.css';
  import * as Tooltip from '#lib/components/ui/tooltip/index.js';
  let { children } = $props();
</script>

<!-- One provider for every tooltip, including those in dialogs outside the sidebar. -->
<Tooltip.Provider delayDuration={200}>
  {@render children()}
</Tooltip.Provider>
