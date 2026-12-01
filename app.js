// WardFlow page logic: read the form, validate it, run the four algorithms,
// then draw the ward chart, the tabs and the side-by-side comparison.

const $ = (selector, root = document) => root.querySelector(selector);

const DEFAULT_STAYS = [
  "0, 10", "2, 7", "3, 12", "5, 9", "6, 14", "8, 16",
  "11, 18", "13, 20", "15, 22", "17, 24", "19, 26", "21, 30",
].join("\n");
const DEFAULT_BEDS = 4;
const MIN_STAYS = 2;
const MAX_STAYS = 60;
const MAX_HOUR = 168;
const MAX_BEDS = 200;

const APPROACHES = [
  {
    id: "brute",
    name: "Brute force",
    fn: bruteForce,
    tagline: "Count the ward at every admission hour.",
    time: "O(n²)",
    space: "O(1)",
    steps: [
      "Take one admission hour. The busiest moment always begins when someone is admitted, so only these hours need checking.",
      "Look at every stay and count those that include that hour: admitted at or before it and discharged after it.",
      "Remember the largest count so far and the earliest hour it happened.",
      "Repeat for every admission hour. Each hour re-checks every stay, so the work grows with the square of the number of stays (n is the number of stays).",
    ],
  },
  {
    id: "greedy",
    name: "Greedy",
    fn: greedy,
    tagline: "Replay the week in time order, one event at a time.",
    time: "O(n log n)",
    space: "O(n)",
    steps: [
      "List all admission hours and all discharge hours, each sorted from earliest to latest.",
      "Compare the next unused admission with the next unused discharge. Whichever comes first is the next thing that happens in the ward. If they fall in the same hour, the discharge goes first because that bed is free by then.",
      "An admission adds one patient to the count and a discharge removes one.",
      "After each admission, keep the largest count seen and the hour it happened.",
      "Stop when every admission has been handled. Sorting is the only expensive part, which is where n log n comes from.",
    ],
  },
  {
    id: "dp",
    name: "Dynamic programming",
    fn: dynamicProgramming,
    tagline: "One table of changes, then a running total.",
    time: "O(n + T), T = hours covered",
    space: "O(T)",
    steps: [
      "Make a table with one cell for every hour between the first admission and the last discharge.",
      "For each stay, add 1 in its admission hour and subtract 1 in its discharge hour. The table now holds how the patient count changes at each hour.",
      "Walk through the hours once. Patients now equal patients an hour earlier plus the change this hour. Every answer is built from the one before it, so nothing is counted twice.",
      "Keep the largest value and the first hour it appears.",
    ],
  },
  {
    id: "dc",
    name: "Divide and conquer",
    fn: divideAndConquer,
    tagline: "Cut the timeline in half and solve each half.",
    time: "O(n log T)",
    space: "O(n log T) worst case",
    steps: [
      "Start with the whole timeline. Stays that cover all of it add the same amount to every hour, so count them and set them aside.",
      "If no stays are left over, every hour in this stretch has the same count, and the stretch is solved.",
      "Otherwise cut the stretch in half and give each half only the stays that overlap it.",
      "Solve each half the same way. Keep the better of the two answers, preferring the earlier hour on a tie, and add back the stays you set aside.",
      "Each stay is handed to at most two halves per level, and there are about log T levels. With few stays the setup costs more than it saves, so it pays off on larger wards.",
    ],
  },
];

const PRESETS = {
  steady: "0, 6\n8, 14\n10, 18\n16, 22\n24, 30\n26, 34\n32, 40\n36, 44",
  morning: "6, 14\n7, 12\n8, 16\n8, 11\n9, 13\n10, 18\n11, 15\n12, 20\n14, 22\n16, 24",
  overlap: "0, 20\n2, 22\n4, 24\n6, 26\n8, 28\n10, 30",
  random: () =>
    Array.from({ length: 30 }, () => {
      const start = Math.floor(Math.random() * 150);
      const end = Math.min(MAX_HOUR, start + 4 + Math.floor(Math.random() * 27));
      return start + ", " + end;
    }).join("\n"),
};

