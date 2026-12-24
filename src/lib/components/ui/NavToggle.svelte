<script>
  /** @type {{ open: boolean, onclick: () => void }} */
  let { open, onclick } = $props();
</script>

<button
  type="button"
  class="navbar-toggler ms-auto"
  aria-label="Toggle navigation"
  aria-expanded={open}
  {onclick}><span class="navbar-toggler-icon"></span></button
>
