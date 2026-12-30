// The family graph. Knows relations, nothing about drawing.
// Data carries only parents and spouses; children and the reverse spouse edges are computed here.
export function createModel(data) {
  const people = new Map(data.people.map((p) => [p.id, { ...p, rels: { parents: [...(p.rels?.parents ?? [])], spouses: [...(p.rels?.spouses ?? [])], children: [] } }]));
  for (const p of people.values()) {
    p.rels.parents = p.rels.parents.filter((e) => people.has(e.id));
    p.rels.spouses = p.rels.spouses.filter((e) => people.has(e.id));
  }
  for (const p of people.values()) {
    for (const e of p.rels.parents) people.get(e.id).rels.children.push({ ...e, id: p.id });
    for (const e of p.rels.spouses) {
      const other = people.get(e.id).rels.spouses;
      if (!other.some((x) => x.id === p.id)) other.push({ ...e, id: p.id });
    }
  }
  const born = (id) => people.get(id).born || "9999";
  for (const p of people.values()) p.rels.children.sort((a, b) => born(a.id).localeCompare(born(b.id)));
  const edges = (id, kind) => people.get(id)?.rels?.[kind] ?? [];
  const ids = (id, kind) => edges(id, kind).map((e) => e.id);
  const parents = (id) => ids(id, "parents");
  const children = (id) => ids(id, "children");
  const spouses = (id) => ids(id, "spouses");
  const father = (id) => parents(id).find((p) => people.get(p).sex === "m");
  const uncertain = (child, parent) =>
    edges(child, "parents").some((e) => e.id === parent && e.certainty && e.certainty !== "proven");

  // Everyone reachable in one direction, each person once, without the start.
  function reach(id, next) {
    const seen = new Set();
    const todo = [...next(id)];
    while (todo.length) {
      const p = todo.pop();
      if (p === id || seen.has(p)) continue;
      seen.add(p);
      todo.push(...next(p));
    }
    return seen;
  }
  const ancestors = (id) => reach(id, parents);
  const descendants = (id) => reach(id, children);
  const siblings = (id) => [...new Set(parents(id).flatMap(children))].filter((s) => s !== id);

  const everyone = [...people.keys()];
  const root = people.has(data.root) ? data.root : everyone[0];

  // Connected at all, and connected through certain relations only. In between: doubtful.
  const doubt = (e) => !!e.certainty && e.certainty !== "proven";
  const around = (id) => ["parents", "children", "spouses"].flatMap((kind) => edges(id, kind));
  const connected = reach(root, (id) => around(id).map((e) => e.id)).add(root);
  const certain = reach(root, (id) => around(id).filter((e) => !doubt(e)).map((e) => e.id)).add(root);
  const doubtful = new Set([...connected].filter((id) => !certain.has(id)));

  const surname = (p) => p.surname || p.name.split(" ").pop();
  function line(start) {
    const out = [];
    for (let p = start; p && !out.includes(p); p = father(p)) out.push(p);
    return out;
  }
  // A surname line starts with the root and with every mother in the ancestry.
  const strands = [root, ...[...ancestors(root)].filter((id) => people.get(id).sex === "f")]
    .map((start) => {
      const members = line(start);
      const cfg = data.strands[start] ?? {};
      return { id: start, members, hide: cfg.hide, label: cfg.label ?? surname(people.get(members[1] ?? start)) };
    })
    .filter((s) => s.members.length > 1 && !s.hide);

  // Line, spouses and siblings. Ancestors of the spouses are not part of it.
  const strandPeople = (s) => new Set(s.members.flatMap((id) => [id, ...spouses(id), ...siblings(id)]));

  // The same without siblings: ancestors only, or the line with its spouses.
  const directPeople = (s) => new Set(s ? s.members.flatMap((id) => [id, ...spouses(id)]) : [root, ...ancestors(root)]);

  // Line colours: the root and descendants are "me", the father's ancestors "pat", the mother's "mat".
  const lineOf = new Map();
  for (const id of [root, ...descendants(root)]) lineOf.set(id, "me");
  for (const par of parents(root)) {
    const side = people.get(par).sex === "f" ? "mat" : "pat";
    for (const id of [par, ...ancestors(par)]) if (!lineOf.has(id)) lineOf.set(id, side);
  }
  for (const p of people.values()) p.line = p.line || lineOf.get(p.id) || "";

  return { people, everyone, connected, root, parents, children, spouses, siblings, ancestors, descendants, uncertain, doubtful, strands, strandPeople, directPeople };
}
