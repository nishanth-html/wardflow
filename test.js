// Run with: node test.js
// Checks that all four approaches agree (peak AND the first hour it happens).
const { bruteForce, greedy, dynamicProgramming, divideAndConquer } = require("./algorithms.js");

const fns = { bruteForce, greedy, dynamicProgramming, divideAndConquer };

// independent reference: count every single hour directly
function reference(stays) {
  let peak = 0, at = 0;
  const first = Math.min(...stays.map((s) => s.start));
  const last = Math.max(...stays.map((s) => s.end));
  for (let t = first; t < last; t++) {
    const c = stays.filter((s) => s.start <= t && t < s.end).length;
    if (c > peak) { peak = c; at = t; }
  }
  return { peak, at };
}

const s = (pairs) => pairs.map(([start, end]) => ({ start, end }));
const cases = [
  [s([[0, 5], [1, 3], [2, 6], [5, 8]]), 3, 2],        // classic
  [s([[0, 2], [2, 4], [4, 6]]), 1, 0],                // stays that only touch never overlap
  [s([[3, 9], [3, 9], [3, 9]]), 3, 3],                // identical stays
  [s([[0, 168]]), 1, 0],                              // single stay
  [s([[0, 10], [2, 7], [3, 12], [5, 9], [6, 14], [8, 16], [11, 18], [13, 20], [15, 22], [17, 24], [19, 26], [21, 30]]), 5, 6],
];
for (const [stays, peak, at] of cases) {
  for (const [name, fn] of Object.entries(fns)) {
    const r = fn(stays);
    if (r.peak !== peak || r.at !== at)
      throw new Error(name + " gave peak " + r.peak + " at " + r.at + ", expected " + peak + " at " + at + " for " + JSON.stringify(stays));
  }
}

let checked = 0;
for (let t = 0; t < 4000; t++) {
  const n = 1 + Math.floor(Math.random() * 40);
  const span = [10, 48, 168][t % 3];
  const stays = Array.from({ length: n }, () => {
    const start = Math.floor(Math.random() * (span - 1));
    const end = start + 1 + Math.floor(Math.random() * Math.min(30, span - start - 1 + 1));
    return { start, end: Math.min(end, span) };
  }).filter((x) => x.end > x.start);
  if (stays.length === 0) continue;
  const ref = reference(stays);
  for (const [name, fn] of Object.entries(fns)) {
    const r = fn(stays);
    if (r.peak !== ref.peak || r.at !== ref.at)
      throw new Error(name + " gave " + JSON.stringify(r) + " but reference is " + JSON.stringify(ref) + " for " + JSON.stringify(stays));
  }
  checked++;
}

console.log("OK: all four approaches agree on " + checked + " random wards and the " + cases.length + " hand-checked cases.");
