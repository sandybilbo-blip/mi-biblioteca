/* ---------- Universos: sagas y libros conectados, con su mapa ----------
   Una conexión es un registro «link» entre dos extremos. Cada extremo es:
   s:saga · w:id de un libro · g:saga:número (hueco de una saga) · q:id (hueco suelto de un universo). */
const LINK_TYPES = { s: 'Spinoff', p: 'Libro puente', u: 'Mismo universo' };
const UNI_THEMES = {
  acuarela: { name: 'Acuarela', line: '#8a6aa8', text: '#43305a', soft: '#7d6b8c', veil: '#fbf6fc', halo: [62, 82, .85], base: ['#fbf7fc', '#fbf7fc'], leaves: '#b596cf61',
    blobs: [[.12, .15, .45, .5, '#e6d8f7'], [.9, .2, .45, .55, '#fbdce8'], [.75, .95, .5, .55, '#dbe4fa'], [.15, .95, .45, .5, '#fbe6dd']] },
  noche: { name: 'Constelación', line: '#d9bf8c', text: '#f7ecd6', soft: '#c3b4d6', veil: '#2a2146', halo: [55, 58, .34], base: ['#1b1633', '#1b1633'], stars: true,
    blobs: [[.22, .25, .5, .45, '#5a3f86aa'], [.82, .65, .5, .5, '#7a3f6e99'], [.55, 1, .4, .4, '#2d4a86aa']] },
  papel: { name: 'Papel azul', line: '#4d7180', text: '#2f4c58', soft: '#4f707d', veil: '#e4f0f3', halo: [0, 100, .55], base: ['#c3dbe2', '#d7e8ed'], leaves: '#ffffffd9', blobs: [] }
};
const themeOf = u => UNI_THEMES[u?.theme] || UNI_THEMES.acuarela;
const universes = () => DB.all('universe').sort((a, b) => a.name.localeCompare(b.name, 'es'));

/* ---------- extremos ---------- */
const sagaRef = key => 's:' + key;
function splitRef(ref) {
  const kind = ref[0], rest = ref.slice(2);
  if (kind !== 'g') return { kind, id: rest };
  const at = rest.lastIndexOf(':'); return { kind, id: rest.slice(0, at), n: num(rest.slice(at + 1)) };
}
const hasNumber = (w, n) => volumesOf(w).length ? volumesOf(w).includes(n) : String(w.sagaNumber ?? '').trim() !== '' && num(w.sagaNumber) === n;
const looseGap = id => { for (const u of DB.all('universe')) { const x = (u.items || []).find(i => i.k === 'q:' + id); if (x) return x; } return null; };
/* Un hueco se convierte en el libro cuando lo añades. Devuelve '' si el extremo ya no existe. */
function realRef(ref) {
  const { kind, id, n } = splitRef(ref || 'x:');
  if (kind === 's') return sagaBooks(id).length ? ref : '';
  if (kind === 'w') return DB.get(id) ? ref : '';
  if (kind === 'g') { const books = sagaBooks(id), w = books.find(b => !volumesOf(b).length && hasNumber(b, n)) || books.find(b => hasNumber(b, n)); return w ? 'w:' + w.id : books.length ? ref : ''; }
  if (kind === 'q') { const gap = looseGap(id); if (!gap) return ''; const w = gap.title && DB.all('work').find(b => norm(b.title) === norm(gap.title)); return w ? 'w:' + w.id : ref; }
  return '';
}
const sagaKeyOf = ref => { const { kind, id } = splitRef(ref); return kind === 's' || kind === 'g' ? id : kind === 'w' ? norm(DB.get(id)?.saga) : ''; };
function refName(ref, withSaga = false) {
  const { kind, id, n } = splitRef(ref);
  if (kind === 's') return sagaBooks(id)[0]?.saga || id;
  if (kind === 'q') return looseGap(id)?.title || 'Libro sin título';
  if (kind === 'g') return `#${showNumber(n)}${withSaga ? ' · ' + (sagaBooks(id)[0]?.saga || id) : ' (sin registrar)'}`;
  const w = DB.get(id); return (w?.title || '') + (withSaga && w?.saga ? ' · ' + w.saga : '');
}
/* Conexiones que siguen en pie, con los huecos ya resueltos. */
const allLinks = () => DB.all('link').map(l => ({ ...l, a: realRef(l.a), b: realRef(l.b) })).filter(l => l.a && l.b && l.a !== l.b);
/* Las de un libro; o las de una saga y las de sus libros. */
function linksOf(ref) {
  const key = ref[0] === 's' ? ref.slice(2) : null;
  const mine = x => x === ref || (key !== null && sagaKeyOf(x) === key);
  return allLinks().filter(l => mine(l.a) || mine(l.b)).map(l => { const me = mine(l.a) ? l.a : l.b; return { link: l, me, other: me === l.a ? l.b : l.a }; });
}
const linkRows = ref => linksOf(ref).map(({ link, me, other }) => `<div class="conrow"><span class="conwho">${me !== ref ? `<small>${esc(refName(me))} →</small>` : ''}<b>${esc(refName(other))}</b>${sagaKeyOf(other) && other[0] !== 's' ? `<small>${esc(refName(sagaRef(sagaKeyOf(other))))}</small>` : ''}</span><span class="contype">${LINK_TYPES[link.t]}</span><button type="button" class="btn small round" data-act="link-edit" data-id="${link.id}|${esc(ref)}" aria-label="Editar conexión con ${esc(refName(other))}" title="Editar conexión">${ICONS['✎'][0]}</button></div>`).join('');
const universesWith = ref => universes().filter(u => uniNodes(u).some(x => x.k === ref || (ref[0] === 'w' && x.k === sagaRef(sagaKeyOf(ref)))));
/* Bloque de la ficha del libro. */
function connBlock(ref) {
  const rows = linkRows(ref), inside = universesWith(ref);
  return `<div class="between ihead"><h4 class="ihead" style="margin:0">Conexiones</h4><button type="button" class="linkbtn" data-act="link-new" data-id="${esc(ref)}">＋ Vincular</button></div>${rows || (inside.length ? '' : '<p class="small muted" style="margin:0">Sin conexiones con otras sagas o libros.</p>')}${inside.map(u => `<a class="chip unichip" href="#/universos/${u.id}">✦ ${esc(u.name)}</a>`).join('')}`;
}
/* Al cambiar el nombre de una saga, sus conexiones la siguen. */
function renameSagaRefs(old, next) {
  if (old === next) return;
  const swap = ref => ref === 's:' + old ? 's:' + next : ref.startsWith('g:' + old + ':') && splitRef(ref).id === old ? 'g:' + next + ref.slice(2 + old.length) : ref;
  for (const l of DB.all('link')) { const a = swap(l.a), b = swap(l.b); if (a !== l.a || b !== l.b) a === b ? DB.remove(l.id) : DB.put({ ...l, a, b }); }
  for (const u of DB.all('universe')) {
    const items = (u.items || []).map(x => ({ ...x, k: swap(x.k) })).filter((x, i, all) => all.findIndex(y => y.k === x.k) === i);
    if (JSON.stringify(items) !== JSON.stringify(u.items)) DB.put({ ...u, items });
  }
}

