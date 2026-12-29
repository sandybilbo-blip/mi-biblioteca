/* Datos: cada cosa (obra, edición, ejemplar, lectura…) es un registro independiente.
   Se guardan en IndexedDB y, si se activa, se sincronizan registro a registro. */
'use strict';
const DB = {
  map: new Map(), cache: new Map(), idb: null, onChange: () => {},
  async open() {
    this.idb = await new Promise((ok, ko) => {
      const r = indexedDB.open('mi-biblioteca', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('records', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    });
    const all = await new Promise((ok, ko) => {
      const r = this.idb.transaction('records').objectStore('records').getAll();
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    });
    all.forEach(x => this.map.set(x.id, x));
  },
  write(records) {
    if (!records.length) return Promise.resolve();
    records.forEach(r => this.map.set(r.id, r));
    this.cache.clear();
    return new Promise((ok, ko) => {
      const t = this.idb.transaction('records', 'readwrite');
      records.forEach(r => t.objectStore('records').put(r));
      t.oncomplete = ok;
      t.onerror = t.onabort = () => { alert('No se ha podido guardar. Puede que el dispositivo no tenga espacio libre.'); ko(t.error); };
    });
  },
  get(id) { const r = this.map.get(id); return r && !r.deleted ? r : null; },
  all(type) {
    let l = this.cache.get(type);
    if (!l) { l = []; for (const r of this.map.values()) if (r.type === type && !r.deleted) l.push(r); l.sort((a, b) => a.created - b.created); this.cache.set(type, l); }
    return l.slice();
  },
  where(type, key, val) {
    const k = type + '|' + key;
    let idx = this.cache.get(k);
    if (!idx) { idx = new Map(); for (const r of this.all(type)) { if (!idx.has(r[key])) idx.set(r[key], []); idx.get(r[key]).push(r); } this.cache.set(k, idx); }
    return (idx.get(val) || []).slice();
  },
  stamp(obj) {
    const now = Date.now(), old = obj.id && this.map.get(obj.id);
    return { ...old, ...obj, id: obj.id || uid(), created: obj.created || old?.created || now, updatedAt: Math.max(now, (old?.updatedAt || 0) + 1), deleted: false, dirty: 1 };
  },
  put(obj) { const r = this.stamp(obj); this.write([r]); this.onChange(); return r; },
  remove(...ids) {
    const gone = ids.map(id => this.map.get(id)).filter(Boolean)
      .map(r => ({ id: r.id, type: r.type, created: r.created, updatedAt: Math.max(Date.now(), r.updatedAt + 1), deleted: true, dirty: 1 }));
    this.write(gone); this.onChange();
  }
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

/* ---------- utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s = '') => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const num = v => Number(typeof v === 'string' ? v.replace(',', '.') : v) || 0;
const sagaOrder = w => String(w.sagaNumber ?? '').trim() === '' ? 1e9 : num(w.sagaNumber);
const uniq = a => [...new Set(a.filter(Boolean))];
const list = s => uniq(String(s || '').split(/[,;]/).map(x => x.trim()));
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fdate = s => s ? new Date(s + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const clock = secs => [secs / 3600, secs / 60 % 60, secs % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
const hm = min => min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`;
/* Audiolibros: horas y minutos, «11:45». */
const hhmm = min => `${String(Math.floor(Math.round(num(min)) / 60)).padStart(2, '0')}:${String(Math.round(num(min)) % 60).padStart(2, '0')}`;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('mb.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('mb.' + k, JSON.stringify(v)); } catch { } } };
const safeSrc = u => /^(https?:\/\/|data:image\/)/i.test(u || '') ? u : '';

/* Fecha completa (AAAA-MM-DD) a partir de lo que den los catálogos; '' si no llega al día. */
function fullDate(s) {
  s = String(s || '');
  const iso = s.match(/^\d{4}-\d{2}-\d{2}/); if (iso) return iso[0];
  if (!/[a-z]{3,}\.? \d{1,2},? \d{4}|\d{1,2} [a-z]{3,}\.? \d{4}/i.test(s)) return '';
  const d = new Date(s); return isNaN(d) ? '' : today(d);
}
const published = e => e.published ? fdate(e.published) : e.year;

/* ---------- catálogo ---------- */
const STATUS = ['Pendiente', 'Leyendo', 'Leído', 'En pausa', 'Abandonado'];
const FORMATS = ['Libro físico', 'Libro electrónico (ebook)', 'Audiolibro'];
const OWN = ['En propiedad', 'En preventa', 'Prestado', 'Lista de deseos', 'Vendido', 'Regalado', 'Perdido', 'Devuelto', 'Colaboración'];
const EMOTIONS = ['🥹 Me ha emocionado', '😂 Me ha hecho reír', '💔 Me ha roto el corazón', '😄 Me ha entretenido', '🥰 Me ha enamorado', '😠 Me ha enfadado', '🤯 Me ha volado la cabeza', '🥱 Me ha aburrido', '😐 Ni fu ni fa', '😮 Me ha dejado sin palabras'];

const editionsOf = w => DB.where('edition', 'workId', w.id);
const copiesOf = e => DB.where('copy', 'editionId', e.id);
/* Todos los nombres de una obra (cada edición e idioma), para buscar. */
const titlesOf = w => uniq([w.title, w.baseTitle, w.originalTitle, ...editionsOf(w).map(e => e.title)]).join(' · ');
const readingsOf = w => DB.where('reading', 'workId', w.id).sort((a, b) => (a.start || a.finish || '').localeCompare(b.start || b.finish || '') || a.created - b.created);
const mainEdition = w => DB.get(w.coverEditionId) || editionsOf(w)[0];
/* Una edición puede usar la portada de otra sin duplicar la imagen. */
const coverOf = e => e ? e.cover || (e.coverFrom ? DB.get(e.coverFrom)?.cover : '') || '' : '';
/* #0 y decimales (2,5) son extras de la saga: no cuentan en el total. */
const extraNumber = n => num(n) === 0 || num(n) % 1 !== 0;
const showNumber = n => String(n ?? '').replace('.', ',');
/* Un recopilatorio es un extra solo si todo lo que trae son extras. */
const isExtra = w => {
  const vols = volumesOf(w); if (vols.length) return vols.every(extraNumber);
  const n = String(w.sagaNumber ?? '').trim(); return n !== '' && extraNumber(n);
};
/* Números escritos a mano: «1-3», «1, 2», «2,5», «1-3; 3,5». Con «;» la coma siempre es decimal. */
function parseNumbers(text) {
  const t = norm(text).replace(/(\d+)\s*(?:-|–|\ba\b|\bal\b)\s*(\d+)/g, '$1-$2'), out = new Set(), clean = n => Math.round(n * 100) / 100;
  // «2,5, 3,5»: coma con espacio separa y coma pegada es decimal. «1,2» a secas son los tomos 1 y 2.
  const loose = !t.includes(';') && !/,\s|\sy\s/.test(t) && !/^\d+,5$/.test(t);
  for (const part of t.split(t.includes(';') ? /;/ : loose ? /[,\s]+(?:y\s+)?/ : /,\s+|\s+y\s+/)) {
    const range = part.match(/^\s*(\d+)-(\d+)\s*$/);
    if (range) { for (let n = +range[1]; n <= +range[2] && out.size < 60; n++) out.add(n); continue; }
    for (const x of part.match(/\d+(?:[.,]\d+)?/g) || []) out.add(clean(num(x)));
  }
  return [...out].sort((a, b) => a - b);
}
/* Sagas de un libro, la principal primero. Casi siempre una; las demás van en «otherSagas» [{ name, number }]. */
const sagasOf = w => { const o = w?.real || w; return o ? [{ name: o.saga, number: o.sagaNumber }, ...(o.otherSagas || [])].filter(s => s.name) : []; };
const sagaKeys = w => uniq(sagasOf(w).map(s => norm(s.name)));
const allSagaKeys = () => uniq(DB.all('work').flatMap(sagaKeys));
const allSagaNames = () => DB.all('work').flatMap(w => sagasOf(w).map(s => s.name));
const sagaText = w => sagasOf(w).map(s => s.name).join(' ');
/* El libro visto desde una de sus sagas, con el número que tiene en ella. Es una copia para mostrar: nunca se guarda.
   Lo que contiene un recopilatorio se refiere solo a la saga principal. */
function inSaga(w, key) {
  if (norm(w.saga) === key) return w;
  const s = sagasOf(w).find(x => norm(x.name) === key);
  return s ? { ...w, saga: s.name, sagaNumber: s.number ?? '', omni: '', real: w } : w;
}
/* Libros de una saga, en orden. */
function sagaBooks(key) {
  let map = DB.cache.get('sagabooks');
  if (!map) {
    map = new Map();
    for (const w of DB.all('work')) for (const k of sagaKeys(w)) { if (!map.has(k)) map.set(k, []); map.get(k).push(inSaga(w, k)); }
    for (const l of map.values()) l.sort((a, b) => sagaOrder(a) - sagaOrder(b));
    DB.cache.set('sagabooks', map);
  }
  return [...(map.get(key) || [])];
}
/* Volumen recopilatorio: qué números de la saga contiene («toda» o una lista; pueden ser extras). */
function volumesOf(w) {
  if (!w?.omni || !w.saga) return [];
  if (/^\s*tod/i.test(w.omni)) {
    const others = sagaBooks(norm(w.saga)).filter(o => !o.omni).map(o => num(o.sagaNumber)).filter(n => n > 0 && n % 1 === 0);
    const last = Math.max(num(DB.get(sagaId(w.saga))?.total), ...others, 0);
    return Array.from({ length: last }, (_, i) => i + 1);
  }
  return parseNumbers(w.omni);
}
/* «1–3 · 3,5»: los seguidos se juntan. */
function numbersText(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    let j = i; while (j + 1 < list.length && list[i] % 1 === 0 && list[j + 1] === list[j] + 1) j++;
    out.push(j > i ? list[i] + '–' + list[j] : showNumber(list[i])); i = j;
  }
  return out.join(' · ');
}
const numberLabel = w => { const v = volumesOf(w); return v.length ? '#' + numbersText(v) : String(w.sagaNumber ?? '') !== '' ? '#' + showNumber(w.sagaNumber) : ''; };
/* Tomos terminados dentro de una lectura del recopilatorio, con su fecha. */
function tomesDone(r, w = DB.get(r.workId)) {
  return volumesOf(w).filter(n => r.status === 'Leído' || r.vols?.[n]).map(n => ({ n, date: r.vols?.[n] || r.finish || '' }));
}
/* Libros leídos de una lista de obras: un recopilatorio cuenta tantos como tomos terminados. */
const readCount = works => works.reduce((a, w) => {
  const reads = readingsOf(w);
  return a + (volumesOf(w).length ? new Set(reads.flatMap(r => tomesDone(r, w).map(t => t.n))).size : reads.some(r => r.status === 'Leído') ? 1 : 0);
}, 0);
/* Pseudónimos: el registro del nombre principal guarda los demás en «alias». En cada libro sigue solo su firma. */
function penNames() {
  let map = DB.cache.get('pens');
  if (!map) {
    map = new Map();
    for (const a of DB.all('author')) if (a.alias?.length) { const names = uniq([a.name, ...a.alias]); for (const n of names) if (!map.has(norm(n))) map.set(norm(n), names); }
    DB.cache.set('pens', map);
  }
  return map;
}
/* «Un nombre/Otro nombre» escrito como un solo autor. */
const splitNames = name => { const l = uniq(String(name).split(/\s*[\/|]\s*/)); return l.length > 1 ? l : []; };
/* Todos los nombres de una persona, el principal primero. */
function namesOf(name) {
  const map = penNames(), found = map.get(norm(name)); if (found) return found;
  const parts = map.size ? splitNames(name).map(p => map.get(norm(p))) : [];
  return parts.length && parts.every(p => p && p === parts[0]) ? parts[0] : [name];
}
const mainName = name => namesOf(name)[0];
const peopleOf = w => uniq((w.authors || []).map(mainName));
/* Texto para buscar: la firma del libro y los otros nombres de quien lo escribe. */
const authorFind = w => uniq((w.authors || []).flatMap(a => [a, ...namesOf(a)])).join(', ');
const authorsText = w => (w.authors || []).join(', ') || 'Autor desconocido';
function statusOf(w) {
  const r = readingsOf(w);
  for (const s of ['Leyendo', 'En pausa']) if (r.some(x => x.status === s)) return s;
  if (r.some(x => x.status === 'Leído')) return 'Leído';
  const s = r.length ? r[r.length - 1].status : 'Pendiente';
  return s === 'Pendiente' && (w.discarded || sagaDropped(w)) ? 'Descartado' : s;
}
/* Sin empezar y de una saga abandonada, o descartado a mano. Si es de varias, solo cuando todas lo están. */
const sagaDropped = w => { const l = sagasOf(w); return l.length > 0 && l.every(s => DB.get(sagaId(s.name))?.dropped); };
const ownedCopies = w => editionsOf(w).flatMap(copiesOf);
const isWish = w => ownedCopies(w).some(c => c.state === 'Lista de deseos');
/* Comprado en preventa y sin recibir (y sin otro ejemplar que ya se pueda leer). */
const isPreorder = w => { const l = ownedCopies(w); return l.some(c => c.state === 'En preventa') && !l.some(c => ['En propiedad', 'Colaboración', 'Prestado'].includes(c.state)); };

/* Progreso de una lectura, siempre calculado sobre SU edición (cada una tiene sus páginas). */
function percent(r) {
  if (r.status === 'Leído') return 100;
  const e = DB.get(r.editionId) || r.snapshot || {};
  if (r.unit === 'pages') return num(e.pages) ? Math.min(100, num(r.current) / num(e.pages) * 100) : 0;
  if (r.unit === 'minutes') return num(e.minutes) ? Math.min(100, num(r.current) / num(e.minutes) * 100) : 0;
  return Math.min(100, num(r.current));
}
function progressText(r) {
  const e = DB.get(r.editionId) || r.snapshot || {}, p = Math.round(percent(r));
  if (r.status === 'Leído' && totalOf(r) && r.unit !== 'percent') r = { ...r, current: totalOf(r) };
  if (r.unit === 'pages') return `${num(r.current)}${num(e.pages) ? ' / ' + num(e.pages) : ''} págs.${num(e.pages) ? ` · ${p} %` : ''}`;
  if (r.unit === 'minutes') return `${hhmm(r.current)}${num(e.minutes) ? ` de ${hhmm(e.minutes)} · ${p} %${r.status !== 'Leído' && num(e.minutes) > num(r.current) ? ` · quedan ${hhmm(num(e.minutes) - num(r.current))}` : ''}` : ''}`;
  return `${p} %`;
}
/* Sin la duración del audiolibro no hay barra: se ofrece añadirla. */
function noDuration(r) {
  const e = DB.get(r.editionId);
  return e?.format === 'Audiolibro' && !num(e.minutes) && r.status !== 'Leído' ? `<div>${btn('edit-edition', '＋ Añadir duración para ver cuánto queda', e.id, 'small')}</div>` : '';
}
/* Total de la edición en la unidad de la lectura (0 si no se conoce). */
function totalOf(r) {
  const e = DB.get(r.editionId) || r.snapshot || {};
  return r.unit === 'pages' ? num(e.pages) : r.unit === 'minutes' ? num(e.minutes) : 100;
}
/* Las obras sin nota general toman la de su última lectura valorada. */
function fillRatings() {
  for (const w of DB.all('work')) {
    if (num(w.rating) || w.ratingCleared) continue;
    const r = readingsOf(w).filter(x => num(x.rating)).pop();
    if (r) DB.put({ ...w, rating: num(r.rating) });
  }
}
/* Completa fechas de lecturas ya leídas cuyas sesiones llegan al final. */
function fillDates() {
  for (const r of DB.all('reading')) {
    if (r.status === 'Leído' && (!r.finish || !r.start) && DB.where('session', 'readingId', r.id).length) recalcReading(r.id, num(r.current));
  }
}
const bySession = (a, b) => a.date.localeCompare(b.date) || a.created - b.created;
const pagesOfReading = r => num((DB.get(r.editionId) || r.snapshot)?.pages);
/* Dónde acaba una sesión que empieza en «pos» (página, minuto o %). */
function sessionEnd(r, s, pos) {
  const total = totalOf(r), cap = v => total ? Math.min(total, v) : v, book = pagesOfReading(r);
  if (s.to !== undefined) return cap(num(s.to));
  if (r.unit === 'pages') return cap(pos + num(s.pages));
  if (r.unit === 'minutes') return cap(pos + num(s.minutes));
  return book ? cap(pos + num(s.pages) / book * 100) : pos;
}
/* Páginas entre dos puntos de la lectura; null si no se pueden saber. */
function pagesBetween(r, from, to) {
  if (r.unit === 'pages') return Math.max(0, Math.round(to - from));
  const book = pagesOfReading(r);
  return r.unit === 'percent' && book ? Math.max(0, Math.round(to * book / 100) - Math.round(from * book / 100)) : null;
}
/* Punto al que se había llegado tras una lista de sesiones. */
function reachedAfter(r, list) {
  const sessions = list.slice().sort(bySession);
  return sessions.reduce((pos, s) => sessionEnd(r, s, pos), num(sessions[0]?.from));
}
/* Sesiones que se quedaron a 0 páginas aunque se sabe el tramo leído. No toca nada más de la lectura. */
function fixPages() {
  const fixed = [];
  for (const s of DB.all('session')) {
    if (num(s.pages) || s.to === undefined) continue;
    const r = DB.get(s.readingId); if (!r || r.unit === 'minutes' || (DB.get(r.editionId) || r.snapshot)?.format === 'Audiolibro') continue;
    const total = totalOf(r), known = total && s.fromPct !== undefined && s.toPct !== undefined;
    const pages = known ? pagesBetween(r, s.fromPct * total / 100, s.toPct * total / 100) : r.unit === 'pages' ? pagesBetween(r, num(s.from), num(s.to)) : 0;
    if (pages) fixed.push({ ...s, pages, autoPages: true });
  }
  fixed.forEach(s => DB.put(s));
}
/* Recalcula el avance de una lectura y el tramo de cada sesión a partir de las sesiones. */
function recalcReading(id, fallback = 0) {
  const r = DB.get(id); if (!r) return null;
  const sessions = DB.where('session', 'readingId', id).sort(bySession);
  const total = totalOf(r), moves = s => s.to !== undefined || r.unit !== 'percent' || (num(s.pages) > 0 && pagesOfReading(r) > 0);
  const first = sessions[0];
  let pos = first ? num(first.from ?? (first.fromPct && total ? Math.round(first.fromPct * total / 100) : 0)) : fallback, end = null;
  for (const s of sessions) {
    const from = pos;
    pos = sessionEnd(r, s, pos);
    const next = { ...s };
    if (total && moves(s)) Object.assign(next, { fromPct: Math.min(100, from / total * 100), toPct: Math.min(100, pos / total * 100) });
    if (s.autoPages && r.unit !== 'minutes') next.pages = pagesBetween(r, from, pos) ?? num(s.pages);
    if (next.fromPct !== s.fromPct || next.toPct !== s.toPct || next.pages !== s.pages) DB.put(next);
    if (!end && reachedEnd(r, pos)) end = s;
  }
  const next = { ...r, current: pos };
  if (sessions.length && (!next.start || next.startAuto)) Object.assign(next, { start: sessions[0].date, startAuto: true });
  let finishedNow = false;
  if (end && r.status !== 'Leído') { Object.assign(next, { status: 'Leído', finish: end.date, finishedBy: end.id, finishAuto: true }); finishedNow = true; }
  else if (!end && r.status === 'Leído' && r.finishedBy) Object.assign(next, { status: 'Leyendo', finish: '', finishedBy: '' });
  else if (end && (!next.finish || next.finishAuto)) Object.assign(next, { finish: end.date, finishAuto: true });
  else if (!end && next.finishAuto) Object.assign(next, { finish: '', finishAuto: false });
  DB.put(next);
  return { finishedNow };
}
/* Los audiolibros se miden en tiempo. Lo que se hubiera anotado en páginas o % se convierte
   en la misma proporción, sin perder el avance. Sin duración se guarda en % hasta tenerla. */
function fixAudio() {
  for (const r of DB.all('reading')) {
    const e = DB.get(r.editionId) || r.snapshot || {};
    if (e.format !== 'Audiolibro') continue;
    const dur = num(e.minutes), cap = v => dur ? Math.min(dur, v) : v;
    const sessions = DB.where('session', 'readingId', r.id).sort((a, b) => a.date.localeCompare(b.date) || a.created - b.created);
    if (r.unit !== 'minutes') {
      const total = r.unit === 'percent' ? 100 : num(e.pages) || num(r.snapshot?.pages);
      const has = v => v !== undefined && v !== null;
      const hasPos = num(r.current) > 0 || sessions.some(s => has(s.to) || has(s.toPct) || num(s.pages));
      if (r.unit === 'percent' && !dur && hasPos) { noPages(sessions, false); continue; }
      // Posición de cada sesión en tanto por ciento.
      let pos = num(sessions[0]?.from);
      const marks = sessions.map(s => {
        const from = pos;
        if (has(s.to)) pos = num(s.to); else if (r.unit === 'pages') pos += num(s.pages);
        const of = (saved, v) => has(saved) ? num(saved) : total ? Math.min(100, v / total * 100) : null;
        return { s, from: of(s.fromPct, from), to: of(s.toPct, pos) };
      });
      const now = !num(r.current) ? 0 : total ? Math.min(100, num(r.current) / total * 100) : marks[marks.length - 1]?.to ?? null;
      if (hasPos && (now === null || marks.some(x => x.to === null))) continue;
      const unit = dur || !hasPos ? 'minutes' : 'percent';
      const conv = p => unit === 'percent' ? Math.round(p * 10) / 10 : Math.round(p / 100 * dur);
      for (const { s, from, to } of marks) {
        const next = { ...s, pages: 0, autoPages: false };
        if (hasPos) {
          Object.assign(next, { from: conv(from), to: conv(to), fromPct: from, toPct: to });
          if (unit === 'minutes' && !num(s.minutes)) next.minutes = Math.max(0, next.to - next.from);
        }
        DB.put(next);
      }
      DB.put({ ...r, unit, current: hasPos ? conv(now) : 0 });
    } else {
      noPages(sessions);
      if (!inProgress(r.status)) continue;
      // Sesiones con tiempo pero sin «He llegado hasta»: no habían movido la barra.
      let pos = num(sessions[0]?.from);
      for (const s of sessions) pos = cap(s.to !== undefined ? num(s.to) : pos + num(s.minutes));
      if (pos > num(r.current) || reachedEnd(r, pos)) recalcReading(r.id, num(r.current));
    }
  }
}
/* Un audiolibro no suma páginas. */
function noPages(sessions, inMinutes = true) {
  for (const s of sessions) {
    if (!num(s.pages)) continue;
    const next = { ...DB.get(s.id), pages: 0, autoPages: false };
    if (inMinutes && !num(next.minutes) && next.to !== undefined) next.minutes = Math.max(0, num(next.to) - num(next.from));
    DB.put(next);
  }
}
const reachedEnd = (r, value) => totalOf(r) > 0 && num(value) >= totalOf(r);
const unitFor = e => e?.format === 'Audiolibro' ? 'minutes' : e?.format === FORMATS[1] && !num(e.pages) ? 'percent' : num(e?.pages) ? 'pages' : 'percent';
const snapshot = e => e ? { language: e.language, publisher: e.publisher, format: e.format, pages: e.pages, minutes: e.minutes, cover: coverOf(e), year: e.year } : null;
const editionLabel = e => e ? [e.language || 'Idioma sin indicar', e.publisher, e.year, e.format].filter(Boolean).join(' · ') : 'Edición sin indicar';

/* Total de libros de cada saga (opcional), aparte de los registrados. */
const sagaId = name => 'saga-' + norm(name);
const sagaRecord = name => DB.get(sagaId(name)) || { id: sagaId(name), type: 'saga', name, total: 0 };
const sagaTotal = name => num(DB.get(sagaId(name))?.total);
function setSagaTotal(name, total) {
  if (!name || (!num(total) && !DB.get(sagaId(name)))) return;
  DB.put({ ...sagaRecord(name), name, total: num(total) });
}
/* ¿Se puede leer ya? Si lo tienes o lo has leído, sí; si no, manda la fecha y, sin ella, un año anterior al actual. */
function isOut(w) {
  if (readingsOf(w).some(r => r.status !== 'Pendiente')) return true;
  if (DB.where('copy', 'workId', w.id).some(c => !['Lista de deseos', 'En preventa'].includes(c.state))) return true;
  const now = today(), year = num(now.slice(0, 4));
  return editionsOf(w).some(e => e.published ? e.published <= now : num(e.year) > 0 && num(e.year) < year);
}
const ubicaciones = () => DB.all('location').sort((a, b) => a.path.localeCompare(b.path));

/* Crea obra + edición + (ejemplar) + (lectura) a partir de un registro plano */
function createBook(d) {
  let w = d.workId && DB.get(d.workId);
  if (!w) w = DB.put({ type: 'work', title: d.title, authors: d.authors || [], genres: d.genres || [], tags: d.tags || [], settings: d.settings || [], saga: d.saga || '', sagaNumber: d.sagaNumber ?? '', ...(d.otherSagas?.length ? { otherSagas: d.otherSagas } : {}), synopsis: d.synopsis || '', rating: num(d.rating), review: d.review || '', note: d.note || '', emotions: [], olKey: d.olKey || '' });
  const e = DB.put({ type: 'edition', workId: w.id, title: d.editionTitle || '', language: d.language || '', publisher: d.publisher || '', year: (d.published || '').slice(0, 4) || d.year || '', published: d.published || '', pages: d.pages || '', minutes: d.minutes || '', isbn: d.isbn || '', format: d.format || FORMATS[0], binding: d.binding || '', cover: d.cover || '' });
  if (d.own) DB.put({ type: 'copy', editionId: e.id, workId: w.id, state: d.own, photos: [], tags: d.copyTags || [], bought: d.bought || '', preordered: d.preordered || '', price: d.price || '', shop: d.shop || '', platform: d.platform || '', ...d.extra });
  return { work: w, edition: e };
}

/* ---------- copias de seguridad e importación (incluye la versión 0.5) ---------- */
function exportData() {
  return { app: 'mi-biblioteca', version: 1, exportedAt: new Date().toISOString(), records: [...DB.map.values()].filter(r => !r.deleted).map(({ dirty, ...r }) => r) };
}
async function importData(json) {
  if (Array.isArray(json?.records)) {
    const valid = json.records.filter(r => r && typeof r.id === 'string' && typeof r.type === 'string');
    await DB.write(valid.map(r => ({ ...r, updatedAt: Math.max(Date.now(), (DB.map.get(r.id)?.updatedAt || 0) + 1), deleted: false, dirty: 1 })));
    DB.onChange(); return `${valid.filter(r => r.type === 'work').length} libros importados.`;
  }
  const old = Array.isArray(json) ? json : json?.books;
  if (!Array.isArray(old)) throw new Error('El archivo no parece una copia de Mi biblioteca.');
  let n = 0; const works = new Map();
  for (const b of old) {
    const key = b.editionId || b.id;
    if (!b.title || DB.map.has('v05-' + key)) continue;
    const wid = works.get(b.workId) || 'v05w-' + (b.workId || b.id);
    works.set(b.workId, wid);
    const created = b.created || Date.now();
    if (!DB.get(wid)) DB.put({ id: wid, created, type: 'work', title: b.title, authors: list(b.author), genres: [], tags: [], saga: '', synopsis: '', rating: num(b.rating), review: b.review || '', note: b.notes || '', emotions: [] });
    const e = DB.put({ id: 'v05-' + key, created, type: 'edition', workId: wid, title: '', language: b.language || '', publisher: b.publisher || '', year: b.year || '', pages: b.pages || '', isbn: b.isbn || '', format: b.format === 'Ebook' ? FORMATS[1] : b.format || FORMATS[0], cover: b.cover || '' });
    DB.put({ type: 'copy', editionId: e.id, workId: wid, state: 'En propiedad', photos: [] });
    if ((b.status && b.status !== 'Pendiente') || b.startDate || b.finishDate || num(b.progress))
      DB.put({ type: 'reading', workId: wid, editionId: e.id, snapshot: snapshot(e), status: b.status === 'Pendiente' ? 'Leyendo' : b.status, start: b.startDate || '', finish: b.finishDate || '', unit: 'percent', current: num(b.progress), rating: 0, review: '' });
    n++;
  }
  return `${n} libros importados desde la versión 0.5.`;
}
