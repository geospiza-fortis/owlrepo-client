<script>
  import Button from "./Button.svelte";

  /** @type {{ label?: string, title?: string, disabled?: boolean, copy: () => unknown }} */
  let { label = "Copy to Clipboard", title, disabled, copy } = $props();

  let copied = $state(false);

  async function onclick() {
    await copy();
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }
</script>

<Button {title} {disabled} {onclick}>{copied ? "Copied" : label}</Button>
