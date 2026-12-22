/**
 * Fill columns from top to bottom without exceeding a height.
 * Returns the index of the first item in each column.
 */
function fill(heights, limit) {
  const starts = [];
  let used = Infinity;
  heights.forEach((height, i) => {
    if (used + height > limit) {
      starts.push(i);
      used = 0;
    }
    used += height;
  });
  return starts;
}

/**
 * Put items into columns so that the tallest column is as short as possible.
 * The order stays the same: down first, then to the side.
 *
 * @param {number[]} heights height of each item
 * @param {number} columns the most columns to use
 * @returns {number[]} index of the first item in each column
 */
export function fitColumns(heights, columns) {
  if (!heights.length) return [];
  // the best height is the height of some run of neighbouring items
  const tallest = Math.max(...heights);
  const candidates = new Set();
  for (let i = 0; i < heights.length; i++) {
    let sum = 0;
    for (let j = i; j < heights.length; j++) {
      sum += heights[j];
      if (sum >= tallest) candidates.add(sum);
    }
  }
  for (const limit of [...candidates].sort((a, b) => a - b)) {
    // sums of fractions depend on the order, so allow for rounding
    const starts = fill(heights, limit + 0.01);
    if (starts.length <= Math.max(1, columns)) return starts;
  }
}

/**
 * How many parts to split an item into. Items stay whole, unless they are
 * taller than the screen and much taller than the columns would be otherwise.
 *
 * @param {number[]} heights height of each item
 * @param {number} columns
 * @param {number} screen height of the screen
 * @returns {number[]} number of parts of each item
 */
export function countParts(heights, columns, screen) {
  if (columns <= 1) return heights.map(() => 1);
  const average = heights.reduce((sum, x) => sum + x, 0) / columns;
  const limit = Math.max(screen, 1.5 * average);
  return heights.map((height) =>
    height > limit ? Math.ceil(height / Math.max(screen, average)) : 1,
  );
}
