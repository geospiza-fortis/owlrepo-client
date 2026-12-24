<script>
  import Button from "./Button.svelte";

  /** @type {{ label: string, options: { label: string, onclick: () => void }[] }} */
  let { label, options } = $props();

  let open = $state(false);
  let element = $state();
</script>

<svelte:window
  onclick={(event) => {
    if (!element?.contains(event.target)) open = false;
  }}
/>

<div class="dropdown" bind:this={element}>
  <Button expanded={open} onclick={() => (open = !open)}>
    <span class="dropdown-toggle">{label}</span>
  </Button>
  <ul class="dropdown-menu" class:show={open}>
    {#each options as option}
      <li>
        <button
          type="button"
          class="dropdown-item"
          onclick={() => {
            open = false;
            option.onclick();
          }}
        >
          {option.label}
        </button>
      </li>
    {/each}
  </ul>
</div>