let state = { stays: [], beds: DEFAULT_BEDS, results: [], activeTab: "brute" };

/* ---------- helpers ---------- */

function hourLabel(h) {
  const day = Math.floor(h / 24) + 1;
  const hour = String(h % 24).padStart(2, "0");
  return "Day " + day + ", " + hour + ":00";
}

function plural(count, word) {
  return count + " " + word + (count === 1 ? "" : "s");
}

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// very small syntax colouring for the code boxes
function highlight(source) {
  const safe = escapeHtml(source);
  const pattern = /(\/\/.*)|\b(function|const|let|return|for|while|if|else|new|of)\b|\b(\d+(?:\.\d+)?)\b|\b([a-zA-Z_]\w*)(?=\()/g;
  return safe.replace(pattern, (match, comment, keyword, number, fn) => {
    if (comment) return '<span class="tk-cm">' + comment + "</span>";
    if (keyword) return '<span class="tk-kw">' + keyword + "</span>";
    if (number) return '<span class="tk-num">' + number + "</span>";
    if (fn && fn !== "Math") return '<span class="tk-fn">' + fn + "</span>";
    return match;
  });
}

/* ---------- validation ---------- */

function parseStays(text) {
  const lines = text.split("\n");
  const stays = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) continue;
    const n = i + 1;
    const parts = raw.split(/[\s,;]+/).filter(Boolean);
    if (parts.length !== 2) {
      return { error: "Line " + n + ": write two numbers, the admit hour then the discharge hour, like “6, 14”." };
    }
    for (const part of parts) {
      if (!/^\d+$/.test(part)) {
        return { error: "Line " + n + ": “" + part + "” is not a whole number from 0 to " + MAX_HOUR + "." };
      }
    }
    const start = Number(parts[0]);
    const end = Number(parts[1]);
    if (start > MAX_HOUR - 1 || end > MAX_HOUR || end < 1) {
      return { error: "Line " + n + ": hours must be between 0 and " + MAX_HOUR + ". The admit hour can be at most " + (MAX_HOUR - 1) + "." };
    }
    if (end <= start) {
      return { error: "Line " + n + ": the discharge hour (" + end + ") must be after the admit hour (" + start + ")." };
    }
    stays.push({ start, end });
  }
  if (stays.length < MIN_STAYS) {
    return { error: "Enter at least " + MIN_STAYS + " stays, one per line, for example: 6, 14." };
  }
  if (stays.length > MAX_STAYS) {
    return { error: "Enter " + MAX_STAYS + " stays or fewer. You entered " + stays.length + "." };
  }
  return { stays };
}

function parseBeds(text) {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { error: "Beds available must be a whole number, for example 4." };
  }
  const value = Number(trimmed);
  if (value < 1 || value > MAX_BEDS) {
    return { error: "Beds available must be between 1 and " + MAX_BEDS + "." };
  }
  return { value };
}

/* ---------- display-only helpers (not part of the four approaches) ---------- */

// give each stay a bed (lane). Touching stays can reuse a bed. The number of
// beds used always equals the peak, which is why the chart's height is the answer.
function assignLanes(stays) {
  const order = stays
    .map((_, i) => i)
    .sort((a, b) => stays[a].start - stays[b].start || stays[a].end - stays[b].end);
  const laneEnd = [];
  const lane = new Array(stays.length);
  for (const i of order) {
    let l = laneEnd.findIndex((end) => end <= stays[i].start);
    if (l === -1) {
      l = laneEnd.length;
      laneEnd.push(0);
    }
    laneEnd[l] = stays[i].end;
    lane[i] = l;
  }
  return { lane, count: laneEnd.length };
}

function hoursOverCapacity(stays, beds) {
  const first = Math.min(...stays.map((s) => s.start));
  const last = Math.max(...stays.map((s) => s.end));
  let over = 0;
  for (let t = first; t < last; t++) {
    const inside = stays.filter((s) => s.start <= t && t < s.end).length;
    if (inside > beds) over++;
  }
  return over;
}

/* ---------- chart ---------- */

