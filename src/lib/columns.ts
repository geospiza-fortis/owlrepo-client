// The fewest rows in a part of a split group
const MIN_ROWS = 4;
// Counts as unevenness for a split between two rows of the same type. It is worth
// moving the end of a column by about 50 pixels to avoid that.
const TYPE_COST = 2 * 50 ** 2;
// Columns are changed only if that makes them better by this factor
const KEEP = 1.2;
// More splits are used only if they make the columns better by this factor
const SPLIT = 1.1;

export interface Row {
  id: string;
  /** rows of one type should stay together */
  type: string;
  height: number;
}

/** A row where a column may start. */
interface Start {
  /** the position of the row */
  at: number;
  top: number;
  bottom: number;
  /** 1 if this splits a group */
  split: number;
  cost: number;
}

interface Option {
  uneven: number;
  columns: Start[];
}

/** Flatten groups, and find the rows where a column may start. */
function prepare(
  groups: Row[][],
  frame: number,
): { ids: string[]; starts: Start[]; total: number } {
  const ids: string[] = [];
  const starts: Start[] = [];
  // Height of everything before a row, with the frames of all groups up to its
  // own. A column also has the frame of the group that it starts in.
  let offset = 0;
  for (const group of groups) {
    offset += frame;
    group.forEach((row, i) => {
      const whole = i === 0;
      if (whole || (i >= MIN_ROWS && group.length - i >= MIN_ROWS)) {
        starts.push({
          at: ids.length,
          top: offset - frame,
          // where a column ends that has everything before this row
          bottom: whole ? offset - frame : offset,
          split: whole ? 0 : 1,
          cost: whole || group[i - 1].type !== row.type ? 0 : TYPE_COST,
        });
      }
      ids.push(row.id);
      offset += row.height;
    });
  }
  return { ids, starts, total: offset };
}

/** Whether a column that ends at a split has too few rows for that. */
const isTooShort = (start: Start, stop: Start): boolean =>
  stop.split === 1 && stop.at - start.at < MIN_ROWS;

/** How good columns are: short and even is best. */
function score(columns: Start[], total: number): number {
  let tallest = 0;
  let shortest = Infinity;
  columns.forEach((start, i) => {
    const height = (columns[i + 1]?.bottom ?? total) - start.top;
    tallest = Math.max(tallest, height);
    shortest = Math.min(shortest, height);
  });
  return tallest + (tallest - shortest);
}

/**
 * The most even columns for a number of splits, if they are more even than a
 * limit. Unevenness is the sum of the squared differences from the mean height.
 *
 * This looks at the best way to fill 1, 2, ... columns up to each start, so it
 * finds the best result without trying all of them.
 */
function mostEven(
  starts: Start[],
  total: number,
  count: number,
  splits: number,
  limit: number,
  frame: number,
): Option | null {
  const size = starts.length;
  const mean = (total + splits * frame) / count; // each split adds a frame
  // one column can only differ this much if all others make up for it
  const spread = Math.sqrt(((count - 1) / count) * limit) + 0.01;
  const highest = mean + spread;
  const lowest = mean - spread;

  const width = splits + 1;
  let costs = new Float64Array((size + 1) * width).fill(Infinity);
  costs[0] = 0;
  const froms: Int32Array[] = [];
  let result = { cost: Infinity, last: -1 };
  for (let c = 0; c < count; c++) {
    const next = new Float64Array((size + 1) * width).fill(Infinity);
    const from = new Int32Array((size + 1) * width);
    let first = 0;
    for (let end = 1; end <= size; end++) {
      const stop = starts[end];
      const bottom = stop ? stop.bottom : total;
      const split = stop ? stop.split : 0;
      const extra = stop ? stop.cost : 0;
      while (bottom - starts[first].top > highest && first < end - 1) first++;
      for (let i = first; i < end; i++) {
        const height = bottom - starts[i].top;
        if (height > highest) continue;
        if (height < lowest || (stop && isTooShort(starts[i], stop))) break;
        const cost = (height - mean) ** 2 + extra;
        for (let s = split; s <= splits; s++) {
          const sum = costs[i * width + s - split] + cost;
          if (sum < next[end * width + s]) {
            next[end * width + s] = sum;
            from[end * width + s] = i;
          }
        }
      }
    }
    froms.push(from);
    costs = next;
    // columns that stay empty count too
    const cost = costs[size * width + splits] + (count - c - 1) * mean ** 2;
    if (cost < result.cost) result = { cost, last: c };
  }
  if (result.cost >= limit) return null;

  const columns: Start[] = [];
  let at = size;
  let left = splits;
  for (let c = result.last; c >= 0; c--) {
    const start = froms[c][at * width + left];
    left -= starts[at]?.split ?? 0;
    columns.unshift(starts[start]);
    at = start;
  }
  return { uneven: result.cost, columns };
}

/** Use the columns from before, if they can still start at the same rows. */
function keep(
  previous: string[],
  ids: string[],
  starts: Start[],
  count: number,
): Start[] | null {
  if (previous.length > count) return null;
  const wanted = new Set(previous.slice(1));
  const columns = starts.filter(
    (start, i) => i === 0 || wanted.has(ids[start.at]),
  );
  if (columns.length !== previous.length) return null;
  return columns.some((stop, i) => i > 0 && isTooShort(columns[i - 1], stop))
    ? null
    : columns;
}

/**
 * Put groups of rows into columns of about the same height. The order stays the
 * same: down first, then to the side. Groups stay whole if that is about as
 * even, and are split between two columns otherwise.
 *
 * @param count number of columns
 * @param frame height that a group adds to its rows
 * @param previous result for similar groups. It is kept if it is
 *   still good, so that rows do not jump between columns all the time.
 * @returns id of the first row in each column
 */
export function fitColumns(
  groups: Row[][],
  count: number,
  frame: number,
  previous?: string[],
): string[] {
  const { ids, starts, total } = prepare(groups, frame);
  if (!ids.length) return [];
  if (count <= 1) return [ids[0]];
  const toIds = (columns: Start[]) => columns.map((start) => ids[start.at]);

  const kept = previous && keep(previous, ids, starts, count);
  const keptScore = kept ? score(kept, total) : Infinity;
  // columns cannot be better than all of the same height
  if (kept && keptScore <= (KEEP * total) / count) return toIds(kept);

  const whole = starts.filter((start) => !start.split);
  // without a limit there is always a result
  let best = mostEven(whole, total, count, 0, Infinity, frame);
  if (!best) return [ids[0]];
  const options = [best];
  for (let splits = 1; splits < count; splits++) {
    const option = mostEven(starts, total, count, splits, best.uneven, frame);
    if (option) options.push((best = option));
  }
  const scores = options.map(({ columns }) => score(columns, total));
  const lowest = Math.min(...scores);
  if (kept && keptScore <= KEEP * lowest) return toIds(kept);
  return toIds(options[scores.findIndex((x) => x <= SPLIT * lowest)].columns);
}
