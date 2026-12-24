<script>
  import Button from "./Button.svelte";

  /** @type {{ label: string, options: { label: string, onclick: () => void }[] }} */
  let { label, options } = $props();

  let open = $state(false);
  let element = $state();

  function closeOutside(event) {
    if (!element?.contains(event.target)) open = false;
  }
  function closeWithKey(event) {
    if (!open || event.key !== "Escape") return;
    open = false;
    element.querySelector("button").focus();
  }
</script>

<svelte:window
  onclick={closeOutside}
  onfocusin={closeOutside}
  onkeydown={closeWithKey}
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