let chartCounter = 0;

function drawWard(host, stays, beds, at, peak, animate, width = 760) {
  const first = Math.min(...stays.map((s) => s.start));
  const last = Math.max(...stays.map((s) => s.end));
  const span = last - first;
  const { lane, count } = assignLanes(stays);

  const W = width;
  const padX = 16;
  const plotW = W - padX * 2;
  const rowH = Math.max(9, Math.min(28, 300 / count));
  const gap = rowH > 14 ? 4 : 2;
  const top = 36;
  const lanesH = count * rowH;
  const H = top + lanesH + 34;
  const x = (t) => padX + ((t - first) / span) * plotW;
  const gradId = "sg" + ++chartCounter;

  let svg = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">';
  svg += '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#5eead4" stop-opacity="0.95"/>' +
    '<stop offset="1" stop-color="#3da5ff" stop-opacity="0.9"/></linearGradient></defs>';

  // busiest hour band and line
  svg += '<rect x="' + x(at) + '" y="' + (top - 6) + '" width="' + Math.max(3, x(at + 1) - x(at)) + '" height="' + (lanesH + 6) +
    '" fill="#5eead4" opacity="0.14"/>';
  svg += '<line class="peak-line" x1="' + x(at) + '" y1="' + (top - 6) + '" x2="' + x(at) + '" y2="' + (top + lanesH) + '"/>';

  // stays
  const blocks = [];
  stays.forEach((s, i) => {
    const l = lane[i];
    const y = top + (count - 1 - l) * rowH + gap / 2;
    const h = rowH - gap;
    const over = l >= beds;
    const fullWidth = Math.max(2, x(s.end) - x(s.start));
    svg += "<g><title>Stay " + (i + 1) + ": hour " + s.start + " to hour " + s.end + " (bed " + (l + 1) + ")</title>" +
      '<rect class="' + (over ? "stay-over" : "stay") + '" data-b="' + i + '" x="' + x(s.start) + '" y="' + y +
      '" width="' + fullWidth + '" height="' + h + '" rx="' + Math.min(5, h / 2) + '"' +
      (over ? "" : ' fill="url(#' + gradId + ')"') + "/></g>";
    blocks.push({ index: i, fullWidth });
  });

  // capacity line
  if (beds < count) {
    const y = top + (count - beds) * rowH;
    svg += '<line class="cap-line" x1="' + padX + '" y1="' + y + '" x2="' + (W - padX) + '" y2="' + y + '"/>';
    svg += '<text class="cap-text" x="' + (W - padX) + '" y="' + (y - 5) + '">Beds available: ' + beds + "</text>";
  }

  // axis
  const base = top + lanesH;
  svg += '<line class="base-line" x1="' + padX + '" y1="' + base + '" x2="' + (W - padX) + '" y2="' + base + '"/>';
  const step = [1, 2, 3, 4, 6, 8, 12, 24, 48].find((s) => span / s <= 12) || 48;
  for (let t = Math.ceil(first / step) * step; t <= last; t += step) {
    svg += '<text class="axis-text" x="' + x(t) + '" y="' + (base + 20) + '">' + t + "</text>";
  }

  // busiest moment label
  const label = "Busiest: " + plural(peak, "patient") + ", " + hourLabel(at);
  const nearRight = x(at) > W * 0.55;
  svg += '<text class="peak-text" x="' + (x(at) + (nearRight ? -8 : 8)) + '" y="' + (top - 14) + '" text-anchor="' +
    (nearRight ? "end" : "start") + '">' + label + "</text>";
  svg += "</svg>";
  host.innerHTML = svg;

  const els = blocks.map((b) => ({ el: host.querySelector('[data-b="' + b.index + '"]'), fullWidth: b.fullWidth }));
  const setProgress = (t) => els.forEach((b) => b.el.setAttribute("width", b.fullWidth * t));

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (animate && !reduce) {
    setProgress(0);
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 1000);
      setProgress(1 - Math.pow(1 - t, 3));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } else {
    setProgress(1);
  }
}

/* ---------- running everything ---------- */

