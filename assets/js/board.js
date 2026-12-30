// Whiteboard: pan and zoom over a drawing by moving the SVG viewBox, so text stays sharp.
const MAX_ZOOM = 3, SLOP = 6;

export function createBoard(stage) {
  let svg, content = { width: 1, height: 1 }, view = null; // view: centre x/y in drawing units, zoom z
  let active = false, dragged = false;
  const pointers = new Map();
  const size = () => ({ w: stage.clientWidth || 1, h: stage.clientHeight || 1 });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const fitZoom = () => { const { w, h } = size(); return Math.min((w - 16) / content.width, (h - 16) / content.height, 1.2); };

  function apply() {
    if (!active || !svg || !view) return;
    const { w, h } = size();
    view.z = clamp(view.z, Math.min(fitZoom(), 1) * 0.8, MAX_ZOOM);
    view.x = clamp(view.x, 0, content.width);
    view.y = clamp(view.y, 0, content.height);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    svg.setAttribute("viewBox", `${view.x - w / 2 / view.z} ${view.y - h / 2 / view.z} ${w / view.z} ${h / view.z}`);
  }
  // Zoom around a point on screen: what is under the finger stays there.
  function zoomAt(factor, cx, cy) {
    if (!view) return;
    const box = stage.getBoundingClientRect(), { w, h } = size();
    const dx = cx - box.left - w / 2, dy = cy - box.top - h / 2;
    const old = view.z;
    const z = clamp(old * factor, Math.min(fitZoom(), 1) * 0.8, MAX_ZOOM);
    view = { x: view.x + dx / old - dx / z, y: view.y + dy / old - dy / z, z };
    apply();
  }
  const zoom = (factor) => { const b = stage.getBoundingClientRect(); zoomAt(factor, b.left + b.width / 2, b.top + b.height / 2); };
  const fit = () => { view = { x: content.width / 2, y: content.height / 2, z: fitZoom() }; apply(); };
  function centre(id, z = view?.z ?? 1) {
    const box = svg?.querySelector(`[data-id="${CSS.escape(id)}"]`)?.getBBox();
    if (!box) return;
    view = { x: box.x + box.width / 2, y: box.y + box.height / 2, z };
    apply();
  }
  // Everything at once when that is readable, otherwise start close to one person.
  function start(id) {
    if (fitZoom() >= 0.5) return fit();
    centre(id, 0.7);
    view.y -= (size().h / 2 - 110) / view.z; // ancestors are above: put the person near the lower edge
    apply();
  }

  const middle = () => {
    const p = [...pointers.values()];
    const x = p.reduce((s, q) => s + q.x, 0) / p.length, y = p.reduce((s, q) => s + q.y, 0) / p.length;
    return { x, y, spread: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  };
  let origin;
  stage.addEventListener("pointerdown", (e) => {
    if (!active || e.button > 1 || pointers.size > 1) return;
    if (!pointers.size) { dragged = false; origin = { x: e.clientX, y: e.clientY }; }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId) || !view) return;
    if (!dragged && pointers.size < 2 && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < SLOP) return;
    if (!dragged) { dragged = true; stage.classList.add("dragging"); }
    if (!stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId);
    const a = middle();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const b = middle();
    view.x -= (b.x - a.x) / view.z;
    view.y -= (b.y - a.y) / view.z;
    if (a.spread && b.spread) zoomAt(b.spread / a.spread, b.x, b.y); else apply();
  });
  const end = (e) => { pointers.delete(e.pointerId); if (!pointers.size) stage.classList.remove("dragging"); };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  // A drag that ends on a card must not count as a tap on it.
  stage.addEventListener("click", (e) => { if (active && dragged) { dragged = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  stage.addEventListener("wheel", (e) => {
    if (!active || !view) return;
    e.preventDefault();
    const unit = e.deltaMode ? 16 : 1;
    if (e.ctrlKey || e.metaKey) return zoomAt(Math.exp(-clamp(e.deltaY * unit, -60, 60) * 0.01), e.clientX, e.clientY);
    view.x += ((e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * unit) / view.z;
    view.y += ((e.shiftKey && !e.deltaX ? 0 : e.deltaY) * unit) / view.z;
    apply();
  }, { passive: false });
  stage.addEventListener("keydown", (e) => {
    if (!active || !view || e.ctrlKey || e.metaKey || e.altKey) return;
    const step = 60 / view.z;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (move) { view.x += move[0]; view.y += move[1]; apply(); }
    else if (e.key === "+") zoom(1.25);
    else if (e.key === "-") zoom(0.8);
    else if (e.key === "0") fit();
    else return;
    e.preventDefault();
  });
  // Tabbing to a card outside the visible part brings it into view.
  stage.addEventListener("focusin", (e) => {
    const id = active && e.target.matches?.(":focus-visible") && e.target.dataset.id;
    if (id) centre(id);
    stage.scrollTo(0, 0);
  });

  return {
    zoom, fit, centre, start, apply,
    mount(drawing) { active = true; svg = stage.querySelector("svg"); content = drawing; apply(); },
    off() { active = false; pointers.clear(); },
  };
}
