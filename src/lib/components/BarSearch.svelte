<script module>
  // The search in the bar at the top of a phone. The bar stays while the field
  // has the focus or a text, so that people see why the list is short.
</script>

<script>
  import SearchField from "#lib/components/ui/SearchField.svelte";
  import { topBar } from "#lib/top-bar.svelte.js";

  /** @type {{ label: string, value?: string, [other: string]: any }} */
  let { label, value = $bindable(""), ...rest } = $props();

  let part;
  let focused = $state(false);

  $effect(() => {
    // people can be faster than the scripts
    focused = part.contains(document.activeElement);
    return () => (topBar.stays = false);
  });
  $effect(() => {
    topBar.stays = focused || !!value;
  });
</script>

<div
  bind:this={part}
  onfocusin={() => (focused = true)}
  onfocusout={() => (focused = false)}
>
  <SearchField bar {label} bind:value {...rest} />
</div>

<style>
  div {
    display: contents;
  }
</style>