function solve(stays, beds) {
  const results = APPROACHES.map((a) => ({ approach: a, ...a.fn(stays) }));
  state = { ...state, stays, beds, results };
}

function stat(label, value) {
  return '<div class="stat"><span>' + label + "</span><strong>" + value + "</strong></div>";
}

function metric(label, value) {
  return '<div class="metric"><span>' + label + "</span><strong>" + value + "</strong></div>";
}

function renderAll(animate) {
  const { stays, beds, results } = state;
  const { peak, at } = results[0];
  const agree = results.every((r) => r.peak === peak && r.at === at);
  const over = hoursOverCapacity(stays, beds);
  const extra = Math.max(0, peak - beds);

  drawWard($("#main-chart"), stays, beds, at, peak, animate);

  $("#stats").innerHTML =
    stat("Most at once", plural(peak, "patient")) +
    stat("First happens", hourLabel(at)) +
    stat("Hours over capacity", String(over)) +
    stat("Extra beds needed", String(extra));

  const verdict = $("#verdict");
  if (peak > beds) {
    verdict.className = "verdict is-over";
    verdict.textContent =
      "With " + plural(beds, "bed") + ", the ward is over capacity for " + plural(over, "hour") +
      ". You need " + plural(extra, "more bed") + " to cover the busiest moment.";
  } else {
    verdict.className = "verdict is-ok";
    verdict.textContent =
      "Your " + plural(beds, "bed") + " cover the busiest moment, with " + plural(beds - peak, "bed") + " to spare.";
  }

  $("#agree").textContent = agree
    ? "All four approaches agree: " + plural(peak, "patient") + " at once, first at " + hourLabel(at) + "."
    : "The approaches disagree. This should never happen, so please report it.";

  renderTabs();
  renderCompare();
}

function renderHero() {
  const stays = parseStays(DEFAULT_STAYS).stays;
  const r = dynamicProgramming(stays);
  drawWard($("#hero-chart"), stays, DEFAULT_BEDS, r.at, r.peak, true, 480);
  $("#hero-stats").innerHTML =
    "<div><dt>Beds needed at peak</dt><dd>" + r.peak + "</dd></div>" +
    "<div><dt>Approaches</dt><dd>4</dd></div>" +
    "<div><dt>Same answer</dt><dd>Always</dd></div>";
}

/* ---------- tabs ---------- */

function renderTabs() {
  $("#tabs").innerHTML = APPROACHES.map(
    (a) =>
      '<button class="tab" role="tab" id="tab-' + a.id + '" aria-controls="tab-panel" aria-selected="' +
      (a.id === state.activeTab) + '" tabindex="' + (a.id === state.activeTab ? 0 : -1) + '" data-id="' + a.id + '">' +
      a.name + "</button>"
  ).join("");

  const result = state.results.find((r) => r.approach.id === state.activeTab);
  const a = result.approach;
  const panel = $("#tab-panel");
  panel.setAttribute("aria-labelledby", "tab-" + a.id);
  panel.innerHTML =
    "<div>" +
    "<h3>" + a.name + "</h3>" +
    '<p class="tagline">' + a.tagline + "</p>" +
    "<h4>How it works</h4>" +
    '<ol class="steps">' + a.steps.map((s) => "<li>" + s + "</li>").join("") + "</ol>" +
    '<div class="metrics">' +
    metric("Time complexity", a.time) +
    metric("Space complexity", a.space) +
    metric("Steps on your ward", result.work.toLocaleString("en-IN")) +
    "</div>" +
    '<p class="result-line">Result for your ward: <strong>' + plural(result.peak, "patient") +
    " at once</strong>, first at <strong>" + hourLabel(result.at) + "</strong>.</p>" +
    "</div>" +
    "<div>" +
    '<p class="code-title">The code that ran, from algorithms.js</p>' +
    '<pre class="code"><code>' + highlight(a.fn.toString()) + "</code></pre>" +
    "</div>";
}

function selectTab(id, focus) {
  state.activeTab = id;
  renderTabs();
  if (focus) $("#tab-" + id).focus();
}

