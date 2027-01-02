/* Menú «⋯» de los libros y las colaboraciones, y «Completar datos». */
'use strict';

/* ---------- menú emergente ---------- */
/* items: [{ icon, text, note, on, run }], '-' para una línea o { title }. */
function popMenu(x, y, items, from) {
  closePop();
  const p = document.createElement('div'); p.className = 'popmenu'; p.setAttribute('role', 'menu');
  p.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : it.title ? `<p>${esc(it.title)}</p>` : `<button type="button" role="menuitem" data-i="${i}" class="${it.on ? 'on' : ''}"><i aria-hidden="true">${it.icon || ''}</i><span>${esc(it.text)}</span>${it.note ? `<small>${esc(it.note)}</small>` : ''}</button>`).join('');
  document.body.append(p);
  const r = p.getBoundingClientRect(), top = y + r.height > innerHeight - 10 ? y - r.height - 42 : y;
  p.style.left = Math.max(10, Math.min(x, innerWidth - r.width - 10)) + 'px'; p.style.top = Math.max(10, Math.min(top, innerHeight - r.height - 10)) + 'px';
  p.from = from; p.since = performance.now(); from?.setAttribute('aria-expanded', 'true');
  p.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; e.stopPropagation(); closePop(); items[b.dataset.i].run(); });
  $('button', p)?.focus({ preventScroll: true });
}
function closePop(back) {
  const p = $('.popmenu'); if (!p) return false;
  p.from?.setAttribute('aria-expanded', 'false'); if (back && p.from?.isConnected) p.from.focus({ preventScroll: true });
  p.remove(); return true;
}
const popFrom = (el, items) => { const r = el.getBoundingClientRect(); popMenu(r.left, r.bottom + 6, items, el); };
document.addEventListener('pointerdown', e => { if (!e.target.closest?.('.popmenu, [aria-expanded=true]')) closePop(); }, true);
// El desplazamiento que aún dura al abrirlo no cuenta.
document.addEventListener('scroll', e => { const p = $('.popmenu'); if (p && performance.now() - p.since > 350 && !e.target.closest?.('.popmenu')) closePop(); }, true);
addEventListener('hashchange', () => closePop());
document.addEventListener('keydown', e => {
  const p = $('.popmenu'); if (!p) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closePop(true); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const l = $$('button', p), i = l.indexOf(document.activeElement); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); }
}, true);

/* Retos activos de «Libros elegidos»: tocar uno añade el libro o lo quita. */
function goalMenu(id, x, y) {
  const goals = DB.all('goal').filter(g => g.type_ === 'books' && goalRange(g)[1] >= today()).sort((a, b) => goalRange(a)[1].localeCompare(goalRange(b)[1]));
  popMenu(x, y, [
    { title: goals.length ? 'Retos activos de libros elegidos' : 'No tienes ningún reto activo de libros elegidos' },
    ...goals.map(g => {
      const has = (g.bookIds || []).includes(id), n = (g.bookIds || []).filter(b => DB.get(b)).length;
      return { icon: has ? '✓' : '＋', on: has, text: g.name, note: n + (n === 1 ? ' libro' : ' libros'), run: () => {
        const set = on => { const now = DB.get(g.id); if (now) DB.put({ ...now, bookIds: on ? uniq([...(now.bookIds || []), id]) : (now.bookIds || []).filter(b => b !== id) }); };
        set(!has); App.refresh(); undoToast(has ? `Quitado de «${g.name}».` : `Añadido a «${g.name}».`, () => set(has));
      } };
    }),
    ...(goals.length ? [] : [{ icon: '＋', text: 'Nuevo reto con este libro', run: () => editGoal(null, { type_: 'books', bookIds: [id] }) }])
  ]);
}
const goalItem = (id, x, y) => ({ icon: '⚑', text: 'Añadir a reto', note: '›', run: () => goalMenu(id, x, y) });
function bookMenu(id, x, y, from) {
  const w = DB.get(id); if (!w) return;
  const reading = readingsOf(w).some(r => inProgress(r.status)), missing = missingOf(w).length;
  popMenu(x, y, [
    reading ? { icon: '＋', text: 'Añadir sesión', run: () => addSession(w) } : { icon: '▷', text: wasRead(w) ? 'Releer' : 'Empezar a leer', run: () => editReading(w) },
    { icon: w.favorite ? '♥' : '♡', text: w.favorite ? 'Quitar de favoritos' : 'Marcar como favorito', run: () => { DB.put({ ...DB.get(id), favorite: !w.favorite }); App.refresh(); toast(w.favorite ? 'Quitado de favoritos.' : 'Añadido a favoritos.'); } },
    { icon: '☰', text: 'Añadir a una lista', run: () => ownedCopies(w).length ? addToLists(w) : toast('Para añadirlo a una lista, indica antes en su ficha si lo tienes.') },
    goalItem(id, x, y),
    ...(missing ? [{ icon: '✎', text: 'Completar datos', note: String(missing), run: () => completeData(id) }] : [])
  ], from);
}
function collabMenu(id, el) {
  const c = DB.get(id), state = collabState(c), r = el.getBoundingClientRect(), run = (act, v) => () => ACTIONS[act](id, { dataset: { v } });
  const site = (k, t) => ({ icon: c[k] ? '✓' : '＋', on: !!c[k], text: t, run: run('collab-site', k) });
  popFrom(el, [
    ...(state === 'Completada' ? [{ title: 'Publicada en' }, site('collabIg', 'Instagram'), site('collabBlog', 'Blog'), ...(c.collabDone ? [] : [{ icon: '＋', text: 'Otro sitio', run: run('collab-done') }]), '-', { icon: '↺', text: 'Volver a pendientes', run: run('collab-undo') }]
      : state === 'Cancelada' ? [] : [{ icon: '✓', text: 'Marcar como completada', run: run('collab-done') }, { icon: '✕', text: 'Cancelar colaboración', run: run('collab-cancel') }]),
    goalItem(c.workId, r.left, r.bottom + 6)
  ]);
}
/* En Biblioteca: «⋯» al pasar el cursor o clic derecho; en el móvil, dejar el dedo pulsado. */
const withDots = (w, html) => `<div class="bwrap" data-w="${w.id}">${html}<button type="button" class="bdots" data-act="book-more" data-id="${w.id}" aria-expanded="false" aria-haspopup="menu" aria-label="Opciones de ${esc(w.title)}">⋯</button></div>`;
(() => {
  let timer, opened = false, touch = 0;
  const open = (box, x, y) => { clearTimeout(timer); if (opened || !box.isConnected) return; opened = true; navigator.vibrate?.(12); bookMenu(box.dataset.w, x, y); };
  document.addEventListener('touchstart', e => {
    opened = false; clearTimeout(timer); touch = Date.now();
    const box = e.touches.length === 1 && e.target.closest?.('.bwrap'); if (!box) return;
    const { clientX: x, clientY: y } = e.touches[0]; timer = setTimeout(() => open(box, x, y), 480);
  }, { passive: true });
  for (const t of ['touchmove', 'touchcancel']) document.addEventListener(t, () => clearTimeout(timer), { passive: true });
  document.addEventListener('touchend', () => { clearTimeout(timer); if (opened) setTimeout(() => opened = false, 350); }, { passive: true });
  document.addEventListener('contextmenu', e => { const box = e.target.closest?.('.bwrap'); if (!box) return;
    if (Date.now() - touch > 2500) { if (e.button === 2) { e.preventDefault(); bookMenu(box.dataset.w, e.clientX, e.clientY); } return; }
    e.preventDefault(); open(box, e.clientX, e.clientY); });
  // Al levantar el dedo no se abre la ficha.
  document.addEventListener('click', e => { if (opened && e.target.closest?.('.bwrap')) { e.preventDefault(); e.stopPropagation(); } }, true);
})();

