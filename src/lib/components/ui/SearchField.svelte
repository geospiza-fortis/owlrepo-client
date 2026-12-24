<script>
  import Icon from "./Icon.svelte";

  /**
   * "bar" is for the bar at the top of a phone, with an icon and a button to
   * clear the text. "list" is for suggestions: the ID of the list, if it is
   * open, and the ID of the option that is chosen with the keyboard.
   * @type {{ label: string, id?: string, name?: string, value?: string, bar?: boolean, list?: { id: string, open: boolean, option?: string }, oninput?: (event: any) => void, onkeyup?: (event: any) => void, onkeydown?: (event: any) => void }}
   */
  let {
    label,
    id,
    name,
    value = $bindable(""),
    bar = false,
    list,
    oninput,
    onkeyup,
    onkeydown,
  } = $props();
  let input = $state();

  // like someone who deletes the text, so that everything follows
  function clear() {
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  }
</script>

{#if bar}
  <span class="icon"><Icon name="search" /></span>
{/if}
<input
  type="search"
  class="form-control"
  class:bar
  placeholder={label}
  aria-label={label}
  role={list ? "combobox" : undefined}
  aria-autocomplete={list ? "list" : undefined}
  aria-expanded={list?.open}
  aria-controls={list?.open ? list.id : undefined}
  aria-activedescendant={list?.option}
  autocomplete={list ? "off" : undefined}
  {id}
  {name}
  bind:this={input}
  bind:value
  {oninput}
  {onkeyup}
  {onkeydown}
/>
{#if bar && value}
  <button type="button" aria-label="Clear the search" onclick={clear}>
    <Icon name="clear" />
  </button>
{/if}

<style>
  input {
    flex: 1 1 12rem;
    min-width: 0;
    width: 100%;
    max-width: 24rem;
    min-height: var(--owl-control);
  }
  .icon,
  button {
    display: none;
  }
  @media (max-width: 575.98px) {
    input {
      max-width: none;
    }
  }
  /* the bar is only there below the md breakpoint of bootstrap */
  @media (max-width: 767.98px) {
    .bar {
      max-width: none;
      height: 44px;
      padding: 0 44px;
    }
    /* there is a larger button for it */
    .bar::-webkit-search-cancel-button {
      display: none;
    }
    .icon,
    button {
      position: absolute;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      color: var(--owl-placeholder);
    }
    .icon {
      left: 0;
      pointer-events: none;
    }
    button {
      right: 0;
      padding: 0;
      border: 0;
      background: none;
    }
  }
</style>
