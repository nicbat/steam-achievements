<script lang="ts">
  import type { Component } from 'svelte';
  import { Diamond } from '@lucide/svelte';
  import * as Sidebar from '#lib/components/ui/sidebar/index.js';

  type Destination = { id: string; name: string; icon: Component };

  let {
    destinations,
    active,
    status,
    onnavigate
  }: {
    destinations: Destination[];
    active: string;
    status: string;
    onnavigate: (id: string) => void;
  } = $props();

  const sidebar = Sidebar.useSidebar();

  function select(id: string) {
    // On phones the sidebar is a sheet; close it so the chosen view is visible.
    sidebar.setOpenMobile(false);
    onnavigate(id);
  }
</script>

<Sidebar.Root>
  <Sidebar.Header>
    <a href="/" class="wordmark"><Diamond size={22} />Achievement Atlas</a>
  </Sidebar.Header>
  <Sidebar.Content>
    <Sidebar.Group>
      <nav aria-label="Main navigation">
        <Sidebar.Menu>
          {#each destinations as destination (destination.id)}
            <Sidebar.MenuItem>
              <Sidebar.MenuButton
                isActive={active === destination.id}
                aria-current={active === destination.id ? 'page' : undefined}
                onclick={() => select(destination.id)}
              >
                <destination.icon />
                <span>{destination.name}</span>
              </Sidebar.MenuButton>
            </Sidebar.MenuItem>
          {/each}
        </Sidebar.Menu>
      </nav>
    </Sidebar.Group>
  </Sidebar.Content>
  <Sidebar.Footer>
    <p class="sidebar-status">{status}</p>
  </Sidebar.Footer>
</Sidebar.Root>
