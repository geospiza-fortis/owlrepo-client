// How long it takes to put the prices on Home into columns: npm run bench
import { fitColumns } from "../src/lib/columns.js";

// rows of each category in December 2026: 10%, 30%, 60%, 70%, 100%, coins,
// etc, ores and mastery books
const SIZES = {
  "over 500k": [10, 36, 21, 16, 3, 7, 12, 7, 49],
  "all prices": [81, 85, 81, 70, 22, 7, 12, 7, 74],
};
const make = (sizes) =>
  sizes.map((size, g) =>
    Array.from({ length: size }, (_, i) => ({
      id: `${g}-${i}`,
      // about three rows of each type, but every mastery book is different
      type: g === 8 ? i : Math.floor(i / 3),
      height: 33,
    })),
  );

const cases = Object.entries(SIZES).map(([name, sizes]) => [name, make(sizes)]);
for (const factor of [2, 5, 10]) {
  const sizes = SIZES["all prices"].map((size) => size * factor);
  cases.push([`all prices x${factor}`, make(sizes)]);
}

console.log("prices           rows  columns  median ms  95% ms");
for (const [name, groups] of cases) {
  const rows = groups.flat().length;
  for (const columns of rows > 500 ? [5] : [1, 2, 3, 4, 5, 6]) {
    const times = [];
    for (let i = 0; i < (rows > 500 ? 40 : 300); i++) {
      const start = performance.now();
      fitColumns(groups, columns, 111);
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const at = (part) => times[Math.floor(times.length * part)].toFixed(3);
    console.log(
      name.padEnd(16),
      String(rows).padStart(4),
      String(columns).padStart(8),
      at(0.5).padStart(10),
      at(0.95).padStart(7),
    );
  }
}