/* ---------- side by side ---------- */

function renderCompare() {
  const maxWork = Math.max(...state.results.map((r) => r.work));
  $("#compare-grid").innerHTML = state.results
    .map((r) => {
      const a = r.approach;
      const percent = Math.max(3, Math.round((r.work / maxWork) * 100));
      return (
        '<article class="glass col">' +
        "<h3>" + a.name + "</h3>" +
        '<p class="tagline">' + a.tagline + "</p>" +
        '<div class="col-metrics">' + metric("Time", a.time) + metric("Space", a.space) + "</div>" +
        '<div class="work"><div class="work-top"><span>Steps on your ward</span><strong>' +
        r.work.toLocaleString("en-IN") + '</strong></div><div class="bar-track"><div class="bar-fill" style="width:' + percent + '%"></div></div></div>' +
        '<p class="result-line">Peak found: <strong>' + plural(r.peak, "patient") + "</strong></p>" +
        '<pre class="code" tabindex="0"><code>' + highlight(a.fn.toString()) + "</code></pre>" +
        "</article>"
      );
    })
    .join("");

  const byId = Object.fromEntries(state.results.map((r) => [r.approach.id, r]));
  const sorted = [...state.results].sort((x, y) => x.work - y.work);
  let text =
    "<strong>What to notice:</strong> on your " + state.stays.length + " stays, " + sorted[0].approach.name +
    " needed the fewest steps (" + sorted[0].work.toLocaleString("en-IN") + ") and " +
    sorted[sorted.length - 1].approach.name + " the most (" +
    sorted[sorted.length - 1].work.toLocaleString("en-IN") + ").";
  if (byId.dc.work > byId.brute.work) {
    text += " Divide and conquer uses more steps than brute force on a small ward because splitting has a setup cost. Try Random week to see it overtake brute force as the number of stays grows.";
  } else {
    text += " Brute force falls behind as the number of stays grows, because it re-checks every stay for every admission.";
  }
  $("#notice").innerHTML = text;
}

/* ---------- events ---------- */

function showError(message, fields) {
  const box = $("#error");
  box.textContent = message;
  box.hidden = false;
  for (const id of ["stays", "beds"]) {
    $("#" + id).classList.toggle("is-invalid", fields.includes(id));
    $("#" + id).setAttribute("aria-invalid", String(fields.includes(id)));
  }
}

function clearError() {
  $("#error").hidden = true;
  for (const id of ["stays", "beds"]) {
    $("#" + id).classList.remove("is-invalid");
    $("#" + id).setAttribute("aria-invalid", "false");
  }
}

function submitForm(animate) {
  const staysResult = parseStays($("#stays").value);
  if (staysResult.error) return showError(staysResult.error, ["stays"]);
  const bedsResult = parseBeds($("#beds").value);
  if (bedsResult.error) return showError(bedsResult.error, ["beds"]);

  clearError();
  solve(staysResult.stays, bedsResult.value);
  renderAll(animate);
}

function init() {
  $("#stays").value = DEFAULT_STAYS;

  $("#form").addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm(true);
  });

  document.querySelectorAll("[data-preset]").forEach((button) =>
    button.addEventListener("click", () => {
      const preset = PRESETS[button.dataset.preset];
      $("#stays").value = typeof preset === "function" ? preset() : preset;
      submitForm(true);
    })
  );

  $("#tabs").addEventListener("click", (event) => {
    const tab = event.target.closest("[data-id]");
    if (tab) selectTab(tab.dataset.id, false);
  });

  $("#tabs").addEventListener("keydown", (event) => {
    const ids = APPROACHES.map((a) => a.id);
    const at = ids.indexOf(state.activeTab);
    if (event.key === "ArrowRight") selectTab(ids[(at + 1) % ids.length], true);
    if (event.key === "ArrowLeft") selectTab(ids[(at - 1 + ids.length) % ids.length], true);
  });

  renderHero();
  solve(parseStays(DEFAULT_STAYS).stays, DEFAULT_BEDS);
  renderAll(false);
}

document.addEventListener("DOMContentLoaded", init);
