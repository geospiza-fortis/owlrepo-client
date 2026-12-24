<script>
  import { createEventDispatcher } from "svelte";
  import Menu from "#lib/components/ui/Menu.svelte";
  import { templates } from "./templates.js";

  const dispatch = createEventDispatcher();
  const options = templates.map(({ name, sql, chart }) => ({
    label: name,
    onclick: () => dispatch("select", { sql, chart }),
  }));
</script>

<Menu label="Templates" {options} />
