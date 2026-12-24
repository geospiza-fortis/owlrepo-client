<script>
  /** @type {{ onclick: () => void }} */
  let { onclick } = $props();
</script>

<button type="button" class="btn-close" aria-label="Close" {onclick}></button>