/* ---------- Completar datos ---------- */
const isOwn = c => c.state === 'En propiedad';
const ownsEdition = e => copiesOf(e).some(isOwn);
const blank = v => String(v ?? '').trim() === '';
const cic = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
/* Ancho de una imagen guardada, leído de su cabecera (WebP, PNG o JPEG) sin tener que abrirla. 0 si no se sabe. */
const widths = new WeakMap();
function savedWidth(e) {
  if (!/^data:image\//.test(e.cover || '')) return 0;
  if (widths.has(e)) return widths.get(e);
  let w = 0;
  try {
    const at = e.cover.indexOf(',') + 1, read = n => atob(e.cover.substr(at, n)), s = read(64), c = (i, x = s) => x.charCodeAt(i);
    if (s.startsWith('RIFF')) { const k = s.slice(12, 16); w = k === 'VP8 ' ? (c(26) | c(27) << 8) & 0x3fff : k === 'VP8L' ? 1 + ((c(21) | c(22) << 8) & 0x3fff) : 1 + (c(24) | c(25) << 8 | c(26) << 16); }
    else if (s.startsWith('\x89PNG')) w = c(18) << 8 | c(19);
    else if (c(0) === 0xff && c(1) === 0xd8) {
      const x = read(Math.min(262144, (e.cover.length - at) >> 2 << 2));
      for (let i = 2; i + 9 < x.length;) { const m = c(i + 1, x); if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { w = c(i + 7, x) << 8 | c(i + 8, x); break; } i += 2 + (c(i + 2, x) << 8 | c(i + 3, x)); }
    }
  } catch { /* imagen rara: no se avisa */ }
  widths.set(e, w); return w;
}
const SMALL = 300, isSmall = e => { const w = savedWidth(e); return w > 0 && w <= SMALL; };
/* Google amplía algunas miniaturas hasta 300 px de ancho y salen borrosas: a las suyas se les pide más. */
const goodCover = (url, size) => !!size && size.h >= 480 && size.w >= (isGoogleCover(url) ? 400 : SMALL);
/* on: registro donde va el dato (edición, ejemplar u obra). how: cómo se rellena. */
const GAPS = {
  cover: { name: 'Sin portada', on: 'edition', how: 'cover', icon: 'M5 4h14v16H5zM5 16l5-5 4 4 2-2 3 3M14.5 8.5h.1', test: e => !coverOf(e) },
  link: { name: 'Solo enlace', sub: 'Hay portada, pero la imagen no está guardada', on: 'edition', how: 'link', icon: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', test: e => /^https?:/i.test(e.cover || '') },
  low: { name: 'Baja calidad', sub: 'La imagen guardada es muy pequeña', on: 'edition', how: 'low', icon: 'M5 4h14v16H5zM12 8v6M9 11.5l3 3 3-3M9 17.5h6', test: isSmall },
  pages: { name: 'Páginas', on: 'edition', how: 'one', type: 'number', field: 'pages', hint: 'Ej.: 384', icon: 'M6 4h9l4 4v12H6zM9 11h7M9 15h7', test: e => e.format !== FORMATS[2] && !num(e.pages) },
  time: { name: 'Duración', sub: 'Audiolibros', on: 'edition', how: 'one', type: 'text', field: 'minutes', hint: 'Horas y minutos: 10:25', icon: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2', test: e => e.format === FORMATS[2] && !num(e.minutes) },
  date: { name: 'Fecha de publicación', on: 'edition', how: 'one', type: 'date', field: 'published', icon: 'M5 6h14v14H5zM5 10h14M9 4v4M15 4v4', test: e => blank(e.published) },
  pub: { name: 'Editorial', on: 'edition', how: 'many', field: 'publisher', icon: 'M5 20V9l7-5 7 5v11zM10 20v-6h4v6', test: e => blank(e.publisher) },
  lang: { name: 'Idioma', on: 'edition', how: 'many', field: 'language', icon: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16', test: e => blank(e.language) },
  isbn: { name: 'ISBN', on: 'edition', how: 'one', type: 'text', mode: 'text', field: 'isbn', hint: 'Con o sin guiones', icon: 'M4 6v12M7 6v12M10 6v12M14 6v12M17 6v12M20 6v12', test: e => blank(e.isbn) },
  genre: { name: 'Géneros', on: 'work', how: 'many', field: 'genres', multi: true, icon: 'M5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5zM13 13h6v6h-6z', test: w => !(w.genres || []).length },
  bind: { name: 'Encuadernación', sub: 'Físicos en propiedad', on: 'edition', how: 'many', field: 'binding', base: ['Tapa blanda', 'Tapa dura', 'Bolsillo'], icon: 'M6 4h12v16H6zM9 4v16', test: e => !isDigital(e) && blank(e.binding) && ownsEdition(e) },
  plat: { name: 'Plataforma', sub: 'Ebooks y audiolibros en propiedad', on: 'copy', how: 'many', field: 'platform', base: ['Kindle', 'Kobo', 'Google Play Libros', 'Apple Books', 'Audible', 'Storytel'], icon: 'M7 3h10v18H7zM11 18h2', test: (c, e) => isOwn(c) && isDigital(e) && blank(c.platform) && !c.collab },
  price: { name: 'Precio', sub: 'En propiedad', on: 'copy', how: 'one', type: 'text', field: 'price', hint: 'En euros: 18,90', icon: 'M17 7a6 6 0 1 0 0 10M5 10.5h8M5 13.5h8', test: c => isOwn(c) && blank(c.price) && !c.collab },
  shop: { name: 'Lugar de compra', sub: 'En propiedad', on: 'copy', how: 'many', field: 'shop', icon: 'M4 9l2-5h12l2 5M5 9v11h14V9M4 9h16M10 20v-6h4v6', test: c => isOwn(c) && blank(c.shop) && !c.collab },
  buy: { name: 'Fecha de compra', sub: 'En propiedad', on: 'copy', how: 'one', type: 'date', field: 'bought', icon: 'M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0', test: c => isOwn(c) && blank(c.bought) },
  trope: { name: 'Tropes', sub: 'Solo libros leídos', on: 'work', how: 'many', field: 'tags', multi: true, icon: 'M4 12V5h7l9 9-7 7zM8 9h.1', test: w => !(w.tags || []).length && wasRead(w) },
  set: { name: 'Ambientación', sub: 'Solo libros leídos', on: 'work', how: 'many', field: 'settings', icon: 'M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.500-6 10-6 10zM12 11h.1', test: w => !(w.settings || []).length && wasRead(w) }
};
const GAP_GROUPS = [['Portadas', ['cover', 'link', 'low']], ['Del libro', ['pages', 'time', 'date', 'pub', 'lang', 'isbn', 'genre']], ['De tus ejemplares', ['bind', 'plat', 'price', 'shop', 'buy']], ['De tus leídos', ['trope', 'set']]];
const GAP_KEYS = GAP_GROUPS.flatMap(g => g[1]);
/* Pospuesto hasta una fecha o «nunca»; se guarda en el propio registro, por dato. */
const putOff = (r, k) => { const v = r.skip?.[k]; return v && (v === 'nunca' || v > today()) ? v : ''; };
/* Huecos de un libro: [{ k, id, w, e }]. */
function gapsOf(w, off = false) {
  const out = [], look = (on, r, e) => { for (const k of GAP_KEYS) { const g = GAPS[k]; if (g.on === on && !!putOff(r, k) === off && g.test(r, e)) out.push({ k, id: r.id, w, e }); } };
  for (const e of editionsOf(w)) { look('edition', e, e); for (const c of copiesOf(e)) look('copy', c, e); }
  look('work', w, mainEdition(w));
  return out.sort((a, b) => GAP_KEYS.indexOf(a.k) - GAP_KEYS.indexOf(b.k));
}
const missingOf = w => gapsOf(w);
const anyMissing = () => DB.all('work').some(w => gapsOf(w).length);
const gapEdition = x => x.e ? [x.e.language, x.e.format === FORMATS[1] ? 'Ebook' : x.e.format === FORMATS[2] ? 'Audiolibro' : 'Físico'].filter(Boolean).join(' · ') : '';
/* Sagas del libro con su número (o los tomos, si es un recopilatorio). */
const sagaWords = w => esc(sagasOf(w).map((s, i) => [s.name, i || !w.saga ? blank(s.number) ? '' : '#' + showNumber(s.number) : numberLabel(w)].filter(Boolean).join(' · ')).join(' / '));
const sagaLine = w => sagaWords(w) && `<div class="small muted">${sagaWords(w)}</div>`;
/* En una colaboración no hay compra: la fecha es la de recepción. */
const gapName = x => x.k === 'buy' && DB.get(x.id)?.collab ? 'Fecha en que lo recibiste' : GAPS[x.k].name;
/* Cambios para que una edición use la portada de otra. Las que usaban la suya pasan también a la nueva. */
const borrowCover = (id, from) => [[id, { cover: '', coverFrom: from }], ...DB.where('edition', 'coverFrom', id).filter(x => !x.cover).map(x => [x.id, { coverFrom: from }])];
/* Guarda varios cambios [[id, cambios]] de una vez y devuelve cómo deshacerlos. */
function saveGaps(changes) {
  const merged = new Map(); for (const [id, c] of changes) merged.set(id, { ...merged.get(id), ...c });
  const before = [...merged].map(([id, c]) => { const r = DB.get(id); return [id, Object.fromEntries(Object.keys(c).map(k => [k, r[k] ?? (k === 'skip' ? {} : Array.isArray(c[k]) ? [] : '')]))]; });
  const write = l => { DB.write(l.filter(([id]) => DB.get(id)).map(([id, c]) => DB.stamp({ ...DB.get(id), ...c }))); DB.onChange(); };
  write([...merged]); return () => write(before);
}
/* Los valores más usados, para elegirlos con un toque. */
function gapValues(k, max = 10) {
  const g = GAPS[k], n = {}, name = {};
  for (const r of DB.all(g.on)) for (const v of [].concat(r[g.field] || [])) if (v && !/^[\d.,\s]+$/.test(v)) { const x = norm(v); n[x] = (n[x] || 0) + 1; name[x] ||= v; }
  const all = Object.keys(n).sort((a, b) => n[b] - n[a]).map(x => name[x]), base = (g.base || []).filter(b => !n[norm(b)]);
  return { all: [...all, ...base], top: [...all, ...base].slice(0, max) };
}
const sameName = (v, all) => all.find(x => norm(x) === norm(v)) || v;
/* Lo que se guarda según el dato, o null si no es válido (y avisa). */
function gapPatch(k, value) {
  const g = GAPS[k];
  if (k === 'pages') { const n = Math.round(num(value)); return n > 0 ? { pages: String(n) } : (toast('Escribe el número de páginas.'), null); }
  if (k === 'price') { const t = String(value).replace('€', '').trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? { price: t } : (toast('Escribe el precio, por ejemplo 18,90.'), null); }
  if (k === 'time') { const x = String(value).trim().match(/^(\d{1,3})(?:\s*[:h]\s*(\d{1,2}))?/), m = x ? +x[1] * 60 + +(x[2] || 0) : 0; return m ? { minutes: String(m) } : (toast('Escribe la duración en horas y minutos, por ejemplo 10:25.'), null); }
  if (k === 'isbn') { const t = String(value).replace(/[\s-]/g, '').toUpperCase(), ok = isbnOf(t) || (/^B[0-9A-Z]{9}$/.test(t) ? t : ''); return ok ? { isbn: ok } : (toast('Revisa el ISBN: tiene que tener 10 o 13 cifras (o ser un código de Amazon, B0…).'), null); }
  if (k === 'date') return { published: value, year: value.slice(0, 4) };
  if (g.multi) return { [g.field]: value };
  return { [g.field]: k === 'set' ? [value] : value };
}
/* Portadas de los catálogos para una edición, sin repetir. */
const coverCache = new Map();
async function findCovers(e, w) {
  const key = e.id + w.title + (e.isbn || ''); if (coverCache.has(key)) return coverCache.get(key);
  const isbn = isbnOf(e.isbn || ''), title = e.title || w.title, pick = l => { const seen = new Set(); return l.filter(r => r.cover && !seen.has(r.cover) && seen.add(r.cover)); };
  let found = isbn ? pick((await searchCatalog(isbn)).results).map(r => ({ ...r, exact: true })) : [];
  if (found.length < 3) { const q = `${title} ${w.authors?.[0] || ''}`.trim(); found = [...found, ...pick(rankResults(q, (await searchCatalog(q)).results).best).filter(r => !found.some(f => f.cover === r.cover))]; }
  // Se mide cada una y solo se ofrecen las buenas. Apple, primero: es la que mejor se ve.
  const all = (await Promise.all(found.slice(0, 24).map(async r => ({ ...r, size: await imageSize(r.cover) })))).filter(r => r.size);
  const rank = r => ['Apple Books', 'Google Books'].indexOf(r.source) + 1 || 3, good = all.filter(r => goodCover(r.cover, r.size)).sort((x, y) => rank(x) - rank(y)).slice(0, 8);
  const out = { found: good, poor: all.length - good.length }; coverCache.set(key, out); return out;
}
/* Si la web lo permite, guarda la imagen; si no, se queda el enlace. */
async function keepCover(url) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 6000);
  try { const r = await fetch(url, { signal: stop.signal, cache: 'reload' }), b = await r.blob(); return r.ok && b.type.startsWith('image/') ? await shrinkImage(b) : url; } catch { return url; } finally { clearTimeout(t); }
}
async function clipImage() {
  try { for (const it of await navigator.clipboard.read()) { const t = it.types.find(x => x.startsWith('image/')); if (t) return shrinkImage(await it.getType(t)); } toast('No hay ninguna imagen copiada.'); }
  catch { toast('El navegador no deja leer lo copiado. Prueba con Ctrl+V o sube la imagen.'); }
  return '';
}

function completeData(workId) {
  let mode = workId ? 'book' : 'data', key = '', at = workId || '', pos = 0, find = '', shown = 60, turn = 0, onImage = null;
  let sel = new Set(), vals = new Set(), draft = {};
  const m = modal('Completar datos', '', { onClose: () => { document.removeEventListener('paste', paste, true); closePop(); App.refresh(); } });
  const box = $('.modal', m); box.classList.add('fill');
  const paste = e => {
    // Con el cursor en una casilla, o si lo copiado lleva texto, se pega como siempre.
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')), q = e.target.closest?.('input, textarea') || document.activeElement?.closest('input, textarea');
    if (!f || !onImage || !m.isConnected || (q && q.type !== 'file') || e.clipboardData.getData('text/plain').trim()) return;
    e.preventDefault(); e.stopImmediatePropagation(); shrinkImage(f).then(onImage, err => toast(err.message));
  };
  document.addEventListener('paste', paste, true);

  const order = (a, b) => authorsText(a.w).localeCompare(authorsText(b.w), 'es') || norm(a.w.saga).localeCompare(norm(b.w.saga)) || sagaOrder(a.w) - sagaOrder(b.w) || a.w.title.localeCompare(b.w.title, 'es');
  const gaps = () => DB.all('work').flatMap(w => gapsOf(w));
  const byKey = k => gaps().filter(x => x.k === k).sort(order);
  const books = () => DB.all('work').map(w => ({ w, n: gapsOf(w) })).filter(x => x.n.length).sort((a, b) => b.n.length - a.n.length || a.w.title.localeCompare(b.w.title, 'es'));
  const coverFor = x => editionCover(x.w, x.e);
  const frame = (title, sub, html, back) => {
    turn++; onImage = null; m.dirty = false;
    box.innerHTML = `<div class="fhead2">${back ? `<button type="button" class="btn small round" data-back aria-label="Volver">${ICONS['‹'][0]}</button>` : ''}<h3>${esc(title)}</h3><button type="button" class="btn small round" data-close aria-label="Cerrar">${ICONS['✕'][0]}</button></div>${sub ? `<p class="fsub">${esc(sub)}</p>` : ''}${html}`;
    if (back) $('[data-back]', box).onclick = back;
  };
  const said = (text, undo, redraw) => undoToast(text, () => { undo(); if (m.isConnected) redraw(); });
  const hiddenList = () => DB.all('work').flatMap(w => gapsOf(w, true));

  /* ---- portada de la ventana ---- */
  const tabs = () => `<div class="fswitch" role="group" aria-label="Cómo completar">${[['data', 'Por dato'], ['book', 'Por libro']].map(([v, t]) => `<button type="button" data-mode="${v}" aria-pressed="${mode === v}">${t}</button>`).join('')}</div>`;
  const foot = () => { const n = hiddenList().length; return n ? `<div class="ffoot"><button type="button" class="linkbtn" data-hidden>Ocultos · ${n}</button></div>` : ''; };
  const wire = () => { $$('[data-mode]', box).forEach(b => b.onclick = () => { mode = b.dataset.mode; home(); }); const h = $('[data-hidden]', box); if (h) h.onclick = showHidden; };
  const fine = text => `<div class="fend">🎉<b>${text}</b></div>`;
  function home() { key = at = ''; sel.clear(); vals.clear(); pos = 0; mode === 'book' ? bookList() : dataList(); }
  function dataList() {
    const n = {}; for (const x of gaps()) n[x.k] = (n[x.k] || 0) + 1;
    frame('Completar datos', '', `${tabs()}<div class="fscroll">${Object.keys(n).length ? '' : fine('¡Todo completo!')}${GAP_GROUPS.map(([t, l]) => `<div class="fgroup">${t}</div><div class="fbox">${l.filter(k => k !== 'time' || n[k]).map(k => `<button type="button" class="frow" data-k="${k}"${n[k] ? '' : ' disabled'}><i>${cic(GAPS[k].icon)}</i><span>${GAPS[k].name}${GAPS[k].sub ? `<small>${GAPS[k].sub}</small>` : ''}</span>${n[k] ? `<b>${n[k]}</b><em>›</em>` : '<em>✓</em>'}</button>`).join('')}</div>`).join('')}${foot()}</div>`);
    wire(); $$('[data-k]', box).forEach(b => b.onclick = () => { key = b.dataset.k; pos = 0; sel.clear(); vals.clear(); open(); });
  }
  function bookList() {
    const all = books();
    frame('Completar datos', '', `${tabs()}<input type="search" class="ffind" placeholder="Buscar libro…" aria-label="Buscar libro" value="${esc(find)}"><div class="fscroll"><div class="fbox flist"></div>${foot()}</div>`);
    wire();
    const draw = () => {
      const l = all.filter(x => norm(titlesOf(x.w) + ' ' + authorFind(x.w) + ' ' + sagaText(x.w)).includes(norm(find)));
      $('.flist', box).innerHTML = l.slice(0, shown).map(x => `<button type="button" class="fbook" data-w="${x.w.id}">${workCover(x.w)}<span><b>${esc(x.w.title)}</b><small>${esc(authorsText(x.w))}</small>${sagaWords(x.w) && `<small>${sagaWords(x.w)}</small>`}<em>${uniq(x.n.map(gapName)).join(' · ')}</em></span><u>${x.n.length}</u></button>`).join('') + (l.length > shown ? `<button type="button" class="btn small more" data-more>Ver más (${l.length - shown})</button>` : '') || (all.length ? '<p class="small muted">Ningún libro con ese nombre.</p>' : fine('¡Todo completo!'));
    };
    draw();
    $('.ffind', box).oninput = e => { find = e.target.value; shown = 60; draw(); };
    $('.flist', box).onclick = e => { if (e.target.closest('[data-more]')) { shown += 120; return draw(); } const b = e.target.closest('[data-w]'); if (b) { draft = {}; book(b.dataset.w); } };
  }
  function showHidden() {
    const l = hiddenList().sort(order);
    frame('Ocultos', 'Lo que has dejado para más adelante o no quieres que te pregunte.', `<div class="fscroll"><div class="fbox">${l.map((x, i) => { const v = putOff(DB.get(x.id), x.k); return `<div class="fhid">${coverFor(x)}<span>${esc(x.w.title)}<small>${gapName(x)} · ${v === 'nunca' ? 'No preguntar más' : 'Vuelve el ' + fdate(v)}</small></span><button type="button" class="btn small" data-i="${i}">Recuperar</button></div>`; }).join('') || '<p class="small muted">No hay nada oculto.</p>'}</div></div>`, home);
    $$('[data-i]', box).forEach(b => b.onclick = () => { const x = l[b.dataset.i]; saveGaps([[x.id, { skip: { ...DB.get(x.id).skip, [x.k]: '' } }]]); showHidden(); toast(`Vuelve a salir en «${GAPS[x.k].name}».`); });
  }
  function later(el, list, then) {
    const plus = n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(new Date().getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return today(d); };
    const go = v => () => {
      const back = then, undo = saveGaps(list.map(x => [x.id, { skip: { ...DB.get(x.id).skip, [x.k]: v } }]));
      back(); said(v === 'nunca' ? 'No te lo volveré a preguntar.' : `Vuelve el ${fdate(v)}.`, undo, back);
    };
    popFrom(el, [{ title: 'Volver a preguntarme…' }, ...[1, 3, 6].map(n => ({ icon: '◷', text: n === 1 ? 'Dentro de 1 mes' : `Dentro de ${n} meses`, run: go(plus(n)) })), '-', { icon: '⊘', text: 'No preguntar más', run: go('nunca') }]);
  }

  /* ---- por dato ---- */
  function open() {
    const l = byKey(key), g = GAPS[key];
    if (!l.length) { frame(g.name, '', `${fine('¡No queda ninguno!')}<div class="fbtns"><button type="button" class="btn primary" data-home>Seguir con otro dato</button></div>`, home); $('[data-home]', box).onclick = home; return; }
    if (pos >= l.length) pos = 0;
    if (g.how === 'many') many(l, g); else single(l, g);
  }
  /* Etiquetas con los valores más usados y, debajo, una casilla para buscar otro o crearlo. Lo elegido sale siempre como etiqueta marcada. */
  const valuesHTML = (k, on, text = '') => `<div class="fvals"></div><div class="field fadd"${GAPS[k].multi ? '' : ' data-single'} data-hint="Buscar o añadir…"><input type="hidden" value="${esc(on.join(', '))}"><div class="pickbox"><span class="picked" hidden></span><input type="text" class="pick-q" aria-label="Buscar o añadir: ${GAPS[k].name}" autocomplete="off" value="${esc(text)}"><span class="caret" aria-hidden="true">▾</span></div><div class="droplist" hidden><div class="options"></div><button type="button" class="pick-new" hidden></button></div></div>`;
  function wireValues(root, k, change) {
    const multi = GAPS[k].multi, known = gapValues(k), pick = $('.fadd', root), q = $('.pick-q', root), row = $('.fvals', root);
    initPicker(pick, known.all);
    const paint = () => {
      const on = pick.values(), has = new Set(on.map(norm)), top = new Set(known.top.map(norm));
      row.innerHTML = [...known.top, ...on.filter(v => !top.has(norm(v)))].map(v => `<button type="button" class="chip${has.has(norm(v)) ? ' on' : ''}" data-v="${esc(v)}" aria-pressed="${has.has(norm(v))}">${esc(v)}</button>`).join('');
    };
    row.onclick = e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      const v = b.dataset.v, had = pick.values(), on = had.some(x => norm(x) === norm(v));
      if (!multi) q.value = '';
      pick.set(on ? had.filter(x => norm(x) !== norm(v)).join(', ') : multi ? [...had, v].join(', ') : v);
    };
    $('input[type=hidden]', pick).addEventListener('change', () => { paint(); change(pick.values(), q.value); });
    q.addEventListener('input', () => change(pick.values(), q.value));
    for (const t of ['focus', 'input']) q.addEventListener(t, () => requestAnimationFrame(() => { if (!$('.droplist', pick).hidden) pick.scrollIntoView({ block: 'nearest' }); }));
    paint(); return pick;
  }
  function many(l, g) {
    let text = '';
    const k = key, id = x => x.id, seen = {}; l.forEach(x => seen[x.w.id] = (seen[x.w.id] || 0) + 1);
    frame(g.name, 'Marca los libros y elige el valor: se aplica a todos a la vez.', `${l.length > 15 ? `<input type="search" class="ffind" placeholder="Buscar por título, autor o saga…" aria-label="Buscar libro" value="${esc(find)}">` : ''}<div class="fscroll"><div class="fgrid">${l.map(x => `<button type="button" class="fpick" data-id="${x.id}" aria-pressed="false" title="${esc(x.w.title)}">${coverFor(x)}<small>${esc(x.w.title)}${seen[x.w.id] > 1 ? ` · ${esc(gapEdition(x))}` : ''}</small></button>`).join('')}</div></div>
      <div class="ftray"><div class="ftop"><span data-n></span><button type="button" class="linkbtn" data-all></button></div><div data-values>${valuesHTML(k, [...vals])}</div><div class="fend2"><button type="button" class="linkbtn" data-later>Más adelante…</button><button type="button" class="btn primary" data-apply>Aplicar</button></div></div>`, home);
    const cells = $$('.fpick', box), q = $('.ffind', box), seenCells = () => cells.filter(c => !c.hidden);
    const paint = () => {
      const n = sel.size, all = seenCells().length && seenCells().every(c => sel.has(c.dataset.id));
      cells.forEach(c => c.setAttribute('aria-pressed', sel.has(c.dataset.id)));
      $('[data-n]', box).innerHTML = n ? `<b>${n}</b> ${n === 1 ? 'elegido' : 'elegidos'}` : 'Ninguno elegido';
      $('[data-all]', box).textContent = all ? 'Quitar todos' : `Marcar todos (${seenCells().length})`;
      $('.ftray', box).classList.toggle('off', !n);
      $('[data-apply]', box).textContent = n ? 'Aplicar a ' + n : 'Aplicar'; $('[data-apply]', box).disabled = !n || !(vals.size || text.trim()); $('[data-later]', box).disabled = !n;
    };
    const filter = () => { cells.forEach((c, i) => c.hidden = !norm(titlesOf(l[i].w) + ' ' + authorFind(l[i].w) + ' ' + sagaText(l[i].w)).includes(norm(find))); paint(); };
    sel = new Set([...sel].filter(i => l.some(x => id(x) === i)));
    $('.fgrid', box).onclick = e => { const c = e.target.closest('.fpick'); if (!c) return; sel.has(c.dataset.id) ? sel.delete(c.dataset.id) : sel.add(c.dataset.id); paint(); };
    $('[data-all]', box).onclick = () => { const l = seenCells(), all = l.every(c => sel.has(c.dataset.id)); l.forEach(c => all ? sel.delete(c.dataset.id) : sel.add(c.dataset.id)); paint(); };
    const pick = wireValues($('[data-values]', box), k, (v, t) => { vals = new Set(v); text = t; paint(); });
    if (q) q.oninput = () => { find = q.value; filter(); }; else find = '';
    const chosen = () => l.filter(x => sel.has(x.id));
    $('[data-later]', box).onclick = e => later(e.target, chosen(), () => { sel.clear(); open(); });
    $('[data-apply]', box).onclick = () => {
      pick.commit(); const v = [...vals]; if (!v.length) return;
      const got = chosen(), undo = saveGaps(got.map(x => [x.id, gapPatch(k, g.multi ? v : v[0])]));
      const redo = () => { sel.clear(); vals.clear(); open(); }; redo(); said(`${v.join(', ')}: ${got.length} ${got.length === 1 ? 'libro' : 'libros'}.`, undo, redo);
    };
    filter();
  }
  const uploads = (text, search) => `<div class="fups"><label class="btn small">${text}<input type="file" accept="image/*" hidden data-file></label>${search ? '<button type="button" class="btn small" data-search>Buscar portada</button>' : ''}<button type="button" class="btn small" data-paste>Pegar imagen</button></div>`;
  const wireUploads = (root, done) => {
    onImage = done;
    $('[data-file]', root).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const v = await shrinkImage(f); e.target.value = ''; done(v); } catch (err) { toast(err.message); } };
    $('[data-paste]', root).onclick = async () => { const v = await clipImage(); if (v) done(v); };
  };
  /* Portadas de otras ediciones del libro. Para sustituir un enlace solo valen las imágenes guardadas. */
  const reusable = x => otherCovers(x.w, x.e).filter(o => x.k === 'cover' || (o.src.startsWith('data:') && !(x.k === 'low' && isSmall(DB.get(o.id))))).map(o => ({ cover: o.src, from: o.id, source: o.text }));
  function drawCovers(root, l, choose, on, x) {
    const row = $('.fcands', root);
    row.innerHTML = l.map((c, i) => `<button type="button" data-c="${i}" aria-pressed="${c.cover === on}">${coverHTML('', c.cover, '', isAudio(x.e))}<small>${esc(c.source || '')}</small></button>`).join(''); row.hidden = !l.length;
    $$('[data-c]', row).forEach(b => b.onclick = () => { $$('[data-c]', row).forEach(o => o.setAttribute('aria-pressed', o === b)); choose(l[b.dataset.c]); });
  }
  /* Medidas de la portada que ya tiene. */
  const nowLine = async (x, el) => {
    const s = await imageSize(x.e.cover); if (!el.isConnected) return;
    el.textContent = (x.k === 'link' ? 'Es un enlace a otra web. ' : '') + (s === null ? 'La imagen ya no existe.' : s.w ? `Ahora: ${s.w} × ${s.h}, ${goodCover(x.e.cover, s) ? 'buena' : 'mala'} calidad.` : ''); el.hidden = !el.textContent;
  };
  /* Las de otras ediciones y las de los catálogos. */
  async function candidates(x, root, choose, on = () => '') {
    const mine = turn, own = reusable(x), note = $('[data-note]', root);
    drawCovers(root, own, choose, on(), x); note.hidden = false; note.textContent = 'Buscando portadas…';
    let found = [], poor = 0, failed = false; try { ({ found, poor } = await findCovers(x.e, x.w)); } catch { failed = true; }
    // Si ya hay portada, solo se ofrecen las que la mejoran.
    const now0 = x.k === 'cover' ? null : await imageSize(x.e.cover); if (now0) { const n = found.length; found = found.filter(f => f.cover !== x.e.cover && f.size.w > now0.w * 1.1); poor += n - found.length; }
    if (turn !== mine || !m.isConnected) return;
    const l = [...own, ...found], now = on() || $('.fcands [aria-pressed=true] img', root)?.getAttribute('src') || ''; drawCovers(root, l, choose, now, x);
    note.textContent = found.length ? 'He encontrado estas. Toca la buena:' : failed ? 'No he podido buscar: comprueba la conexión.' : x.k !== 'cover' && poor ? (goodCover(x.e.cover, now0) ? 'No hay ninguna mejor que la que tienes.' : 'No hay ninguna mejor. Lo suyo es que subas la tuya.') : poor ? 'Solo hay portadas de mala calidad. Mejor sube la tuya.' : own.length ? 'No he encontrado más. Puedes usar la de otra edición:' : 'No he encontrado ninguna portada para este libro.';
  }
  /* Lo que el catálogo sabe y a esta edición le falta. Solo si coincide el ISBN: otra edición tendría otros datos. */
  const extrasOf = (c, e) => !c?.exact ? {} : { ...(c.pages && !num(e.pages) && e.format !== FORMATS[2] ? { pages: String(c.pages) } : {}), ...(c.published && blank(e.published) ? { published: c.published, year: c.published.slice(0, 4) } : {}), ...(c.publisher && blank(e.publisher) ? { publisher: sameName(c.publisher, gapValues('pub').all) } : {}) };
  const extrasText = p => [p.pages && p.pages + ' páginas', p.published && 'publicado el ' + fdate(p.published), p.publisher].filter(Boolean).join(', ');
  const coverPatch = async c => c.from ? { cover: '', coverFrom: c.from } : { cover: await keepCover(c.cover), coverFrom: '' };
  function single(l, g) {
    const x = l[pos], k = key, r = DB.get(x.id), side = (o, cls) => `<div class="fside ${cls}">${o ? coverFor(o) : ''}</div>`;
    const body = ['cover', 'link', 'low'].includes(k) ? `<p class="fnote" data-now hidden></p><p class="fnote" data-note></p><div class="fcands" hidden></div><label class="falso" hidden><input type="checkbox" checked><span></span></label>${uploads('Subir la mía')}`
      : `<label class="ffield">${gapName(x)}<input name="${g.field}" type="${g.type}" placeholder="${g.hint || ''}"${g.type !== 'date' ? ` inputmode="${g.mode || 'decimal'}" autocomplete="off"` : ''}></label>${k === 'date' ? '<label class="ffield">o solo el año, si no sabes el día<input name="year" type="number" inputmode="numeric" placeholder="' + esc(r.year || 'Ej.: 2023') + '"></label>' : ''}`;
    frame(g.name, `${pos + 1} de ${l.length}`, `<form class="fscroll fone"><div class="fstage">${side(l[pos - 1], 'prev')}<div class="fnow">${coverFor(x)}</div>${side(l[pos + 1], 'next')}<button type="button" class="rqarrow prev" aria-label="Libro anterior"${pos ? '' : ' hidden'}>${ICONS['‹'][0]}</button><button type="button" class="rqarrow next" aria-label="Libro siguiente"${pos < l.length - 1 ? '' : ' hidden'}>${ICONS['›'][0]}</button></div>
      <h4>${esc(x.w.title)}</h4><div class="small muted">${esc(authorsText(x.w))} · ${esc(gapEdition(x))}</div>${sagaLine(x.w)}${body}<div class="fbtns"><button type="button" class="btn" data-later>Más adelante…</button><button class="btn primary" data-ok${g.how !== 'one' ? ' disabled' : ''}>Guardar y seguir</button></div></form>`, home);
    const go = n => { pos += n; open(); }, save = (patch, text = 'Guardado.') => { if (k === 'link' && patch.cover?.startsWith('http')) { pos++; text = 'Portada cambiada. Sigue siendo un enlace: esa web no deja guardarla.'; } const undo = saveGaps([...(patch.coverFrom ? borrowCover(x.id, patch.coverFrom) : []), [x.id, patch]]); open(); said(text, undo, open); };
    $('.rqarrow.prev', box).onclick = () => go(-1); $('.rqarrow.next', box).onclick = () => go(1);
    $('[data-later]', box).onclick = e => later(e.target, [x], open);
    const form = $('form', box);
    if (['cover', 'link', 'low'].includes(g.how)) {
      let pick = null; form.onsubmit = async e => {
        e.preventDefault(); if (!pick) return; const ok = $('[data-ok]', box), now = turn; ok.disabled = true; ok.textContent = 'Guardando…';
        const more = $('.falso input', box)?.checked ? extrasOf(pick, r) : {}, patch = { ...await coverPatch(pick), ...more };
        if (turn === now) save(patch, Object.keys(more).length ? 'Portada y datos guardados.' : 'Portada guardada.');
      };
      wireUploads(box, v => save({ cover: v, coverFrom: '' }, 'Portada guardada.'));
      if (k !== 'cover') nowLine(x, $('[data-now]', box));
      candidates(x, box, c => {
        pick = c; $('.fnow', box).innerHTML = coverHTML(x.w.title, c.cover, '', isAudio(x.e)); $('[data-ok]', box).disabled = false;
        const p = extrasOf(c, r), also = $('.falso', box); also.hidden = !Object.keys(p).length; $('span', also).textContent = `Rellenar también lo que le falta: ${extrasText(p)}.`;
      });
      return;
    }
    const q = $('.ffield input', box), year = $('[name=year]', box);
    if (matchMedia('(hover:hover)').matches) q.focus();
    form.onsubmit = e => {
      e.preventDefault();
      // Con solo el año, no se vuelve a pedir el día.
      if (k === 'date' && !q.value && year.value) return save({ year: year.value, skip: { ...r.skip, date: 'nunca' } });
      if (!q.value.trim()) return q.focus();
      const patch = gapPatch(k, q.value); if (patch) save(patch);
    };
  }

  /* ---- por libro ---- */
  function book(id) {
    at = id; const w = DB.get(id), l = books(), i = l.findIndex(x => x.w.id === id), back = workId ? () => { workId = ''; mode = 'book'; home(); } : home;
    if (!w) return home();
    const mine = gapsOf(w), near = n => l[i + n]?.w.id, goTo = to => { draft = {}; to ? book(to) : home(); };
    if (!mine.length) { frame(w.title, '', `${fine(gapsOf(w, true).length ? 'Nada pendiente en este libro' : '¡Ficha completa!')}<div class="fbtns"><button type="button" class="btn primary" data-home>${l.length ? 'Ver más libros' : 'Volver'}</button></div>`, back); $('[data-home]', box).onclick = back; return; }
    const several = editionsOf(w).length > 1, did = x => x.k + '|' + x.id, isCover = x => ['cover', 'link', 'low'].includes(GAPS[x.k].how), covers = mine.filter(isCover);
    /* Dos ediciones con el mismo idioma y formato se distinguen por la editorial o el año. */
    const edName = x => { const t = gapEdition(x), twins = editionsOf(w).filter(e => gapEdition({ e }) === t); return twins.length < 2 ? t : `${t} · ${[x.e.publisher, x.e.year].filter(Boolean).join(', ') || 'n.º ' + (twins.findIndex(e => e.id === x.e.id) + 1)}`; };
    // Si se pospone la edición de la que se tomaba la portada, las demás se quedan con ella.
    for (const x of covers) { const from = draft[did(x)]?.src?.same; if (from && !covers.some(y => did(y) === from)) draft[did(x)] = { src: draft[from]?.src }; }
    const field = x => {
      const g = GAPS[x.k], d = draft[did(x)] || {};
      const c = isCover(x) ? `<div data-cover="${did(x)}"><p class="fnote" data-now hidden></p><p class="fnote" data-note hidden></p><div class="fcands" hidden></div>${uploads('Subir', true).replace('"fups"', '"fups left"')}<div data-state></div></div>`
        : g.how === 'one' ? `<input class="ftext" name="${g.field}" data-d="${did(x)}" type="${g.type}" placeholder="${g.hint || ''}" aria-label="${gapName(x)}" value="${esc(d.text || '')}"${g.type !== 'date' ? ` inputmode="${g.mode || 'decimal'}" autocomplete="off"` : ''}>`
        : `<div data-many="${did(x)}">${valuesHTML(x.k, d.vals || [], d.text)}</div>`;
      return `<div class="ffill"><div class="flab"><span>${gapName(x)}${several && g.on !== 'work' ? `<small> · ${esc(edName(x))}</small>` : ''}</span><button type="button" data-l="${did(x)}" aria-label="Más adelante: ${gapName(x)}" aria-expanded="false">Más adelante…</button></div>${c}</div>`;
    };
    const top = $('.fscroll', box)?.scrollTop || 0;
    frame('Por libro', `${i + 1} de ${l.length}`, `<div class="fbookhead"><a href="#/libro/${w.id}" tabindex="-1" aria-hidden="true">${workCover(w)}</a><div><h4>${esc(w.title)}</h4><div class="small muted">${esc(authorsText(w))}</div>${sagaLine(w)}<div class="small muted">${mine.length === 1 ? 'Le falta 1 dato' : `Le faltan ${mine.length} datos`}</div><button type="button" class="linkbtn" data-never>No preguntar más por este libro</button></div><button type="button" class="btn small round" data-prev aria-label="Libro anterior"${near(-1) ? '' : ' disabled'}>${ICONS['‹'][0]}</button><button type="button" class="btn small round" data-next aria-label="Libro siguiente"${near(1) ? '' : ' disabled'}>${ICONS['›'][0]}</button></div>
      <form class="fform"><div class="fscroll">${mine.map(field).join('')}</div><div class="fend2"><small class="muted">Rellena solo lo que quieras.</small><button class="btn primary">Guardar y seguir</button></div></form>`, back);
    $('.fscroll', box).scrollTop = top;
    const keep = (k, v) => { draft[k] = { ...draft[k], ...v }; m.dirty = true; };
    $('[data-prev]', box).onclick = () => goTo(near(-1)); $('[data-next]', box).onclick = () => goTo(near(1));
    $$('[data-d]', box).forEach(f => f.addEventListener('input', () => keep(f.dataset.d, { text: f.value })));
    const picks = $$('[data-many]', box).map(b => wireValues(b, b.dataset.many.split('|')[0], (vals, text) => keep(b.dataset.many, { vals, text })));
    $$('[data-l]', box).forEach(b => b.onclick = () => later(b, [mine.find(x => did(x) === b.dataset.l)], () => book(id)));
    /* Portadas: src es la imagen elegida, o { same } si es la misma que la de otra casilla. */
    const srcOf = k => draft[k]?.src, realSrc = k => srcOf(k)?.same ? srcOf(srcOf(k).same) : srcOf(k), audio = x => x.e.format === FORMATS[2];
    const canShare = (x, k) => did(x) !== k && (!srcOf(did(x)) || srcOf(did(x)).same === k) && !(x.k !== 'cover' && !srcOf(k).cover.startsWith('data:')) && srcOf(k).from !== x.id;
    const paintCovers = () => covers.forEach(x => {
      const k = did(x), b = $(`[data-cover="${k}"]`, box), src = srcOf(k), real = realSrc(k), from = src?.same && covers.find(y => did(y) === src.same), more = src && !src.same ? covers.filter(y => canShare(y, k)) : [];
      $$('.fcands [data-c]', b).forEach(c => c.setAttribute('aria-pressed', !!real && $('img', c)?.getAttribute('src') === real.cover));
      $('[data-state]', b).innerHTML = real ? `<div class="fchosen">${coverHTML('', real.cover, '', isAudio(x.e))}<div><b>${from ? `✓ La misma que ${esc(edName(from))}` : '✓ Lista para guardar'}</b><button type="button" class="linkbtn" data-drop>Quitar</button></div></div>${more.length ? `<div class="fsame"><span>Usar también en:</span>${more.map(y => { const on = srcOf(did(y))?.same === k; return `<button type="button" class="chip${on ? ' on' : ''}" data-same="${did(y)}" aria-pressed="${on}">${on ? '✓ ' : ''}${esc(edName(y))}</button>`; }).join('')}</div>` : ''}` : '';
      const drop = $('[data-drop]', b); if (drop) drop.onclick = () => { covers.forEach(y => { if (srcOf(did(y))?.same === k) keep(did(y), { src: null }); }); keep(k, { src: null }); paintCovers(); };
      $$('[data-same]', b).forEach(c => c.onclick = () => { keep(c.dataset.same, { src: srcOf(c.dataset.same) ? null : { same: k } }); paintCovers(); });
    });
    const setCover = (k, src) => {
      const x = covers.find(y => did(y) === k), first = !srcOf(k) || srcOf(k).same; keep(k, { src });
      // Las que tomaban la portada de esta y ya no pueden, se sueltan.
      covers.forEach(y => { if (srcOf(did(y))?.same === k && !canShare(y, k)) keep(did(y), { src: null }); });
      // De entrada se marcan las del mismo idioma que no tienen ninguna; los audiolibros suelen llevar otra, cuadrada.
      if (first) covers.forEach(y => { if (y.k === 'cover' && !srcOf(did(y)) && canShare(y, k) && norm(y.e.language) && norm(y.e.language) === norm(x.e.language) && audio(y) === audio(x)) keep(did(y), { src: { same: k } }); });
      paintCovers();
    };
    let touched = '';
    covers.forEach(x => {
      const k = did(x), b = $(`[data-cover="${k}"]`, box), own = reusable(x), note = $('[data-note]', b), choose = c => setCover(k, c);
      wireUploads(b, v => setCover(k, { cover: v }));
      if (own.length) { note.hidden = false; note.textContent = own.length > 1 ? 'De otras ediciones. Toca una para usarla:' : 'De otra edición. Tócala para usarla:'; drawCovers(b, own, choose, '', x); }
      if (x.k !== 'cover') nowLine(x, $('[data-now]', b));
      const s = $('[data-search]', b); if (s) s.onclick = () => { s.hidden = true; candidates(x, b, choose, () => realSrc(k)?.cover || ''); };
    });
    // Ctrl+V solo pone una portada si lo último que se ha tocado es su casilla.
    for (const t of ['pointerdown', 'focusin']) $('form', box).addEventListener(t, e => touched = $('[data-cover]', e.target.closest('.ffill') || document.createElement('i'))?.dataset.cover || '');
    onImage = v => { if (touched) setCover(touched, { cover: v }); };
    paintCovers();
    /* never: lo que se haya rellenado se guarda y el resto no se vuelve a preguntar. */
    const store = async (go, never) => {
      picks.forEach(p => p.commit()); let n = 0; const changes = [], filled = [], now = turn, skip = {};
      for (const x of mine) {
        const d = draft[did(x)], g = GAPS[x.k]; if (!d) continue;
        if (isCover(x)) {
          const src = realSrc(did(x)), same = d.src?.same; if (!src) continue; n++; filled.push(x);
          const from = src.from || (same && covers.find(y => did(y) === same).id);
          if (from) { changes.push(...borrowCover(x.id, from)); continue; }
          go.disabled = true; changes.push([x.id, src.cover.startsWith('data:') ? { cover: src.cover, coverFrom: '' } : await coverPatch(src)]); continue;
        }
        if (g.how === 'one') { if (blank(d.text)) continue; const p = gapPatch(x.k, d.text); if (!p) return void (go.disabled = false); n++; filled.push(x); changes.push([x.id, p]); }
        if (g.how === 'many' && d.vals?.length) { n++; filled.push(x); changes.push([x.id, gapPatch(x.k, g.multi ? d.vals : d.vals[0])]); }
      }
      if (turn !== now) return;
      if (never) {
        const done = new Set(filled); for (const x of mine) if (!done.has(x)) (skip[x.id] ||= { ...DB.get(x.id).skip })[x.k] = 'nunca';
        for (const [k, v] of Object.entries(skip)) changes.push([k, { skip: v }]);
      }
      const to = near(1) || near(-1);
      if (!changes.length) return goTo(near(1));
      const undo = saveGaps(changes), was = { ...draft }; goTo(to || id);
      said(never ? `No te preguntaré más por «${w.title}».${n ? ' Lo que has rellenado está guardado.' : ''}` : `${n} ${n === 1 ? 'dato guardado' : 'datos guardados'} en «${w.title}».`, undo, () => { draft = was; book(id); });
    };
    $('form', box).onsubmit = e => { e.preventDefault(); store(e.submitter || $('.fend2 .btn', box)); };
    $('[data-never]', box).onclick = e => store(e.target, true);
  }
  workId ? book(workId) : home();
}