/* ---------- contenido del mapa ---------- */
/* Lo que hay en un universo, sin repetir un libro que ya sale en su saga. */
function uniNodes(u) {
  const list = (u.items || []).map(x => ({ ...x, was: x.k, k: realRef(x.k) })).filter(x => x.k);
  return list.filter((x, i) => list.findIndex(y => y.k === x.k) === i && !(x.k[0] === 'w' && list.some(y => y.k === sagaRef(sagaKeyOf(x.k)))));
}
const CW = 70, CH = 105, CG = 8, HEAD = 58;
let measure;
function nameSize(text) {
  measure ||= document.createElement('canvas').getContext('2d');
  measure.font = 'italic 31px Cormorant, Georgia, serif';
  const w = measure.measureText(text).width, size = Math.max(19, Math.min(31, 31 * 310 / Math.max(1, w)));
  return { size, width: Math.min(310, w * size / 31) };
}
const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
function sagaCells(key) {
  const books = sagaBooks(key), covered = coveredTomes(books), have = new Set(books.flatMap(w => volumesOf(w).length ? volumesOf(w) : String(w.sagaNumber ?? '').trim() === '' ? [] : [num(w.sagaNumber)]));
  const cells = books.map(w => ({ ref: 'w:' + w.id, work: w, n: volumesOf(w)[0] ?? sagaOrder(w), read: wasRead(w) || (volumesOf(w).length ? volumesOf(w).every(n => covered.has(n)) : String(w.sagaNumber ?? '') !== '' && covered.has(num(w.sagaNumber))) }));
  for (let n = 1; n <= Math.min(60, sagaTotal(books[0].saga)); n++) if (!have.has(n)) cells.push({ ref: `g:${key}:${n}`, gap: '#' + n, n });
  return cells.sort((a, b) => a.n - b.n);
}
/* Medidas y posiciones de cada saga y libro suelto. «tall»: colocación vertical (móvil y stories). */
function uniGeo(u, tall, skip) {
  const nodes = uniNodes(u).filter(x => !skip?.has(x.k)).map((x, i) => {
    const pos = tall ? [x.tx, x.ty] : [x.x, x.y], node = { k: x.k, was: x.was, x: pos[0], y: pos[1], hue: Math.round(i * 137.5 + 215) % 360 };
    if (x.k[0] !== 's') {
      const w = x.k[0] === 'w' && DB.get(x.k.slice(2));
      return Object.assign(node, { loose: true, w: CW, h: CH, tilt: [-4, 3, -3, 4][hash(x.k) % 4], cells: [{ ref: x.k, work: w || null, gap: w ? '' : x.title || 'Sin título', read: w && wasRead(w), x: 0, y: 0 }] });
    }
    const key = x.k.slice(2), cells = sagaCells(key), n = cells.length, cols = n <= 2 ? n : n <= 9 ? 3 : n <= 16 ? 4 : n <= 25 ? 5 : 7;
    const info = sagaInfo(key), label = nameSize(info.name), grid = cols * (CW + CG) - CG, w = Math.max(grid, label.width) + 20;
    cells.forEach((c, j) => { c.x = (w - grid) / 2 + j % cols * (CW + CG); c.y = HEAD + Math.floor(j / cols) * (CH + CG); });
    return Object.assign(node, { name: info.name, size: label.size, sub: `${info.read} de ${info.total}`, read: info.read, total: info.total, w, h: HEAD + Math.ceil(n / cols) * (CH + CG) - CG + 8, cells });
  });
  const keys = new Set(nodes.flatMap(n => [n.k, ...n.cells.map(c => c.ref)]));
  const links = allLinks().filter(l => keys.has(l.a) && keys.has(l.b) && nodeOf(nodes, l.a) !== nodeOf(nodes, l.b));
  const fresh = nodes.some(n => n.x === undefined || n.y === undefined);
  if (fresh) placeNodes(nodes, links, tall);
  // Todo empieza en la misma esquina, con sitio para el título.
  const dx = 34 - Math.min(34, ...nodes.map(n => n.x)), minX = Math.min(...nodes.map(n => n.x)), minY = Math.min(...nodes.map(n => n.y));
  const right = Math.max(...nodes.map(n => n.x + n.w)), wide = right - minX, W = Math.max(tall ? 930 : 1000, wide + 68);
  const shiftX = nodes.length ? (W - wide) / 2 - minX : dx, shiftY = nodes.length ? 138 - minY : 0;
  nodes.forEach(n => { n.x += shiftX; n.y += shiftY; });
  const H = Math.max(tall ? 900 : 560, ...nodes.map(n => n.y + n.h + 40));
  return { nodes, links, W, H, fresh, tall, read: nodes.reduce((a, n) => a + (n.loose ? +!!n.cells[0].read : n.read), 0), total: nodes.reduce((a, n) => a + (n.loose ? 1 : n.total), 0) };
}
const nodeOf = (nodes, ref) => nodes.find(n => n.k === ref) || nodes.find(n => n.cells.some(c => c.ref === ref));
const crosses = (a, b, r, m = 0) => {
  // ¿El segmento a-b pasa por el rectángulo?
  let t0 = 0, t1 = 1; const d = [b[0] - a[0], b[1] - a[1]];
  for (const [p, q] of [[-d[0], a[0] - r.x + m], [d[0], r.x + r.w + m - a[0]], [-d[1], a[1] - r.y + m], [d[1], r.y + r.h + m - a[1]]]) {
    if (!p) { if (q < 0) return false; continue; }
    const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
};
/* Coloca lo que aún no tiene sitio: cerca de aquello con lo que se conecta y sin pisar nada. */
function placeNodes(nodes, links, tall) {
  const center = n => [n.x + n.w / 2, n.y + n.h / 2], placed = nodes.filter(n => n.x !== undefined && n.y !== undefined);
  const near = new Map(nodes.map(n => [n, new Set()]));
  for (const l of links) { const a = nodeOf(nodes, l.a), b = nodeOf(nodes, l.b); near.get(a).add(b); near.get(b).add(a); }
  const ends = links.map(l => [nodeOf(nodes, l.a), nodeOf(nodes, l.b)]), widest = Math.max(...nodes.map(n => n.w)), free = nodes.filter(n => !placed.includes(n));
  const cut = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
  // Mejor hueco para una pieza con las demás ya puestas.
  const seat = (next, others) => {
    if (!others.length) return { x: 0, y: 0 };
    const friends = [...near.get(next)].filter(x => others.includes(x)), lines = ends.filter(([a, b]) => a !== next && b !== next && others.includes(a) && others.includes(b)).map(([a, b]) => [center(a), center(b), a, b]);
    const box = others.reduce((o, p) => [Math.min(o[0], p.x), Math.max(o[1], p.x + p.w), Math.min(o[2], p.y), Math.max(o[3], p.y + p.h)], [1e9, -1e9, 1e9, -1e9]);
    let best = null;
    const tryAt = (x, y) => {
      const bw = Math.max(box[1], x + next.w) - Math.min(box[0], x), bh = Math.max(box[3], y + next.h) - Math.min(box[2], y);
      if (tall && bw > 862 && bw > widest) return;
      const c = [x + next.w / 2, y + next.h / 2], me = { x, y, w: next.w, h: next.h };
      let cost = tall ? bh * 1.2 + bw * .15 : Math.max(bw, bh * 1.55) * 1.2 + bw * bh / 9000;
      for (const f of friends) { const d = center(f); cost += Math.hypot(d[0] - c[0], d[1] - c[1]) * 1.1; }
      if (!friends.length) cost += others.reduce((a, p) => { const d = center(p); return a + Math.hypot(d[0] - c[0], d[1] - c[1]); }, 0) / others.length * .4;
      if (best && cost >= best.cost) return;
      if (others.some(p => x < p.x + p.w + 38 && p.x < x + next.w + 38 && y < p.y + p.h + 38 && p.y < y + next.h + 38)) return;
      for (const f of friends) { const d = center(f); for (const p of others) if (p !== f && crosses(c, d, p, 4)) cost += 380; for (const [a, b, m, n] of lines) if (m !== f && n !== f && cut(c, d, a, b)) cost += 260; }
      for (const [a, b] of lines) if (crosses(a, b, me, 6)) cost += 380;
      if (!best || cost < best.cost) best = { cost, x, y };
    };
    if (next.x !== undefined) tryAt(next.x, next.y);
    for (const p of others) for (const gap of [46, 80]) for (const t of [0, .5, 1]) {
      const ax = p.x + (p.w - next.w) * t, ay = p.y + (p.h - next.h) * t;
      tryAt(p.x + p.w + gap, ay); tryAt(p.x - next.w - gap, ay); tryAt(ax, p.y + p.h + gap); tryAt(ax, p.y - next.h - gap);
    }
    return best || { x: box[0], y: box[3] + 46 };
  };
  const pending = new Set(free), links2 = n => [...near.get(n)].filter(x => placed.includes(x)).length;
  while (pending.size) {
    const next = [...pending].sort((a, b) => links2(b) - links2(a) || near.get(b).size - near.get(a).size || b.w * b.h - a.w * a.h)[0];
    pending.delete(next); const at = seat(next, placed); next.x = at.x; next.y = at.y; placed.push(next);
  }
  // Unas vueltas más: cada pieza busca un sitio mejor ahora que están todas.
  for (let i = 0; i < 6; i++) {
    let moved = false;
    for (const n of free) { const at = seat(n, nodes.filter(x => x !== n)); if (Math.abs(at.x - n.x) + Math.abs(at.y - n.y) > 1) { n.x = at.x; n.y = at.y; moved = true; } }
    if (!moved) break;
  }
}
/* Guarda las posiciones de una colocación en el universo. */
function savePlaces(id, geo) {
  const u = DB.get(id); if (!u) return;
  const at = new Map(geo.nodes.map(n => [n.was, n])), put = x => { const n = at.get(x.k); return !n ? x : geo.tall ? { ...x, tx: Math.round(n.x), ty: Math.round(n.y) } : { ...x, x: Math.round(n.x), y: Math.round(n.y) }; };
  return DB.put({ ...u, items: u.items.map(put) });
}

/* ---------- líneas ---------- */
const SIDE = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };
/* Dónde se engancha un extremo y por qué lados puede salir sin tapar otras portadas de su saga. */
function anchor(geo, ref) {
  const n = nodeOf(geo.nodes, ref);
  if (n.k === ref) return { x: n.x, y: n.y, w: n.w, h: n.h, sides: 'LRTB', node: n };
  const c = n.cells.find(x => x.ref === ref), row = n.cells.filter(x => x.y === c.y), col = n.cells.filter(x => x.x === c.x);
  const sides = (row.some(x => x.x < c.x) ? '' : 'L') + (row.some(x => x.x > c.x) ? '' : 'R') + (col.some(x => x.y < c.y) ? '' : 'T') + (col.some(x => x.y > c.y) ? '' : 'B');
  return { x: n.x + c.x, y: n.y + c.y, w: CW, h: CH, sides: sides || 'LRTB', book: true, node: n };
}
function hook(A, B, s, gap) {
  const [vx, vy] = SIDE[s], cx = A.x + A.w / 2, cy = A.y + A.h / 2, dx = B.x + B.w / 2 - cx, dy = B.y + B.h / 2 - cy, k = A.book ? 0 : .2, lim = (v, m) => Math.max(-m, Math.min(m, v));
  return [cx + vx * (A.w / 2 + gap) + (vy ? lim(dx * k, A.w / 2 - 14) : 0), cy + vy * (A.h / 2 + gap) + (vx ? lim(dy * k, A.h / 2 - 14) : 0)];
}
/* Cada conexión: la curva, los puntos y la flecha, como trazados SVG (sirven igual para la imagen). */
function uniLines(geo) {
  const blocks = geo.nodes.map(n => ({ n, x: n.x, y: n.y, w: n.w, h: n.h }));
  return geo.links.map(l => {
    const A = anchor(geo, l.a), B = anchor(geo, l.b); let best = null;
    for (const s of A.sides) for (const t of B.sides) {
      const p = hook(A, B, s, A.book ? 0 : 3), q = hook(B, A, t, 5), dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1, m = Math.max(18, Math.min(150, d * .45));
      const e = l.t === 's' ? [q[0] + SIDE[t][0] * 8, q[1] + SIDE[t][1] * 8] : q, c1 = [p[0] + SIDE[s][0] * m, p[1] + SIDE[s][1] * m], c2 = [e[0] + SIDE[t][0] * m, e[1] + SIDE[t][1] * m];
      let cost = d * (1 + .6 * (1 - (SIDE[s][0] * dx + SIDE[s][1] * dy) / d) + .6 * (1 + (SIDE[t][0] * dx + SIDE[t][1] * dy) / d));
      for (let i = 1; i < 10; i++) {
        const k = i / 10, z = 1 - k, at = j => z * z * z * p[j] + 3 * z * z * k * c1[j] + 3 * z * k * k * c2[j] + k * k * k * e[j], x = at(0), y = at(1);
        for (const b of blocks) {
          const own = b.n === A.node ? A : b.n === B.node ? B : null, inside = (o, m) => x > o.x - m && x < o.x + (o.w ?? CW) + m && y > o.y - m && y < o.y + (o.h ?? CH) + m;
          if (!own) { if (inside(b, 4)) cost += 160; }
          else if (!own.book) { if (inside(b, -4)) cost += 160; }
          else if (inside(b, 0) && b.n.cells.some(c => inside({ x: b.x + c.x, y: b.y + c.y }, -3))) cost += 160;
        }
      }
      if (!best || cost < best.cost) best = { cost, p, q, e, c1, c2, t };
    }
    const { p, q, e, c1, c2, t } = best, r = v => v.map(x => x.toFixed(1)).join(' '), [ux, uy] = SIDE[t];
    const dots = []; if (l.t === 'p' || A.book) dots.push([...p, A.book ? 5 : 4]); if (l.t === 'p' || (B.book && l.t !== 's')) dots.push([...q, B.book ? 5 : 4]);
    return { id: l.id, t: l.t, xs: [0, .25, .5, .75, 1].map(k => { const z = 1 - k; return z * z * z * p[0] + 3 * z * z * k * c1[0] + 3 * z * k * k * c2[0] + k * k * k * e[0]; }), path: `M${r(p)}C${r(c1)} ${r(c2)} ${r(e)}`, dots, head: l.t === 's' ? `M${r(q)}L${r([q[0] + ux * 12 - uy * 5, q[1] + uy * 12 + ux * 5])}L${r([q[0] + ux * 12 + uy * 5, q[1] + uy * 12 - ux * 5])}Z` : '' };
  });
}
const linesSVG = geo => uniLines(geo).map(l => `<g data-link="${l.id}"><path class="hit" d="${l.path}"/><path class="l${l.t === 'u' ? ' dash' : ''}" d="${l.path}"/>${l.head ? `<path class="head" d="${l.head}"/>` : ''}${l.dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`).join('');

