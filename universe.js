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
/* Todas las sagas de un extremo: un libro puede ser de varias. */
const refKeys = ref => ref?.[0] === 'w' ? sagaKeys(DB.get(ref.slice(2))) : [sagaKeyOf(ref || 'x:')].filter(Boolean);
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
  const mine = x => x === ref || (key !== null && refKeys(x).includes(key));
  return allLinks().filter(l => mine(l.a) || mine(l.b)).map(l => { const me = mine(l.a) ? l.a : l.b; return { link: l, me, other: me === l.a ? l.b : l.a }; });
}
const linkRows = ref => linksOf(ref).map(({ link, me, other }) => `<div class="conrow"><span class="conwho">${me !== ref ? `<small>${esc(refName(me))} →</small>` : ''}<b>${esc(refName(other))}</b>${sagaKeyOf(other) && other[0] !== 's' ? `<small>${esc(refName(sagaRef(sagaKeyOf(other))))}</small>` : ''}</span><span class="contype">${LINK_TYPES[link.t]}</span><button type="button" class="btn small round" data-act="link-edit" data-id="${link.id}|${esc(ref)}" aria-label="Editar conexión con ${esc(refName(other))}" title="Editar conexión">${ICONS['✎'][0]}</button></div>`).join('');
const universesWith = ref => universes().filter(u => uniNodes(u).some(x => x.k === ref || (ref[0] === 'w' && refKeys(ref).some(k => x.k === sagaRef(k)))));
/* En la ventana de la saga: con qué se conecta, en una línea, y la lista para cambiarlo. Funciona sin universos. */
const CHAIN = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.700 0l3.200-3.200a4 4 0 0 0-5.700-5.700L12 6.300M14 10a4 4 0 0 0-5.700 0l-3.200 3.200a4 4 0 0 0 5.700 5.700L12 17.700"/></svg>';
function sagaLinksLine(key) {
  const names = uniq(linksOf(sagaRef(key)).map(({ other }) => refName(other, other[0] === 'g'))), shown = names.slice(0, 2), more = names.length - shown.length;
  return names.length ? `<button type="button" class="linkbtn slinks">Conectada con ${esc(shown.join(more ? ', ' : ' y '))}${more ? ` y ${more} más` : ''}</button>` : '';
}
function showLinks(key) {
  const m = modal('Conexiones', `<p class="small muted">De ${esc(refName(sagaRef(key)))} y sus libros.</p>${linkRows(sagaRef(key))}<div class="actions"><button type="button" class="btn" data-link>＋ Vincular</button><button type="button" class="btn primary" data-close>Listo</button></div>`);
  $('.modal', m).classList.add('refmodal');
  m.addEventListener('click', e => { if (e.target === m) m.close(); if (e.target.closest('[data-link]')) { m.close(); linkForm({ a: sagaRef(key) }); } });
}
/* Si debajo está abierta la ventana de una saga, se vuelve a dibujar con los cambios. */
function redrawSaga() {
  const old = $('.sagamodal')?.closest('.back'); if (!old) return;
  old.close(); showSaga(old.dataset.saga);
}
/* Bloque de la ficha del libro: solo si hay algo que contar. */
function connBlock(ref) {
  const rows = linkRows(ref), inside = universesWith(ref);
  if (!rows && !inside.length) return '';
  return `<div class="between ihead"><h4 class="ihead" style="margin:0">Conexiones</h4><button type="button" class="linkbtn" data-act="link-new" data-id="${esc(ref)}">＋ Vincular</button></div>${rows}${inside.map(u => `<a class="chip unichip" href="#/universos/${u.id}">✦ ${esc(u.name)}</a>`).join('')}`;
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
  return list.filter((x, i) => list.findIndex(y => y.k === x.k) === i && !(x.k[0] === 'w' && refKeys(x.k).some(k => list.some(y => y.k === sagaRef(k)))));
}
const CW = 70, CH = 105, CG = 8, HEAD = 58, SERIF = 'Cormorant, Georgia, serif', SANS = 'Inter, system-ui, "Segoe UI", Roboto, sans-serif';
let measure;
function textWidth(text, font) {
  measure ||= document.createElement('canvas').getContext('2d');
  measure.font = font; return measure.measureText(text).width;
}
function nameSize(text) {
  const w = textWidth(text, `italic 31px ${SERIF}`), size = Math.max(19, Math.min(31, 31 * 310 / Math.max(1, w)));
  return { size, width: Math.min(310, w * size / 31) };
}
/* Tamaño de las portadas: el general del mapa («cover») por el propio de cada saga o libro suelto («s»). */
const COVER_STEP = 1.15, clampTo = (v, a, b) => Math.max(a, Math.min(b, v));
/* El título del mapa. «heading» guarda lo que se le haya cambiado: sitio (x, y), tamaño (s) y dos líneas (two). */
function titleBox(u, room, figures, shrink = 1) {
  const { x, y, s = 96, two } = u.heading || {}, placed = x !== undefined, words = u.name.trim().split(/\s+/), wide = t => textWidth(t, `italic 96px ${SERIF}`) / 96;
  const cuts = two ? words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]) : [];
  const lines = cuts.sort((a, b) => Math.max(...a.map(wide)) - Math.max(...b.map(wide)))[0] || [u.name.trim()], unit = Math.max(.1, ...lines.map(wide));
  const size = placed ? s : Math.min(s * shrink, room / unit), small = Math.max(13, size * .17), tall = lines.length * size * 1.05;
  // Colocado a mano, lleva debajo sitio para las cifras de la imagen.
  return { x, y, placed, asked: s, base: placed ? size : size / shrink, lines, size, small, figures, tall, splits: words.length > 1, two: lines.length > 1, w: Math.max(unit * size, placed ? textWidth(figures, `${small}px ${SANS}`) : 0) + 12, h: tall + (placed ? small * 1.6 : 0), cells: [] };
}
const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
function sagaCells(key) {
  const books = sagaBooks(key), covered = coveredTomes(books), have = new Set(books.flatMap(w => volumesOf(w).length ? volumesOf(w) : String(w.sagaNumber ?? '').trim() === '' ? [] : [num(w.sagaNumber)]));
  const cells = books.map(w => ({ ref: 'w:' + w.id, work: w, n: volumesOf(w)[0] ?? sagaOrder(w), read: wasRead(w) || (volumesOf(w).length ? volumesOf(w).every(n => covered.has(n)) : String(w.sagaNumber ?? '') !== '' && covered.has(num(w.sagaNumber))) }));
  for (let n = 1; n <= Math.min(60, sagaTotal(books[0].saga)); n++) if (!have.has(n)) cells.push({ ref: `g:${key}:${n}`, gap: '#' + n, n });
  return cells.sort((a, b) => a.n - b.n);
}
/* Medidas y posiciones de cada saga y libro suelto. Una sola colocación, vertical (tx, ty), para PC, móvil e imagen.
   Las posiciones x, y son de la antigua vista ancha: ya no se usan. */
