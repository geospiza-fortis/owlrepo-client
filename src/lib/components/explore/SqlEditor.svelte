<script>
  import { onMount, onDestroy, createEventDispatcher } from "svelte";

  /**
   * @typedef {Object} Props
   * @property {string} [value]
   * @property {any} [schema]
   */

  /** @type {Props} */
  let { value = $bindable(""), schema = {} } = $props();

  const dispatch = createEventDispatcher();
  let editorElement = $state();
  let view = $state.raw();
  let updateSchema = $state();

  $effect(() => {
    if (schema && updateSchema) updateSchema();
  });

  // another question was chosen
  $effect(() => {
    if (view && value !== view.state.doc.toString())
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
      });
  });

  onMount(async () => {
    // Dynamic imports to avoid SSR issues
    const [
      {
        EditorView,
        keymap,
        lineNumbers,
        highlightActiveLine,
        highlightSpecialChars,
      },
      { Compartment, EditorState },
      { sql, SQLDialect },
      { autocompletion },
      { defaultKeymap, history, historyKeymap },
      { oneDark },
    ] = await Promise.all([
      import("@codemirror/view"),
      import("@codemirror/state"),
      import("@codemirror/lang-sql"),
      import("@codemirror/autocomplete"),
      import("@codemirror/commands"),
      import("@codemirror/theme-one-dark"),
    ]);

    const duckDBDialect = SQLDialect.define({
      keywords:
        "select from where group by order limit offset as join left right inner outer on and or not in is null like between union all distinct having count sum avg min max cast create table view insert into values delete update set drop alter index exists if replace with recursive case when then else end asc desc true false",
      types:
        "integer bigint double float real varchar text boolean date timestamp blob hugeint",
    });

    // Completes table and column names. The schema is known after the data loads.
    const language = new Compartment();
    const languageSupport = () => {
      /** @type {Record<string, string[]>} */
      const completion = {};
      for (const [table, cols] of Object.entries(schema)) {
        completion[table] = cols.map((c) => c.name);
      }
      return sql({ dialect: duckDBDialect, schema: completion });
    };

    const runKeymap = keymap.of([
      {
        key: "Ctrl-Enter",
        run: () => {
          dispatch("run");
          return true;
        },
      },
      {
        key: "Mod-Enter",
        run: () => {
          dispatch("run");
          return true;
        },
      },
    ]);

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        value = update.state.doc.toString();
      }
    });

    view = new EditorView({
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          highlightSpecialChars(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          language.of(languageSupport()),
          autocompletion(),
          oneDark,
          runKeymap,
          updateListener,
          EditorView.lineWrapping,
        ],
      }),
      parent: editorElement,
    });
    updateSchema = () =>
      view.dispatch({ effects: language.reconfigure(languageSupport()) });
  });

  onDestroy(() => {
    if (view) view.destroy();
  });
</script>

<div class="editor-wrapper" bind:this={editorElement}></div>

<style>
  .editor-wrapper {
    border: 1px solid var(--owl-line);
    border-radius: 4px;
    overflow: hidden;
  }
  .editor-wrapper :global(.cm-editor) {
    min-height: 150px;
    max-height: 500px;
    font-size: 14px;
  }
  .editor-wrapper :global(.cm-scroller) {
    overflow: auto;
  }
</style>