/* ---------- decorado ---------- */
/* Ramas de las esquinas, dibujadas por código. */
const BRANCHES = (() => {
  const branch = (x, y, a, n, step) => {
    const pts = [[x, y]]; let leaves = '';
    for (let i = 0; i < n; i++) {
      a += .055; x += step * Math.cos(a); y += step * Math.sin(a); pts.push([x, y]);
      const l = 62 * (1 - .6 * i / n);
      for (const side of [-1, 1]) {
        const b = a + side * .85, ex = x + l * Math.cos(b), ey = y + l * Math.sin(b), nx = -Math.sin(b) * l * .27, ny = Math.cos(b) * l * .27, mx = (x + ex) / 2, my = (y + ey) / 2, f = v => v.toFixed(0);
        leaves += `M${f(x)} ${f(y)}Q${f(mx + nx)} ${f(my + ny)} ${f(ex)} ${f(ey)}Q${f(mx - nx)} ${f(my - ny)} ${f(x)} ${f(y)}`;
      }
    }
    return 'M' + pts.map(p => p.map(v => v.toFixed(0)).join(' ')).join('L') + leaves;
  };
  // Abajo a la izquierda y arriba a la derecha, medidas desde su esquina.
  return { low: branch(-20, 30, -1.15, 11, 38) + branch(120, 30, -.75, 8, 34), high: branch(30, -30, 2, 11, 38) + branch(-120, -30, 2.3, 8, 34) };
})();
const starsAt = n => { let x = 7; const next = () => (x = x * 16807 % 2147483647) / 2147483647; return Array.from({ length: n }, () => [next(), next(), .4 + next() * 1.3, .25 + next() * .65]); };
const uniBack = t => [...t.blobs.map(([x, y, a, b, c]) => `radial-gradient(${a * 100}% ${b * 100}% at ${x * 100}% ${y * 100}%,${c},transparent)`), `linear-gradient(135deg,${t.base.join(',')})`].join(',');
const uniVars = t => `--l:${t.line};--t:${t.text};--tm:${t.soft};--uc:${t.veil};background:${uniBack(t)}`;
const haloOf = (t, hue, a = t.halo[2]) => `hsla(${hue},${t.halo[0]}%,${t.halo[1]}%,${a})`;
const uniDecor = t => (t.leaves ? `<svg class="uleaf low" viewBox="0 -420 420 420" style="stroke:${t.leaves}"><path d="${BRANCHES.low}"/></svg><svg class="uleaf high" viewBox="-420 0 420 420" style="stroke:${t.leaves}"><path d="${BRANCHES.high}"/></svg>` : '')
  + (t.stars ? `<svg class="ustars">${starsAt(170).map(([x, y, r, o]) => `<circle cx="${x * 100}%" cy="${y * 100}%" r="${r.toFixed(1)}" fill="#fff" opacity="${o.toFixed(2)}"/>`).join('')}</svg>` : '');

