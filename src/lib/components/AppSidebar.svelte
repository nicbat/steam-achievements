<script lang="ts">
  import type { Component } from 'svelte';
  import { Diamond } from '@lucide/svelte';
  import * as Sidebar from '#lib/components/ui/sidebar/index.js';

  type Destination = { id: string; name: string; icon: Component; count?: number };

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

  const sections = [
    { label: '', ids: ['overview'] },
    { label: 'Your games', ids: ['recent', 'library', 'achievements', 'activity', 'backlog'] },
    { label: 'Progress', ids: ['optimizer', 'trends', 'plan'] },
    { label: 'Data and help', ids: ['data', 'import', 'about'] }
  ];
  const groups = $derived(
    sections
      .map((s) => ({ label: s.label, items: destinations.filter((d) => s.ids.includes(d.id)) }))
      .filter((s) => s.items.length)
  );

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
    <nav aria-label="Main navigation">
      {#each groups as group (group.label)}
        <Sidebar.Group>
          {#if group.label}<Sidebar.GroupLabel>{group.label}</Sidebar.GroupLabel>{/if}
          <Sidebar.Menu>
            {#each group.items as destination (destination.id)}
              <Sidebar.MenuItem>
                <Sidebar.MenuButton
                  isActive={active === destination.id}
                  aria-current={active === destination.id ? 'page' : undefined}
                  onclick={() => select(destination.id)}
                >
                  <destination.icon />
                  <span>{destination.name}</span>
                  {#if destination.count}
                    <small class="sidebar-count" aria-hidden="true"
                      >{destination.count.toLocaleString()}</small
                    >
                  {/if}
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
            {/each}
          </Sidebar.Menu>
        </Sidebar.Group>
      {/each}
    </nav>
  </Sidebar.Content>
  <Sidebar.Footer>
    <p class="sidebar-status">{status}</p>
  </Sidebar.Footer>
</Sidebar.Root>
