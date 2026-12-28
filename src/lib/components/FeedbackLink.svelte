<script>
  /** Opens the form with these fields, which people see and can change.
   * @type {{ kind?: string, item?: string, message?: string, children: import("svelte").Snippet }} */
  let { kind = "", item = "", message = "", children } = $props();
</script>

<a
  class="text-nowrap"
  href="#feedback&{new URLSearchParams({ kind, item, message })}"
  data-click="feedback">{@render children()}</a
>
