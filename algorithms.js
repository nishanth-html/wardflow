// Four ways to answer one question:
// "A ward admits and discharges patients. Each stay has an admit hour and a
//  discharge hour. At the busiest moment, how many patients are in the ward?"
//
// A stay covers the hours start, start+1, ... end-1 (the bed is free again at
// the discharge hour). Every function takes `stays` (array of {start, end}
// with whole-number hours) and returns
//   { peak: most patients at once, at: first hour that peak happens, work: steps }
// `work++` counts basic steps so the page can compare the approaches. These
// exact functions run on the page and are the code shown on it.

// 1. BRUTE FORCE: for every admission hour, count who is in the ward.
function bruteForce(stays) {
  let peak = 0;
  let at = 0;
  let work = 0;

  // the busiest moment always starts
  // when someone is admitted
  for (const a of stays) {
    const t = a.start;
    let count = 0;

    for (const b of stays) {
      work++;
      // is b in the ward at hour t?
      if (b.start <= t && t < b.end) {
        count++;
      }
    }
    if (count > peak) {
      peak = count;
      at = t;
    } else if (count === peak && t < at) {
      at = t;
    }
  }
  return { peak, at, work };
}

// 2. GREEDY: replay the week in time order, always handling the next event.
function greedy(stays) {
  const n = stays.length;
  let work = 0;

  const starts = stays.map((s) => s.start);
  const ends = stays.map((s) => s.end);
  starts.sort((x, y) => x - y);
  ends.sort((x, y) => x - y);
  // a sort takes about n log n comparisons
  work += 2 * n * Math.ceil(Math.log2(n));

  let i = 0;      // next admission
  let j = 0;      // next discharge
  let inside = 0;
  let peak = 0;
  let at = 0;

  while (i < n) {
    work++;
    if (starts[i] < ends[j]) {
      // next event is an admission
      inside++;
      if (inside > peak) {
        peak = inside;
        at = starts[i];
      }
      i++;
    } else {
      // next event is a discharge
      // (ties go first)
      inside--;
      j++;
    }
  }
  return { peak, at, work };
}

// 3. DYNAMIC PROGRAMMING: one table of changes, then a running total.
function dynamicProgramming(stays) {
  const starts = stays.map((s) => s.start);
  const ends = stays.map((s) => s.end);
  const first = Math.min(...starts);
  const last = Math.max(...ends);
  const hours = last - first;

  // change[t] = patients gained at hour t
  const change = new Array(hours + 1).fill(0);
  let work = 0;

  for (const s of stays) {
    // one more patient from the admit hour
    change[s.start - first] += 1;
    // one fewer from the discharge hour
    change[s.end - first] -= 1;
    work++;
  }

  let inside = 0;
  let peak = 0;
  let at = first;
  for (let t = 0; t < hours; t++) {
    // patients now = patients an hour
    // ago + the change this hour
    inside += change[t];
    work++;
    if (inside > peak) {
      peak = inside;
      at = first + t;
    }
  }
  return { peak, at, work };
}

// 4. DIVIDE AND CONQUER: cut the timeline in half, solve each half.
function divideAndConquer(stays) {
  const starts = stays.map((s) => s.start);
  const ends = stays.map((s) => s.end);
  const first = Math.min(...starts);
  const last = Math.max(...ends);
  let work = 0;

  // busiest hour inside [lo, hi), given
  // the stays that overlap that range
  function solve(lo, hi, list) {
    let covering = 0;
    const partial = [];
    for (const s of list) {
      work++;
      if (s.start <= lo && s.end >= hi) {
        // present for the whole range
        covering++;
      } else {
        // present for only part of it
        partial.push(s);
      }
    }
    if (partial.length === 0) {
      // every hour has the same count
      return { peak: covering, at: lo };
    }

    const mid = Math.floor((lo + hi) / 2);
    work += 2 * partial.length;
    const leftList = partial.filter(
      (s) => s.start < mid && s.end > lo);
    const rightList = partial.filter(
      (s) => s.start < hi && s.end > mid);

    const left = solve(lo, mid, leftList);
    const right = solve(mid, hi, rightList);

    // ties keep the earlier hour
    const best = right.peak > left.peak ? right : left;
    return { peak: best.peak + covering, at: best.at };
  }

  const answer = solve(first, last, stays);
  return { peak: answer.peak, at: answer.at, work };
}

if (typeof module !== "undefined") {
  module.exports = { bruteForce, greedy, dynamicProgramming, divideAndConquer };
}
