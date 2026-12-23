import type { AsyncDuckDB, AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";

/** The result of a query, for display. */
export interface QueryResult {
  columns: string[];
  rows: unknown[][];
}

/** The columns of each table. */
export type Schema = Record<string, { name: string; type: string }[]>;

let initPromise: Promise<AsyncDuckDB> | null = null;

/**
 * Lazy singleton — only initializes DuckDB-Wasm when first called.
 * Uses dynamic import so the ~150KB DuckDB JS bundle isn't in the initial chunk,
 * allowing the page spinner to render while DuckDB downloads.
 */
export async function getDB(): Promise<AsyncDuckDB> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const duckdb = await import("@duckdb/duckdb-wasm");
    const JSDELIVR_BUNDLES = duckdb.getJsDelivrBundles();
    const bundle = await duckdb.selectBundle(JSDELIVR_BUNDLES);

    // Workers must be same-origin. Create a blob worker that imports the CDN script.
    const workerUrl = URL.createObjectURL(
      new Blob([`importScripts("${bundle.mainWorker}");`], {
        type: "text/javascript",
      }),
    );
    const worker = new Worker(workerUrl);
    const logger = new duckdb.ConsoleLogger();
    const db = new duckdb.AsyncDuckDB(logger, worker);
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
    URL.revokeObjectURL(workerUrl);
    // Decimals would otherwise arrive as integers, without the decimal point
    await db.open({ query: { castDecimalToDouble: true } });
    return db;
  })();

  return initPromise;
}

/**
 * Fetch the exports as they are, for loadData. This does not need the database,
 * so both can be downloaded at the same time.
 */
export async function fetchData(): Promise<Uint8Array[]> {
  const names = ["search_item_index", "search_item_listing"];
  return Promise.all(
    names.map(async (name) => {
      const resp = await fetch(`/api/v2/query/${name}`);
      if (!resp.ok) throw new Error(`Could not load the data (${resp.status})`);
      return new Uint8Array(await resp.arrayBuffer());
    }),
  );
}

/**
 * Register the exports as tables in DuckDB.
 */
export async function loadData(
  conn: AsyncDuckDBConnection,
  [index, listing]: Uint8Array[],
): Promise<void> {
  const db = await getDB();
  await db.registerFileBuffer("item_index.json", index);
  await db.registerFileBuffer("item_listing.json", listing);

  for (const table of ["item_index", "item_listing"]) {
    await conn.query(`
      CREATE OR REPLACE TABLE ${table} AS
      SELECT * FROM read_json_auto('${table}.json')
    `);
    await db.dropFile(`${table}.json`);
  }

  // Convenience views (short aliases)
  await conn.query(`CREATE OR REPLACE VIEW items AS SELECT * FROM item_index`);
  await conn.query(
    `CREATE OR REPLACE VIEW listing AS SELECT * FROM item_listing`,
  );
}

/**
 * Returns schema info: { tableName: [{name, type}] }
 */
export async function getSchema(conn: AsyncDuckDBConnection): Promise<Schema> {
  const schema: Schema = {};
  const tables = await conn.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'main'`,
  );
  const tableNames = tables.toArray().map((r) => r.table_name);

  for (const table of tableNames) {
    const desc = await conn.query(`DESCRIBE "${table}"`);
    schema[table] = desc.toArray().map((r) => ({
      name: r.column_name,
      type: r.column_type,
    }));
  }
  return schema;
}

// Arrow type IDs, see Type in apache-arrow
const DATE = 8;
const TIMESTAMP = 10;

function formatValue(value: unknown, typeId: number): unknown {
  if (value === null || value === undefined) return null;
  // Arrow returns dates as milliseconds
  if (typeId === DATE)
    return new Date(Number(value)).toISOString().slice(0, 10);
  if (typeId === TIMESTAMP)
    return new Date(Number(value)).toISOString().slice(0, 19).replace("T", " ");
  // BigInt values can't be JSON serialized
  if (typeof value === "bigint") return Number(value);
  return value;
}

// Functions that need the ICU extension, such as now() and arithmetic with
// current_date. DuckDB loads it on first use, but the query that needs it fails,
// so load it before. It is large, so do not load it for other queries.
const NEEDS_ICU = /\b(now|today|current_\w+|interval|age|timestamptz|zone)\b/i;
let icuLoaded = false;

async function loadDateFunctions(conn: AsyncDuckDBConnection): Promise<void> {
  try {
    await conn.query("INSTALL icu; LOAD icu; SET TimeZone = 'UTC'");
    icuLoaded = true;
  } catch (err) {
    console.error("could not load date functions", err);
  }
}

/**
 * Execute a SQL query and return {columns, rows} for display.
 */
export async function executeQuery(
  conn: AsyncDuckDBConnection,
  sql: string,
): Promise<QueryResult> {
  if (!icuLoaded && NEEDS_ICU.test(sql)) await loadDateFunctions(conn);
  const result = await conn.query(sql);
  const fields = result.schema.fields;
  const rows = result
    .toArray()
    .map((row) => fields.map((f) => formatValue(row[f.name], f.type.typeId)));
  return { columns: fields.map((f) => f.name), rows };
}