function uniGeo(u, skip) {
  const nodes = uniNodes(u).filter(x => !skip?.has(x.k)).map((x, i) => {
    const z = (u.cover || 1) * (x.s || 1), cw = CW * z, ch = CH * z, node = { z, cw, ch, k: x.k, was: x.was, x: x.tx, y: x.ty, hue: Math.round(i * 137.5 + 215) % 360 };
    if (x.k[0] !== 's') {
      const w = x.k[0] === 'w' && DB.get(x.k.slice(2));
      return Object.assign(node, { loose: true, w: cw, h: ch, tilt: [-4, 3, -3, 4][hash(x.k) % 4], cells: [{ ref: x.k, work: w || null, gap: w ? '' : x.title || 'Sin título', read: w && wasRead(w), x: 0, y: 0 }] });
    }
    const key = x.k.slice(2), cells = sagaCells(key), n = cells.length, cols = n <= 2 ? n : n <= 9 ? 3 : n <= 16 ? 4 : n <= 25 ? 5 : 7;
    const info = sagaInfo(key), label = nameSize(info.name), grid = cols * (cw + CG) - CG, w = Math.max(grid, label.width) + 20;
    cells.forEach((c, j) => { c.x = (w - grid) / 2 + j % cols * (cw + CG); c.y = HEAD + Math.floor(j / cols) * (ch + CG); });
    return Object.assign(node, { name: info.name, size: label.size, nameW: Math.max(64, label.width), sub: `${info.read} de ${info.total}`, read: info.read, total: info.total, w, h: HEAD + Math.ceil(n / cols) * (ch + CG) - CG + 8, cells });
  });
  const keys = new Set(nodes.flatMap(n => [n.k, ...n.cells.map(c => c.ref)]));
  const links = allLinks().filter(l => keys.has(l.a) && keys.has(l.b) && nodeOf(nodes, l.a) !== nodeOf(nodes, l.b));
  // Un libro que sale en dos sagas del mapa cuenta una vez.
  const seen = new Set(), twice = nodes.filter(n => !n.loose).flatMap(n => n.cells).filter(c => c.work && !isExtra(c.work) && (seen.has(c.ref) || !seen.add(c.ref)));
  const read = nodes.reduce((a, n) => a + (n.loose ? +!!n.cells[0].read : n.read), 0) - twice.filter(c => c.read).length, total = nodes.reduce((a, n) => a + (n.loose ? 1 : n.total), 0) - twice.length, sagas = nodes.filter(n => !n.loose).length;
  const figures = [`${read} leídos de ${total}`, sagas && sagas + (sagas === 1 ? ' saga' : ' sagas')].filter(Boolean).join('  ·  ');
  let title = titleBox(u, 890, figures);
  const all = nodes.length && title.placed ? [...nodes, title] : nodes, fresh = nodes.some(n => n.x === undefined || n.y === undefined);
  // Con pocas piezas, el mapa también se hace más estrecho: si no, en el móvil quedaría una franja.
  if (fresh) placeNodes(all, links, Math.min(862 * Math.max(1, u.cover || 1), Math.sqrt(all.reduce((a, n) => a + (n.w + 60) * (n.h + 60), 0)) * 1.1));
  // Todo empieza en la misma esquina; con el título arriba, se le deja sitio.
  const minX = Math.min(...all.map(n => n.x)), minY = Math.min(...all.map(n => n.y)), wide = Math.max(...all.map(n => n.x + n.w)) - minX, W = Math.max(title.placed ? 0 : 460, wide + 68);
  // Sin ancho mínimo: con pocos libros el mapa es pequeño, y el título se ajusta a él.
  if (!title.placed) { title = titleBox(u, W - 40, figures, Math.min(1, W / 930)); title.x = (W - title.w) / 2; title.y = 8; }
  const shiftX = (W - wide) / 2 - minX, shiftY = (title.placed ? 34 : title.h + 37) - minY;
  all.forEach(n => { n.x += shiftX; n.y += shiftY; });
  return { nodes, links, W, H: Math.max(...all.map(n => n.y + n.h + 40)), fresh, title, read, total, figures };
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
/* El rótulo de una saga (nombre y cifras): ahí se enganchan las conexiones de la saga entera. */
const nameBox = n => ({ x: n.x + (n.w - n.nameW) / 2 - 6, y: n.y, w: n.nameW + 12, h: 51 });
const coversBox = n => ({ x: n.x + 10, y: n.y + HEAD, w: n.w - 20, h: n.h - HEAD - 8 });
/* Coloca lo que aún no tiene sitio: cerca de aquello con lo que se conecta y sin pisar nada. */
function placeNodes(nodes, links, room = 862) {
  const center = n => [n.x + n.w / 2, n.y + n.h / 2], placed = nodes.filter(n => n.x !== undefined && n.y !== undefined);
  // Punto de donde sale una conexión: el rótulo de la saga o la portada del libro.
  const spot = (n, ref) => { if (n.loose) return center(n); const c = ref !== n.k && n.cells.find(x => x.ref === ref); return c ? [n.x + c.x + n.cw / 2, n.y + c.y + n.ch / 2] : [n.x + n.w / 2, n.y + 25]; };
  // ¿La línea tendría que atravesar las portadas o el nombre de su propia saga?
  const awkward = (n, ref, a, b) => n.loose ? 0 : ref === n.k ? (crosses(a, b, coversBox(n)) ? 240 : 0) : crosses(a, b, nameBox(n)) ? 140 : 0;
  const near = new Map(nodes.map(n => [n, new Set()]));
  const ends = links.map(l => [nodeOf(nodes, l.a), nodeOf(nodes, l.b), l.a, l.b]);
  for (const [a, b] of ends) { near.get(a).add(b); near.get(b).add(a); }
  const widest = Math.max(...nodes.map(n => n.w)), free = nodes.filter(n => !placed.includes(n));
  const cut = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
  // Mejor hueco para una pieza con las demás ya puestas.
  const seat = (next, others) => {
    if (!others.length) return { x: 0, y: 0 };
    const friends = ends.map(([a, b, x, y]) => a === next ? [b, y, x] : b === next ? [a, x, y] : null).filter(f => f && others.includes(f[0])), lines = ends.filter(([a, b]) => a !== next && b !== next && others.includes(a) && others.includes(b)).map(([a, b, x, y]) => [spot(a, x), spot(b, y), a, b]);
    const box = others.reduce((o, p) => [Math.min(o[0], p.x), Math.max(o[1], p.x + p.w), Math.min(o[2], p.y), Math.max(o[3], p.y + p.h)], [1e9, -1e9, 1e9, -1e9]);
    let best = null;
    const tryAt = (x, y) => {
      const bw = Math.max(box[1], x + next.w) - Math.min(box[0], x), bh = Math.max(box[3], y + next.h) - Math.min(box[2], y);
      if (bw > room && bw > widest) return;
      const c = [x + next.w / 2, y + next.h / 2], me = { ...next, x, y };
      let cost = bh * 1.2 + bw * .15;
      for (const [f, ref] of friends) { const d = spot(f, ref); cost += Math.hypot(d[0] - c[0], d[1] - c[1]) * 1.1; }
      if (!friends.length) cost += others.reduce((a, p) => { const d = center(p); return a + Math.hypot(d[0] - c[0], d[1] - c[1]); }, 0) / others.length * .4;
      if (best && cost >= best.cost) return;
      if (others.some(p => x < p.x + p.w + 38 && p.x < x + next.w + 38 && y < p.y + p.h + 38 && p.y < y + next.h + 38)) return;
      for (const [f, ref, own] of friends) { const d = spot(f, ref), c = spot(me, own); cost += awkward(f, ref, c, d) + awkward(me, own, c, d); for (const p of others) if (p !== f && crosses(c, d, p, 4)) cost += 380; for (const [a, b, m, n] of lines) if (m !== f && n !== f && cut(c, d, a, b)) cost += 260; }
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
/* Guarda las posiciones del mapa en el universo. */
function savePlaces(id, geo) {
  const u = DB.get(id); if (!u) return;
  const at = new Map(geo.nodes.map(n => [n.was, n])), t = geo.title, put = x => { const n = at.get(x.k); return n ? { ...x, tx: Math.round(n.x), ty: Math.round(n.y) } : x; };
  return DB.put({ ...u, items: u.items.map(put), ...(t.placed ? { heading: { ...u.heading, x: Math.round(t.x), y: Math.round(t.y), s: Math.round(t.size) } } : {}) });
}

/* ---------- líneas ---------- */
const SIDE = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };
/* Dónde se engancha un extremo y por qué lados puede salir sin tapar otras portadas de su saga. */
function anchor(geo, ref) {
  const n = nodeOf(geo.nodes, ref);
  if (n.k === ref && n.loose) return { x: n.x, y: n.y, w: n.w, h: n.h, sides: 'LRTB', node: n };
  if (n.k === ref) return { ...nameBox(n), sides: 'LRT', node: n };
  const c = n.cells.find(x => x.ref === ref), row = n.cells.filter(x => x.y === c.y), col = n.cells.filter(x => x.x === c.x);
  const sides = (row.some(x => x.x < c.x) ? '' : 'L') + (row.some(x => x.x > c.x) ? '' : 'R') + (col.some(x => x.y < c.y) ? '' : 'T') + (col.some(x => x.y > c.y) ? '' : 'B');
  return { x: n.x + c.x, y: n.y + c.y, w: n.cw, h: n.ch, sides: sides || 'LRTB', book: true, node: n };
}
function hook(A, B, s, gap) {
  const [vx, vy] = SIDE[s], cx = A.x + A.w / 2, cy = A.y + A.h / 2, dx = B.x + B.w / 2 - cx, dy = B.y + B.h / 2 - cy, k = A.book ? 0 : .2, lim = (v, m) => Math.max(-m, Math.min(m, v));
  return [cx + vx * (A.w / 2 + gap) + (vy ? lim(dx * k, A.w / 2 - 14) : 0), cy + vy * (A.h / 2 + gap) + (vx ? lim(dy * k, A.h / 2 - 14) : 0)];
}
/* Cada conexión: la curva, los puntos y la flecha, como trazados SVG (sirven igual para la imagen).
   De cada saga se esquivan las portadas y el nombre; de las demás, el bloque entero. */
function uniLines(geo) {
  const pads = [.6, 1, 1.7, 2.6, 3.8], t0 = geo.title, inside = (o, x, y, m) => x > o.x - m && x < o.x + o.w + m && y > o.y - m && y < o.y + o.h + m;
  return geo.links.map(l => {
    const A = anchor(geo, l.a), B = anchor(geo, l.b); let best = null;
    const walls = [{ ...t0, m: 2 }];
    for (const n of geo.nodes) {
      if (n !== A.node && n !== B.node) walls.push({ x: n.x, y: n.y, w: n.w, h: n.h, m: 4 });
      else { if (!n.loose) walls.push({ ...nameBox(n), m: (n === A.node ? A : B).book ? 3 : 0 }); for (const c of n.cells) walls.push({ x: n.x + c.x, y: n.y + c.y, w: n.cw, h: n.ch, m: -3 }); }
    }
    for (const s of A.sides) for (const t of B.sides) {
      const p = hook(A, B, s, A.book ? 0 : 3), q = hook(B, A, t, 5), dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1, m = Math.max(18, Math.min(150, d * .45));
      const e = l.t === 's' ? [q[0] + SIDE[t][0] * 8, q[1] + SIDE[t][1] * 8] : q;
      const base = d * (1 + .6 * (1 - (SIDE[s][0] * dx + SIDE[s][1] * dy) / d) + .6 * (1 + (SIDE[t][0] * dx + SIDE[t][1] * dy) / d));
      for (const f of pads) for (const g of pads) {
        const c1 = [p[0] + SIDE[s][0] * m * f, p[1] + SIDE[s][1] * m * f], c2 = [e[0] + SIDE[t][0] * m * g, e[1] + SIDE[t][1] * m * g], pts = [];
        let cost = base + (f + g - 2) * 34;
        for (let i = 0; i <= 24; i++) {
          const k = i / 24, z = 1 - k, at = j => z * z * z * p[j] + 3 * z * z * k * c1[j] + 3 * z * k * k * c2[j] + k * k * k * e[j], x = at(0), y = at(1);
          pts.push([x, y]);
          if (i && i < 24) for (const w of walls) if (inside(w, x, y, w.m)) cost += 140;
          if (x < -45 || x > geo.W + 45 || y < 4) cost += 12;
        }
        if (!best || cost < best.cost) best = { cost, p, q, e, c1, c2, t, pts };
      }
    }
    const { p, q, e, c1, c2, t, pts } = best, r = v => v.map(x => x.toFixed(1)).join(' '), [ux, uy] = SIDE[t];
    const dots = []; if (l.t === 'p' || A.book) dots.push([...p, A.book ? 5 : 4]); if (l.t === 'p' || (B.book && l.t !== 's')) dots.push([...q, B.book ? 5 : 4]);
    return { id: l.id, t: l.t, pts, path: `M${r(p)}C${r(c1)} ${r(c2)} ${r(e)}`, dots, head: l.t === 's' ? `M${r(q)}L${r([q[0] + ux * 12 - uy * 5, q[1] + uy * 12 + ux * 5])}L${r([q[0] + ux * 12 + uy * 5, q[1] + uy * 12 - ux * 5])}Z` : '' };
  });
}
/* Hasta dónde llega el dibujo contando las curvas. */
function uniEdges(geo, lines = uniLines(geo)) {
  const pts = lines.flatMap(l => l.pts), all = geo.title.placed ? [...geo.nodes, geo.title] : geo.nodes;
  return { x0: Math.min(...all.map(n => n.x), ...pts.map(p => p[0])), x1: Math.max(...all.map(n => n.x + n.w), ...pts.map(p => p[0])), y0: Math.min(...all.map(n => n.y), ...pts.map(p => p[1])), y1: Math.max(...all.map(n => n.y + n.h), ...pts.map(p => p[1])) };
}
/* Las líneas pasan por detrás de los nombres: se recortan ahí para que se lean bien. */
const behindNames = geo => 'M-9999 -9999H19999V19999H-9999Z' + [...geo.nodes.filter(n => !n.loose).map(n => { const b = nameBox(n); return { x: b.x + 4, y: b.y + 1, w: b.w - 8, h: b.h - 1 }; }), { ...geo.title, h: geo.title.tall }].map(b => `M${b.x.toFixed(1)} ${b.y.toFixed(1)}h${b.w.toFixed(1)}v${b.h.toFixed(1)}h${(-b.w).toFixed(1)}Z`).join('');
const linesSVG = geo => `<clipPath id="unames"><path clip-rule="evenodd" d="${behindNames(geo)}"/></clipPath><g clip-path="url(#unames)">` + uniLines(geo).map(l => `<g data-link="${l.id}"><path class="hit" d="${l.path}"/><path class="l${l.t === 'u' ? ' dash' : ''}" d="${l.path}"/>${l.head ? `<path class="head" d="${l.head}"/>` : ''}${l.dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`).join('') + '</g>';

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
const uniState = { move: false, pick: '', views: {}, drag: null, points: new Map(), moved: false, geo: null, id: '' };
const cellHTML = c => {
  const pos = `left:${c.x}px;top:${c.y}px`, label = c.work ? c.work.title : c.gap;
  return c.work ? `<button type="button" class="ucell${c.read ? '' : ' no'}" data-ref="${esc(c.ref)}" style="${pos}" aria-label="${esc(label)}${c.read ? ', leído' : ''}" title="${esc(label)}">${workCover(c.work)}</button>`
    : `<button type="button" class="ucell gap" data-ref="${esc(c.ref)}" style="${pos}" aria-label="${esc(label)}, sin registrar"><b>?</b><span>${esc(label)}</span></button>`;
};
const nodeHTML = (n, t) => `<div class="unode${n.loose ? ' loose' : ''}" data-k="${esc(n.k)}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;--cw:${n.cw}px;--ch:${n.ch}px;${n.loose ? `--r:${n.tilt}deg` : `--halo:${haloOf(t, n.hue)}`}">${n.loose ? '' : `<button type="button" class="uname" data-ref="${esc(n.k)}" style="font-size:${n.size}px">${esc(n.name)}<small>${n.sub}</small></button>`}${n.cells.map(cellHTML).join('')}</div>`;
/* Miniatura del mapa para la lista de universos. */
function uniThumb(u) {
  const t = themeOf(u), geo = uniGeo(u), o = uniEdges(geo), pad = 26;
  return `<svg class="uthumb" viewBox="${o.x0 - pad} ${o.y0 - pad} ${o.x1 - o.x0 + pad * 2} ${o.y1 - o.y0 + pad * 2}" preserveAspectRatio="xMidYMid meet" style="${uniVars(t)}" aria-hidden="true">${uniLines(geo).map(l => `<path d="${l.path}" fill="none" stroke="${t.line}" stroke-width="4"${l.t === 'u' ? ' stroke-dasharray="4 12"' : ''}/>`).join('')}${geo.nodes.map(n => n.cells.map(c => `<rect x="${n.x + c.x}" y="${n.y + c.y}" width="${n.cw}" height="${n.ch}" rx="6" fill="hsl(${n.hue} 34% ${c.gap ? 88 : 58}%)" opacity="${c.gap ? .5 : c.read || u.marks === false ? 1 : .45}"/>`).join('')).join('')}</svg>`;
}
/* Barra de «Mover»: el tamaño de todas las portadas o, si se toca algo, el de esa saga, ese libro o el título. */
function sizeBar(u) {
  const k = uniState.pick, item = k && k !== 'title' && uniNodes(u).find(x => x.k === k), b = (what, text, label = '') => `<button type="button" data-uh="${what}"${label ? ` aria-label="${label}"` : ''}>${text}</button>`;
  if (k === 'title') return `<span>Título</span>${b('less', '−', 'Título más pequeño')}${b('more', '＋', 'Título más grande')}${u.name.trim().includes(' ') ? b('two', u.heading?.two ? 'En una línea' : 'En dos líneas') : ''}${u.heading ? b('reset', 'Volver arriba') : ''}`;
  const changed = item ? item.s && item.s !== 1 : u.cover && u.cover !== 1;
  return `<span class="utname">${item ? esc(refName(k)) : 'Portadas'}</span>${b('less', '−', 'Portadas más pequeñas')}${b('more', '＋', 'Portadas más grandes')}${changed ? b('reset', item ? 'Como las demás' : 'Normal') : ''}`;
}
/* Cambia el tamaño de las portadas y, si algo se pisa, lo separa sin perder la colocación. */
function changeCovers(what) {
  const u = DB.get(uniState.id), geo = uniState.geo, k = uniState.pick; if (!u || !geo) return;
  const f = v => what === 'reset' ? 1 : Math.round(clampTo(v * (what === 'more' ? COVER_STEP : 1 / COVER_STEP), .5, 2.6) * 1000) / 1000;
  const item = k && uniNodes(u).find(x => x.k === k), one = v => Math.abs(v - 1) < .02 ? 1 : v;
  const next = item ? { ...u, items: u.items.map(x => x.k === item.was ? { ...x, s: one(f(x.s || 1)) } : x) } : { ...u, cover: one(f(u.cover || 1)) };
  if (item ? next.items.every((x, i) => x.s === u.items[i].s) : next.cover === (u.cover || 1)) return toast('No se puede cambiar más.');
  const mid = n => [n.x + n.w / 2, n.y + n.h / 2], now = uniGeo(next), old = [...geo.nodes, ...(geo.title.placed ? [geo.title] : [])];
  const parts = old.map(o => { const n = o === geo.title ? o : now.nodes.find(x => x.k === o.k); return { o, w: n.w, h: n.h, c: mid(o) }; });
  const pin = item ? mid(geo.nodes.find(n => n.k === k)) : [geo.W / 2, geo.H / 2], area = l => l.reduce((a, p) => a + p.w + p.h, 0), ratio = area(parts) / area(old);
  // Lo que ya se pisaba antes estaba puesto así a propósito.
  const hit = (a, b, wa, ha, wb, hb, ca, cb, m) => Math.abs(ca[0] - cb[0]) < (wa + wb) / 2 + m && Math.abs(ca[1] - cb[1]) < (ha + hb) / 2 + m;
  const pairs = parts.flatMap((a, i) => parts.slice(i + 1).map(b => [a, b])).filter(([a, b]) => !hit(a, b, a.o.w, a.o.h, b.o.w, b.o.h, a.c, b.c, 0));
  const at = (p, z) => [pin[0] + (p.c[0] - pin[0]) * z, pin[1] + (p.c[1] - pin[1]) * z], fits = z => pairs.every(([a, b]) => !hit(a, b, a.w, a.h, b.w, b.h, at(a, z), at(b, z), 14));
  let z = !item && ratio < 1 ? ratio : 1; while (z < 4 && !fits(z)) z += .01;
  for (const p of parts) { const c = at(p, z); p.o.x = c[0] - p.w / 2; p.o.y = c[1] - p.h / 2; }
  const wasFit = viewNow()?.fit; DB.put(next); savePlaces(u.id, geo); if (wasFit) delete uniState.views[u.id]; App.refresh();
}
V.universos = id => {
  const u = id && DB.get(id);
  if (!u) {
    const all = universes();
    return `${libHead('universos')}<div class="row section">${btn('uni-new', '＋ Nuevo universo', '', 'primary')}</div>${all.length ? `<div class="unicards">${all.map(x => { const nodes = uniNodes(x), s = nodes.filter(n => n.k[0] === 's').length, l = nodes.length - s; return `<a href="#/universos/${x.id}" class="unicard">${nodes.length ? uniThumb(x) : '<span class="uthumb"></span>'}<b>${esc(x.name)}</b><small>${[s && s + (s === 1 ? ' saga' : ' sagas'), l && l + (l === 1 ? ' libro suelto' : ' libros sueltos')].filter(Boolean).join(' · ') || 'Vacío'}</small></a>`; }).join('')}</div>` : empty('Crea tu primer universo', 'Une sagas conectadas, spinoffs y libros sueltos en un mapa.')}`;
  }
  const nodes = uniNodes(u), t = themeOf(u);
  const head = `<a class="small" href="#/universos">← Universos</a>`;
  if (!nodes.length) return `${head}<div class="section"><h2>${esc(u.name)}</h2></div>${empty('Este universo está vacío', 'Añade sagas o libros para ver su mapa.', btn('uni-edit', '＋ Añadir sagas o libros', u.id, 'primary'))}`;
  const s = nodes.filter(n => n.k[0] === 's').length, l = nodes.length - s;
  return `${head}<div class="unihead"><div class="small muted" data-unistats>${[s && s + (s === 1 ? ' saga' : ' sagas'), l && l + (l === 1 ? ' libro suelto' : ' libros sueltos')].filter(Boolean).join(' · ')}</div>
  <div class="unibar"><button type="button" class="uswitch" role="switch" aria-checked="${u.marks !== false}" data-act="uni-marks" data-id="${u.id}"><i></i>Distinguir leídos</button><button type="button" class="btn small${uniState.move ? ' primary' : ''}" data-act="uni-move" aria-pressed="${uniState.move}">${uniState.move ? '✓ Listo' : '✥ Mover'}</button>${uniState.move ? btn('uni-tidy', 'Ordenar solo', u.id, 'small') : btn('uni-link', '＋ Vincular', u.id, 'small')}
  <span class="udots" role="group" aria-label="Ambiente">${Object.entries(UNI_THEMES).map(([k, x]) => `<button type="button" data-act="uni-theme" data-id="${u.id}|${k}" aria-pressed="${themeOf(u) === x}" aria-label="${x.name}" title="${x.name}" style="background:${uniBack(x)}"></button>`).join('')}</span>
  <span class="uends">${btn('uni-edit', '✎', u.id, 'small')}${shareBtn('universo', u.id)}</span></div></div>
  <div class="unimap${u.marks === false ? '' : ' marks'}${t.stars ? ' night' : ''}${uniState.move ? ' moving' : ''}" data-uni="${u.id}" style="${uniVars(t)}">${uniDecor(t)}<div class="uworld"></div>${uniState.move ? `<div class="utbar" role="group" aria-label="Tamaño">${sizeBar(u)}</div>` : ''}<div class="uzoom"><button type="button" data-uz="out" aria-label="Alejar">−</button><button type="button" data-uz="in" aria-label="Acercar">＋</button><button type="button" data-uz="fit">Ver todo</button></div></div>
  <div class="ulegend"><span><svg width="38" height="10"><path d="M1 5h29" stroke="#8a6aa8" stroke-width="1.8"/><path d="M37 5l-9-4v8z" fill="#8a6aa8"/></svg>Spinoff</span><span><svg width="38" height="10"><path d="M4 5h30" stroke="#8a6aa8" stroke-width="1.8"/><circle cx="4" cy="5" r="3.5" fill="#8a6aa8"/><circle cx="34" cy="5" r="3.5" fill="#8a6aa8"/></svg>Libro puente</span><span><svg width="38" height="10"><path d="M3 5h33" stroke="#8a6aa8" stroke-width="3" stroke-linecap="round" stroke-dasharray=".1 7"/></svg>Mismo universo</span><span>${uniState.move ? 'Arrastra las sagas, los libros y el título. Con − y ＋ cambias el tamaño de las portadas; toca una saga, un libro o el título para cambiar solo el suyo. Se guarda solo.' : 'Toca una línea para cambiarla; una saga o un libro, para ver sus conexiones.'}</span></div>`;
};
/* Tras pintar la pantalla: coloca el mapa. */
function mountUniverse() {
  const map = $('.unimap'); uniState.drag = null; uniState.points.clear();
  if (!map) { uniState.geo = null; uniState.id = ''; if (!location.hash.startsWith('#/universos/')) { uniState.move = false; uniState.pick = ''; } return; }
  const id = map.dataset.uni, u = DB.get(id), geo = uniGeo(u), t = themeOf(u), before = uniState.id === id && uniState.geo;
  if (geo.fresh) savePlaces(id, geo);
  Object.assign(uniState, { geo, id });
  const world = $('.uworld', map); world.style.width = geo.W + 'px'; world.style.height = geo.H + 'px';
  const h = geo.title;
  world.innerHTML = `<div class="utitle" style="left:${h.x}px;top:${h.y}px;width:${h.w}px;height:${h.h}px;font-size:${h.size}px">${h.lines.map(esc).join('<br>')}${h.placed ? `<small style="font-size:${h.small}px">${geo.figures}</small>` : ''}</div><svg class="uedges" width="${geo.W}" height="${geo.H}"><g>${linesSVG(geo)}</g></svg>${geo.nodes.map(n => nodeHTML(n, t)).join('')}`;
  if (uniState.move) $$('.unode, .utitle', world).forEach(x => x.classList.toggle('on', uniState.pick === (x.dataset.k || 'title')));
  // En el ordenador, la zona del mapa toma la forma del mapa.
  map.style.width = innerWidth < 600 ? '' : Math.max(440, Math.round((map.clientHeight - 50) * geo.W / geo.H) + 24) + 'px';
  $('[data-unistats]').textContent += ` · ${geo.read} leídos de ${geo.total}`;
  // Si se ha movido o ampliado, se queda donde estaba aunque cambien los márgenes del mapa.
  const kept = uniState.views[id]; if (!kept || kept.w !== map.clientWidth || (kept.fit && !(uniState.move && h.placed))) return fitUniverse();
  const a = geo.nodes[0], b = before && before.nodes.find(n => n.k === a.k);
  moveView({ ...kept, x: kept.x - (b ? a.x - b.x : 0) * kept.z, y: kept.y - (b ? a.y - b.y : 0) * kept.z }, kept.fit);
}
function moveView(v, fit = false) {
  const map = $('.unimap'); if (!map) return;
  uniState.views[uniState.id] = { ...v, fit, w: map.clientWidth };
  $('.uworld', map).style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`;
}
const viewNow = () => uniState.views[uniState.id];
function fitUniverse() {
  const map = $('.unimap'), g = uniState.geo; if (!map || !g) return;
  const o = uniEdges(g), t = g.title, x0 = Math.min(o.x0, t.x) - 22, x1 = Math.max(o.x1, t.x + t.w) + 22, y0 = Math.min(o.y0, t.y) - 14, y1 = Math.max(o.y1, t.y + t.h) + 22;
  const h = map.clientHeight - 50, z = Math.min(map.clientWidth / (x1 - x0), h / (y1 - y0), 2.3) * .985;
  moveView({ z, x: (map.clientWidth - (x0 + x1) * z) / 2, y: Math.max(0, (h - (y1 - y0) * z) / 2) - y0 * z }, true);
}
function zoomUniverse(f, x, y) {
  const map = $('.unimap'), v = viewNow(); if (!map || !v) return;
  x ??= map.clientWidth / 2; y ??= map.clientHeight / 2;
  const z = Math.min(4, Math.max(.12, v.z * f)); moveView({ z, x: x - (x - v.x) * z / v.z, y: y - (y - v.y) * z / v.z });
}
/* Tamaño, líneas y sitio del título, sin moverlo de su centro. */
function changeHeading(what) {
  const u = DB.get(uniState.id), geo = uniState.geo; if (!u || !geo) return;
  const t = geo.title, next = { ...u.heading };
  if (what === 'two') next.two = !next.two;
  if (what === 'less' || what === 'more') next.s = Math.round(Math.max(24, Math.min(170, t.base * (what === 'more' ? 1.12 : 1 / 1.12))));
  const saved = { ...u, heading: what === 'reset' ? undefined : next };
  if (t.placed && what !== 'reset') { const b = titleBox(saved, 890, geo.figures); next.x = Math.round(t.x + (t.w - b.w) / 2); next.y = Math.round(t.y + (t.h - b.h) / 2); }
  DB.put(saved); App.refresh();
}
(() => {
  const s = uniState;
  document.addEventListener('pointerdown', e => {
    const map = e.target.closest?.('.unimap'); if (!map || e.target.closest('.uzoom, .utbar') || e.button > 0) return;
    s.points.set(e.pointerId, [e.clientX, e.clientY]); if (s.points.size === 1) s.moved = false;
    const el = s.move && s.points.size === 1 && e.target.closest('.unode, .utitle'), title = el && el.matches('.utitle');
    s.drag = el ? { el, title, node: title ? s.geo.title : s.geo.nodes.find(n => n.k === el.dataset.k) } : null;
    if (s.move && s.points.size === 1) {
      s.pick = title ? 'title' : el ? el.dataset.k : ''; $('.utbar', map).innerHTML = sizeBar(DB.get(s.id));
      $$('.unode, .utitle', map).forEach(x => x.classList.toggle('on', x === el));
    }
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
    const { changed, title } = s.drag || {}; s.drag = null;
    if (!changed) return;
    const first = title && !s.geo.title.placed; if (first) s.geo.title.placed = true;
    savePlaces(s.id, s.geo); if (first) App.refresh();
  };
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, end));
  document.addEventListener('wheel', e => {
    const map = e.target.closest?.('.unimap'); if (!map) return;
    e.preventDefault(); const r = map.getBoundingClientRect(); zoomUniverse(e.deltaY < 0 ? 1.12 : .89, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  document.addEventListener('click', e => {
    const z = e.target.closest?.('[data-uz]');
    const h = e.target.closest?.('[data-uh]'); if (h) return s.pick === 'title' ? changeHeading(h.dataset.uh) : changeCovers(h.dataset.uh);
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
  b.type = 'button'; b.textContent = 'Deshacer'; b.onclick = () => { undo(); box.remove(); App.refresh(); redrawSaga(); };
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
function linkForm({ id = '', a = '', universe = '' }) {
  const cur = id && allLinks().find(l => l.id === id); if (id && !cur) return;
  const u = DB.get(universe), first = cur ? cur.a : a, second = cur ? cur.b : '';
  const top = ref => { const keys = refKeys(ref), key = keys.find(k => tops.includes(sagaRef(k))) || (ref && ref[0] !== 'w' && keys[0]); return key ? sagaRef(key) : ref; };
  let tops = u ? uniNodes(u).map(n => n.k) : [...allSagaKeys().map(sagaRef), ...DB.all('work').filter(w => !sagasOf(w).length).map(w => 'w:' + w.id)];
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
  const close = () => { m.close(); App.refresh(); };
  const done = (text, undo) => { redrawSaga(); undoToast(text, undo); };
  if (cur) {
    $('[data-flip]', m).onclick = () => { const x = bk(1).value, y = bk(2).value; set(1, y); set(2, x); };
    $('[data-del]', m).onclick = () => { const old = DB.get(id); DB.remove(id); close(); done('Conexión eliminada', () => DB.put({ ...old })); };
  }
  $('form', m).onsubmit = e => {
    e.preventDefault(); const x = bk(1).value, y = bk(2).value;
    if (!x || !y) return toast('Elige con qué se conecta.');
    if (x === y) return toast('Elige dos cosas distintas.');
    if (refKeys(x).some(k => refKeys(y).includes(k))) return toast('Los libros de una misma saga ya están unidos.');
    const twin = allLinks().find(l => l.id !== id && ((l.a === x && l.b === y) || (l.a === y && l.b === x)));
    if (twin) return toast('Esa conexión ya existe. Tócala para cambiarla.');
    const old = id && { ...DB.get(id) }, saved = DB.put({ ...(old || {}), type: 'link', a: x, b: y, t: type.value });
    close(); done(old ? 'Conexión cambiada' : 'Conexión creada', () => old ? DB.put(old) : DB.remove(saved.id));
  };
}
/* Nombre y contenido de un universo. */
function editUniverse(u) {
  const items = new Map((u?.items || []).map(x => [realRef(x.k) || x.k, x]).filter(([k]) => realRef(k)));
  const sagas = allSagaKeys().map(sagaRef).sort((a, b) => refName(a).localeCompare(refName(b), 'es'));
  const m = modal(u ? 'Editar universo' : 'Nuevo universo', `<form><div class="form"><label class="full">Nombre<input name="name" required maxlength="60" value="${esc(u?.name)}" placeholder="Ponle un nombre"></label></div>
    <div class="unpick"><div class="small muted">En este universo</div><div class="chips" data-in></div><input type="search" placeholder="Buscar sagas o libros para añadir…" aria-label="Buscar sagas o libros"><div class="unfound"></div>
    <details><summary class="small">＋ Hueco «?» para un libro que no tienes</summary><div class="row unigap"><input placeholder="Título (opcional)" aria-label="Título del hueco"><button type="button" class="btn small" data-gap>Añadir</button></div><p class="tiny muted">Los tomos que le falten a una saga salen solos si has indicado cuántos libros tiene.</p></details></div>
    <div class="actions">${u ? '<button type="button" class="btn danger" data-del style="margin-right:auto">Eliminar</button>' : ''}<button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
  $('.modal', m).classList.add('unimodal');
  const q = $('input[type=search]', m), found = $('.unfound', m), gap = $('.unigap input', m);
  const nameOf = k => k[0] === 'q' ? '? ' + (items.get(k)?.title || 'Sin título') : (k[0] === 's' ? '' : '📖 ') + refName(k);
  const draw = () => {
    $('[data-in]', m).innerHTML = [...items.keys()].map(k => `<button type="button" class="tagx" data-off="${esc(k)}" aria-label="Quitar ${esc(nameOf(k))}">${esc(nameOf(k))} ×</button>`).join('') || '<span class="small muted">Nada todavía. Busca abajo.</span>';
    const text = norm(q.value), fits = s => !text || norm(s).includes(text);
    const s = sagas.filter(k => !items.has(k) && fits(refName(k) + ' ' + authorFind(sagaBooks(k.slice(2))[0]))).slice(0, 40);
    const b = DB.all('work').filter(w => !items.has('w:' + w.id) && !sagaKeys(w).some(k => items.has(sagaRef(k))) && (text ? fits(titlesOf(w) + ' ' + authorFind(w)) : !sagasOf(w).length)).sort((x, y) => x.title.localeCompare(y.title, 'es')).slice(0, text ? 40 : 15);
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
    m.close(); if (!u) location.hash = '#/universos/' + saved.id; else { delete uniState.views[u.id]; App.refresh(); }
  };
  draw();
}
/* Olvida las posiciones para que todo se coloque solo, con el título arriba. */
function tidyUniverse(id) {
  const u = DB.get(id), { items, heading } = u;
  DB.put({ ...u, heading: undefined, items: items.map(x => ({ ...x, tx: undefined, ty: undefined })) });
  delete uniState.views[id]; App.refresh(); undoToast('Colocado de nuevo', () => { DB.put({ ...DB.get(id), items, heading }); delete uniState.views[id]; });
}

/* ---------- imagen para stories (1080 × 1920) ---------- */
Kinds.universo = id => {
  const u = DB.get(id), nodes = uniNodes(u), full = uniGeo(u);
  if (full.fresh) savePlaces(id, full);
  return {
    title: 'Universo ' + u.name, empty: !nodes.length, works: [],
    options: [['marks', 'Distinguir leídos', u.marks !== false], ['figures', 'Mostrar las cifras', true]],
    choices: nodes.map(n => ['node:' + n.k, refName(n.k)]),
    draw(c, s) {
      const skip = new Set([...s.off].filter(k => k.startsWith('node:')).map(k => k.slice(5))), geo = uniGeo(DB.get(id), skip);
      drawUniverse(c, s, geo, themeOf(DB.get(id)));
    }
  };
};
function drawUniverse(c, s, geo, t) {
  // Lienzo de 270 × 480: aquí se trabaja en píxeles de 1080 × 1920.
  c.save(); c.scale(.25, .25);
  const W = 1080, H = 1920, base = c.createLinearGradient(0, 0, W, H); base.addColorStop(0, t.base[0]); base.addColorStop(1, t.base[1]); c.fillStyle = base; c.fillRect(0, 0, W, H);
  const blob = (x, y, rx, ry, color, solid = 0, clear = color.startsWith('hsla') ? color.replace(/[\d.]+\)$/, '0)') : color.slice(0, 7) + '00') => {
    c.save(); c.translate(x, y); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, solid, 0, 0, 1); g.addColorStop(0, color); g.addColorStop(1, clear); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
  };
  t.blobs.slice().reverse().forEach(([x, y, a, b, color]) => blob(x * W, y * H, a * W, b * H, color));
  if (t.stars) for (const [x, y, r, o] of starsAt(190)) { c.fillStyle = `rgba(255,255,255,${o.toFixed(2)})`; c.beginPath(); c.arc(x * W, y * H, r * 1.5, 0, 7); c.fill(); }
  if (t.leaves) for (const [x, y, d] of [[0, H, BRANCHES.low], [W, 0, BRANCHES.high]]) { c.save(); c.translate(x, y); c.strokeStyle = t.leaves; c.lineWidth = 1.5; c.stroke(new Path2D(d)); c.restore(); }
  const font = size => c.font = `italic ${size}px Cormorant, Georgia, serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = t.text;
  // El título: arriba, o dentro del mapa si se ha colocado a mano.
  const h = geo.title, inMap = h.placed && geo.nodes.length; let top = inMap ? 90 : 235;
  if (!inMap) {
    font(100); const size = Math.min(128 * Math.min(1.2, h.placed ? 1 : h.asked / 96), 100 * 940 / Math.max(...h.lines.map(x => c.measureText(x).width)));
    font(size); h.lines.forEach((x, i) => c.fillText(x, W / 2, 142 + i * size * 1.02)); top += (h.lines.length - 1) * size * 1.02;
    if (s.opts.figures) { c.font = `26px ${SANS}`; c.fillStyle = t.soft; c.fillText(geo.figures, W / 2, top - 3); top += 50; }
  }
  if (!geo.nodes.length) return c.restore();
  // El mapa, encajado en lo que queda.
  const lines = uniLines(geo), o = uniEdges(geo, lines), x0 = o.x0 - 14, x1 = o.x1 + 14, y0 = o.y0 - 8, y1 = o.y1 + 8, room = 1850 - top, z = Math.min(1040 / (x1 - x0), room / (y1 - y0), 3);
  c.translate((W - (x1 - x0) * z) / 2, top + (room - (y1 - y0) * z) / 2); c.scale(z, z); c.translate(-x0, -y0);
  for (const n of geo.nodes) if (!n.loose) blob(n.x + n.w / 2, n.y + n.h / 2, n.w / 2 + 50, n.h / 2 + 40, haloOf(t, n.hue), .3);
  if (inMap) {
    c.fillStyle = t.text; font(h.size); h.lines.forEach((x, i) => c.fillText(x, h.x + h.w / 2, h.y + (i + .5) * h.size * 1.05));
    if (s.opts.figures) { c.font = `${h.small}px ${SANS}`; c.fillStyle = t.soft; c.fillText(geo.figures, h.x + h.w / 2, h.y + h.tall + h.small * .8); }
  }
  for (const n of geo.nodes) {
    const { cw, ch, z: k } = n, box = (x, y, r) => { c.beginPath(); c.roundRect(x, y, cw, ch, r); };
    c.save(); c.translate(n.x, n.y);
    if (n.loose) { c.translate(cw / 2, ch / 2); c.rotate(n.tilt * Math.PI / 180); c.translate(-cw / 2, -ch / 2); }
    else {
      const secret = hiddenValue('sagas', n.name, s.off); c.fillStyle = t.text; font(n.size); c.fillText(secret ? 'Saga secreta' : n.name, n.w / 2, 19);
      if (s.opts.figures) { c.font = `12.5px ${SANS}`; c.fillStyle = t.soft; c.fillText(n.sub, n.w / 2, 44); }
    }
    for (const x of n.cells) {
      if (x.work) {
        Art.cover(c, s.book(x.work), x.x, x.y, cw, ch, { r: 4 });
        if (s.opts.marks && !x.read) { c.save(); c.globalAlpha = .62; c.fillStyle = t.veil; box(x.x, x.y, 4); c.fill(); c.restore(); }
      } else {
        c.save(); c.globalAlpha = .6; c.fillStyle = t.veil; box(x.x, x.y, 4); c.fill(); c.globalAlpha = 1; c.setLineDash([5, 4]); c.lineWidth = 1.4; c.strokeStyle = t.line; c.stroke(); c.restore();
        c.fillStyle = t.text; font(44 * k); c.fillText('?', x.x + cw / 2, x.y + 44 * k);
        const lines = Art.wrap(c, x.gap, cw - 8, 10 * k, {}, 2); lines.forEach((l, i) => Art.write(c, l, x.x + cw / 2, x.y + (80 + i * 12) * k, 10 * k, { color: t.text }));
        c.textAlign = 'center'; c.textBaseline = 'middle';
      }
    }
    c.restore();
  }
  c.clip(new Path2D(behindNames(geo)), 'evenodd'); c.strokeStyle = c.fillStyle = t.line; c.lineCap = 'round';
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
  'uni-move': () => { uniState.move = !uniState.move; uniState.pick = ''; App.refresh(); },
  'uni-tidy': id => tidyUniverse(id),
  'uni-link': id => linkForm({ universe: id }),
  'link-new': (ref, el) => { el.closest('.back')?.close(); linkForm({ a: ref }); },
  'link-edit': (v, el) => { el.closest('.back')?.close(); linkForm({ id: v.slice(0, v.indexOf('|')), universe: $('.unimap')?.dataset.uni || '' }); }
};
