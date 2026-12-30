// Pure function: model + state + options -> SVG string. No DOM access except text measuring.
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const PAD = 8, GAP = 8, ROW = 38, MAX = 200;
const LINE_WIDTH = 2 * MAX + GAP + 2 * PAD; // a surname line drawn at full size
const ctx = document.createElement("canvas").getContext("2d");
const measure = (text, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function fit(text, width, size, weight) {
  if (measure(text, size, weight) <= width) return text;
  while (text && measure(text + "…", size, weight) > width) text = text.slice(0, -1);
  return text.trimEnd() + "…";
}
function wrap(text, width, size, weight, max) {
  const lines = [];
  let cur = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? cur + " " + word : word;
    if (cur && measure(next, size, weight) > width) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  if (lines.length > max) lines.splice(max - 1, Infinity, lines.slice(max - 1).join(" "));
  return lines.map((l) => fit(l, width, size, weight));
}

export function draw(model, data, state, opts) {
  const { palette: c, dark } = opts;
  const t = data.text;
  const base = state.focus; // the person the hourglass is built around
  const strand = model.strands.find((s) => s.id === state.strand);
  const out = [], shown = new Set();
  const colour = (p) => { const l = data.lines[p.line]; return (l && ((dark && l.dark) || l.color)) || c.muted; };

  // --- cards -------------------------------------------------------------
  function card(id, w) {
    const p = model.people.get(id);
    const small = w < 120;
    const inner = w - (small ? 15 : 18);
    // Shrink rather than cut a name whose longest word is too wide.
    let size = small ? 12 : 14;
    while (size > 9 && p.name.split(/\s+/).some((word) => measure(word, size, 600) > inner)) size -= 0.5;
    const lines = wrap(p.name, inner, size, 600, 3).map((s) => ({ s, size, weight: 600, fill: p.unknown ? c.muted : c.fg }));
    if (!small && p.card) lines.push(...wrap(p.card, inner, 11.5, 400, 4).map((s) => ({ s, size: 11.5, weight: 400, fill: c.muted })));
    // On the board a couple may stand apart: name the partner.
    if (opts.all && !strand && model.connected.has(id) && !model.ancestors(model.root).has(id) && id !== model.root)
      for (const m of model.spouses(id)) lines.push(...wrap(`⚭ ${model.people.get(m).name}`, inner, 11.5, 400, 2).map((s) => ({ s, size: 11.5, weight: 400, fill: c.muted })));
    if (model.doubtful.has(id)) lines.push({ s: [...(p.rels.parents ?? []), ...(p.rels.children ?? [])].some((e) => e.certainty === "disputed") ? t.disputed : t.uncertain, size: 11, weight: 600, fill: c.warn });
    return { id, p, w, lines, h: Math.max(44, 14 + lines.reduce((h, l) => h + l.size * 1.3, 0)) };
  }
  function empty(label, w) {
    const lines = wrap(label, w - 14, 11, 400, 2).map((s) => ({ s, size: 11, weight: 400, fill: c.muted }));
    return { w, lines, h: Math.max(34, 14 + lines.length * 14.3) };
  }
  function put(k, cx, y) {
    const x = cx - k.w / 2;
    const focus = k.id === state.focus;
    const dashed = !k.id || k.p.unknown;
    let g = `<rect x="${x}" y="${y}" width="${k.w}" height="${k.h}" rx="8" fill="${k.id ? c.card : "none"}" stroke="${focus ? c.fg : c.rule}" stroke-width="${focus ? 2.5 : 1}"${dashed ? ' stroke-dasharray="5 4"' : ""}/>`;
    if (k.id) g += `<path d="M${x + 5} ${y + 8}v${k.h - 16}" stroke="${colour(k.p)}" stroke-width="4" stroke-linecap="round"/>`;
    let ty = y + 7;
    for (const l of k.lines) {
      ty += l.size * 1.3;
      g += `<text x="${k.id ? x + 12 : cx}" y="${ty - l.size * 0.3}" font-size="${l.size}" font-weight="${l.weight}" fill="${l.fill}"${k.id ? "" : ' text-anchor="middle"'}>${esc(l.s)}</text>`;
    }
    if (k.id) { shown.add(k.id); out.push(`<g role="button" tabindex="0" data-id="${esc(k.id)}" aria-label="${esc(k.p.name)}">${g}</g>`); } else out.push(g);
  }
  const link = (x1, y1, x2, y2, dash, rowTop = y2) => {
    const m = rowTop - ROW / 2; // one common bend in the free band above the lower row
    out.unshift(`<path d="M${x1} ${y1}V${m}H${x2}V${y2}" fill="none" stroke="${dash ? c.warn : c.link}" stroke-width="1.5"${dash ? ' stroke-dasharray="5 4"' : ""}/>`);
  };
  const more = (n, word, cx, y, w) => {
    const s = [`+${n} ${word}`, `+${n}`].find((x) => measure(x, 11, 600) <= w + 4) ?? `+${n}`;
    out.push(`<text x="${cx}" y="${y}" text-anchor="middle" font-size="11" font-weight="600" fill="${c.muted}">${esc(s)}</text>`);
  };

  // --- one surname line: couples stacked, oldest on top ----------------------
  function ladder(width) {
    let y = PAD, previous, right = width;
    const inLine = new Set(strand.members);
    for (const id of [...strand.members].reverse()) {
      const row = [id, ...model.spouses(id)];
      const w = Math.min(MAX, (width - 2 * PAD - GAP * (row.length - 1)) / row.length);
      const cards = row.map((r) => card(r, w));
      const total = w * row.length + GAP * (row.length - 1);
      const x = (width - total) / 2 + w / 2;
      const h = Math.max(...cards.map((k) => k.h));
      if (previous) link(width / 2, previous.y, x, y, model.uncertain(id, previous.id));
      // A bar between the couple carries the line down to the child.
      if (row.length > 1) out.unshift(`<path d="M${x + w / 2} ${y + h / 2}h${GAP}" stroke="${c.link}" stroke-width="1.5"/>`);
      cards.forEach((k, i) => put({ ...k, h }, x + i * (w + GAP), y));
      const from = row.length % 2 ? y + h : y + h / 2;
      const siblings = model.siblings(id).filter((s) => !inLine.has(s));
      let deep = h;
      if (siblings.length && opts.all && !state.direct) {
        const b = group(siblings);
        putGroup(b, width + GAP, y, x);
        deep = Math.max(h, b.h);
        right = Math.max(right, width + GAP + b.w + PAD);
      } else if (siblings.length) more(siblings.length, t.siblings, width / 2 + total / 4, y + h + 14, w);
      y += deep;
      previous = { id, y: from };
      y += ROW;
    }
    return { width: right, height: y - ROW + PAD };
  }

  // --- hourglass ---------------------------------------------------------
  // Each person gets a slot; the slot is divided among parents or children.
  function grow(id, depth, up, trail = []) {
    const next = (up ? model.parents(id) : model.children(id)).filter((n) => !trail.includes(n));
    const node = { id, next: [], units: 1 };
    if (!depth) { node.cut = (up ? model.ancestors(id) : model.descendants(id)).size; return node; }
    node.next = next.map((n) => grow(n, depth - 1, up, [...trail, id]));
    if (up && !model.people.get(id).unknown && next.length < 2)
      node.next.push({ label: next.length ? t.parentUnknown : t.parentsUnknown, next: [], units: 1 });
    node.units = Math.max(1, node.next.reduce((s, n) => s + n.units, 0));
    return node;
  }
  function deepest(up, limit, room, min) {
    for (let d = limit; d > 1; d--) {
      const tree = grow(base, d, up);
      if (room / tree.units >= min) return tree;
    }
    return grow(base, 1, up);
  }
  function rows(tree, x0, x1) {
    const levels = [];
    (function visit(n, a, b, level, from) {
      const w = Math.min(MAX, b - a - GAP);
      const item = { n, cx: (a + b) / 2, k: n.id ? card(n.id, w) : empty(n.label, w), from };
      if (level >= 0) (levels[level] ??= []).push(item);
      let x = a;
      for (const m of n.next) { const e = x + ((b - a) * m.units) / n.units; visit(m, x, e, level + 1, item); x = e; }
    })(tree, x0, x1, -1);
    return levels;
  }

  // --- whole tree ----------------------------------------------------------
  // Small cards for siblings, framed as one group beside the person they belong to.
  function group(ids) {
    const cols = ids.length > 6 ? 3 : ids.length > 2 ? 2 : 1;
    const cards = ids.map((id) => card(id, 146));
    const lines = [];
    for (let i = 0; i < cards.length; i += cols) lines.push(cards.slice(i, i + cols));
    const heights = lines.map((l) => Math.max(...l.map((k) => k.h)));
    return { lines, heights, count: ids.length, w: cols * (146 + GAP) + GAP, h: 22 + heights.reduce((a, b) => a + b + GAP, 0) };
  }
  function putGroup(b, x, y, fromX) {
    out.unshift(`<path d="M${fromX} ${y - 9}H${x + b.w / 2}V${y}" fill="none" stroke="${c.link}" stroke-width="1.5"/>`);
    out.push(`<rect class="group" x="${x}" y="${y}" width="${b.w}" height="${b.h}" rx="10" fill="none" stroke="${c.rule}"/>` +
      `<text x="${x + GAP + 2}" y="${y + 15}" font-size="11" font-weight="600" fill="${c.muted}">${b.count} ${esc(t.siblings)}</text>`);
    let ly = y + 22;
    b.lines.forEach((l, i) => {
      l.forEach((k, j) => put(k, x + GAP + 73 + j * (146 + GAP), ly));
      ly += b.heights[i] + GAP;
    });
  }

  // Push neighbouring branches together until they touch in some generation.
  function pack(tree, blockOf) {
    const unit = 170;
    const shape = (n) => {
      const kids = n.next.map(shape);
      const block = n.id && blockOf(n.id);
      let left = [], right = [];
      const at = kids.map((k) => {
        const x = right.length ? Math.max(...k.left.slice(0, right.length).map((l, i) => right[i] - l)) : 0;
        k.left.forEach((l, i) => { left[i] = Math.min(left[i] ?? Infinity, x + l); right[i] = Math.max(right[i] ?? -Infinity, x + k.right[i]); });
        return x;
      });
      const mid = kids.length ? (at[0] + at.at(-1)) / 2 : 0;
      kids.forEach((k, i) => { k.dx = at[i] - mid; });
      return { n, kids, block, left: [-unit / 2, ...left.map((l) => l - mid)], right: [unit / 2 + (block ? block.w + GAP : 0), ...right.map((r) => r - mid)] };
    };
    const base = shape(tree);
    const mid = -Math.min(...base.left);
    const levels = [];
    (function visit(s, cx, level, from) {
      const w = unit - GAP;
      const item = { n: s.n, cx, block: s.block, k: s.n.id ? card(s.n.id, w) : empty(s.n.label, w), from };
      (levels[level] ??= []).push(item);
      s.kids.forEach((k) => visit(k, cx + k.dx, level + 1, item));
    })(base, mid, 0);
    return { levels, width: mid + Math.max(...base.right) };
  }
  // Oldest generation on top, cards aligned to the upper edge of their row. Returns the lower edge.
  function putTree({ levels }, x0, y) {
    const tops = [];
    for (let g = levels.length - 1; g >= 0; g--) {
      tops[g] = y;
      y += Math.max(...levels[g].map((i) => Math.max(i.k.h, i.block?.h ?? 0))) + ROW;
    }
    levels.forEach((level, g) => level.forEach((i) => {
      if (g) link(x0 + i.cx, tops[g] + i.k.h, x0 + i.from.cx, tops[g - 1], i.n.id && model.uncertain(i.from.n.id, i.n.id));
      put(i.k, x0 + i.cx, tops[g]);
      if (i.block) putGroup(i.block, x0 + i.cx + 85, tops[g], x0 + i.cx);
    }));
    return y - ROW;
  }

  function whole() {
    const tree = grow(model.root, model.people.size, true);
    const drawn = new Set();
    (function collect(n) { if (n.id) drawn.add(n.id); n.next.forEach(collect); })(tree);
    const blockOf = (id) => {
      if (state.direct) return null;
      const ids = model.siblings(id).filter((s) => !drawn.has(s));
      ids.forEach((s) => drawn.add(s));
      return ids.length ? group(ids) : null;
    };
    const main = pack(tree, blockOf);
    let width = main.width, bottom = putTree(main, PAD, PAD);

    if (state.direct) return { width: width + 2 * PAD, height: bottom + PAD };

    // Everyone else stands below: relatives by marriage, then people without a known connection.
    const rest = new Set(model.everyone.filter((id) => !drawn.has(id)));
    let x = PAD, low = bottom;
    const top = bottom + ROW + 24;
    const order = [...rest].sort((a, b) => model.connected.has(b) - model.connected.has(a));
    while (rest.size) {
      const start = order.find((id) => rest.has(id) && !model.children(id).some((k) => rest.has(k))) ?? [...rest][0];
      const take = (id) => { rest.delete(id); return { id, next: model.parents(id).filter((p) => rest.has(p)).map(take) }; };
      const island = pack(take(start), () => null);
      const partners = model.spouses(start).filter((s) => rest.has(s));
      const label = model.connected.has(start) ? t.byMarriage : t.unconnected;
      out.push(`<text x="${x + 4}" y="${top - 10}" font-size="12" font-weight="600" fill="${c.muted}">${esc(label)}</text>`);
      const end = putTree(island, x, top);
      const y = end - Math.max(...island.levels[0].map((i) => i.k.h));
      let w = Math.max(island.width, measure(label, 12, 600) + 8);
      let edge = x + island.levels[0][0].cx + 81;
      for (const p of partners) {
        rest.delete(p);
        out.unshift(`<path d="M${edge} ${y + 22}h${2 * GAP}" stroke="${c.link}" stroke-width="1.5"/>`);
        put(card(p, 162), edge + 2 * GAP + 81, y);
        edge += 2 * GAP + 162;
        w = Math.max(w, edge - x);
      }
      low = Math.max(low, end);
      x += w + 48;
      width = Math.max(width, x - 48);
    }
    return { width: width + 2 * PAD, height: low + PAD };
  }

  function hourglass(givenWidth) {
    const phone = givenWidth < 600;
    const min = phone ? 76 : 128;
    const up = deepest(true, 12, givenWidth - 2 * PAD, min);
    const width = givenWidth;
    const mid = width / 2;
    const above = rows(up, PAD, width - PAD);
    const heights = above.map((l) => Math.max(...l.map((i) => i.k.h)));
    let y = PAD + (above.at(-1)?.some((i) => i.n.cut) ? 16 : 0);
    const top = heights.reduce((s, h) => s + h + ROW, y);

    const me = card(base, phone ? 150 : MAX);
    me.at = top;
    let line = top;
    above.forEach((level, g) => {
      const below = line; // top of the row the lines lead down to
      line -= ROW + heights[g];
      for (const i of level) {
        i.y = line + (heights[g] - i.k.h) / 2;
        const child = g ? { id: i.from.n.id, cx: i.from.cx, top: i.from.y } : { id: base, cx: mid, top };
        link(i.cx, i.y + i.k.h, child.cx, child.top, i.n.id && model.uncertain(child.id, i.n.id), below);
        put(i.k, i.cx, i.y);
        if (i.n.cut) more(i.n.cut, t.ancestors, i.cx, i.y - 5, i.k.w);
      }
    });
    put(me, mid, top);
    const sib = model.siblings(base).length;
    if (sib) more(sib, t.siblings, (PAD + mid - me.w / 2) / 2, top + 26, mid - me.w / 2 - 2 * PAD);

    // Spouses stand to the right of the person in focus.
    const free = Math.min(MAX, width / 2 - me.w / 2 - 2 * GAP - PAD);
    let side = top;
    for (const s of model.spouses(base)) {
      const k = card(s, free);
      out.unshift(`<path d="M${mid + me.w / 2} ${side + 22}h${2 * GAP}" stroke="${c.link}" stroke-width="1.5"/>`);
      put(k, mid + me.w / 2 + 2 * GAP + free / 2, side);
      side += k.h + GAP;
    }
    const bottom = top + me.h;
    y = Math.max(bottom, side - GAP);

    const kids = model.children(base);
    if (kids.length) {
      const perRow = Math.max(1, Math.floor((width - 2 * PAD) / min));
      const down = deepest(false, phone ? 2 : 3, width - 2 * PAD, min);
      // Too many children for one row: break them into several.
      const groups = down.units <= perRow ? [down] : [];
      for (let i = 0; !groups.length || (down.units > perRow && i < kids.length); i += perRow) {
        const next = kids.slice(i, i + perRow).map((id) => ({ id, next: [], units: 1, cut: model.descendants(id).size }));
        groups.push({ id: base, next, units: next.length });
      }
      groups.forEach((group, gi) => {
        for (const level of rows(group, PAD, width - PAD)) {
          y += ROW;
          for (const i of level) {
            i.y = y;
            const from = i.from.y === undefined ? { id: base, y: gi ? y - ROW : bottom, cx: mid } : { id: i.from.n.id, y: i.from.y + i.from.k.h, cx: i.from.cx };
            if (!gi || i.from.y !== undefined) link(from.cx, from.y, i.cx, y, model.uncertain(i.n.id, from.id));
            put(i.k, i.cx, y);
            if (i.n.cut) more(i.n.cut, t.descendants, i.cx, y + i.k.h + 13, i.k.w);
          }
          y += Math.max(...level.map((i) => i.k.h + (i.n.cut ? 16 : 0)));
        }
      });
    }
    return { width, height: y + PAD };
  }

  const size = strand ? ladder(opts.all ? LINE_WIDTH : opts.width) : opts.all ? whole() : hourglass(opts.width);
  const head = opts.caption ? 40 : 0;
  const w = Math.ceil(size.width), h = Math.ceil(size.height + head);
  const caption = head ? `<text x="${PAD}" y="26" font-size="16" font-weight="600" fill="${c.fg}">${esc(fit(opts.caption, w - 2 * PAD, 16, 600))}</text>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${esc(FONT)}">` +
    (opts.background ? `<rect width="${w}" height="${h}" fill="${c.bg}"/>` : "") +
    `${caption}<g transform="translate(0 ${head})">${out.join("")}</g></svg>`;
  return { svg, width: w, height: h, shown, strand };
}
