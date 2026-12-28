<script>
  import CopyButton from "#lib/components/ui/CopyButton.svelte";
  import { examples } from "./questions.js";

  let { schema = {} } = $props();

  // Views that alias the underlying tables — only show these to avoid redundancy
  const VIEW_NAMES = new Set(["items", "listing"]);

  function buildSchemaMarkdown() {
    let out = "## Database Schema\n\n";
    for (const [table, columns] of Object.entries(schema)) {
      if (!VIEW_NAMES.has(table)) continue;
      out += `### Table: ${table}\n`;
      out += "| Column | Type |\n|--------|------|\n";
      for (const col of columns) {
        out += `| ${col.name} | ${col.type} |\n`;
      }
      out += "\n";
    }
    return out;
  }

  function buildTemplatesMarkdown() {
    let out = "## Example Queries\n\n";
    for (const t of examples) {
      out += `### ${t.name}\n\`\`\`sql\n${t.sql}\n\`\`\`\n\n`;
    }
    return out;
  }

  function buildPromptMarkdown() {
    let out = buildSchemaMarkdown();
    out += buildTemplatesMarkdown();

    out +=
      "## Instructions\n" +
      "Write a DuckDB SQL query for the database above. " +
      "Use the schema and example queries as reference for available tables and columns. " +
      "Return only the SQL query.\n";

    return out;
  }
</script>

<CopyButton
  label="Copy for AI"
  title="Copy the columns and examples, so that an AI can write a query"
  copy={() => navigator.clipboard.writeText(buildPromptMarkdown())}
/>