/* ---------- pantallas ---------- */
const uniState = { tall: null, move: false, views: {}, drag: null, points: new Map(), moved: false, geo: null, id: '' };
const uniTall = () => uniState.tall ?? innerWidth < 600;
const cellHTML = c => {
  const pos = `left:${c.x}px;top:${c.y}px`, label = c.work ? c.work.title : c.gap;
  return c.work ? `<button type="button" class="ucell${c.read ? '' : ' no'}" data-ref="${esc(c.ref)}" style="${pos}" aria-label="${esc(label)}${c.read ? ', leído' : ''}" title="${esc(label)}">${workCover(c.work)}</button>`
    : `<button type="button" class="ucell gap" data-ref="${esc(c.ref)}" style="${pos}" aria-label="${esc(label)}, sin registrar"><b>?</b><span>${esc(label)}</span></button>`;
};
const nodeHTML = (n, t) => `<div class="unode${n.loose ? ' loose' : ''}" data-k="${esc(n.k)}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;${n.loose ? `--r:${n.tilt}deg` : `--halo:${haloOf(t, n.hue)}`}">${n.loose ? '' : `<button type="button" class="uname" data-ref="${esc(n.k)}" style="font-size:${n.size}px">${esc(n.name)}<small>${n.sub}</small></button>`}${n.cells.map(cellHTML).join('')}</div>`;
/* Miniatura del mapa para la lista de universos. */
function uniThumb(u) {
  const t = themeOf(u), geo = uniGeo(u, false);
  return `<svg class="uthumb" viewBox="0 100 ${geo.W} ${geo.H - 100}" preserveAspectRatio="xMidYMid meet" style="${uniVars(t)}" aria-hidden="true">${uniLines(geo).map(l => `<path d="${l.path}" fill="none" stroke="${t.line}" stroke-width="4"${l.t === 'u' ? ' stroke-dasharray="4 12"' : ''}/>`).join('')}${geo.nodes.map(n => n.cells.map(c => `<rect x="${n.x + c.x}" y="${n.y + c.y}" width="${CW}" height="${CH}" rx="6" fill="hsl(${n.hue} 34% ${c.gap ? 88 : 58}%)" opacity="${c.gap ? .5 : c.read || u.marks === false ? 1 : .45}"/>`).join('')).join('')}</svg>`;
}
V.universos = id => {
  const u = id && DB.get(id);
  if (!u) {
    const all = universes();
    return `${libHead('universos')}<div class="row section">${btn('uni-new', '＋ Nuevo universo', '', 'primary')}</div>${all.length ? `<div class="unicards">${all.map(x => { const nodes = uniNodes(x), s = nodes.filter(n => n.k[0] === 's').length, l = nodes.length - s; return `<a href="#/universos/${x.id}" class="unicard">${nodes.length ? uniThumb(x) : '<span class="uthumb"></span>'}<b>${esc(x.name)}</b><small>${[s && s + (s === 1 ? ' saga' : ' sagas'), l && l + (l === 1 ? ' libro suelto' : ' libros sueltos')].filter(Boolean).join(' · ') || 'Vacío'}</small></a>`; }).join('')}</div>` : empty('Crea tu primer universo', 'Une sagas conectadas, spinoffs y libros sueltos en un mapa.')}`;
  }
  const nodes = uniNodes(u), t = themeOf(u), tall = uniTall();
  const head = `<a class="small" href="#/universos">← Universos</a>`;
  if (!nodes.length) return `${head}<div class="section"><h2>${esc(u.name)}</h2></div>${empty('Este universo está vacío', 'Añade sagas o libros para ver su mapa.', btn('uni-edit', '＋ Añadir sagas o libros', u.id, 'primary'))}`;
  const s = nodes.filter(n => n.k[0] === 's').length, l = nodes.length - s;
  return `${head}<div class="unihead"><div class="small muted" data-unistats>${[s && s + (s === 1 ? ' saga' : ' sagas'), l && l + (l === 1 ? ' libro suelto' : ' libros sueltos')].filter(Boolean).join(' · ')}</div>
  <div class="unibar"><button type="button" class="uswitch" role="switch" aria-checked="${u.marks !== false}" data-act="uni-marks" data-id="${u.id}"><i></i>Distinguir leídos</button><button type="button" class="btn small${uniState.move ? ' primary' : ''}" data-act="uni-move" aria-pressed="${uniState.move}">${uniState.move ? '✓ Listo' : '✥ Mover'}</button>${uniState.move ? btn('uni-tidy', 'Ordenar solo', u.id, 'small') : btn('uni-link', '＋ Vincular', u.id, 'small')}
  <span class="udots" role="group" aria-label="Ambiente">${Object.entries(UNI_THEMES).map(([k, x]) => `<button type="button" data-act="uni-theme" data-id="${u.id}|${k}" aria-pressed="${themeOf(u) === x}" aria-label="${x.name}" title="${x.name}" style="background:${uniBack(x)}"></button>`).join('')}</span>
  <span class="uends">${btn('uni-edit', '✎', u.id, 'small')}${shareBtn('universo', u.id)}</span></div></div>
  <div class="unimap${u.marks === false ? '' : ' marks'}${t.stars ? ' night' : ''}${uniState.move ? ' moving' : ''}${tall ? ' tall' : ''}" data-uni="${u.id}" style="${uniVars(t)}">${uniDecor(t)}<div class="uworld"></div><div class="uzoom"><button type="button" data-uz="out" aria-label="Alejar">−</button><button type="button" data-uz="in" aria-label="Acercar">＋</button><button type="button" data-uz="fit">Ver todo</button></div></div>
  <div class="ulegend"><span><svg width="38" height="10"><path d="M1 5h29" stroke="#8a6aa8" stroke-width="1.8"/><path d="M37 5l-9-4v8z" fill="#8a6aa8"/></svg>Spinoff</span><span><svg width="38" height="10"><path d="M4 5h30" stroke="#8a6aa8" stroke-width="1.8"/><circle cx="4" cy="5" r="3.5" fill="#8a6aa8"/><circle cx="34" cy="5" r="3.5" fill="#8a6aa8"/></svg>Libro puente</span><span><svg width="38" height="10"><path d="M3 5h33" stroke="#8a6aa8" stroke-width="3" stroke-linecap="round" stroke-dasharray=".1 7"/></svg>Mismo universo</span><span>${uniState.move ? 'Arrastra las sagas y los libros. Se guarda solo.' : 'Toca una línea para cambiarla; una saga o un libro, para ver sus conexiones.'}</span>${innerWidth >= 600 ? `<button type="button" class="linkbtn" data-act="uni-tall">${tall ? 'Ver el mapa ancho' : 'Ver y retocar el vertical (móvil y stories)'}</button>` : ''}</div>`;
};
/* Tras pintar la pantalla: coloca el mapa. */
function mountUniverse() {
  const map = $('.unimap'); uniState.drag = null; uniState.points.clear();
  if (!map) { uniState.geo = null; uniState.id = ''; if (!location.hash.startsWith('#/universos/')) { uniState.move = false; uniState.tall = null; } return; }
  const id = map.dataset.uni, u = DB.get(id), tall = uniTall(), geo = uniGeo(u, tall), t = themeOf(u);
  if (geo.fresh) savePlaces(id, geo);
  Object.assign(uniState, { geo, id });
  const world = $('.uworld', map); world.style.width = geo.W + 'px'; world.style.height = geo.H + 'px';
  world.innerHTML = `<div class="utitle">${esc(u.name)}</div><svg class="uedges" width="${geo.W}" height="${geo.H}"><g>${linesSVG(geo)}</g></svg>${geo.nodes.map(n => nodeHTML(n, t)).join('')}`;
  const title = $('.utitle', world), room = geo.W - 40; if (title.scrollWidth > room) title.style.fontSize = Math.max(34, 96 * room / title.scrollWidth) + 'px';
  $('[data-unistats]').textContent += ` · ${geo.read} leídos de ${geo.total}`;
  const kept = uniState.views[id + tall]; kept && kept.w === map.clientWidth ? moveView(kept) : fitUniverse();
}
function moveView(v) {
  const map = $('.unimap'); if (!map) return;
  uniState.views[uniState.id + uniTall()] = { ...v, w: map.clientWidth };
  $('.uworld', map).style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`;
}
const viewNow = () => uniState.views[uniState.id + uniTall()];
function fitUniverse() {
  const map = $('.unimap'), g = uniState.geo; if (!map || !g) return;
  const h = map.clientHeight - (uniTall() ? 50 : 0), z = Math.min(map.clientWidth / g.W, h / g.H, 1.4) * .985;
  moveView({ z, x: (map.clientWidth - g.W * z) / 2, y: Math.max(0, (h - g.H * z) / 2) });
}
function zoomUniverse(f, x, y) {
  const map = $('.unimap'), v = viewNow(); if (!map || !v) return;
  x ??= map.clientWidth / 2; y ??= map.clientHeight / 2;
  const z = Math.min(2.6, Math.max(.12, v.z * f)); moveView({ z, x: x - (x - v.x) * z / v.z, y: y - (y - v.y) * z / v.z });
}
(() => {
  const s = uniState;
  document.addEventListener('pointerdown', e => {
    const map = e.target.closest?.('.unimap'); if (!map || e.target.closest('.uzoom') || e.button > 0) return;
    s.points.set(e.pointerId, [e.clientX, e.clientY]); if (s.points.size === 1) s.moved = false;
    const el = s.move && s.points.size === 1 && e.target.closest('.unode');
    s.drag = el ? { el, node: s.geo.nodes.find(n => n.k === el.dataset.k) } : null;
  });
  document.addEventListener('pointermove', e => {
    const o = s.points.get(e.pointerId), v = o && viewNow(), map = v && $('.unimap'); if (!map) return;
    const dx = e.clientX - o[0], dy = e.clientY - o[1];
    if (!s.moved && Math.hypot(dx, dy) < 5) return;
    s.moved = true;
    if (s.points.size === 2) {
      const p = [...s.points].find(([k]) => k !== e.pointerId)[1], r = map.getBoundingClientRect();
      moveView({ ...v, x: v.x + dx / 2, y: v.y + dy / 2 });
      zoomUniverse(Math.hypot(e.clientX - p[0], e.clientY - p[1]) / Math.max(1, Math.hypot(o[0] - p[0], o[1] - p[1])), (e.clientX + p[0]) / 2 - r.left, (e.clientY + p[1]) / 2 - r.top);
    } else if (s.drag) {
      const { el, node } = s.drag; node.x += dx / v.z; node.y += dy / v.z; s.drag.changed = true;
      el.style.left = node.x + 'px'; el.style.top = node.y + 'px'; $('.uedges g', map).innerHTML = linesSVG(s.geo);
    } else moveView({ ...v, x: v.x + dx, y: v.y + dy });
    s.points.set(e.pointerId, [e.clientX, e.clientY]);
  });
  const end = e => {
    if (!s.points.delete(e.pointerId) || s.points.size) return;
    if (s.drag?.changed) savePlaces(s.id, s.geo);
    s.drag = null;
  };
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, end));
  document.addEventListener('wheel', e => {
    const map = e.target.closest?.('.unimap'); if (!map) return;
    e.preventDefault(); const r = map.getBoundingClientRect(); zoomUniverse(e.deltaY < 0 ? 1.12 : .89, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  document.addEventListener('click', e => {
    const z = e.target.closest?.('[data-uz]');
    if (z) return z.dataset.uz === 'fit' ? fitUniverse() : zoomUniverse(z.dataset.uz === 'in' ? 1.25 : .8);
    if (!e.target.closest?.('.uworld') || s.moved || s.move) return;
    const line = e.target.closest('[data-link]'), ref = e.target.closest('[data-ref]');
    if (line) linkForm({ id: line.dataset.link, universe: s.id }); else if (ref) refSheet(ref.dataset.ref, s.id);
  });
  let wait, width = innerWidth;
  addEventListener('resize', () => { if (innerWidth === width) return; width = innerWidth; clearTimeout(wait); wait = setTimeout(() => $('.unimap') && !$('.back') && App.refresh(), 150); });
  // Con la letra ya cargada, los nombres ocupan lo suyo.
  document.fonts?.load('italic 31px Cormorant').then(() => $('.unimap') && !uniState.points.size && App.refresh());
})();

/* ---------- ventanas ---------- */
function undoToast(text, undo) {
  toast(text, 7000); const box = $('.toast'), b = document.createElement('button');
  b.type = 'button'; b.textContent = 'Deshacer'; b.onclick = () => { undo(); box.remove(); App.refresh(); };
  box.classList.add('undo'); box.append(b);
}
/* Al tocar una saga, un libro o un hueco del mapa. */
function refSheet(ref, id) {
  const { kind, id: rest, n } = splitRef(ref), rows = linkRows(ref);
  const about = kind === 'g' ? 'Todavía no tienes este libro. Al añadirlo, su portada ocupará el hueco.' : kind === 'q' ? 'Hueco para un libro que no tienes. Al añadirlo con este título, su portada lo ocupará.' : '';
  const main = kind === 'w' ? `<a class="btn primary" href="#/libro/${rest}">Ver ficha</a>` : kind === 's' ? '<button type="button" class="btn primary" data-saga>Abrir la saga</button>' : '<button type="button" class="btn primary" data-new>＋ Añadir libro</button>';
  const m = modal(kind === 'g' ? refName(ref, true) : refName(ref), `${about ? `<p class="small muted">${about}</p>` : ''}${rows ? `<div class="small muted">Conexiones</div>${rows}` : about ? '' : '<p class="small muted">Sin conexiones todavía.</p>'}<div class="actions">${kind === 'q' ? '<button type="button" class="btn" data-have>Es un libro mío</button>' : ''}<button type="button" class="btn" data-link>＋ Vincular</button>${main}</div>`);
  $('.modal', m).classList.add('refmodal');
  m.addEventListener('click', e => {
    if (e.target === m) return m.close();
    if (e.target.closest('[data-act=link-edit], a')) return m.close();
    if (e.target.closest('[data-link]')) { m.close(); linkForm({ a: ref, universe: id }); }
    if (e.target.closest('[data-saga]')) { m.close(); showSaga(rest); }
    if (e.target.closest('[data-new]')) { m.close(); addBook(kind === 'g' ? { isSaga: true, saga: refName(sagaRef(rest)), sagaNumber: n, sagaTotal: sagaTotal(refName(sagaRef(rest))) || '' } : { title: looseGap(rest)?.title || '' }); }
    if (e.target.closest('[data-have]')) {
      m.close();
      formModal('¿Qué libro es?', [['id', 'Libro', 'select', { full: true, options: DB.all('work').sort((a, b) => a.title.localeCompare(b.title, 'es')).map(w => [w.id, w.title]) }]], {}, v => {
        const u = DB.get(id), next = 'w:' + v.id;
        for (const l of DB.all('link')) if (l.a === ref || l.b === ref) DB.put({ ...l, a: l.a === ref ? next : l.a, b: l.b === ref ? next : l.b });
        DB.put({ ...u, items: u.items.map(x => x.k === ref ? { ...x, k: next, title: undefined } : x) });
      });
    }
  });
}
/* Crear o cambiar una conexión. Dentro de un universo se ofrece lo que hay en él; fuera, todo. */
function linkForm({ id = '', a = '', universe = '', done = null }) {
  const cur = id && allLinks().find(l => l.id === id); if (id && !cur) return;
  const u = DB.get(universe), first = cur ? cur.a : a, second = cur ? cur.b : '';
  const top = ref => { const key = ref && sagaKeyOf(ref); return key && (ref[0] !== 'w' || tops.includes(sagaRef(key))) ? sagaRef(key) : ref; };
  let tops = u ? uniNodes(u).map(n => n.k) : [...uniq(DB.all('work').map(w => w.saga && norm(w.saga))).map(sagaRef), ...DB.all('work').filter(w => !w.saga).map(w => 'w:' + w.id)];
  for (const x of [first, second]) if (x && !tops.includes(top(x))) tops.push(top(x));
  const byName = (x, y) => refName(x).localeCompare(refName(y), 'es'), sagas = tops.filter(x => x[0] === 's').sort(byName), loose = tops.filter(x => x[0] !== 's').sort(byName);
  if (tops.length < 2 && sagas.length < 2 && !sagas.length) return toast('Hacen falta al menos dos sagas o libros.');
  const opt = x => `<option value="${esc(x)}">${esc(refName(x))}</option>`;
  const all = `${sagas.length ? `<optgroup label="Sagas">${sagas.map(opt).join('')}</optgroup>` : ''}${loose.length ? `<optgroup label="Libros sueltos">${loose.map(opt).join('')}</optgroup>` : ''}`;
  const side = (i, text) => `<label class="full">${text}<select data-top="${i}">${i === 2 && !second ? '<option value="">Elige…</option>' : ''}${all}</select></label><label class="full" data-wrap="${i}">¿Qué libro?<select data-book="${i}"></select></label>`;
  const m = modal(cur ? 'Editar conexión' : 'Vincular', `<form><div class="form">${side(1, 'Saga o libro')}${side(2, 'Se conecta con')}<label class="full">Tipo de unión<select data-type>${Object.entries(LINK_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label></div><p class="small muted" data-hint></p>${cur ? '<button type="button" class="linkbtn" data-flip>⇅ Invertir el sentido</button>' : ''}<div class="actions">${cur ? '<button type="button" class="btn danger" data-del style="margin-right:auto">Eliminar</button>' : ''}<button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">${cur ? 'Guardar' : 'Vincular'}</button></div></form>`);
  const tp = i => $(`[data-top="${i}"]`, m), bk = i => $(`[data-book="${i}"]`, m), type = $('[data-type]', m);
  const fill = i => {
    const v = tp(i).value, wrap = $(`[data-wrap="${i}"]`, m); wrap.hidden = v[0] !== 's';
    bk(i).innerHTML = v[0] === 's' ? `<option value="${esc(v)}">Toda la saga</option>` + sagaCells(v.slice(2)).map(c => `<option value="${esc(c.ref)}">${esc(c.work ? (numberLabel(c.work) ? numberLabel(c.work) + ' · ' : '') + c.work.title : c.gap + ' (sin registrar)')}</option>`).join('') : `<option value="${esc(v)}"></option>`;
  };
  const set = (i, ref) => { tp(i).value = ref ? top(ref) : ''; if (tp(i).selectedIndex < 0) tp(i).selectedIndex = 0; fill(i); if (ref) bk(i).value = ref; };
  const hint = () => $('[data-hint]', m).textContent = { s: 'La flecha va del primero al segundo: del original a su spinoff.', p: 'Un libro que une dos sagas o que enlaza con otra.', u: 'Comparten mundo, sin ser spinoff.' }[type.value];
  set(1, first); set(2, second); type.value = cur?.t || 's'; hint();
  [1, 2].forEach(i => tp(i).onchange = () => fill(i)); type.onchange = hint;
  const close = () => { m.close(); App.refresh(); done?.(); };
  if (cur) {
    $('[data-flip]', m).onclick = () => { const x = bk(1).value, y = bk(2).value; set(1, y); set(2, x); };
    $('[data-del]', m).onclick = () => { const old = DB.get(id); DB.remove(id); close(); undoToast('Conexión eliminada', () => DB.put({ ...old })); };
  }
  $('form', m).onsubmit = e => {
    e.preventDefault(); const x = bk(1).value, y = bk(2).value;
    if (!x || !y) return toast('Elige con qué se conecta.');
    if (x === y) return toast('Elige dos cosas distintas.');
    if (sagaKeyOf(x) && sagaKeyOf(x) === sagaKeyOf(y)) return toast('Los libros de una misma saga ya están unidos.');
    const twin = allLinks().find(l => l.id !== id && ((l.a === x && l.b === y) || (l.a === y && l.b === x)));
    if (twin) return toast('Esa conexión ya existe. Tócala para cambiarla.');
    const old = id && { ...DB.get(id) }, saved = DB.put({ ...(old || {}), type: 'link', a: x, b: y, t: type.value });
    close(); undoToast(old ? 'Conexión cambiada' : 'Conexión creada', () => old ? DB.put(old) : DB.remove(saved.id));
  };
}
/* Nombre y contenido de un universo. */
function editUniverse(u) {
  const items = new Map((u?.items || []).map(x => [realRef(x.k) || x.k, x]).filter(([k]) => realRef(k)));
  const sagas = uniq(DB.all('work').map(w => w.saga && norm(w.saga))).map(sagaRef).sort((a, b) => refName(a).localeCompare(refName(b), 'es'));
  const m = modal(u ? 'Editar universo' : 'Nuevo universo', `<form><div class="form"><label class="full">Nombre<input name="name" required maxlength="60" value="${esc(u?.name)}" placeholder="Por ejemplo, Sadenverse"></label></div>
    <div class="unpick"><div class="small muted">En este universo</div><div class="chips" data-in></div><input type="search" placeholder="Buscar sagas o libros para añadir…" aria-label="Buscar sagas o libros"><div class="unfound"></div>
    <details><summary class="small">＋ Hueco «?» para un libro que no tienes</summary><div class="row unigap"><input placeholder="Título (opcional)" aria-label="Título del hueco"><button type="button" class="btn small" data-gap>Añadir</button></div><p class="tiny muted">Los tomos que le falten a una saga salen solos si has indicado cuántos libros tiene.</p></details></div>
    <div class="actions">${u ? '<button type="button" class="btn danger" data-del style="margin-right:auto">Eliminar</button>' : ''}<button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
  $('.modal', m).classList.add('unimodal');
  const q = $('input[type=search]', m), found = $('.unfound', m), gap = $('.unigap input', m);
  const nameOf = k => k[0] === 'q' ? '? ' + (items.get(k)?.title || 'Sin título') : (k[0] === 's' ? '' : '📖 ') + refName(k);
  const draw = () => {
    $('[data-in]', m).innerHTML = [...items.keys()].map(k => `<button type="button" class="tagx" data-off="${esc(k)}" aria-label="Quitar ${esc(nameOf(k))}">${esc(nameOf(k))} ×</button>`).join('') || '<span class="small muted">Nada todavía. Busca abajo.</span>';
    const text = norm(q.value), fits = s => !text || norm(s).includes(text);
    const s = sagas.filter(k => !items.has(k) && fits(refName(k) + ' ' + authorsText(sagaBooks(k.slice(2))[0]))).slice(0, 40);
    const b = DB.all('work').filter(w => !items.has('w:' + w.id) && !items.has(sagaRef(norm(w.saga))) && (text ? fits(titlesOf(w) + ' ' + authorsText(w)) : !w.saga)).sort((x, y) => x.title.localeCompare(y.title, 'es')).slice(0, text ? 40 : 15);
    found.innerHTML = `${s.length ? `<div class="tiny muted">Sagas</div>${s.map(k => `<button type="button" data-on="${esc(k)}">＋ ${esc(refName(k))} <small>${sagaBooks(k.slice(2)).length} ${sagaBooks(k.slice(2)).length === 1 ? 'libro' : 'libros'}</small></button>`).join('')}` : ''}${b.length ? `<div class="tiny muted">Libros sueltos</div>${b.map(w => `<button type="button" data-on="w:${w.id}">＋ ${esc(w.title)} <small>${esc(authorsText(w))}</small></button>`).join('')}` : ''}` || '<p class="small muted">No hay más que añadir.</p>';
  };
  q.oninput = draw; q.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  const addGap = () => { const k = 'q:' + uid(); items.set(k, { k, title: gap.value.trim() }); gap.value = ''; draw(); };
  gap.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addGap(); } };
  m.addEventListener('click', e => {
    const on = e.target.closest('[data-on]'), off = e.target.closest('[data-off]');
    if (on) { items.set(on.dataset.on, { k: on.dataset.on }); q.value = ''; }
    if (off) items.delete(off.dataset.off);
    if (on || off) { m.dirty = true; draw(); }
    if (e.target.closest('[data-gap]')) addGap();
    if (e.target.closest('[data-del]')) ask(`¿Eliminar «${u.name}»?\n\nTus libros, sagas y conexiones se quedan como están.`, { title: 'Eliminar universo', yes: 'Eliminar', icon: '🗑', danger: true }).then(ok => { if (!ok) return; dropGaps(u.items.map(x => x.k)); DB.remove(u.id); m.close(); location.hash = '#/universos'; });
  });
  // Las conexiones de un hueco se van con él.
  const dropGaps = keys => { const gone = new Set(keys.filter(k => k[0] === 'q')); DB.remove(...DB.all('link').filter(l => gone.has(l.a) || gone.has(l.b)).map(l => l.id)); };
  $('form', m).onsubmit = e => {
    e.preventDefault(); const name = $('[name=name]', m).value.trim(); if (!name) return;
    const list = [...items.values()]; if (u) dropGaps(u.items.map(x => x.k).filter(k => !list.some(x => x.k === k)));
    const saved = DB.put({ ...(u || { theme: 'acuarela', marks: true }), type: 'universe', name, items: list });
    m.close(); if (!u) location.hash = '#/universos/' + saved.id; else { delete uniState.views[u.id + uniTall()]; App.refresh(); }
  };
  draw();
}
/* Olvida las posiciones de la vista actual para que se coloque sola. */
function tidyUniverse(id) {
  const u = DB.get(id), tall = uniTall(), old = u.items;
  DB.put({ ...u, items: u.items.map(x => tall ? { ...x, tx: undefined, ty: undefined } : { ...x, x: undefined, y: undefined }) });
  delete uniState.views[id + tall]; App.refresh(); undoToast('Colocado de nuevo', () => { DB.put({ ...DB.get(id), items: old }); delete uniState.views[id + tall]; });
}

/* ---------- imagen para stories (1080 × 1920) ---------- */
Kinds.universo = id => {
  const u = DB.get(id), nodes = uniNodes(u), full = uniGeo(u, true);
  if (full.fresh) savePlaces(id, full);
  return {
    title: 'Universo ' + u.name, empty: !nodes.length, works: [],
    options: [['marks', 'Distinguir leídos', u.marks !== false], ['figures', 'Mostrar las cifras', true]],
    choices: nodes.map(n => ['node:' + n.k, refName(n.k)]),
    draw(c, s) {
      const skip = new Set([...s.off].filter(k => k.startsWith('node:')).map(k => k.slice(5))), geo = uniGeo(DB.get(id), true, skip), t = themeOf(DB.get(id));
      drawUniverse(c, s, geo, t, u.name);
    }
  };
};
function drawUniverse(c, s, geo, t, title) {
  // Lienzo de 270 × 480: aquí se trabaja en píxeles de 1080 × 1920.
  c.save(); c.scale(.25, .25);
  const W = 1080, H = 1920, base = c.createLinearGradient(0, 0, W, H); base.addColorStop(0, t.base[0]); base.addColorStop(1, t.base[1]); c.fillStyle = base; c.fillRect(0, 0, W, H);
  const blob = (x, y, rx, ry, color, solid = 0, clear = color.startsWith('hsla') ? color.replace(/[\d.]+\)$/, '0)') : color.slice(0, 7) + '00') => {
    c.save(); c.translate(x, y); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, solid, 0, 0, 1); g.addColorStop(0, color); g.addColorStop(1, clear); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
  };
  t.blobs.slice().reverse().forEach(([x, y, a, b, color]) => blob(x * W, y * H, a * W, b * H, color));
  if (t.stars) for (const [x, y, r, o] of starsAt(190)) { c.fillStyle = `rgba(255,255,255,${o.toFixed(2)})`; c.beginPath(); c.arc(x * W, y * H, r * 1.5, 0, 7); c.fill(); }
  if (t.leaves) for (const [x, y, d] of [[0, H, BRANCHES.low], [W, 0, BRANCHES.high]]) { c.save(); c.translate(x, y); c.strokeStyle = t.leaves; c.lineWidth = 1.5; c.stroke(new Path2D(d)); c.restore(); }
  const font = size => c.font = `italic ${size}px Cormorant, Georgia, serif`, SANS = 'Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = t.text;
  font(128); font(Math.min(128, 128 * 940 / c.measureText(title).width)); c.fillText(title, W / 2, 142);
  const sagas = geo.nodes.filter(n => !n.loose).length;
  if (s.opts.figures) { c.font = `26px ${SANS}`; c.fillStyle = t.soft; c.fillText([`${geo.read} leídos de ${geo.total}`, sagas && sagas + (sagas === 1 ? ' saga' : ' sagas')].filter(Boolean).join('  ·  '), W / 2, 232); }
  if (!geo.nodes.length) return c.restore();
  // El mapa, encajado en lo que queda.
  const lines = uniLines(geo), xs = lines.flatMap(l => l.xs), x0 = Math.min(...geo.nodes.map(n => n.x), ...xs) - 14, x1 = Math.max(...geo.nodes.map(n => n.x + n.w), ...xs) + 14, y0 = Math.min(...geo.nodes.map(n => n.y)) - 8, y1 = Math.max(...geo.nodes.map(n => n.y + n.h)) + 8;
  const top = s.opts.figures ? 285 : 235, room = 1850 - top, z = Math.min(1040 / (x1 - x0), room / (y1 - y0), 1.7);
  c.translate((W - (x1 - x0) * z) / 2, top + (room - (y1 - y0) * z) / 2); c.scale(z, z); c.translate(-x0, -y0);
  for (const n of geo.nodes) if (!n.loose) blob(n.x + n.w / 2, n.y + n.h / 2, n.w / 2 + 50, n.h / 2 + 40, haloOf(t, n.hue), .3);
  const box = (x, y, r) => { c.beginPath(); c.roundRect(x, y, CW, CH, r); };
  for (const n of geo.nodes) {
    c.save(); c.translate(n.x, n.y);
    if (n.loose) { c.translate(CW / 2, CH / 2); c.rotate(n.tilt * Math.PI / 180); c.translate(-CW / 2, -CH / 2); }
    else {
      const secret = hiddenValue('sagas', n.name, s.off); c.fillStyle = t.text; font(n.size); c.fillText(secret ? 'Saga secreta' : n.name, n.w / 2, 19);
      if (s.opts.figures) { c.font = `12.5px ${SANS}`; c.fillStyle = t.soft; c.fillText(n.sub, n.w / 2, 44); }
    }
    for (const x of n.cells) {
      if (x.work) {
        Art.cover(c, s.book(x.work), x.x, x.y, CW, CH, { r: 4 });
        if (s.opts.marks && !x.read) { c.save(); c.globalAlpha = .62; c.fillStyle = t.veil; box(x.x, x.y, 4); c.fill(); c.restore(); }
      } else {
        c.save(); c.globalAlpha = .6; c.fillStyle = t.veil; box(x.x, x.y, 4); c.fill(); c.globalAlpha = 1; c.setLineDash([5, 4]); c.lineWidth = 1.4; c.strokeStyle = t.line; c.stroke(); c.restore();
        c.fillStyle = t.text; font(44); c.fillText('?', x.x + CW / 2, x.y + 44);
        const lines = Art.wrap(c, x.gap, CW - 8, 10, {}, 2); lines.forEach((l, i) => Art.write(c, l, x.x + CW / 2, x.y + 80 + i * 12, 10, { color: t.text }));
        c.textAlign = 'center'; c.textBaseline = 'middle';
      }
    }
    c.restore();
  }
  c.strokeStyle = c.fillStyle = t.line; c.lineCap = 'round';
  for (const l of lines) {
    c.setLineDash(l.t === 'u' ? [.1, 7] : []); c.lineWidth = l.t === 'u' ? 3 : 1.9; c.stroke(new Path2D(l.path)); c.setLineDash([]);
    if (l.head) c.fill(new Path2D(l.head));
    for (const [x, y, r] of l.dots) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  }
  c.restore();
}

/* ---------- acciones ---------- */
const UNI_ACTIONS = {
  'uni-new': () => editUniverse(),
  'uni-edit': id => editUniverse(DB.get(id)),
  'uni-marks': id => { const u = DB.get(id); DB.put({ ...u, marks: u.marks === false }); App.refresh(); },
  'uni-theme': v => { const [id, theme] = v.split('|'); DB.put({ ...DB.get(id), theme }); App.refresh(); },
  'uni-move': () => { uniState.move = !uniState.move; App.refresh(); },
  'uni-tidy': id => tidyUniverse(id),
  'uni-tall': () => { uniState.tall = !uniTall(); App.refresh(); },
  'uni-link': id => linkForm({ universe: id }),
  'link-new': (ref, el) => { const back = el.closest('.back'); back?.close(); linkForm({ a: ref, done: back?.querySelector('.sagamodal') ? () => showSaga(ref.slice(2)) : null }); },
  'link-edit': (v, el) => {
    const at = v.indexOf('|'), back = el.closest('.back'), saga = back?.querySelector('.sagamodal'); back?.close();
    linkForm({ id: v.slice(0, at), universe: $('.unimap')?.dataset.uni || '', done: saga ? () => showSaga(v.slice(at + 3)) : null });
  }
};
