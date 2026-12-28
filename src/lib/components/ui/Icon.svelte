<script>
  const PATHS = {
    home: "M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5",
    search: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16 16l5 5",
    chart: "M4 4v16h16M8 16v-4M12 16V7M16 16v-6",
    more: "M5 12h.01M12 12h.01M19 12h.01",
    clear: "M6 6l12 12M18 6L6 18",
  };

  /** @type {{ name: keyof typeof PATHS }} */
  let { name } = $props();
</script>

<svg viewBox="0 0 24 24" class:dots={name === "more"} aria-hidden="true">
  <path d={PATHS[name]} />
</svg>

<style>
  svg {
    width: 1.5rem;
    height: 1.5rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .dots {
    stroke-width: 3.5;
  }
</style>
