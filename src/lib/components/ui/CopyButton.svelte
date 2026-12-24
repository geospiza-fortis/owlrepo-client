<script>
  import Button from "./Button.svelte";

  /**
   * "copy" fails if it throws or returns false.
   * @type {{ label?: string, title?: string, disabled?: boolean, copy: () => unknown }}
   */
  let { label = "Copy to Clipboard", title, disabled, copy } = $props();

  let result = $state("");

  async function onclick() {
    try {
      result = (await copy()) === false ? "Could not copy" : "Copied";
    } catch (err) {
      console.error(err);
      result = "Could not copy";
    }
    setTimeout(() => (result = ""), 2000);
  }
</script>

<Button {title} {disabled} {onclick}>{result || label}</Button>
