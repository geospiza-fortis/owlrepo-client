<script>
  import Button from "#lib/components/ui/Button.svelte";
  import { slide } from "svelte/transition";
  let { component, params = $bindable(), text } = $props();

  let open = $state(false);
</script>

<div>
  <Button click="info" expanded={open} onclick={() => (open = !open)}>
    {text}
  </Button>
</div>
<div>
  {#if open}
    {@const SvelteComponent = component}
    <div transition:slide>
      <SvelteComponent bind:params />
    </div>
  {/if}
</div>

<style>
  div {
    padding-bottom: 1em;
  }
</style>
