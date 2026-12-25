<script>
  /** Shows if something is open or closed.
   * @type {{ open: boolean }} */
  let { open } = $props();
</script>

<span class:open aria-hidden="true"></span>

<style>
  span {
    display: inline-block;
    flex: none;
    margin-right: 0.6rem;
    border: 0.35rem solid transparent;
    border-right-width: 0;
    border-left: 0.6rem solid currentColor;
  }
  .open {
    transform: rotate(90deg);
  }
</style>
