import { createModel } from "./model.js";
import { draw } from "./draw.js";
import { savePng } from "./export.js";
import { createBoard } from "./board.js";

const data = JSON.parse(document.getElementById("model").textContent);
const model = createModel(data);
const $ = (id) => document.getElementById(id);
const night = matchMedia("(prefers-color-scheme: dark)");
const LIGHT = { bg: "#f7f5f0", fg: "#1f1d1a", muted: "#6b665d", card: "#ffffff", rule: "#c9c2b4", link: "#8d8678", warn: "#9a6500" };
const DARK = { bg: "#17161a", fg: "#ece8e1", muted: "#a29d93", card: "#211f24", rule: "#45414a", link: "#79737f", warn: "#e0b44c" };

const board = createBoard($("stage"));

// Profiles are HTML from Hugo. The computed line colour and the inherited caveat are added here:
// a person who hangs on the tree only through a presumed or disputed link carries the caveat too.
for (const p of model.people.values()) {
  const profile = document.getElementById("p/" + p.id);
  if (!profile) continue;
  if (p.line) profile.dataset.line = p.line;
  if (model.doubtful.has(p.id) && !profile.querySelector(".doubt")) {
    const note = document.createElement("p");
    note.className = "doubt";
    note.textContent = data.text.doubtBanner;
    profile.querySelector("header")?.after(note);
  }
}

// The address holds the state: #f=<person>&s=<strand>&m=focus&d=1, or #p/<person> for a profile.
// d=1 leaves out siblings on the board. Position and zoom of the board are not part of it.
let state = { focus: model.root, strand: null, mode: "board", direct: false };
function parse() {
  const q = new URLSearchParams(location.hash.slice(1));
  const strand = model.strands.find((s) => s.id === q.get("s"));
  let focus = model.everyone.includes(q.get("f")) ? q.get("f") : model.root;
  if (strand && !model.strandPeople(strand).has(focus)) focus = strand.id;
  const mode = q.get("m") === "focus" ? "focus" : "board", direct = q.get("d") === "1";
  if (direct && mode === "board" && !model.directPeople(strand).has(focus)) focus = strand?.id ?? model.root;
  return { focus, strand: strand?.id ?? null, mode, direct };
}
const address = (s) => "#" + new URLSearchParams({ f: s.focus, ...(s.strand && { s: s.strand }), ...(s.mode === "focus" && { m: "focus" }), ...(s.direct && { d: "1" }) });
const go = (change) => { location.hash = address({ ...state, ...change }); };

// Keep the position while reading and tapping; move only when the drawing or the target changes.
let placed = null, tapped = false;
function placeBoard(r) {
  board.mount(r);
  const strand = `${state.strand ?? ""}|${state.direct}`;
  if (!placed) state.focus === model.root || r.strand ? board.start(state.focus) : board.centre(state.focus, 0.9);
  else if (placed.strand !== strand) board.start(state.focus);
  else if (placed.focus !== state.focus && !tapped) board.centre(state.focus);
  placed = { strand, focus: state.focus };
  tapped = false;
}

function show(keepFocus) {
  const onBoard = state.mode === "board";
  $("strand").value = state.strand ?? "";
  $("mode").value = state.mode;
  $("siblings").checked = !state.direct;
  $("siblings").parentElement.hidden = !onBoard;
  $("stage").classList.toggle("board", onBoard);
  $("board-tools").hidden = !onBoard;
  $("hint").textContent = onBoard ? data.text.boardHint : data.text.hint;
  const r = draw(model, data, state, { width: $("stage").clientWidth, all: onBoard, palette: night.matches ? DARK : LIGHT, dark: night.matches });
  $("stage").innerHTML = r.svg;
  if (onBoard) placeBoard(r); else { board.off(); placed = null; }
  const inStrand = r.strand && !(onBoard && state.direct);
  const hidden = inStrand
    ? model.everyone.filter((id) => !model.strandPeople(r.strand).has(id)).length
    : model.everyone.length - r.shown.size;
  $("status").textContent = hidden ? `+${hidden} ${inStrand ? data.text.otherLines : data.text.notShown}` : "";
  $("open").href = "#p/" + state.focus;
  $("open").textContent = `${data.text.openProfile}: ${model.people.get(state.focus).name}`;
  if (keepFocus) $("stage").querySelector(`[data-id="${CSS.escape(state.focus)}"]`)?.focus({ preventScroll: true });
}

let treeScroll = 0;
function route() {
  document.querySelector(".profile.on")?.classList.remove("on");
  const id = location.hash.startsWith("#p/") && location.hash.slice(1);
  const profile = id && $(id);
  const wasReading = document.documentElement.classList.contains("reading");
  if (profile && !wasReading) treeScroll = scrollY;
  document.documentElement.classList.toggle("reading", !!profile);
  if (profile) {
    profile.classList.add("on");
    document.title = `${profile.querySelector("h2").textContent} · ${data.title}`;
    scrollTo(0, 0);
    return;
  }
  document.title = data.title;
  // "Back to the tree" is a bare "#": keep the view the reader came from.
  if (location.hash.length > 1 || !wasReading) state = parse();
  else history.replaceState(null, "", address(state));
  show(!wasReading && $("stage").contains(document.activeElement));
  if (wasReading) scrollTo(0, treeScroll);
}

function activate(event) {
  const id = event.target.closest?.("[data-id]")?.dataset.id;
  if (!id) return;
  if (id === state.focus) location.hash = "#p/" + id;
  else { tapped = true; go({ focus: id }); }
}

async function save(all) {
  const s = all ? { focus: model.root, strand: null } : state;
  const whole = all || state.mode === "board";
  const label = model.strands.find((x) => x.id === s.strand)?.label;
  const day = new Date().toLocaleDateString("sv-SE");
  const what = (label ?? (whole ? data.text.allLines : model.people.get(s.focus).name)) + (whole && s.direct ? ` ${data.text.withoutSiblings}` : "");
  try {
    const picture = draw(model, data, s, { width: $("stage").clientWidth, all: whole, palette: LIGHT, background: true, caption: `${what} · ${day} · ${data.title}` });
    const slug = `${data.title} ${what}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-");
    const full = await savePng(picture, `${slug}-${day}.png`);
    if (!full) $("status").textContent = data.text.exportReduced;
  } catch (error) {
    console.error(error);
    $("status").textContent = data.text.exportFailed;
  }
}

$("strand").append(new Option(data.text.allLines, ""), ...model.strands.map((s) => new Option(s.label, s.id)));
$("strand").addEventListener("change", (e) => go({ strand: e.target.value || null }));
$("mode").addEventListener("change", (e) => go({ mode: e.target.value }));
$("siblings").addEventListener("change", (e) => go({ direct: !e.target.checked }));
$("zoom-in").addEventListener("click", () => board.zoom(1.3));
$("zoom-out").addEventListener("click", () => board.zoom(1 / 1.3));
$("zoom-fit").addEventListener("click", () => board.fit());
$("stage").addEventListener("click", activate);
$("stage").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(e); } });
$("export-view").addEventListener("click", () => save(false));
$("export-all").addEventListener("click", () => save(true));
addEventListener("hashchange", route);
night.addEventListener("change", () => show());
document.documentElement.classList.add("js");
let width = 0;
new ResizeObserver(() => {
  const w = $("stage").clientWidth;
  if (!w) return;
  if (state.mode === "board" && placed) board.apply();
  else if (w !== width) show();
  width = w;
}).observe($("stage"));
route();
