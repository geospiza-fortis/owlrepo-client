<script>
  import CopyButton from "#lib/components/ui/CopyButton.svelte";
  import Seo from "#lib/components/Seo.svelte";
  import Table from "#lib/components/ui/Table.svelte";
  import { encode } from "#lib/components/explore/share.js";
  import { COLUMNS, EXAMPLES, TABLES } from "#lib/sql-guide.js";

  const ADDRESS = "https://owlrepo.com/mcp";
  const COMMAND = `claude mcp add --transport http --scope user owlrepo ${ADDRESS}`;
  const QUESTIONS = [
    "What does a Scroll for Gloves for ATT 60% cost right now?",
    "How did the price of Onyx Apple change this year?",
    "Which scrolls went up the most last month?",
    "Which 60% scrolls cost less than 500k?",
    "Which valuable items have an old price? I want to owl them.",
  ];
</script>

<Seo
  title="Ask an AI assistant"
  description="Connect an AI assistant such as Claude to OwlRepo, and ask it about prices in MapleLegends."
/>

{#snippet copy(text)}
  <div class="copy">
    <code>{text}</code>
    <CopyButton label="Copy" copy={() => navigator.clipboard.writeText(text)} />
  </div>
{/snippet}

{#snippet table(rows)}
  <Table>
    <tbody>
      {#each rows as [name, description]}
        <tr>
          <th scope="row">{name}</th>
          <td>{description}</td>
        </tr>
      {/each}
    </tbody>
  </Table>
{/snippet}

<h1>Ask an AI assistant about prices</h1>
<p>
  You can connect your AI assistant to OwlRepo. Then it looks up prices here
  when you ask, instead of guessing. It is free and needs no account on this
  site.
</p>

<h2>Connect Claude</h2>
<p>This works in the browser and in the desktop app.</p>
<ol>
  <li>
    Open <a href="https://claude.ai/customize/connectors"
      >the connectors of Claude</a
    >.
  </li>
  <li>Click <b>Add</b>, then <b>Add custom connector</b>.</li>
  <li>Enter this address: {@render copy(ADDRESS)}</li>
  <li>
    Click <b>Continue</b>. If Claude asks for a sign-in method, choose
    <b>No sign-in</b>.
  </li>
  <li>Click <b>Add</b>.</li>
  <li>
    In a chat, click <b>+</b>, then <b>Connectors</b>, and turn it on.
  </li>
</ol>
<p>
  A free account can have one custom connector. In a team, an owner has to add
  it. If something looks different, see the
  <a
    href="https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp"
    >help of Claude</a
  >.
</p>

<h2>Connect Claude Code</h2>
<ol>
  <li>Run this in a terminal: {@render copy(COMMAND)}</li>
  <li>Start Claude Code, and enter <code>/mcp</code> to see if it works.</li>
</ol>

<h2>Connect another assistant</h2>
<p>
  Look for "MCP server" or "connector" in its settings, and enter the address
  above. The type is HTTP, and there is no sign-in.
</p>

<h2>What can I ask?</h2>
<ul>
  {#each QUESTIONS as question}
    <li>{question}</li>
  {/each}
</ul>
<p>
  You can also ask it to send feedback about this site, such as a wrong price or
  something that you like. Nobody can answer it.
</p>

<h2>Can I trust the answers?</h2>
<ul>
  <li>Prices are what shops ask, not what people paid.</li>
  <li>
    Look at the date. Prices come from uploads of players, and some are months
    or years old.
  </li>
  <li>
    Look at the number of listings. With fewer than 10, a price is only a rough
    estimate.
  </li>
  <li>
    Assistants make mistakes. Ask for the link to the item, and check the price
    there.
  </li>
</ul>

<h2>Is there a limit?</h2>
<p>
  Yes, for all people together: 120 calls a minute, 500 SQL queries a day and 50
  messages of feedback a day. When the SQL queries of a day are used up, the
  assistant can still look up items, and you can run the query on
  <a href="/explore">Explore</a>.
</p>

<h2>What is recorded?</h2>
<p>
  Each call is recorded for a year: the tool, what the assistant sent to it, the
  result in numbers, the name of the assistant and a random number that groups
  calls. This record does not have your name or your address, so do not put them
  in a question. Feedback that an assistant sends is kept as well.
</p>

<h2>How does it use SQL?</h2>
<p>
  For harder questions, the assistant writes a query in SQL for DuckDB. You do
  not need to know SQL for that. If you want to read or write queries yourself,
  try them on <a href="/explore">Explore</a>, which has the same tables.
</p>
<details>
  <summary>Tables and columns</summary>
  {@render table(TABLES)}
  <p>Both tables have these columns:</p>
  {@render table(COLUMNS)}
</details>
{#each EXAMPLES as { name, sql }}
  <details>
    <summary>Example: {name}</summary>
    <pre><code>{sql}</code></pre>
    <p><a href="/explore#q={encode({ sql })}">Open this on Explore</a></p>
  </details>
{/each}

<style>
  p,
  ol,
  ul {
    max-width: 46rem;
  }
  li {
    margin-bottom: 0.25rem;
  }
  .copy {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0.25rem 0 0.5rem;
  }
  .copy code {
    overflow-wrap: anywhere;
  }
</style>
