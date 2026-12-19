<script lang="ts">
  import '../app.css';
  import * as Tooltip from '#lib/components/ui/tooltip/index.js';
  import { Toaster } from '#lib/components/ui/sonner/index.js';
  let { children } = $props();
</script>

<!-- One provider for every tooltip, including those in dialogs outside the sidebar. -->
<Tooltip.Provider delayDuration={200}>
  {@render children()}
</Tooltip.Provider>
<!-- The theme is always dark; there is no light mode to follow. -->
<Toaster theme="dark" position="bottom-right" closeButton />
