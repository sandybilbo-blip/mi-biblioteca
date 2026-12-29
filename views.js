/* Pantallas: inicio, biblioteca, ficha, diario, estadísticas y perfil. */
'use strict';
const V = {};
const empty = (title, text, button = '') => `<div class="empty"><b>${title}</b>${text}${button ? `<div style="margin-top:12px">${button}</div>` : ''}</div>`;
const btn = (act, label, id = '', cls = '') => {
  const icon = ICONS[label];
  return `<button class="btn ${cls}${icon ? ' round' : ''}" data-act="${act}"${id ? ` data-id="${esc(id)}"` : ''}${icon ? ` aria-label="${icon[1]}" title="${icon[1]}"` : ''}>${icon ? icon[0] : label}</button>`;
};
const card = w => `<a class="book" href="#/libro/${w.id}">${workCover(w, w.favorite ? '<b class="fav">♥</b>' : '')}<h4 title="${esc(w.title)}">${esc(w.title)}</h4><div class="sub">${esc(authorsText(w))}</div><div class="sub">${stars(w.rating) || esc(statusOf(w))}</div></a>`;
const detailCard = w => `<a class="book" href="#/libro/${w.id}">${workCover(w)}<div style="min-width:0"><h4>${esc(w.title)}</h4><div class="small muted">${esc(authorsText(w))}</div><div>${stars(w.rating)}</div><div class="chips"><span class="chip">${statusOf(w)}</span>${(w.genres || []).slice(0, 2).map(g => `<span class="chip">${esc(g)}</span>`).join('')}</div></div></a>`;
const grid = works => `<div class="grid">${works.map(card).join('')}</div>`;
const tile = (label, value) => `<div class="tile"><span>${label}</span><strong>${value}</strong></div>`;
const tileButton = (label, value, works) => value ? `<button type="button" class="tile" ${barButton(label, works)}><span>${label}</span><strong>${value}</strong></button>` : tile(label, value);

/* Lecturas terminadas: base de las estadísticas y objetivos */
/* Lecturas terminadas tal cual, para sumar páginas y minutos una sola vez. */
const abandonedOn = r => DB.where('session', 'readingId', r.id).map(s => s.date).sort().pop() || '';
const rawFinished = () => DB.all('reading').filter(r => r.status === 'Leído' && DB.get(r.workId));
/* Libros terminados, para contar: cada tomo acabado de un recopilatorio es uno, aunque el volumen siga abierto. */
const finished = () => DB.all('reading').flatMap(r => {
  const w = DB.get(r.workId); if (!w) return [];
  if (!volumesOf(w).length) return r.status === 'Leído' ? [r] : [];
  return tomesDone(r, w).map(t => ({ ...r, status: 'Leído', finish: t.date, tome: t.n, rating: (byVolumes(w) && num(w.volRatings?.[t.n])) || num(r.rating) }));
});
/* Fechas del reto. Los objetivos antiguos guardaban año o mes. */
function goalRange(g) {
  if (g.start && g.end) return [g.start, g.end];
  const d = g.date || today().slice(0, 4);
  return d.length === 4 ? [d + '-01-01', d + '-12-31'] : [d + '-01', d + '-' + new Date(+d.slice(0, 4), +d.slice(5, 7), 0).getDate()];
}
/* Devuelve cuánto va, cuánto hace falta, los libros que cuentan y las casillas. */
function goalStatus(g) {
  const [start, end] = goalRange(g), inPeriod = d => d && d >= start && d <= end;
  const read = finished().filter(r => inPeriod(r.finish)).sort((a, b) => a.finish.localeCompare(b.finish));
  if (g.type_ === 'books') {
    const items = (g.bookIds || []).map(id => DB.get(id)).filter(Boolean).map(w => ({ w, ok: read.some(r => r.workId === w.id) }));
    return { done: items.filter(i => i.ok).length, target: items.length, books: items, unit: 'libros' };
  }
  if (g.type_ === 'tags') {
    const slots = (g.items || []).flatMap(i => Array.from({ length: g.per || 1 }, (_, n) => ({ ...i, key: `${i.kind}:${norm(i.value)}:${n}`, reading: null })));
    const fits = (r, s) => (DB.get(r.workId)[s.kind] || []).some(v => norm(v) === norm(s.value));
    // Primero lo elegido a mano; el resto se reparte solo.
    const used = new Set();
    slots.forEach(s => {
      const r = read.find(x => x.id === g.picks?.[s.key]);
      if (r && !used.has(r) && fits(r, s)) { s.reading = r; s.picked = true; used.add(r); }
    });
    // Cada lectura llena una sola casilla; se reparten para completar las máximas posibles.
    const place = (r, seen) => slots.some(s => {
      if (s.picked || seen.has(s) || !fits(r, s)) return false;
      seen.add(s);
      if (!s.reading || place(s.reading, seen)) { s.reading = r; return true; }
      return false;
    });
    read.filter(r => !used.has(r)).forEach(r => place(r, new Set()));
    return { done: slots.filter(s => s.reading).length, target: slots.length, slots, unit: 'casillas', candidates: s => read.filter(r => fits(r, s)) };
  }
  const ok = id => { const w = DB.get(id); return w && (!g.field || matches(w, g.field, g.value)); };
  if (g.metric === 'pages') return { done: pagesByDay().filter(x => inPeriod(x.date) && ok(x.workId)).reduce((a, x) => a + x.pages, 0), target: num(g.target), unit: 'páginas' };
  const counted = read.filter(r => ok(r.workId));
  return { done: counted.length, target: num(g.target), books: counted.map(r => ({ w: DB.get(r.workId), ok: true })), unit: 'libros' };
}
/* Páginas: las de las sesiones; si una lectura terminada no tiene sesiones, las de su edición el día que acabó. */
function pagesByDay() {
  const sessions = DB.all('session').filter(s => DB.get(s.workId));
  const logged = {};
  sessions.forEach(s => logged[s.readingId] = (logged[s.readingId] || 0) + num(s.pages));
  // Lo que no esté apuntado en sesiones se cuenta el día en que terminaste.
  const extra = rawFinished().filter(r => r.finish).map(r => ({ date: r.finish, workId: r.workId, pages: Math.max(0, num((DB.get(r.editionId) || r.snapshot)?.pages) - (logged[r.id] || 0)) }));
  return [...sessions.map(s => ({ date: s.date, workId: s.workId, pages: num(s.pages) })), ...extra];
}
const slotLabel = v => esc(v).replace(/\//g, '/<wbr>');
const goalHTML = g => homeGoal(g, true);
function pickSlot(id) {
  const [goalId, ...rest] = id.split('|'), key = rest.join('|'), g = DB.get(goalId), s = goalStatus(g), slot = s.slots.find(x => x.key === key);
  if (!slot) return;
  const list = s.candidates(slot);
  const m = modal(slot.value, `<div class="covergrid">${list.map(r => { const w = DB.get(r.workId); return `<button type="button" class="coverpick${slot.reading === r ? ' on' : ''}" data-pick="${r.id}" title="${esc(w.title)}" aria-label="${esc(w.title)}">${workCover(w)}</button>`; }).join('')}</div>${slot.reading ? `<div class="actions"><a class="btn small eye" href="#/libro/${slot.reading.workId}" aria-label="Ver el libro" title="Ver el libro">👁</a></div>` : ''}`);
  $('.modal', m).classList.add('fit', 'picks');
  $('.modal', m).style.setProperty('--n', Math.min(4, Math.max(1, list.length)));
  m.addEventListener('click', e => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const picks = { ...g.picks };
    delete picks[key];
    if (b.dataset.pick) {
      for (const k in picks) if (picks[k] === b.dataset.pick) delete picks[k];
      picks[key] = b.dataset.pick;
    }
    DB.put({ ...g, picks }); m.close(); App.refresh();
  });
}

/* ---------- orden de las secciones (en cada dispositivo) ---------- */
const PROFILE_BLOCKS = [['figures', 'Mis cifras'], ['vida', 'Vida lectora'], ['favs', 'Favoritos ♥'], ['wishes', 'Lista de deseos'], ['collabs', 'Colaboraciones recientes'], ['quotes', 'Mis citas'], ['spent', 'Gasto en libros']];
const SCREENS = { home: { key: 'homeOrder', title: 'Organizar Inicio', hash: '#/inicio' }, profile: { key: 'profOrder', title: 'Organizar Mi perfil', hash: '#/perfil' } };
const screenBlocks = screen => screen === 'home' ? HOME : PROFILE_BLOCKS;
let organizing = '';
function ordered(screen) {
  const all = screenBlocks(screen).map(x => x[0]), saved = store.get(SCREENS[screen].key, []).filter(k => all.includes(k));
  // Una sección nueva entra donde le toca por defecto.
  all.forEach((k, i) => { if (!saved.includes(k)) saved.splice(i, 0, k); });
  return saved;
}
const shownIn = (screen, k) => screen === 'home' ? homeShown().includes(k) : !store.get('profHidden', []).includes(k);
const organizeBtn = screen => `<div class="orgbar"><button type="button" class="linkbtn" data-act="organize" data-id="${screen}">⇅ Organizar</button></div>`;
function organizeView(screen) {
  const names = Object.fromEntries(screenBlocks(screen)), order = ordered(screen);
  return `<div class="organize"><div class="between"><h2 class="display">${SCREENS[screen].title}</h2>${btn('org-done', 'Listo', '', 'small primary')}</div>
  <div class="orglist">${order.map((k, i) => {
    const on = shownIn(screen, k);
    return `<div class="orgrow${on ? '' : ' off'}"><span>${names[k]}</span><button type="button" class="btn small" data-act="org-show" data-id="${screen}|${k}" aria-pressed="${on}">${on ? 'Visible' : 'Oculta'}</button><button type="button" class="btn small round" data-act="org-move" data-id="${screen}|${k}|-1" aria-label="Subir ${names[k]}"${i ? '' : ' disabled'}>▲</button><button type="button" class="btn small round" data-act="org-move" data-id="${screen}|${k}|1" aria-label="Bajar ${names[k]}"${i < order.length - 1 ? '' : ' disabled'}>▼</button></div>`;
  }).join('')}</div>
  <p class="small muted">Este orden es solo de este dispositivo.</p>
  <div class="actions center">${btn('org-send', 'Usar este orden en mis otros dispositivos', '', 'small')}</div></div>`;
}
/* Copiar el orden a los demás: solo cuando se pide. */
function sendLayout() {
  const stamp = Date.now();
  store.set('layoutStamp', stamp);
  DB.put({ id: 'pref-layout', type: 'pref', stamp, home: ordered('home'), homeShown: homeShown(), profile: ordered('profile'), profHidden: store.get('profHidden', []) });
  toast(Sync.cfg ? 'Enviado. Tus otros dispositivos lo aplicarán al sincronizar.' : 'Guardado. Para que llegue a otros dispositivos, conecta la sincronización.');
}
function applyLayout() {
  const p = DB.get('pref-layout');
  if (!p?.stamp || p.stamp <= store.get('layoutStamp', 0)) return;
  store.set('layoutStamp', p.stamp);
  store.set('homeOrder', p.home); store.set('home2', p.homeShown); store.set('profOrder', p.profile); store.set('profHidden', p.profHidden);
}

/* ---------- Inicio ---------- */
const HOME = [['streak', 'Racha de lectura'], ['trio', 'Última, actual y próxima'], ['pick', '¿Qué leo ahora?'], ['clubs', 'Clubs de lectura'], ['reading', 'Leyendo ahora (con progreso)'], ['preorders', 'En preventa'], ['quote', 'Cita del día'], ['goals', 'Retos'], ['recent', 'Añadidos recientemente'], ['months', 'Lecturas por meses'], ['upcoming', 'Próximas novedades']];
const homeShown = () => {
  const saved = store.get('home2', HOME.map(h => h[0]));
  // Quien ya había personalizado el inicio también ve la sección nueva (puede quitarla).
  if (!store.get('seenUpcoming', false)) { store.set('seenUpcoming', true); if (!saved.includes('upcoming')) { saved.push('upcoming'); store.set('home2', saved); } }
  if (!store.get('seenStreak', false)) { store.set('seenStreak', true); if (!saved.includes('streak')) { saved.push('streak'); store.set('home2', saved); } }
  if (!store.get('seenQuote', false)) { store.set('seenQuote', true); if (!saved.includes('quote')) { saved.push('quote'); store.set('home2', saved); } }
  for (const [flag, key] of [['seenPick', 'pick'], ['seenClubs', 'clubs'], ['seenPreorders', 'preorders']]) if (!store.get(flag, false)) { store.set(flag, true); if (!saved.includes(key)) { saved.push(key); store.set('home2', saved); } }
  return saved;
};
/* Una cita distinta cada día. */
/* Cita del día: completa hasta 10 líneas; si es más larga, «Ver más». */
let quoteOpen = '';
function quoteBlock() {
  const quotes = DB.all('note').filter(n => n.kind === 'Cita' && n.text && DB.get(n.workId)).sort((a, b) => a.id.localeCompare(b.id));
  if (!quotes.length) return `<div class="quoteday section"><span class="qmark">“</span><div><p>Guarda tu primera cita desde la ficha de un libro y aparecerá aquí.</p></div></div>`;
  const q = quotes[Math.round(Date.parse(today()) / 864e5) % quotes.length], w = DB.get(q.workId);
  const open = quoteOpen === q.id, link = `href="#/libro/${w.id}/notas"`;
  return `<div class="quoteday section${open ? ' open' : ''}"><span class="qmark">“</span><div><a ${link}><p>${esc(q.text.trim())}</p></a><button type="button" class="linkbtn qmore" data-act="quote-more" data-id="${q.id}" aria-expanded="${open}" hidden>${open ? 'Ver menos' : 'Ver más'}</button><a ${link}><small>${esc(w.title)} · ${esc(authorsText(w))} ✿</small></a></div></div>`;
}
const MONTH_NAMES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const home = { year: String(new Date().getFullYear()) };
const coverOfReading = r => { const w = DB.get(r.workId); return coverHTML(w.title, coverOf(DB.get(r.editionId) || r.snapshot) || coverOf(mainEdition(w))); };
const byFinish = (a, b) => (a.finish || '').localeCompare(b.finish || '') || a.created - b.created;

const FLAME = 'M12.5 2c.5 3.5-1.5 5-3.2 6.9C7.6 10.8 5 13 5 16a7 7 0 0 0 14 0c0-2.6-1.2-4.6-2.8-6.3-.3 1.4-1 2.4-2 2.9.6-4-.3-7.7-1.7-10.6z';
/* Se calcula siempre con las fechas de las sesiones: si apuntas una tarde, la racha se recupera. */
function streakBlock() {
  const read = new Set(DB.all('session').filter(s => DB.get(s.workId)).map(s => s.date));
  const top = streaks(), { best } = top, now = new Date(today() + 'T12:00');
  const day = n => { const d = new Date(now); d.setDate(d.getDate() + n); return d; };
  // Hoy no rompe la racha hasta que acabe el día.
  let current = 0;
  for (let n = read.has(today()) ? 0 : -1; read.has(today(day(n))); n--) current++;
  const tone = current >= 30 ? 5 : current >= 14 ? 4 : current >= 7 ? 3 : current >= 3 ? 2 : 1;
  const flame = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${FLAME}"/></svg>`;
  const open = store.get('streakOpen', true);
  const days = Array.from({ length: 94 }, (_, i) => i - 90).map(n => {
    const d = day(n), key = today(d), done = read.has(key);
    return `<button type="button" class="sday${n === 0 ? ' now' : ''}${done ? ' done' : ''}"${done ? ` data-act="heat" data-id="${key}"` : ' disabled'} aria-label="${fdate(key)}${done ? ': has leído' : ''}"><span>${'DLMXJVS'[d.getDay()]}</span><i>${done ? flame : ''}</i><span>${d.getDate()}</span></button>`;
  }).join('');
  const toggle = `<button type="button" class="btn small round" data-act="streak-toggle" aria-expanded="${open}" aria-label="${open ? 'Contraer' : 'Desplegar'} la racha">${open ? '▴' : '▾'}</button>`;
  return `<div class="panel section streak t${tone}${open ? '' : ' closed'}"><div class="stop"><span class="sflame">${flame}</span><div class="stext"><strong>${current}</strong> ${current === 1 ? 'día' : 'días'} de racha<small>Tu mejor racha: ${best} ${best === 1 ? 'día' : 'días'}${streakDates(top)}</small></div>${toggle}</div>${open ? `<div class="sdays">${days}</div>` : ''}</div>`;
}

function trio() {
  const works = DB.all('work'), done = finished().filter(r => r.finish).sort(byFinish), last = done[done.length - 1];
  const active = DB.all('reading').filter(r => r.status === 'Leyendo' && DB.get(r.workId)).reverse();
  const next = nextIds().map(DB.get.bind(DB));
  const stack = covers => covers.length ? `<div class="stackc"${covers.length > 1 ? ` data-n="${covers.length}"` : ''}>${covers.slice(0, 3).map(c => `<div>${c}</div>`).join('')}</div>` : '<div class="stackc"><div><div class="cover blank">＋</div></div></div>';
  const count = (status, n, text) => `<button class="count" data-act="go-lib" data-id="${status}"><strong>${n}</strong>${text}</button>`;
  const open = (kind, label, covers) => `<button class="open" data-act="shelf" data-id="${kind}" aria-label="${label}">${stack(covers)}</button>`;
  return `<div class="trio">
    <div class="panel"><h4>Última</h4>${last ? `<a class="open" href="#/libro/${last.workId}">${stack([coverOfReading(last)])}</a>` : '<div class="stackc"><div><div class="cover blank">—</div></div></div>'}${count('Leído', readCount(works), 'Leídos')}</div>
    <div class="panel"><h4>Actual</h4>${open('current', 'Ver lo que estoy leyendo', active.map(coverOfReading))}${count('Leyendo', works.filter(w => statusOf(w) === 'Leyendo').length, 'Leyendo')}</div>
    <div class="panel"><h4>Próxima</h4>${open('next', 'Ver mis próximas lecturas', next.map(w => workCover(w)))}${count('Pendiente', works.filter(w => statusOf(w) === 'Pendiente' && !isWish(w) && !isPreorder(w)).length, 'Por leer')}</div>
  </div>`;
}
/* Reto en Inicio: anillo con el porcentaje y, al desplegar, las portadas. */
/* full: en la pestaña Retos, con fechas y botones de editar. */
function homeGoal(g, full = false) {
  const s = goalStatus(g), [start, end] = goalRange(g), pct = Math.min(100, Math.round(s.done / (s.target || 1) * 100));
  const open = store.get(full ? 'openGoals' : 'homeGoals', []).includes(g.id), toggle = full ? 'toggle-goal' : 'home-goal';
  const complete = s.target && s.done >= s.target;
  const link = (w, ok, label = '') => `<a class="gc${ok ? '' : ' off'}" href="#/libro/${w.id}" title="${esc(w.title)}" aria-label="${esc(w.title)}${ok ? '' : ' (pendiente)'}">${workCover(w)}${label ? `<small>${slotLabel(label)}</small>` : ''}</a>`;
  let covers = '';
  if (open && s.slots) covers = s.slots.map(x => {
    const w = x.reading && DB.get(x.reading.workId);
    if (w) return full ? `<button type="button" class="gc" data-act="slot" data-id="${esc(g.id + '|' + x.key)}" title="${esc(w.title)}" aria-label="${esc(x.value)}: ${esc(w.title)}. Cambiar">${workCover(w)}<small>${slotLabel(x.value)}</small></button>` : link(w, true, x.value);
    const tag = s.candidates(x).length ? 'button' : 'span';
    return `<${tag} class="gc"${tag === 'button' ? ` type="button" data-act="slot" data-id="${esc(g.id + '|' + x.key)}" aria-label="Elegir libro para ${esc(x.value)}"` : ''}><i>?</i><small>${slotLabel(x.value)}</small></${tag}>`;
  }).join('');
  else if (open) {
    // Primero lo leído; en los retos enormes, lo más reciente y el resto en «+N».
    let books = g.type_ === 'books' ? [...s.books].sort((a, b) => b.ok - a.ok) : g.metric === 'pages' ? [] : [...s.books].reverse();
    const extra = !full && books.length > 30 ? books.length - 29 : 0;
    if (extra) books = books.slice(0, 29);
    covers = books.map(b => link(b.w, b.ok !== false)).join('') + (extra ? `<button type="button" class="gc more" data-act="see-goal" data-id="${g.id}">+${extra}</button>` : '');
  }
  const ring = `<svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30"/><circle class="arc" cx="36" cy="36" r="30" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 36 36)"${pct ? '' : ' visibility="hidden"'}/><text x="36" y="42">${pct}%</text></svg>`;
  const meta = `${thousands(s.done)} de ${thousands(s.target)} ${esc(s.unit)}${full && g.field ? ' · ' + esc(g.value) : ''}${complete ? ' · 🎉' : full && end < today() ? ' · Plazo terminado' : ''}`;
  const chevron = `<button type="button" class="btn small round" data-act="${toggle}" data-id="${g.id}" aria-expanded="${open}" aria-label="${open ? 'Contraer' : 'Desplegar'} el reto">${open ? '▴' : '▾'}</button>`;
  return `<div class="gcard${full ? ' full' : ''}"><div class="gtop"><button type="button" class="gmain" data-act="${full ? toggle : 'see-goal'}" data-id="${g.id}" aria-label="${full ? (open ? 'Contraer' : 'Desplegar') : 'Ver'} el reto ${esc(g.name)}">${ring}<span><b>${esc(g.name)}</b><small>${meta}</small>${full ? `<small class="gdates">${fdate(start)} – ${fdate(end)}</small>` : ''}</span></button><span class="gbtns">${full ? '' : shareBtn('goal', g.id)}${chevron}</span></div>${covers ? `<div class="gcovers">${covers}</div>` : ''}${full ? `<div class="gtools">${shareBtn('goal', g.id)}${end < today() ? btn('repeat-goal', '↻ Repetir reto', g.id, 'small') : ''}${btn('edit-goal', '✎', g.id, 'small round')}${btn('del-goal', '🗑', g.id, 'small round')}</div>` : ''}</div>`;
}
/* Fila deslizable de portadas con título y fecha: «En preventa» y «Próximas novedades». */
const novStrip = cards => `<div class="mstrip novstrip"><button type="button" class="marrow prev" data-strip="-1" aria-label="Anteriores" hidden>‹</button><div class="mcovers">${cards.join('')}</div><button type="button" class="marrow next" data-strip="1" aria-label="Siguientes" hidden>›</button></div>`;
const novCard = (w, cover, label, tone = '', extra = '') => `<div class="nov"><a href="#/libro/${w.id}" title="${esc(w.title)}">${cover}<h4>${esc(w.title)}</h4><div class="small muted ${tone}">${label}</div></a>${extra}</div>`;
/* Preventas en camino: la fecha de salida y, si ya ha salido, el botón de recibido. */
function preorderBlock() {
  const list = preorders(); if (!list.length) return '';
  const card = x => novCard(x.w, coverHTML(x.w.title, coverOf(DB.get(x.c.editionId)) || coverOf(mainEdition(x.w))), x.out ? x.label : x.label.replace(/^Sale (el|en) /, ''), x.out ? 'out' : '', x.out ? btn('arrived', '✓ Ya lo tengo', x.c.id, 'small primary') : '');
  return `<div class="section between"><h3>En preventa</h3><span class="small muted">${list.length} en camino</span></div>${novStrip(list.map(card))}`;
}
/* Libros leídos, un mes por fila. Al tocar un mes, sus portadas crecen. */
const openMonths = new Set();
const FULL_MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
function monthsBlock() {
  const open = store.get('monthsOpen', true), y = home.year;
  const done = finished().filter(r => (r.finish || '').startsWith(y)).sort(byFinish);
  const rows = MONTH_NAMES.map((short, i) => {
    const l = done.filter(r => +r.finish.slice(5, 7) === i + 1); if (!l.length) return '';
    const key = y + '-' + i, big = openMonths.has(key);
    return `<div class="mrow${big ? ' open' : ''}" data-month="${key}"><button type="button" class="mhead" aria-expanded="${big}" aria-label="${FULL_MONTHS[i]}: ${l.length} ${l.length === 1 ? 'libro' : 'libros'}"><b>${l.length}</b><span class="short">${short}</span><span class="long">${FULL_MONTHS[i]}</span></button><div class="mstrip"><button type="button" class="marrow prev" data-strip="-1" aria-label="Anteriores" hidden>‹</button><div class="mcovers">${l.map(r => `<a href="#/libro/${r.workId}" title="${esc(DB.get(r.workId).title)}" tabindex="${big ? 0 : -1}">${coverOfReading(r)}</a>`).join('')}</div><button type="button" class="marrow next" data-strip="1" aria-label="Siguientes" hidden>›</button></div></div>`;
  }).join('');
  return `<div class="section months"><div class="between mtitle"><button type="button" class="fold" data-act="months-toggle" aria-expanded="${open}"><strong>${done.length}</strong> ${done.length === 1 ? 'libro leído' : 'libros leídos'} ${open ? '▴' : '▾'}</button><span class="myear">${btn('home-year', '‹', '-1', 'small round')}<b>${y}</b>${btn('home-year', '›', '1', 'small round')}</span></div>${open ? `<div class="mbox2">${rows || '<p class="muted small">Todavía no hay libros terminados este año.</p>'}</div>` : ''}</div>`;
}
V.inicio = () => {
  const works = DB.all('work'), year = String(new Date().getFullYear()), show = homeShown();
  if (!works.length) return `<div class="panel"><h2>Tu biblioteca está lista</h2><p class="muted">Añade tu primer libro o importa tu copia.</p><div class="row">${btn('add', '＋ Añadir mi primer libro', '', 'primary')}<a class="btn" href="#/perfil/ajustes">Importar mi copia</a></div></div>`;
  const active = DB.all('reading').filter(r => r.status === 'Leyendo' && DB.get(r.workId));
  const sections = {
    streak: streakBlock,
    trio,
    pick: pickBlock,
    clubs: clubsBlock,
    quote: quoteBlock,
    reading: () => active.length ? `<div class="nowbox section"><div class="between"><h3>Leyendo ahora</h3>${shareBtn('reading', '')}</div><div class="cards${active.length > 1 ? ' reading-row' : ''}">${active.map(r => { const w = DB.get(r.workId), e = DB.get(r.editionId) || r.snapshot; return `<div class="item nowitem"><a href="#/libro/${w.id}" class="nowcover">${coverOfReading(r)}</a><div class="body"><h4>${esc(w.title)}</h4><div class="small muted">${esc(authorsText(w))}</div><div class="small muted">${esc([e?.language, e?.publisher].filter(Boolean).join(' · '))}</div><div class="bar"><i style="width:${percent(r)}%"></i></div><div class="small muted">${progressText(r)}</div>${noDuration(r)}</div><div class="nowbtns">${btn('session', '＋ Sesión', w.id, 'small primary')}${btn('timer', '⏱ Cronómetro', w.id, 'small')}</div></div>`; }).join('')}</div></div>` : '',
    goals: () => { const goals = DB.all('goal').filter(g => goalRange(g)[1] >= today()).sort((a, b) => goalRange(a)[1].localeCompare(goalRange(b)[1])); return `<div class="section between"><h3>Mis retos</h3>${btn('new-goal', '＋ Reto', '', 'small')}</div>` + (goals.length ? `<div class="cols goals">${goals.map(g => homeGoal(g)).join('')}</div>` : empty('Sin retos activos', 'Ponte una meta, sin presión.')); },
    preorders: preorderBlock,
    upcoming: upcomingBlock,
    recent: () => `<div class="section"><h3>Añadidos recientemente</h3></div><div class="recent">${grid(works.slice(-30).reverse())}</div>`,
    months: monthsBlock
  };
  if (organizing === 'home') return organizeView('home');
  return driveBanner() + organizeBtn('home') + ordered('home').filter(k => show.includes(k)).map(k => sections[k]()).join('');
};

/* ---------- Biblioteca ---------- */
const lib = { q: '', status: 'Todos', sort: 'recent', format: '', language: '', genre: '', setting: '', location: '', trope: '', rating: '', own: '', length: '', year: '' };
const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const MARKS = [
  ['Todos', '#8f6fb8', ico('<path d="M5 4h4v16H5zM10 4h4v16h-4zM15.5 5l4 .8-2.7 14-4-.8"/>')],
  ['Leído', '#2f9e7a', ico('<path d="M5 12.5l4.5 4.5L19 7"/>')],
  ['Leyendo', '#4f8ae0', ico('<path d="M12 6c-2-1.500-5-2-8-1v13c3-1 6-.500 8 1 2-1.500 5-2 8-1V5c-3-1-6-.500-8 1zm0 0v13"/>')],
  ['Pendiente', '#e0689c', ico('<path d="M7 4h10v16l-5-4-5 4z"/>')],
  ['En pausa', '#d99a2b', ico('<path d="M9 6v12M15 6v12"/>')],
  ['Abandonado', '#c8505f', ico('<path d="M7 7l10 10M17 7L7 17"/>')],
  ['Descartado', '#9c96a8', ico('<circle cx="12" cy="12" r="8"/><path d="M6.500 17.500l11-11"/>')],
  ['Favoritos', '#c9a227', ico('<path d="M12 19.500S4 15 4 9.500C4 6.500 7.500 4.500 12 8c4.500-3.500 8-1.500 8 1.500 0 5.500-8 10-8 10z"/>')],
  ['Deseos', '#8d84a0', ico('<path d="M5 11h14v9H5zM4 7.500h16V11H4zM12 7.500V20M12 7.500C9 7.500 7 6 8 4.500s3 0 4 3c1-3 3-4.500 4-3s-1 3-4 3z"/>')]
];
const marks = () => `<div class="marks">${MARKS.map(([name, color, icon]) => `<button type="button" class="mark${lib.status === name ? ' on' : ''}" style="background:${color}" data-act="lib-status" data-id="${name}" aria-label="${name}" title="${name}" aria-pressed="${lib.status === name}">${icon}${lib.status === name ? `<span>${name}</span>` : ''}</button>`).join('')}</div>`;
const LIBNAV = [['biblioteca', 'Libros'], ['sagas', 'Sagas'], ['universos', 'Universos'], ['colecciones', 'Listas'], ['autores', 'Autores'], ['colaboraciones', 'Colabs']];
const libHead = on => `<nav class="libtabs">${LIBNAV.map(([p, t]) => `<a href="#/${p}" class="${p === on ? 'on' : ''}"${p === on ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
const haystack = w => [w.title, w.baseTitle, w.originalTitle, w.saga, authorFind(w), ...(w.tags || []), ...(w.genres || []), ...(w.settings || []), ...editionsOf(w).flatMap(e => [e.title, e.isbn, e.publisher])].join(' ');
function quickSearch() {
  const m = modal('Buscar en mi biblioteca', '<input type="search" placeholder="Título, autor, saga, ISBN, trope…" aria-label="Buscar en mi biblioteca"><div class="covergrid found"></div>');
  m.classList.add('top-align');
  const q = $('input', m), box = $('.found', m);
  q.oninput = () => {
    const text = norm(q.value.trim());
    const hits = text ? DB.all('work').filter(w => norm(haystack(w)).includes(text)).slice(0, 60) : [];
    box.innerHTML = hits.map(w => `<a class="coverpick" href="#/libro/${w.id}" title="${esc(w.title + ' — ' + authorsText(w))}">${workCover(w)}<small>${esc(w.title)}</small></a>`).join('') || (text ? '<p class="muted small">No hay resultados.</p>' : '');
  };
  box.onclick = e => { if (e.target.closest('a')) m.close(); };
  q.focus();
}
/* ¿Cumple la obra los filtros f? */
function libMatch(w, f) {
    if (f.status === 'Favoritos' && !w.favorite) return false;
    if (f.status === 'Deseos' && !isWish(w)) return false;
    if ([...STATUS, 'Descartado'].includes(f.status) && statusOf(w) !== f.status) return false;
    if (f.format && !matches(w, 'format', f.format)) return false;
    if (f.language && !matches(w, 'language', f.language)) return false;
    if (f.setting && !matches(w, 'setting', f.setting)) return false;
    if (f.genre && !matches(w, 'genre', f.genre)) return false;
    if (f.location && !ownedCopies(w).some(c => c.location === f.location || (c.location || '').startsWith(f.location + ' > '))) return false;
    if (f.q) {
      if (!norm(haystack(w)).includes(norm(f.q))) return false;
    }
    if (f.trope && !(w.tags || []).includes(f.trope)) return false;
    if (f.rating) {
      const n = num(w.rating);
      if (f.rating === 'none' ? n || !wasRead(w) : n < num(f.rating)) return false;
    }
    if (f.own && !ownedCopies(w).some(c => c.state === f.own)) return false;
    if (f.length) {
      const p = pagesOf(w);
      if (!p || (f.length === 's' ? p > 300 : f.length === 'm' ? p <= 300 || p > 500 : p <= 500)) return false;
    }
    if (f.year && !readingsOf(w).some(r => tomesDone(r, w).some(t => t.date.startsWith(f.year)) || (r.status === 'Leído' && (r.finish || '').startsWith(f.year)))) return false;
    return true;
}
function libResults() {
  let works = DB.all('work').filter(w => libMatch(w, lib));
  const by = { recent: (a, b) => b.created - a.created, title: (a, b) => a.title.localeCompare(b.title, 'es'), author: (a, b) => authorsText(a).localeCompare(authorsText(b), 'es'), rating: (a, b) => num(b.rating) - num(a.rating), saga: (a, b) => (a.saga || '~').localeCompare(b.saga || '~') || sagaOrder(a) - sagaOrder(b) };
  works.sort(by[lib.sort]);
  if (!works.length) return empty('Nada por aquí', 'No hay libros que coincidan.');
  const view = store.get('view', 'gallery');
  if (view === 'shelf') return `<div class="shelf">${works.map(w => `<a class="book" href="#/libro/${w.id}" title="${esc(w.title)}">${workCover(w)}</a>`).join('')}</div>`;
  if (view === 'cards') return `<div class="cards">${works.map(detailCard).join('')}</div>`;
  return grid(works);
}
const select = (key, label, options) => `<select data-lib="${key}" aria-label="${label}" style="width:auto;flex:1;min-width:120px"><option value="">${label}</option>${options.map(o => `<option${lib[key] === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
const SORTS = [['recent', 'Recientes'], ['title', 'Título A–Z'], ['author', 'Autor A–Z'], ['rating', 'Mejor valorados'], ['saga', 'Por saga']];
const VIEWS = [['gallery', '▦ Galería'], ['shelf', '▥ Estantería'], ['cards', '▤ Diario']];
const FILTER_CHIPS = [
  ['rating', 'Valoración', [['5', '★ 5'], ['4', '★ 4 o más'], ['3', '★ 3 o más'], ['none', 'Sin valorar']]],
  ['own', 'Lo tengo', [['En propiedad', 'En propiedad'], ['En preventa', 'Preventa'], ['Colaboración', 'Colaboración'], ['Prestado', 'Prestado'], ['Lista de deseos', 'Deseos']]],
  ['format', 'Formato', [[FORMATS[0], 'Físico'], [FORMATS[1], 'Ebook'], [FORMATS[2], 'Audiolibro']]],
  ['length', 'Extensión', [['s', 'Hasta 300 págs.'], ['m', '300–500'], ['l', 'Más de 500']]]
];
const filterLists = () => [
  ['genre', 'Género', uniq(allOf('work', 'genres'))], ['trope', 'Trope', uniq(allOf('work', 'tags'))],
  ['setting', 'Ambientación', uniq(allOf('work', 'settings'))], ['language', 'Idioma', uniq(DB.all('edition').map(e => e.language))],
  ['year', 'Año de lectura', uniq(finished().map(r => (r.finish || '').slice(0, 4))).sort().reverse()],
  ['location', 'Ubicación', uniq(ubicaciones().flatMap(l => l.path.split(' > ').map((_, i, a) => a.slice(0, i + 1).join(' > '))))]
];
const FILTER_KEYS = ['rating', 'own', 'format', 'length', 'genre', 'trope', 'setting', 'language', 'year', 'location'];
function filterName(key) {
  const chips = FILTER_CHIPS.find(x => x[0] === key), value = lib[key];
  if (chips) return chips[2].find(o => o[0] === value)?.[1] || value;
  return key === 'year' ? 'Leído en ' + value : value;
}
function openFilters() {
  const f = { ...lib };
  const chips = FILTER_CHIPS.map(([key, title, options]) => `<h4 class="fhead">${title}</h4><div class="chips">${options.map(([v, t]) => `<button type="button" class="chip fchip${f[key] === v ? ' on' : ''}" data-f="${key}" data-v="${esc(v)}" aria-pressed="${f[key] === v}">${esc(t)}</button>`).join('')}</div>`).join('');
  const lists = filterLists().map(([key, title, options]) => `<select data-fs="${key}" aria-label="${title}" class="${f[key] ? 'on' : ''}"><option value="">${title}</option>${options.map(o => `<option${f[key] === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`).join('');
  const m = modal('Filtros', `${chips}<h4 class="fhead">Más</h4><div class="fselects">${lists}</div><div class="between factions"><button type="button" class="linkbtn" data-clear>Limpiar</button><button type="button" class="btn primary" data-apply></button></div>`);
  $('.modal', m).classList.add('filtermodal');
  const count = () => { const n = DB.all('work').filter(w => libMatch(w, f)).length; $('[data-apply]', m).textContent = `Ver ${n} ${n === 1 ? 'libro' : 'libros'}`; };
  const paint = () => {
    $$('[data-f]', m).forEach(c => { const on = f[c.dataset.f] === c.dataset.v; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
    $$('[data-fs]', m).forEach(x => { x.value = f[x.dataset.fs]; x.classList.toggle('on', !!x.value); });
    count();
  };
  m.addEventListener('click', e => {
    const chip = e.target.closest('[data-f]');
    if (chip) { f[chip.dataset.f] = f[chip.dataset.f] === chip.dataset.v ? '' : chip.dataset.v; paint(); }
    if (e.target.closest('[data-clear]')) { FILTER_KEYS.forEach(k => f[k] = ''); paint(); }
    if (e.target.closest('[data-apply]')) { Object.assign(lib, f); m.close(); App.refresh(); }
  });
  m.addEventListener('change', e => { if (e.target.dataset.fs) { f[e.target.dataset.fs] = e.target.value; paint(); } });
  count();
}
function openViewOptions() {
  const view = store.get('view', 'gallery');
  const chip = (act, v, t, on) => `<button type="button" class="chip fchip${on ? ' on' : ''}" data-${act}="${v}" aria-pressed="${on}">${t}</button>`;
  const m = modal('Orden y vista', `<h4 class="fhead">Ordenar por</h4><div class="chips">${SORTS.map(([v, t]) => chip('sort', v, t, lib.sort === v)).join('')}</div><h4 class="fhead">Vista</h4><div class="chips">${VIEWS.map(([v, t]) => chip('show', v, t, view === v)).join('')}</div><h4 class="fhead">Tamaño de las portadas</h4><input type="range" min="100" max="230" value="${store.get('size', 150)}" aria-label="Tamaño de las portadas" style="width:100%">`);
  m.addEventListener('click', e => {
    const b = e.target.closest('[data-sort], [data-show]'); if (!b) return;
    if (b.dataset.sort) lib.sort = b.dataset.sort; else store.set('view', b.dataset.show);
    m.close(); App.refresh();
  });
  $('input', m).oninput = e => { store.set('size', +e.target.value); document.documentElement.style.setProperty('--cover', e.target.value + 'px'); App.refresh(); };
}
/* Elegir de golpe varios libros leídos como favoritos. */
function addFavorites() {
  const chosen = new Set();
  const read = DB.all('work').filter(w => !w.favorite && readCount([w])).sort((a, b) => num(b.rating) - num(a.rating) || a.title.localeCompare(b.title, 'es'));
  const m = modal('Añadir favoritos', `<input type="search" placeholder="Buscar entre tus leídos…" aria-label="Buscar libro"><div class="covergrid favpick"></div><div class="actions"><button type="button" class="btn" data-close>Cancelar</button><button type="button" class="btn primary" data-save></button></div>`);
  const q = $('input', m), grid = $('.favpick', m), save = $('[data-save]', m);
  const label = () => { save.textContent = chosen.size ? `Añadir ${chosen.size}` : 'Añadir'; save.disabled = !chosen.size; };
  const draw = () => {
    grid.innerHTML = read.filter(w => norm(titlesOf(w) + ' ' + authorFind(w) + ' ' + (w.saga || '')).includes(norm(q.value))).map(w => `<label class="coverpick" title="${esc(w.title)}"><input type="checkbox" value="${esc(w.id)}" aria-label="${esc(w.title)}"${chosen.has(w.id) ? ' checked' : ''}>${workCover(w)}<small>${esc(w.title)}${num(w.rating) ? ' · ★ ' + String(num(w.rating)).replace('.', ',') : ''}</small></label>`).join('') || '<p class="muted small">No hay libros leídos que añadir.</p>';
  };
  q.oninput = draw;
  grid.addEventListener('change', e => { e.target.checked ? chosen.add(e.target.value) : chosen.delete(e.target.value); label(); });
  save.onclick = () => { for (const id of chosen) DB.put({ ...DB.get(id), favorite: true }); m.close(); App.refresh(); toast(chosen.size === 1 ? 'Añadido a favoritos.' : chosen.size + ' añadidos a favoritos.'); };
  draw(); label();
}
V.biblioteca = () => {
  const active = FILTER_KEYS.filter(k => lib[k]);
  return `${libHead('biblioteca')}${marks()}<div class="small muted">${DB.all('work').length} obras · ${DB.all('edition').length} ediciones · ${DB.all('copy').filter(c => !['Lista de deseos', 'En preventa', 'Vendido', 'Regalado', 'Perdido', 'Devuelto', 'Colaboración'].includes(c.state)).length} ejemplares</div>
  <div class="row section libsearch"><input data-lib="q" value="${esc(lib.q)}" placeholder="Buscar título, autor, ISBN, etiqueta…" aria-label="Buscar en mi biblioteca"></div>
  <div class="libbar"><button type="button" class="btn small${active.length ? ' primary' : ''}" data-act="lib-filters">☰ Filtros${active.length ? ' · ' + active.length : ''}</button><button type="button" class="btn small" data-act="lib-view">${SORTS.find(x => x[0] === lib.sort)?.[1]} ▾</button></div>
  ${active.length ? `<div class="chips activef">${active.map(k => `<button type="button" class="chip on" data-act="lib-drop" data-id="${k}" aria-label="Quitar ${esc(filterName(k))}">${esc(filterName(k))} ✕</button>`).join('')}</div>` : ''}
  ${lib.status === 'Favoritos' ? `<div class="favadd">${btn('add-favs', '＋ Añadir', '', 'small')}</div>` : ''}
  <div id="libResults" class="${lib.status === 'Favoritos' ? 'nofav' : ''}">${libResults()}</div>`;
};

/* ---------- Ficha del libro ---------- */
const TABS = [['info', 'Información'], ['ediciones', 'Ediciones y lecturas'], ['diario', 'Diario'], ['notas', 'Citas y notas'], ['valoracion', 'Valoración']];
const fact = (label, value) => value ? `<div class="fact"><small>${label}</small><strong>${esc(value)}</strong></div>` : '';
const noteHTML = (n, withBook) => `<div class="item notecard"><div class="body"><div class="between tiny muted"><span>${esc(n.kind)} · ${fdate(n.date)}${n.page ? ' · pág./cap. ' + esc(n.page) : ''}${withBook && DB.get(n.workId) ? ` · <a href="#/libro/${n.workId}/diario">${esc(DB.get(n.workId).title)}</a>` : ''}</span><span class="row">${btn('edit-note', '✎', n.id, 'small')}${btn('del-note', '🗑', n.id, 'small')}</span></div><div class="pre ${n.kind === 'Cita' ? 'quote' : ''}">${esc(n.text)}</div></div></div>`;
/* Resumen de sesiones: portada, barra con el tramo leído y páginas, agrupado por día. */
const sessionEntry = s => ({ date: s.date, created: s.created, s, reading: DB.get(s.readingId), workId: s.workId, pages: num(s.pages), minutes: num(s.minutes), note: s.note, from: s.fromPct, to: s.toPct });
function finishEntries() {
  const logged = new Set(DB.all('session').map(s => s.readingId));
  return rawFinished().filter(r => r.finish && !logged.has(r.id)).map(r => ({ date: r.finish, created: r.created, reading: r, workId: r.workId, pages: num((DB.get(r.editionId) || r.snapshot)?.pages), from: 0, to: 100 }));
}
/* Empezado y Finalizado en su día; En pausa y Abandonado en la última entrada de la lectura. */
function readingTags(x) {
  const r = x.reading; if (!r?.id) return '';
  const days = DB.where('session', 'readingId', r.id).map(s => s.date).sort();
  if (!days.length) days.push(r.finish);
  const first = days.includes(r.start) ? r.start : days[0], last = days[days.length - 1];
  const tag = (cls, text) => `<span class="dtag ${cls}">${text}</span>`;
  return (r.start && x.date === first ? tag('start', 'Empezado') : '')
    + (r.status === 'Leído' && x.date === (days.includes(r.finish) ? r.finish : last) ? tag('done', 'Finalizado') : '')
    + (r.status === 'En pausa' && x.date === last ? tag('pause', 'En pausa') : '')
    + (r.status === 'Abandonado' && x.date === last ? tag('drop', 'Abandonado') : '');
}
function entryHTML(x, tags = '') {
  const w = DB.get(x.workId), total = x.reading ? totalOf(x.reading) : 0;
  let { from, to } = x;
  if (to === undefined && x.pages && x.reading?.unit === 'pages' && total) { from = 0; to = Math.min(100, x.pages / total * 100); }
  const delta = to === undefined ? null : Math.max(0, Math.round(to - from));
  return `<div class="entry"><a href="#/libro/${w.id}/diario" class="thumb">${x.reading ? coverOfReading(x.reading) : workCover(w)}</a><div class="body"><h4>${esc(w.title)} ${tags}</h4>${delta === null ? '' : `<div class="progress"><div class="bar"><i style="margin-left:${from}%;width:${Math.max(1.5, to - from)}%"></i></div><b>+${delta} %</b></div>`}<div class="small muted">${[x.pages && '+' + x.pages + ' pág.', x.minutes && hm(x.minutes)].filter(Boolean).join(' · ') || 'Sesión'}</div>${x.note ? `<div class="small pre">${esc(x.note)}</div>` : ''}</div>${x.s ? `<span class="row" style="flex-wrap:nowrap;gap:4px">${btn('edit-session', '✎', x.s.id, 'small')}${btn('del-session', '🗑', x.s.id, 'small')}</span>` : ''}</div>`;
}
function feed(entries, years = false) {
  const sorted = entries.sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  let last = '', lastYear = '';
  const seen = new Set(), tags = sorted.map(x => { const key = x.reading?.id + x.date; if (seen.has(key)) return ''; seen.add(key); return readingTags(x); });
  return sorted.map((x, i) => {
    // Con un solo libro ese día la etiqueta va junto a la fecha; con varios, junto a cada libro.
    const alone = sorted.filter(y => y.date === x.date).every(y => y.reading?.id === x.reading?.id);
    const year = x.date.slice(0, 4), title = years && year !== lastYear ? `<h3 class="yearhead">${year}</h3>` : '';
    lastYear = year;
    const day = new Date(x.date + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
    const head = x.date !== last ? `<h4 class="day">${day[0].toUpperCase() + day.slice(1)} ${alone ? sorted.map((y, k) => y.date === x.date ? tags[k] : '').join('') : ''}</h4>` : '';
    last = x.date;
    // Cada día va en su propia caja.
    const open = head ? '<div class="dayg">' : '', close = sorted[i + 1]?.date !== x.date ? '</div>' : '';
    return title + open + head + entryHTML(x, alone ? '' : tags[i]) + close;
  }).join('');
}

/* «3 – 9 nov 2025»: no repite el mes ni el año si coinciden. */
function spanText(a, b) {
  if (!a || !b || a === b) return fdate(b || a);
  const cut = a.slice(0, 7) === b.slice(0, 7) ? { day: 'numeric' } : a.slice(0, 4) === b.slice(0, 4) ? { day: 'numeric', month: 'short' } : null;
  return `${cut ? new Date(a + 'T12:00').toLocaleDateString('es-ES', cut) : fdate(a)} – ${fdate(b)}`;
}
const TL_ICONS = { book: svg('<path d="M12 6.5c-2-1.5-5-2-8.5-2v13.5c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V4.5c-3.5 0-6.5.5-8.5 2zM12 6.5V20"/>'), bag: svg('<path d="M5 8h14l1 12H4zM9 8V6a3 3 0 0 1 6 0v2"/>'), star: svg('<path d="M7 4v3M17 4v3M4 9h16M5 6h14v14H5z"/>') };
/* Lecturas, ejemplares y publicación de un libro, de lo más nuevo a lo más antiguo; lo que no tiene fecha, al final. */
function bookEvents(w) {
  const readings = readingsOf(w).filter(r => r.status !== 'Pendiente'), done = readings.filter(r => r.status === 'Leído'), last = done[done.length - 1], out = [];
  const format = e => e ? isDigital(e) ? e.format : e.binding || e.format : '', kinds = uniq(readings.map(r => format(DB.get(r.editionId) || r.snapshot))).length > 1 || editionsOf(w).length > 1;
  readings.forEach((r, i) => {
    const e = DB.get(r.editionId) || r.snapshot, what = kinds && e ? [e.language, format(e)].filter(Boolean).join(' · ') : '', live = inProgress(r.status);
    const small = l => l.filter(Boolean).map(t => `<small>${t}</small>`).join('');
    if (live) return out.push({ icon: 'book', now: r.status === 'Leyendo', sort: '9' + (r.start || ''), when: r.start ? 'Desde el ' + fdate(r.start) : 'Ahora', title: r.status + (i ? ` · ${i + 1}.ª vez` : ''),
      body: `<div class="bar"><i style="width:${percent(r)}%"></i></div>${small([progressText(r), esc(what)])}${noDuration(r)}<div class="evbtns">${btn('reading-session', '＋ Sesión', r.id, 'small primary')}</div>` });
    if (r.status === 'Leído') {
      const days = r.start && r.finish ? Math.round((Date.parse(r.finish) - Date.parse(r.start)) / 864e5) + 1 : 0, again = done.indexOf(r) > 0;
      return out.push({ icon: 'book', sort: r.finish || '', when: spanText(r.start, r.finish), title: (again ? 'Releído' : 'Leído') + (days > 0 ? days === 1 ? ' en un día' : ` en ${days} días` : ''), stars: num(r.rating) || (done.length === 1 ? num(w.rating) : 0),
        body: small([esc(what), r === last && (w.emotions || []).map(esc).join(' · ')]) });
    }
    const end = abandonedOn(r);
    out.push({ icon: 'book', sort: end || r.start || '', when: fdate(end || r.start), title: r.status + (percent(r) ? ` al ${Math.round(percent(r))} %` : ''), stars: num(r.rating), body: small([esc(what)]) });
  });
  const copies = editionsOf(w).flatMap(e => copiesOf(e).map(c => ({ c, e })));
  for (const { c, e } of copies) {
    const s = c.state, about = [e.language, format(e), e.publisher, (e.published || '').slice(0, 4) || e.year, isDigital(e) && c.platform, num(e.pages) && e.pages + ' págs.'].filter(Boolean).join(' · ');
    const title = { 'En preventa': 'Comprado en preventa', Colaboración: 'Recibido en colaboración', Prestado: 'Me lo prestaron', Devuelto: 'Me lo prestaron', 'Lista de deseos': 'En mi lista de deseos' }[s] || 'Adquirido';
    const date = s === 'En preventa' ? c.preordered : c.bought;
    out.push({ icon: 'bag', sort: date || '', when: fdate(date), title, tag: ['Vendido', 'Regalado', 'Perdido', 'Devuelto'].includes(s) ? s : c.collab && s !== 'Colaboración' ? 'Colaboración' : '', cover: coverHTML(w.title, coverOf(e) || coverOf(mainEdition(w))),
      body: `<small>${esc(about)}</small>${s === 'En preventa' ? `<small>${releaseOf(c).label}</small>` : c.preordered ? `<small>Preventa: ${fdate(c.preordered)}</small>` : ''}` });
  }
  // Sin ejemplar propio, la fecha de publicación no saldría en ningún otro sitio.
  const main = mainEdition(w);
  if (main && published(main) && copies.every(x => x.c.state === 'Lista de deseos')) {
    const day = main.published, future = day ? day > today() : num(main.year) > num(today().slice(0, 4));
    out.push({ icon: 'star', sort: day || main.year + '-00', when: String(published(main)), title: future ? 'Sale a la venta' : 'Publicado', body: copies.length ? '' : `<small>${esc([main.language, format(main), main.publisher, num(main.pages) && main.pages + ' págs.'].filter(Boolean).join(' · '))}</small>` });
  }
  out.sort((a, b) => b.sort.localeCompare(a.sort) || (b.icon === 'book') - (a.icon === 'book'));
  const state = statusOf(w);
  if (!readings.length && state === 'Descartado') out.unshift({ icon: 'book', when: '', title: 'Descartado', body: '<small>Ya no está entre tus próximas lecturas.</small>' });
  else if (!readings.length) out.unshift({ icon: 'book', when: 'Ahora', title: 'Todavía sin empezar', body: isOut(w) && !isPreorder(w) ? `<div class="evbtns">${btn('add-reading', 'Empezar a leer', w.id, 'small primary')}</div>` : '' });
  return out;
}
function bookStory(w) {
  const all = bookEvents(w), shown = all.length > 5 ? all.slice(0, 4) : all;
  return `<h4 class="ihead">Mi historia con este libro</h4><div class="tl">${shown.map(x => `<div class="ev${x.now ? ' now' : ''}"><i>${TL_ICONS[x.icon]}</i><div>${x.when || x.title !== 'Descartado' ? `<div class="evdate">${x.when || 'Sin fecha'}</div>` : ''}<b>${x.title}</b>${x.stars ? stars(x.stars) : ''}${x.tag ? `<span class="evtag">${esc(x.tag)}</span>` : ''}${x.body}</div>${x.cover || ''}</div>`).join('')}</div>${shown.length < all.length ? `<a class="tlmore" href="#/libro/${w.id}/ediciones" data-replace>Ver todo (${all.length})</a>` : ''}`;
}
const tabs = {
  info: w => {
    const chips = (list, cls) => (list || []).map(t => `<span class="tchip ${cls}">${esc(t)}</span>`).join('');
    const tagline = chips(w.genres, 'g') + chips(w.tags, 't') + chips(w.settings, 's');
    const legend = [w.genres?.length && '<span class="g">género</span>', w.tags?.length && '<span class="t">trope</span>', w.settings?.length && '<span class="s">ambientación</span>'].filter(Boolean).join('');
    const lists = DB.all('collection').filter(c => collectionItems(c).some(x => x.w.id === w.id)), fold = (title, text) => `<details class="fline"><summary><b>${title}</b><span></span></summary><div class="pre">${esc(text)}</div></details>`;
    return `<div class="binfo">${bookStory(w)}
    ${tagline ? `<h4 class="ihead">Etiquetas</h4><div class="chips">${tagline}</div><div class="tlegend">${legend}</div>` : ''}
    ${connBlock('w:' + w.id)}
    <div class="flines">${w.synopsis ? fold('Sinopsis', w.synopsis.replace(/<[^>]+>/g, '')) : ''}${w.characters ? fold('Personajes favoritos', w.characters) : ''}
    <div class="fline"><div class="frow"><b>Mis listas</b>${ownedCopies(w).length ? `<button type="button" class="linkbtn" data-act="list-add" data-id="${w.id}">＋ Añadir a una lista</button>` : lists.length ? '' : '<span>Todavía en ninguna</span>'}</div>${lists.length ? `<div class="chips">${lists.map(c => `<a class="chip" href="#/colecciones/${c.id}">${esc(c.name)}</a>`).join('')}</div>` : ''}</div></div>
    <div class="between section">${btn('del-work', 'Eliminar obra', w.id, 'danger')}</div></div>`;
  },
  ediciones: w => {
    const main = mainEdition(w), readings = readingsOf(w), editions = editionsOf(w);
    const base = w.baseTitle || w.title, titleOf = e => e.title || base;
    const titles = uniq([w.title, ...editions.map(titleOf)]).length > 1, covers = uniq(editions.map(coverOf)).length > 1;
    const picks = e => (!covers ? '' : coverOf(e) && coverOf(e) === coverOf(main) ? (main.id === e.id ? '<span class="chip on">★ Portada</span>' : '') : coverOf(e) ? btn('main-edition', 'Usar portada', e.id, 'small') : '')
      + (!titles ? '' : titleOf(e) === w.title ? '<span class="chip on">★ Título</span>' : btn('main-title', 'Usar título', e.id, 'small'));
    const readingCard = r => {
      const n = readings.indexOf(r) + 1;
      const e = DB.get(r.editionId) || r.snapshot;
      return `<div class="item readingitem"><div class="body"><div class="between"><b>Lectura ${n}</b><span class="chip">${r.status}</span></div>${DB.get(r.editionId) ? '' : `<div class="small muted">${esc(editionLabel(e))}${r.snapshot ? ' (ya no está en tu colección)' : ''}</div>`}<div class="small muted">${[r.start && 'Inicio ' + fdate(r.start), r.finish && 'Fin ' + fdate(r.finish), r.status === 'Abandonado' && abandonedOn(r) && 'Abandonado el ' + fdate(abandonedOn(r))].filter(Boolean).join(' · ')}</div><div class="bar"><i style="width:${percent(r)}%"></i></div><div class="small muted">${progressText(r)}</div>${noDuration(r)}<div class="rrate" data-reading="${r.id}">${rateHTML('reading-' + r.id, r.rating)}</div>${r.review ? `<div class="pre small">${esc(r.review)}</div>` : ''}<div class="row" style="margin-top:8px">${btn('reading-session', '＋ Sesión', r.id, 'small')}${btn('edit-reading', 'Actualizar', r.id, 'small')}${btn('del-reading', 'Eliminar', r.id, 'small danger')}</div></div></div>`;
    };
    const under = list => list.length ? `<div class="readings">${list.map(readingCard).join('')}</div>` : '';
    const loose = readings.filter(r => !editions.some(e => e.id === r.editionId));
    return `<div class="row">${btn('add-reading', '＋ Nueva lectura', w.id, 'primary')}${btn('find-editions', '🔎 Buscar ediciones', w.id)}${btn('add-edition', '＋ Edición a mano', w.id)}</div><div class="section"></div>` + (editions.map(e => `<div class="item">${coverHTML(titleOf(e), coverOf(e))}<div class="body"><b>${esc(titleOf(e))}</b><div class="small muted">${esc(editionLabel(e))}</div><div class="small muted">${esc([published(e) && 'Publicado: ' + published(e), e.binding, e.pages && e.pages + ' págs.', e.minutes && hhmm(e.minutes) + ' h', e.isbn && 'ISBN ' + e.isbn, e.translator && 'Trad. ' + e.translator, e.illustrator && 'Ilustr. ' + e.illustrator, e.narrator && 'Narra ' + e.narrator].filter(Boolean).join(' · '))}</div>
      ${copiesOf(e).map((c, i) => `<div class="fact" style="margin-top:8px"><div class="between"><span><small>Ejemplar ${i + 1}</small><strong>${esc(c.state)}${c.platform && isDigital(e) ? ' · ' + esc(c.platform) : ''}${c.condition && !isDigital(e) ? ' · ' + esc(c.condition) : ''}</strong></span><span class="row">${btn('edit-copy', '✎', c.id, 'small')}${btn('del-copy', '🗑', c.id, 'small')}</span></div>${c.location && !isDigital(e) ? `<div class="small">📍 ${esc(c.location)}${c.position ? ' · ' + esc(c.position) : ''}</div>` : ''}${c.loanTo && !c.loanBack ? `<div class="small">🤝 Prestado a ${esc(c.loanTo)} ${fdate(c.loanDate)}</div>` : ''}${c.tags?.length ? `<div class="chips" style="margin-top:5px">${c.tags.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}${c.notes ? `<div class="small pre muted">${esc(c.notes)}</div>` : ''}${c.photos?.length ? `<div class="thumbs" style="margin-top:6px">${c.photos.map(p => `<figure><img src="${esc(safeSrc(p))}" alt="Foto del ejemplar" data-photo></figure>`).join('')}</div>` : ''}</div>`).join('')}
      <div class="row" style="margin-top:9px">${btn('add-copy', '＋ Ejemplar', e.id, 'small')}${btn('edit-edition', 'Editar', e.id, 'small')}${picks(e)}${btn('del-edition', 'Eliminar edición', e.id, 'small danger')}</div></div></div>` + under(readings.filter(r => r.editionId === e.id))).join('') || empty('Sin ediciones', 'Añade la edición que tengas o la que quieras leer.'))
      + (loose.length ? `<h4 class="ihead">Lecturas sin edición</h4>${under(loose)}` : '');
  },
  diario: w => {
    const sessions = DB.where('session', 'workId', w.id).sort((a, b) => b.date.localeCompare(a.date));
    return `<div class="row">${btn('session', '＋ Sesión', w.id, 'primary')}${btn('timer', '⏱ Cronómetro', w.id)}</div><div class="section"></div>${feed(sessions.map(sessionEntry), true) || '<p class="muted small">Todavía no hay sesiones.</p>'}`;
  },
  notas: w => {
    const notes = DB.where('note', 'workId', w.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return `<div class="row">${btn('add-note', '＋ Cita o nota', w.id, 'primary')}</div><div class="section"></div>${notes.map(n => noteHTML(n)).join('') || '<p class="muted small">Todavía no hay anotaciones.</p>'}`;
  },
  valoracion: w => {
    const felt = w.emotions || [], name = x => x.slice(x.indexOf(' ') + 1);
    return `<div class="valora" data-work="${w.id}">${ratingBlock(w)}
    <div class="vbox"><h3>¿Qué has sentido?</h3><div class="huellas">${uniq([...EMOTIONS, ...felt]).map(x => `<button type="button" data-act="emotion" data-id="${w.id}" data-v="${esc(x)}" aria-pressed="${felt.includes(x)}" aria-label="${esc(name(x))}" title="${esc(name(x))}"><i>${esc(x.split(' ')[0])}</i><span>${esc(name(x))}</span></button>`).join('')}</div><p class="huellanames" aria-live="polite">${felt.map(x => esc(name(x))).join(' · ') || 'Toca las que quieras'}</p></div>
    ${textFold(w, 'review', 'Mi reseña', '<path d="M20 4c-7 0-12 4-13 12l-3 4M7 16c6 1 11-3 13-12M9 13h6"/>')}${textFold(w, 'note', 'Notas personales', '<path d="M6 4h12v16H6zM9 4v16M12 9h3M12 13h3"/>')}
    <p class="tiny muted">Los textos se guardan solos al salir del recuadro. La valoración se rellena sola con tu primera lectura; aquí puedes cambiarla.</p></div>`;
  }
};
/* Reseña y notas: plegadas al entrar; si tienen texto, la caja va en color y enseña el principio. */
const openFolds = new Set();
const foldPreview = text => String(text || '').trim().replace(/\s+/g, ' ').slice(0, 140) || 'Sin escribir todavía';
function textFold(w, key, title, icon) {
  const text = w[key] || '';
  return `<details class="tfold${text.trim() ? ' has' : ''}" data-fold="${w.id}|${key}"${openFolds.has(w.id + '|' + key) ? ' open' : ''}><summary><span class="tficon">${ico(icon)}</span><span class="tfmid"><b>${title}</b><small>${esc(foldPreview(text))}</small></span><span class="tfchev" aria-hidden="true">▾</span></summary><textarea data-text="${key}" data-id="${w.id}" rows="6" aria-label="${title}">${esc(text)}</textarea></details>`;
}
/* La valoración: una fila para la obra o, en un recopilatorio, una por libro. */
function ratingBlock(w) {
  const vols = volumesOf(w), each = byVolumes(w);
  const modes = vols.length ? `<div class="chips ratemode">${[['work', 'Obra'], ['vols', 'Volúmenes']].map(([v, t]) => `<button type="button" class="chip${(v === 'vols') === each ? ' on fchip' : ' fchip'}" data-act="rate-mode" data-id="${w.id}" data-v="${v}" aria-pressed="${(v === 'vols') === each}">${t}</button>`).join('')}</div>` : '';
  const said = num(w.rating) ? String(num(w.rating)).replace('.', ',') + ' de 5' : 'Sin valorar';
  return `<div class="vbox"><h3>Mi valoración</h3>${modes}${each
    ? vols.map(n => `<div class="tomerow"><b>#${showNumber(n)}</b>${rateHTML('vol:' + n, w.volRatings?.[n])}</div>`).join('') + (num(w.rating) ? `<p class="vsaid">Media del volumen: ${said}</p>` : '')
    : `<div class="vstars">${rateHTML('work', w.rating)}</div><p class="vsaid">${said}</p>`}</div>`;
}
V.libro = (id, tab = 'info') => {
  const w = DB.get(id);
  if (!w) return empty('Este libro ya no está', '', '<a class="btn" href="#/biblioteca">Volver a la biblioteca</a>');
  if (tab === 'lecturas') tab = 'ediciones';
  if (!tabs[tab]) tab = 'info';
  return `<a class="small" href="#/biblioteca">← Biblioteca</a><div class="bhead section">${btn('edit-work', '✎', w.id, 'small round')}${workCover(w)}<div class="bmain"><h2>${esc(w.title)}</h2>${w.originalTitle && norm(w.originalTitle) !== norm(w.title) ? `<div class="borig">${esc(w.originalTitle)}</div>` : ''}<div class="bauthor">${(w.authors || []).map(a => `<a href="#/autores/${encodeURIComponent(a)}">${esc(a)}</a>`).join(', ') || 'Autor desconocido'}</div>${w.saga ? `<button type="button" class="sagalink" data-act="saga" data-id="${esc(norm(w.saga))}">${esc(w.saga)}${numberLabel(w) ? ' ' + esc(numberLabel(w)) : ''}</button>` : ''}<div class="ratefav">${stars(w.rating)}<button type="button" class="heart${w.favorite ? ' on' : ''}" data-act="favorite" data-id="${w.id}" aria-pressed="${!!w.favorite}" aria-label="${w.favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}">${w.favorite ? '♥' : '♡'}</button></div><div class="chips statusrow"><span class="chip on">${statusOf(w)}</span>${discardBtn(w)}${isWish(w) ? '<span class="chip">En lista de deseos</span>' : ''}${statusOf(w) === 'Leyendo' ? shareBtn('reading', readingsOf(w).filter(r => r.status === 'Leyendo').pop().id) : readingsOf(w).some(r => r.status === 'Leído') ? shareBtn('finished', readingsOf(w).filter(r => r.status === 'Leído').sort(byFinish).pop().id) : ''}</div>${ownButtons(w)}</div></div>${collabPanel(w)}
  <div class="tabs">${TABS.map(([k, t]) => `<a class="${k === tab ? 'on' : ''}" href="#/libro/${w.id}/${k}" data-replace>${t}</a>`).join('')}</div>${tabs[tab](w)}`;
};

/* ---------- Colecciones y autores ---------- */
function collectionCovers(c) {
  const items = collectionItems(c).slice(0, 5);
  return items.length ? `<div class="colcovers">${items.map(({ w, e }) => `<div title="${esc(w.title)}">${coverHTML(w.title, coverOf(e))}</div>`).join('')}</div>` : '<div class="small muted">Todavía sin libros.</div>';
}
V.colecciones = id => {
  const c = id && DB.get(id);
  const copyCard = ({ c: copy, e, w }) => `<a class="book" href="#/libro/${w.id}/ediciones">${coverHTML(w.title, coverOf(e))}<h4 title="${esc(w.title)}">${esc(w.title)}</h4><div class="sub">${esc([e.language, e.publisher].filter(Boolean).join(' · ') || e.format)}</div><div class="sub">${stars(w.rating) || esc(copy.state)}</div></a>`;
  if (c) { const items = collectionItems(c); return `<a class="small" href="#/colecciones">← Listas</a><div class="between section"><div><div class="eyebrow">${c.smart ? 'Lista inteligente' : 'Lista'}</div><h2>${esc(c.name)}</h2><div class="muted">${esc(c.description)}</div></div><div class="row">${items.length ? shareBtn('list', c.id) : ''}${c.smart ? '' : btn('pick', '＋ Elegir ejemplares', c.id, 'primary')}${btn('edit-collection', 'Editar', c.id)}${btn('del-collection', 'Eliminar', c.id, 'danger')}</div></div>${items.length ? `<div class="grid">${items.map(copyCard).join('')}</div>` : empty('Colección vacía', c.smart && c.field === 'tag' ? 'Pon esa etiqueta en un ejemplar: ficha → Ediciones → ✎ del ejemplar.' : '')}`; }
  return `${libHead('colecciones')}<div class="row section">${btn('new-collection', '＋ Nueva lista', '', 'primary')}</div><div class="cards section">${DB.all('collection').map(c => `<a href="#/colecciones/${c.id}" class="panel" style="text-decoration:none;color:inherit;border-top:7px solid ${esc(c.color)}"><h3>${esc(c.name)}</h3><div class="small muted">${collectionItems(c).length} ejemplares${c.smart ? ' · inteligente' : ''}</div>${collectionCovers(c)}</a>`).join('')}</div>${DB.all('collection').length ? '' : empty('Crea tu primera colección', 'Lecturas de verano, para releer, literatura vasca…')}`;
};
const SAGA_FILTERS = [['', 'Todas'], ['new', 'Sin empezar'], ['started', 'Empezadas'], ['uptodate', 'Al día'], ['done', 'Terminadas'], ['dropped', 'Abandonadas']];
let sagaFilter = '';
function sagaInfo(key) {
  const books = sagaBooks(key), name = books[0].saga;
  const covered = coveredTomes(books), main = books.filter(w => !isExtra(w)), counted = main.length ? main : books;
  // Los extras de un recopilatorio no suman al total (salvo que la saga solo tenga extras).
  const inside = w => volumesOf(w).filter(n => !main.length || !extraNumber(n));
  const isRead = w => wasRead(w) || (volumesOf(w).length ? inside(w).every(n => covered.has(n)) : String(w.sagaNumber ?? '') !== '' && covered.has(num(w.sagaNumber)));
  // Cada número de la saga cuenta una vez, venga suelto o dentro de un recopilatorio.
  const slots = new Map();
  for (const w of counted) {
    const vols = inside(w);
    for (const n of vols.length ? vols : [String(w.sagaNumber ?? '').trim() === '' ? w.id : num(w.sagaNumber)]) slots.set(n, !!slots.get(n) || covered.has(n) || (!vols.length && wasRead(w)));
  }
  const read = [...slots.values()].filter(Boolean).length, total = Math.max(sagaTotal(name), slots.size);
  const pending = counted.some(w => isOut(w) && !isRead(w));
  // «Terminada» solo si se ha confirmado. Si después aparece otro libro, se desmarca sola.
  const saved = sagaRecord(name), closed = num(saved.closed) >= total, dropped = !!saved.dropped;
  const state = dropped ? 'dropped' : !read ? 'new' : pending ? 'started' : closed && read >= total ? 'done' : 'uptodate';
  return { key, books, name, read, total, pending, state, isRead, closed, dropped };
}
function sagaCard({ key, books, name, read, total, state, pending, isRead }) {
  const [cls, icon, label] = { dropped: ['dropped', '✕', 'Abandonada'], started: ['pending', '•••', 'Con libros pendientes'], done: ['done', '✓', 'Terminada'], uptodate: ['uptodate', '✓', 'Al día'], new: pending ? ['pending', '•••', 'Sin empezar'] : ['uptodate', '✓', 'Al día'] }[state];
  const front = books.find(w => isOut(w) && !isRead(w)) || books[0];
  const pile = [front, ...books.filter(w => w !== front)].slice(0, 3);
  return `<button class="saga" data-act="saga" data-id="${esc(key)}" aria-label="${esc(name)}: ${read} de ${total} leídos. ${label}"><div class="stackc">${pile.map(w => `<div>${workCover(w)}</div>`).join('')}<span class="state ${cls}"><i>${icon}</i>${read} / ${total}</span></div><span class="sname">${esc(name)}</span></button>`;
}
/* Una sola vez: las que antes salían como terminadas sin haberlo confirmado. */
function sagaReview(all) {
  if (DB.get('pref-sagareview')) return '';
  const doubt = all.filter(x => x.state === 'uptodate' && x.read >= x.total && sagaRecord(x.name).asked !== x.total);
  if (!doubt.length) return '';
  return `<div class="panel section review"><h4>Repasa tus sagas</h4><p class="small muted">Las has leído enteras hasta ahora y aparecen «Al día». Marca solo las que ya estén terminadas de verdad. Podrás cambiarlo cuando quieras.</p><div class="reviewlist">${doubt.map(x => `<label class="row small"><input type="checkbox" data-closed="${esc(x.key)}"> ${esc(x.name)} <span class="muted">${x.read}/${x.total}</span></label>`).join('')}</div><div class="actions">${btn('saga-review', 'Guardar', '', 'primary')}</div></div>`;
}
V.sagas = () => {
  const all = uniq(DB.all('work').map(w => w.saga && norm(w.saga))).sort().map(sagaInfo);
  const shown = all.filter(x => !sagaFilter || x.state === sagaFilter);
  return `${libHead('sagas')}${sagaReview(all)}<div class="between section"><h3>${shown.length} ${shown.length === 1 ? 'saga' : 'sagas'}</h3>${all.length ? `<select data-sagafilter aria-label="Filtrar sagas" class="minifilter">${SAGA_FILTERS.map(([v, t]) => `<option value="${v}"${sagaFilter === v ? ' selected' : ''}>${t}</option>`).join('')}</select>` : ''}</div>${shown.length ? `<div class="sagas">${shown.map(sagaCard).join('')}</div>` : `<p class="muted small">${all.length ? 'No hay sagas en este filtro.' : 'Indica la saga en la ficha de un libro y aparecerá aquí.'}</p>`}`;
};
/* Círculo con las iniciales: siempre el mismo color para la misma persona. */
const AUTHOR_TONES = ['#8a63b8', '#d9679b', '#6f90cf', '#b07cc9', '#c77f6a', '#5f9d95'];
function initials(name) {
  const words = String(name).split(/[\s.,·]+/).filter(x => /[\p{L}\p{N}]/u.test(x) && !/^(jr|sr|ii|iii)$/i.test(x)).map(x => x.replace(/^[^\p{L}\p{N}]+/u, ''));
  if (!words.length) return '?';
  return ([...words[0]][0] + (words.length > 1 ? [...words[words.length - 1]][0] : '')).toUpperCase();
}
const avatar = name => `<i class="avatar" aria-hidden="true" style="--tone:${AUTHOR_TONES[[...norm(name)].reduce((a, c) => (a * 31 + c.codePointAt(0)) % 9973, 7) % 6]}">${esc(initials(name))}</i>`;
const books = n => `${n} ${n === 1 ? 'libro' : 'libros'}`;
const oneDecimal = x => (Math.round(x * 10) / 10).toString().replace('.', ',');
/* Cada tomo cuenta una vez, venga suelto o en un recopilatorio. */
function authorSummary(name, works) {
  const slots = new Map(), mark = (k, done) => slots.set(k, !!slots.get(k) || done);
  let last = '';
  for (const w of works) {
    const reads = readingsOf(w), vols = volumesOf(w), tome = n => norm(w.saga) + '#' + n;
    if (vols.length) { const done = new Set(reads.flatMap(r => tomesDone(r, w).map(t => t.n))); vols.forEach(n => mark(tome(n), done.has(n))); }
    else mark(w.saga && String(w.sagaNumber ?? '').trim() !== '' ? tome(num(w.sagaNumber)) : w.id, reads.some(r => r.status === 'Leído'));
    for (const r of reads) for (const d of [r.finish, ...DB.where('session', 'readingId', r.id).map(s => s.date)]) if (d && d > last) last = d;
  }
  const notes = works.map(w => num(w.rating)).filter(Boolean);
  return { name, works, total: slots.size, read: [...slots.values()].filter(Boolean).length, avg: notes.length ? notes.reduce((a, b) => a + b) / notes.length : 0, last, info: authorRecord(name) || {} };
}
function authorList() {
  const people = new Map();
  for (const w of DB.all('work')) for (const p of peopleOf(w)) { const k = norm(p); if (!people.has(k)) people.set(k, [p, []]); people.get(k)[1].push(w); }
  return [...people.values()].map(([p, l]) => authorSummary(p, l));
}
const authorsUI = { q: '', sort: 'az', gender: '', nation: '', unread: false };
const AUTHOR_SORTS = [['az', 'A–Z'], ['read', 'Más leídos'], ['rating', 'Mejor valorados'], ['last', 'Última lectura']];
const starAvg = a => a.avg ? `<span class="gold">★ ${oneDecimal(a.avg)}</span>` : '';
const readText = a => !a.read ? books(a.total) + ' sin leer' : a.read === a.total ? `${a.read} ${a.read === 1 ? 'leído' : 'leídos'}` : `${a.read} de ${a.total} leídos`;
const authorLink = name => '#/autores/' + encodeURIComponent(name);
function authorResults(all = authorList()) {
  const { q, sort, gender, nation, unread } = authorsUI, az = (a, b) => a.name.localeCompare(b.name, 'es');
  const by = { az, read: (a, b) => b.read - a.read || az(a, b), rating: (a, b) => b.avg - a.avg || b.read - a.read || az(a, b), last: (a, b) => b.last.localeCompare(a.last) || az(a, b) }[sort];
  const list = all.filter(a => norm(uniq([...namesOf(a.name), ...a.works.flatMap(w => (w.authors || []).filter(n => norm(mainName(n)) === norm(a.name)))]).join(' · ')).includes(norm(q))
    && (!gender || (gender === '-' ? !a.info.gender : a.info.gender === gender)) && (!nation || (nation === '-' ? !a.info.nations?.length : a.info.nations?.includes(nation))) && (!unread || !a.read)).sort(by);
  return `<div class="between ahead"><h3 class="attl">Todos</h3><span class="small muted">${list.length} ${list.length === 1 ? 'autor' : 'autores'}</span></div>${list.length ? `<div class="acards">${list.map(a => {
    const other = namesOf(a.name).slice(1), covers = [...a.works].sort((x, y) => (statusOf(y) === 'Leído') - (statusOf(x) === 'Leído')).slice(0, 3);
    return `<a class="acard" href="${authorLink(a.name)}">${avatar(a.name)}<span class="amid"><b>${esc(a.name)}</b>${other.length ? `<small>también ${other.map(esc).join(', ')}</small>` : ''}<small>${[readText(a), starAvg(a)].filter(Boolean).join(' · ')}</small></span><span class="astack">${covers.map(w => workCover(w)).join('')}</span></a>`;
  }).join('')}</div>` : '<p class="muted small">Ningún autor coincide.</p>'}`;
}
V.autores = name => {
  if (name) return authorPage(name);
  const all = authorList();
  if (!all.length) return libHead('autores') + empty('Todavía no hay autores', 'Aparecerán aquí al añadir libros.');
  const best = all.filter(a => a.read >= 3 && a.avg >= 4).sort((a, b) => b.read - a.read || b.avg - a.avg).slice(0, 10);
  const genders = GENDERS.filter(g => all.some(a => a.info.gender === g)), nations = uniq(all.flatMap(a => a.info.nations || [])).sort((a, b) => a.localeCompare(b, 'es'));
  if (authorsUI.gender !== '-' && !genders.includes(authorsUI.gender)) authorsUI.gender = '';
  if (authorsUI.nation !== '-' && !nations.includes(authorsUI.nation)) authorsUI.nation = '';
  if (!genders.length) authorsUI.gender = ''; if (!nations.length) authorsUI.nation = '';
  const pick = (key, label, values) => values.length ? `<select data-authorf="${key}" aria-label="${label}" class="${authorsUI[key] ? 'on' : ''}">${[['', label], ...values.map(x => [x, x]), ['-', 'Sin indicar']].map(([k, t]) => `<option value="${esc(k)}"${authorsUI[key] === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>` : '';
  const missing = all.some(a => !a.info.gender || !a.info.nations?.length);
  return `${libHead('autores')}${best.length ? `<div class="ahead"><h3 class="attl">Tus imprescindibles</h3></div><div class="atop mstrip"><button type="button" class="marrow prev" data-strip="-1" aria-label="Anteriores" hidden>‹</button><div class="mcovers">${best.map(a => `<a href="${authorLink(a.name)}">${avatar(a.name)}<b>${esc(a.name)}</b><small>${a.read} leídos · ${starAvg(a)}</small></a>`).join('')}</div><button type="button" class="marrow next" data-strip="1" aria-label="Siguientes" hidden>›</button></div>` : ''}
  <div class="abar"><input type="search" data-authorq value="${esc(authorsUI.q)}" placeholder="Buscar autor o alias" aria-label="Buscar autor o alias"><select data-authorf="sort" aria-label="Ordenar">${AUTHOR_SORTS.map(([k, t]) => `<option value="${k}"${authorsUI.sort === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
  <div class="afilters">${pick('gender', 'Género', genders)}${pick('nation', 'Nacionalidad', nations)}<button type="button" class="${authorsUI.unread ? 'on' : ''}" data-act="authors-unread" aria-pressed="${authorsUI.unread}">Sin leer todavía</button>${missing ? '<button type="button" class="linkbtn" data-act="authors-fill">Completar datos</button>' : ''}</div>
  <div id="authorResults">${authorResults(all)}</div>`;
};
const GENDER_TAG = { Mujer: 'Autora', Hombre: 'Autor' };
function authorPage(name) {
  const names = namesOf(name), main = names[0], several = names.length > 1;
  const mine = DB.all('work').filter(w => peopleOf(w).some(p => norm(p) === norm(main))), a = authorSummary(main, mine), info = a.info;
  // Con varios nombres, los libros van separados por firma.
  const both = several ? doubleSigned(names) : [], twice = both.length, parts = several ? [] : splitNames(main);
  const groups = names.map(n => [n, mine.filter(w => !both.includes(w) && w.authors.some(x => norm(x) === norm(n)))]), rest = mine.filter(w => !groups.some(([, l]) => l.includes(w)));
  const tags = [GENDER_TAG[info.gender] || info.gender, ...(info.nations || [])].filter(Boolean);
  const book = w => `<a class="book${statusOf(w) === 'Pendiente' ? ' waiting' : ''}" href="#/libro/${w.id}">${workCover(w, w.favorite ? '<b class="fav">♥</b>' : '')}<h4 title="${esc(w.title)}">${esc(w.title)}</h4>${w.authors.length > 1 ? `<div class="sub">${esc(authorsText(w))}</div>` : ''}<div class="sub">${[numberLabel(w), stars(w.rating) || esc(statusOf(w))].filter(Boolean).join(' ')}</div></a>`;
  // Primero las sagas y al final los sueltos.
  const shelves = l => {
    const sagas = uniq(l.map(w => w.saga && norm(w.saga))).sort(), single = l.filter(w => !w.saga).sort((x, y) => (statusOf(y) === 'Leído') - (statusOf(x) === 'Leído') || x.title.localeCompare(y.title, 'es'));
    return sagas.map(k => { const s = sagaInfo(k); return `<div class="between ahead"><h3 class="attl"><button type="button" data-act="saga" data-id="${esc(k)}">${esc(s.name)}</button></h3><span class="small muted">${s.read} de ${s.total}</span></div><div class="grid">${l.filter(w => norm(w.saga) === k).sort((x, y) => (volumesOf(x)[0] ?? sagaOrder(x)) - (volumesOf(y)[0] ?? sagaOrder(y))).map(book).join('')}</div>`; }).join('')
      + (single.length ? `<div class="between ahead"><h3 class="attl">${sagas.length ? 'Libros sueltos' : several ? 'Libros' : 'Sus libros'}</h3><span class="small muted">${books(single.length)}</span></div><div class="grid">${single.map(book).join('')}</div>` : '');
  };
  const ids = new Set(mine.map(w => w.id)), sum = (l, k) => l.filter(x => ids.has(x.workId)).reduce((t, x) => t + x[k], 0), pages = sum(pagesByDay(), 'pages'), minutes = pages ? 0 : sum(minutesByDay(), 'minutes');
  const first = mine.flatMap(readingsOf).filter(r => r.status !== 'Pendiente' && (r.start || r.finish)).map(r => [r.start || r.finish, DB.get(r.workId)]).sort((x, y) => x[0].localeCompare(y[0]))[0];
  const waiting = mine.filter(w => statusOf(w) === 'Pendiente').length, bio = info.bio || '', fold = 'autor|' + norm(main);
  return `<a class="small" href="#/autores">← Autores</a><div class="bhead ahero section">${btn('author-info', '✎', main, 'small round')}${avatar(main)}<div class="bmain"><h2>${esc(main)}</h2><div class="penline">${several ? `<span>También escribe como <b>${names.slice(1).map(esc).join('</b>, <b>')}</b></span>` : ''}<button type="button" class="linkbtn" data-act="pens" data-id="${esc(main)}">${several ? 'Cambiar nombres' : parts.length ? 'Son nombres de la misma persona: unirlos' : '＋ También escribe como…'}</button></div>${twice ? `<p class="small">${twice === 1 ? 'Hay 1 libro' : `Hay ${twice} libros`} con varios nombres a la vez. <button type="button" class="linkbtn" data-act="pens-sign" data-id="${esc(main)}">Elegir la firma</button></p>` : ''}${tags.length ? `<div class="atags">${tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}</div></div>
  ${a.read || first ? `<div class="tiles">${tile('Leídos', `${a.read} de ${a.total}`)}${tile('Nota media', a.avg ? `<em class="gold">★</em> ${oneDecimal(a.avg)}` : '—')}${minutes ? tile('Tiempo escuchado', hhmm(minutes)) : tile('Páginas leídas', pages.toLocaleString('es-ES'))}${tile('Pendientes', waiting)}</div>` : ''}
  ${first ? `<p class="asince">Desde ${new Date(first[0] + 'T12:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}, con <a href="#/libro/${first[1].id}">${esc(first[1].title)}</a></p>` : ''}
  <div class="abooks">${several ? [...groups, ['Con varios nombres', rest]].filter(([, l]) => l.length).map(([n, l]) => `<div class="asign"><h3>${esc(n)}</h3><span class="small muted">${books(l.length)}</span></div>${shelves(l)}`).join('') : shelves(mine)}</div>
  <details class="tfold section${bio.trim() ? ' has' : ''}" data-fold="${esc(fold)}"${openFolds.has(fold) ? ' open' : ''}><summary><span class="tficon">${ico('<path d="M6 4h12v16H6zM9 4v16M12 9h3M12 13h3"/>')}</span><span class="tfmid"><b>Mis notas</b><small>${esc(foldPreview(bio))}</small></span><span class="tfchev" aria-hidden="true">▾</span></summary><textarea data-author="${esc(main)}" rows="5" aria-label="Mis notas sobre ${esc(main)}">${esc(bio)}</textarea></details>`;
}

/* ---------- Diario general ---------- */
const diary = { month: today().slice(0, 7), day: '' };
/* Páginas (o minutos de audiolibro) por años, meses o semanas. */
const reading_ = { unit: 'pages', by: 'months', year: String(new Date().getFullYear()), month: today().slice(0, 7) };
function minutesByDay() {
  const isAudio = r => r && (r.unit === 'minutes' || (DB.get(r.editionId) || r.snapshot)?.format === 'Audiolibro');
  const logged = {};
  const sessions = DB.all('session').filter(s => DB.get(s.workId) && isAudio(DB.get(s.readingId))).map(s => {
    const minutes = num(s.minutes) || (s.to !== undefined ? Math.max(0, num(s.to) - num(s.from)) : 0);
    logged[s.readingId] = (logged[s.readingId] || 0) + minutes;
    return { date: s.date, workId: s.workId, minutes };
  });
  const extra = rawFinished().filter(r => r.finish && isAudio(r)).map(r => ({ date: r.finish, workId: r.workId, minutes: Math.max(0, num((DB.get(r.editionId) || r.snapshot)?.minutes) - (logged[r.id] || 0)) }));
  return [...sessions, ...extra];
}
/* «Hoy» a un lado, el periodo con sus flechas en el centro y, si hace falta, un botón al otro. */
function stepRow(act, label, todayAct, right = '') {
  return `<div class="steprow"><span>${todayAct ? btn(todayAct, 'Hoy', '', 'small') : ''}</span><div class="stepmid">${btn(act, '‹', '-1', 'small round')}<h3>${label}</h3>${btn(act, '›', '1', 'small round')}</div><span>${right}</span></div>`;
}
function timeStats() {
  const t = reading_, pages = t.unit === 'pages', data = (pages ? pagesByDay() : minutesByDay()).filter(x => x.date && x[t.unit]);
  let keys, labels, titles, inKey;
  if (t.by === 'years') {
    keys = uniq([today().slice(0, 4), ...data.map(x => x.date.slice(0, 4))]).sort();
    labels = keys; titles = keys; inKey = (x, k) => x.date.startsWith(k);
  } else if (t.by === 'months') {
    keys = MONTHS.map((_, i) => `${t.year}-${String(i + 1).padStart(2, '0')}`);
    labels = MONTHS; titles = MONTH_NAMES.map(m => m + ' ' + t.year); inKey = (x, k) => x.date.startsWith(k);
  } else {
    const [y, m] = t.month.split('-').map(Number), d = new Date(y, m - 1, 1, 12), end = new Date(y, m, 0, 12);
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    keys = [];
    for (; d <= end; d.setDate(d.getDate() + 7)) { const last = new Date(d); last.setDate(last.getDate() + 6); keys.push([today(d), today(last)]); }
    const short = k => +k.slice(8) + '/' + +k.slice(5, 7);
    labels = keys.map(k => short(k[0])); titles = keys.map(k => `Semana del ${short(k[0])} al ${short(k[1])}`); inKey = (x, k) => x.date >= k[0] && x.date <= k[1];
  }
  const groups = keys.map(k => data.filter(x => inKey(x, k))), values = groups.map(g => g.reduce((a, x) => a + x[t.unit], 0));
  const works = groups.map(g => g.map(x => DB.get(x.workId))), total = values.reduce((a, b) => a + b, 0);
  const chip = (key, value, text) => `<button type="button" class="chip${t[key] === value ? ' on' : ''}" data-act="time" data-id="${key}:${value}">${text}</button>`;
  const period = t.by === 'months' ? t.year : t.by === 'weeks' ? new Date(t.month + '-15T12:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) : '';
  return `<div class="panel section timestats"><h3>Lectura en el tiempo</h3>
    <div class="between" style="flex-wrap:wrap;gap:8px;margin:10px 0"><div class="chips">${chip('unit', 'pages', 'Páginas')}${chip('unit', 'minutes', 'Minutos')}</div><div class="chips">${chip('by', 'years', 'Años')}${chip('by', 'months', 'Meses')}${chip('by', 'weeks', 'Semanas')}</div></div>
    ${period ? stepRow('time-step', period, (t.by === 'months' ? t.year !== today().slice(0, 4) : t.month !== today().slice(0, 7)) && 'time-today') : ''}
    <p class="small muted">${pages ? total.toLocaleString('es-ES') + ' páginas' : hm(total) + ' de audiolibro'}</p>
    ${t.by === 'months' ? `<div class="mboxes">${values.map((v, i) => { const text = v ? (pages ? v.toLocaleString('es-ES') : hm(v)) : '—', inner = `<strong>${text}</strong><span>${MONTH_NAMES[i]}</span>`; return v ? `<button type="button" class="mbox" ${barButton(titles[i], works[i])}>${inner}</button>` : `<div class="mbox zero">${inner}</div>`; }).join('')}</div>` : chart(values, labels, works, titles)}</div>`;
}
V.diario = () => {
  barSets = [];
  const [y, m] = diary.month.split('-').map(Number), first = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
  const sessions = DB.all('session').filter(s => DB.get(s.workId));
  const notes = DB.all('note').sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created);
  const inMonth = x => (x.date || '').startsWith(diary.month);
  const entries = [...sessions.map(sessionEntry), ...finishEntries()].filter(inMonth);
  const { byDay, done } = monthDays(diary.month);
  const pages = pagesByDay().filter(inMonth).reduce((a, p) => a + p.pages, 0);
  const elapsed = diary.month === today().slice(0, 7) ? +today().slice(8) : diary.month > today().slice(0, 7) ? 0 : days;
  const cell = i => {
    const d = `${diary.month}-${String(i).padStart(2, '0')}`, all = byDay[d] || [], items = all.slice(-2);
    const label = all.map(x => DB.get(x.workId).title).join(', ');
    return `<button class="dcell${items.length ? ' has' : ''}${diary.day === d ? ' sel' : ''}" data-act="day" data-id="${d}" aria-label="${i}${label ? ': ' + esc(label) : ''}"><span class="num">${i}</span>${items.map((x, k) => {
      const rating = x.end ? num(x.reading?.rating) || num(DB.get(x.workId).rating) : 0;
      return `<span class="pile ${items.length < 2 ? '' : k ? 'top' : 'under'}">${x.reading ? coverOfReading(x.reading) : workCover(DB.get(x.workId))}${rating ? `<em>★${String(rating).replace('.', ',')}</em>` : ''}</span>`;
    }).join('')}${all.length > 2 ? `<b class="morec">+${all.length - 2}</b>` : ''}</button>`;
  };
  const day = diary.day && diary.day.startsWith(diary.month) ? diary.day : '';
  const pick = x => !day || x.date === day;
  const n = notes.filter(x => inMonth(x) && pick(x)), e = entries.filter(pick);
  const dayDone = day ? done.filter(r => r.finish === day) : [];
  return `<div class="diary"><div class="between"><div><div class="eyebrow">Tus recuerdos</div><h2>Diario lector</h2></div><div class="row">${btn('pick-session', '＋ Sesión')}${btn('add-note', '＋ Cita o nota', '', 'primary')}</div></div>
  <div class="calendar section">${stepRow('month', new Date(y, m - 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }), diary.month !== today().slice(0, 7) && 'month-today', shareBtn('calendar', diary.month))}
  <div class="mstats"><div><strong>${done.length}</strong>Libros</div><div><strong>${pages.toLocaleString('es-ES')}</strong>Páginas</div><div><strong>${elapsed ? Math.round(pages / elapsed) : 0}</strong>Páginas/día</div></div>
  <div class="month-grid">${['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map(d => `<b>${d}</b>`).join('')}${'<span></span>'.repeat(first)}${Array.from({ length: days }, (_, i) => cell(i + 1)).join('')}</div></div>
  <div class="section between"><h3>${day ? fdate(day) : 'Resumen del mes'}</h3>${day ? btn('day', 'Ver todo el mes', day, 'small') : ''}</div>
  ${dayDone.length ? `<p class="small muted">Terminado: ${dayDone.map(r => esc(DB.get(r.workId).title)).join(', ')}</p>` : ''}
  ${feed(e)}${e.length + n.length ? '' : empty('Páginas en blanco', 'Aquí aparecerán tus sesiones, citas y notas.')}
  ${timeStats()}
  ${n.length ? '<div class="section"><h3>Citas y notas</h3></div>' : ''}${n.map(x => noteHTML(x, true)).join('')}</div>`;
};

/* ---------- Estadísticas ---------- */
const stats = { year: String(new Date().getFullYear()) };
function yearArrow(step, y, years) {
  const off = step < 0 ? +y <= Math.min(...years.map(Number)) : +y >= Math.max(...years.map(Number));
  return `<button type="button" class="btn small round" data-act="stats-year" data-id="${step}" aria-label="${step < 0 ? 'Año anterior' : 'Año siguiente'}"${off ? ' disabled' : ''}>${step < 0 ? '‹' : '›'}</button>`;
}
const MONTHS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
let barSets = [];
const barButton = (title, works) => { barSets.push({ title, works }); return `data-act="bar" data-id="${barSets.length - 1}" title="${esc(title)}: ver libros"`; };
const chart = (values, labels, works = [], titles = labels) => { const max = Math.max(1, ...values); return `<div class="chart">${values.map((v, i) => { const tag = v && works[i] ? 'button' : 'div'; return `<${tag} ${tag === 'button' ? 'type="button" ' + barButton(titles[i], works[i]) : `title="${esc(titles[i])}: ${v}"`}><span>${v || ''}</span><i style="height:${v / max * 78}%"></i><span>${labels[i]}</span></${tag}>`; }).join('')}</div>`; };
const lineChart = (values, labels, works) => {
  const max = Math.max(1, ...values), x = i => ((i + .5) / values.length * 100).toFixed(2) + '%', y = v => 160 - v / max * 130;
  return `<svg class="linechart" role="group" aria-label="Gráfico de líneas">
    ${values.slice(1).map((v, i) => `<line x1="${x(i)}" y1="${y(values[i])}" x2="${x(i + 1)}" y2="${y(v)}"/>`).join('')}
    ${values.map((v, i) => `<g ${v && works[i]?.length ? barButton(labels[i] + ' · páginas', works[i]) + ' tabindex="0" role="button" class="hit"' : ''}><rect x="${(i / values.length * 100).toFixed(2)}%" y="0" width="${(100 / values.length).toFixed(2)}%" height="190"/><circle cx="${x(i)}" cy="${y(v)}" r="${v ? 4 : 2.5}"/>${v ? `<text x="${x(i)}" y="${y(v) - 10}" class="val">${v}</text>` : ''}<text x="${x(i)}" y="182">${labels[i]}</text></g>`).join('')}
  </svg>`;
};
const hbars = entries => { const max = Math.max(1, ...entries.map(e => e[1])); return entries.map(([k, v, works]) => `<button type="button" class="hbar" ${barButton(k, works)}><span>${esc(k)}</span><span class="bar"><i style="width:${v / max * 100}%"></i></span><span>${v}</span></button>`).join('') || '<p class="muted small">Sin datos todavía.</p>'; };
/* Cuenta cuántos libros hay de cada valor y guarda cuáles son. */
const hiddenGenres = () => DB.get('pref-genrehide')?.hidden || [];
const count = (works, key, skip = []) => Object.entries(works.reduce((a, w) => ((key === 'authors' ? peopleOf(w) : w[key] || []).filter(k => !skip.includes(k)).forEach(k => (a[k] ||= []).push(w)), a), {})).map(([k, l]) => [k, l.length, l]).sort((a, b) => b[1] - a[1]).slice(0, 8);
/* Autores leídos en el año: nombres, cuántos libros y unas portadas. */
function showAuthors(y, only = null, title = 'Autores leídos') {
  const by = new Map();
  for (const r of finished().filter(r => (r.finish || '').startsWith(y)).sort(byFinish)) {
    const w = DB.get(r.workId);
    for (const name of peopleOf(w)) {
      if (only && !only.includes(name)) continue;
      const a = by.get(name) || { name, books: new Set(), works: new Set() };
      a.books.add(w.id + '·' + (r.tome || '')); a.works.add(w); by.set(name, a);
    }
  }
  const list = [...by.values()].sort((a, b) => b.books.size - a.books.size || a.name.localeCompare(b.name, 'es'));
  const m = modal(title, `<p class="small muted">${list.length} ${list.length === 1 ? 'autor' : 'autores'} en ${y}</p><div class="alist">${list.map((a, i) => `<button type="button" class="arow" data-author="${i}">${avatar(a.name)}<span><b>${esc(a.name)}</b><small>${a.books.size} ${a.books.size === 1 ? 'libro' : 'libros'}</small></span><span class="astack">${[...a.works].slice(-3).map(w => workCover(w)).join('')}</span></button>`).join('')}</div>`);
  m.addEventListener('click', e => {
    const b = e.target.closest('[data-author]'); if (!b) return;
    const a = list[+b.dataset.author];
    shelfPop(a.name, [...a.works].map(w => ({ w, cover: workCover(w) })));
  });
}
function showBar(i) {
  const { title, works, authors } = barSets[i];
  if (authors) return showAuthors(stats.year, authors, title);
  if (!works) return;
  const books = [...new Set(works)];
  shelfPop(title, books.map(w => ({ w, cover: workCover(w) })));
}
/* Días seguidos con sesión. No cuentan las de libros borrados ni las de fechas futuras. */
function streaks(year = '') {
  const days = uniq(DB.all('session').filter(s => DB.get(s.workId)).map(s => s.date).filter(d => d && d.startsWith(year) && d <= today())).sort();
  let best = 0, run = 0, prev = 0, first = '', from = '', to = '';
  for (const d of days) {
    const t = Date.parse(d) / 864e5;
    if (t - prev === 1) run++; else { run = 1; first = d; }
    prev = t;
    if (run > best) { best = run; from = first; to = d; }
  }
  const now = Date.parse(today()) / 864e5;
  return { best, from, to, current: now - prev <= 1 ? run : 0 };
}
/* «del 3 mar al 1 may 2024»: el primer año solo si es distinto. */
const streakDates = ({ best, from, to }) => best < 2 ? '' : ` · del ${from.slice(0, 4) === to.slice(0, 4) ? fdate(from).replace(/ \d{4}$/, '') : fdate(from)} al ${fdate(to)}`;
/* Anillos: cada parte se puede pulsar para ver sus libros. */
const DONUT = ['#7f5ea3', '#d9679b', '#8fb4e8', '#c4a8ee', '#f3b9d2', '#b9aec9'];
const FORMAT_SHORT = ['Físico', 'Ebook', 'Audiolibro'];
const groupParts = pairs => Object.entries(pairs.reduce((a, [k, w]) => { if (k) (a[k] ||= []).push(w); return a; }, {})).sort((a, b) => b[1].length - a[1].length);
/* Los cinco mayores y el resto junto. */
const topParts = pairs => { const all = groupParts(pairs); return all.length > 6 ? [...all.slice(0, 5), ['Otras', all.slice(5).flatMap(x => x[1])]] : all; };
/* Parte un nombre largo en dos líneas cortas. */
function donutName(text) {
  const lines = [''];
  for (const word of String(text).split(' ')) {
    const last = lines[lines.length - 1];
    if (!last || (last + ' ' + word).length <= 13) lines[lines.length - 1] = last ? last + ' ' + word : word; else lines.push(word);
  }
  const cut = x => x.length > 13 ? x.slice(0, 12) + '…' : x;
  return lines.length > 2 ? [cut(lines[0]), cut(lines.slice(1).join(' '))] : lines.map(cut);
}
/* Cada etiqueta, unida a su porción con una línea. */
function donut(parts, people = 0) {
  const total = parts.reduce((a, p) => a + p[1].length, 0);
  if (!total) return '<p class="muted small">Sin datos todavía.</p>';
  let at = 0;
  const items = parts.map(([k, l], i) => {
    const v = l.length / total, mid = (at + v / 2) * Math.PI * 2 - Math.PI / 2, start = at; at += v;
    const lines = donutName(k);
    return { k, l, start, v, mid, lines, color: DONUT[i % 6], right: Math.cos(mid) >= -.001, h: lines.length * 15 + 18 };
  });
  const sides = [items.filter(x => x.right), items.filter(x => !x.right)];
  const H = Math.max(150, ...sides.map(side => side.reduce((a, x) => a + x.h, 0) + 12)), cy = H / 2;
  // Cada lado se ordena de arriba abajo y se separa para que las etiquetas no se pisen.
  for (const side of sides) {
    side.sort((a, b) => Math.sin(a.mid) - Math.sin(b.mid));
    let floor = 4;
    for (const x of side) { x.y = Math.max(floor + x.h / 2, cy + Math.sin(x.mid) * 62); floor = x.y + x.h / 2; }
    let ceil = H - 4;
    for (const x of [...side].reverse()) { x.y = Math.min(x.y, ceil - x.h / 2); ceil = x.y - x.h / 2; }
  }
  const point = (a, r) => `${(180 + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  // Cada porción es su propio arco (la que ocupa todo, un círculo).
  for (const x of items) {
    if (!people) { x.act = barButton(x.k, x.l); continue; }
    barSets.push({ title: x.k, authors: x.l }); x.act = `data-act="bar" data-id="${barSets.length - 1}" title="${esc(x.k)}: ver autores"`;
  }
  const arcs = items.map(x => {
    if (x.v > .999) return `<circle class="slice" ${x.act} cx="180" cy="${cy}" r="43" stroke="${x.color}"/>`;
    const from = x.start * Math.PI * 2 - Math.PI / 2;
    return `<path class="slice" ${x.act} stroke="${x.color}" d="M${point(from, 43)}A43 43 0 ${x.v > .5 ? 1 : 0} 1 ${point(from + x.v * Math.PI * 2, 43)}"/>`;
  }).join('');
  const labels = items.map(x => {
    const edge = x.right ? 248 : 112, tx = x.right ? 264 : 96, top = x.y - x.h / 2 + 14;
    return `<g class="dlabel" tabindex="0" role="button" ${x.act}><rect x="${x.right ? 260 : 0}" y="${x.y - x.h / 2}" width="100" height="${x.h}"/><polyline stroke="${x.color}" points="${point(x.mid, 55)} ${edge},${x.y} ${x.right ? tx - 4 : tx + 4},${x.y}"/><text x="${tx}" y="${top}" text-anchor="${x.right ? 'start' : 'end'}">${x.lines.map((t, n) => `<tspan x="${tx}" dy="${n ? 15 : 0}">${esc(t)}</tspan>`).join('')}<tspan class="n" x="${tx}" dy="16">${x.l.length}</tspan></text></g>`;
  }).join('');
  return `<div class="donut"><svg viewBox="0 0 360 ${H}" role="group" aria-label="Gráfico de anillo">${arcs}<text class="total" x="180" y="${cy + 7}">${people || total}</text>${labels}</svg></div>`;
}
/* Autores del año por género o nacionalidad. Los que no lo tienen indicado van aparte, fuera del anillo. */
const GENDER_RING = { Mujer: 'Mujeres', Hombre: 'Hombres' };
function authorDonut(names, valuesOf) {
  const pairs = names.map(n => [n, valuesOf(authorRecord(n) || {})]), none = pairs.filter(x => !x[1].length).length;
  const known = pairs.length - none, ring = topParts(pairs.flatMap(([n, l]) => l.map(k => [k, n])));
  const extra = ring.reduce((a, x) => a + x[1].length, 0) > known ? '<p class="tiny muted">Quien tiene dos nacionalidades cuenta en las dos.</p>' : '';
  if (!names.length) return donut([]);
  return `${known ? donut(ring, known) + extra : '<p class="muted small">Aún no lo has indicado en ningún autor de este año.</p>'}${none ? `<p class="tiny muted">${known ? `${none} sin indicar. ` : ''}<button type="button" class="linkbtn" data-act="authors-fill" data-id="year">Completar datos</button></p>` : ''}`;
}
const PAGE_RANGES = [['Menos de 200', 1, 199], ['200 – 299', 200, 299], ['300 – 399', 300, 399], ['400 – 499', 400, 499], ['500 o más', 500, 1e9]];
const KINDS = ['Manga', 'Manhwa', 'Manhua', 'Novela gráfica'];
const readingKind = w => { const mine = (w.genres || []).map(norm); return KINDS.find(k => mine.includes(norm(k))) || 'Libro'; };
function pageDonut(done) {
  const books = done.map(r => ({ w: DB.get(r.workId), pages: num((DB.get(r.editionId) || r.snapshot)?.pages) }));
  const parts = PAGE_RANGES.map(([name, a, b]) => [name, books.filter(x => x.pages >= a && x.pages <= b).map(x => x.w)]).filter(x => x[1].length);
  const none = books.filter(x => !x.pages).length;
  return donut(parts) + (none ? `<p class="tiny muted">${none} sin páginas apuntadas (por ejemplo, audiolibros).</p>` : '');
}
/* Mapa de calor: un año de un vistazo; más oscuro cuanto más leíste. */
function heatmap(year) {
  const amount = {};
  pagesByDay().forEach(p => { if (p.date?.startsWith(year)) amount[p.date] = (amount[p.date] || 0) + p.pages; });
  minutesByDay().forEach(p => { if (p.date?.startsWith(year)) amount[p.date] = (amount[p.date] || 0) + p.minutes; });
  DB.all('session').forEach(s => { if (s.date.startsWith(year) && DB.get(s.workId)) amount[s.date] ||= 0; });
  const d = new Date(+year, 0, 1, 12), cells = [], months = [];
  const offset = (d.getDay() + 6) % 7;
  for (let i = 0; d.getFullYear() === +year; i++, d.setDate(d.getDate() + 1)) {
    const key = today(d), v = amount[key], level = v === undefined ? 0 : v < 20 ? 1 : v < 50 ? 2 : v < 100 ? 3 : 4;
    const column = Math.floor((offset + i) / 7) + 1;
    if (d.getDate() === 1) months.push(`<span style="grid-column:${column} / span 4">${MONTH_NAMES[d.getMonth()]}</span>`);
    cells.push(level ? `<button type="button" class="h${level}" data-act="heat" data-id="${key}" title="${fdate(key)}" aria-label="${fdate(key)}"${i ? '' : ` style="grid-row:${offset + 1}"`}></button>` : `<i title="${fdate(key)}"${i ? '' : ` style="grid-row:${offset + 1}"`}></i>`);
  }
  return `<div class="panel section heat"><h4>Tu año, día a día</h4><div class="heatscroll"><div class="heatmonths">${months.join('')}</div><div class="heatgrid">${cells.join('')}</div></div><div class="heatkey tiny muted">Menos <i></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i> Más</div></div>`;
}

V.estadisticas = () => {
  const years = uniq([String(new Date().getFullYear()), ...finished().map(r => (r.finish || '').slice(0, 4)), ...DB.all('session').map(s => s.date.slice(0, 4))]).sort().reverse();
  const y = stats.year, done = finished().filter(r => (r.finish || '').startsWith(y)), works = done.map(r => DB.get(r.workId));
  const pages = pagesByDay().filter(p => p.date.startsWith(y)), totalPages = pages.reduce((a, p) => a + p.pages, 0);
  const minutes = DB.all('session').filter(s => s.date.startsWith(y) && DB.get(s.workId)).reduce((a, s) => a + num(s.minutes), 0);
  const rated = done.map(r => num(r.rating) || num(DB.get(r.workId).rating)).filter(Boolean);
  const avg = rated.length ? (rated.reduce((a, b) => a + b) / rated.length).toFixed(1).replace('.', ',') : '—';
  const s = streaks(y), favs = yearFavorites(y, done);
  const authorWorks = uniq(works), authorNames = uniq(authorWorks.flatMap(peopleOf)), authorCount = authorNames.length;
  const sagaWorks = authorWorks.filter(w => w.saga), sagaCount = uniq(sagaWorks.map(w => norm(w.saga))).length;
  barSets = [];
  const byMonth = MONTHS.map((_, i) => done.filter(r => +r.finish.slice(5, 7) === i + 1).map(r => DB.get(r.workId)));
  const pageMonths = MONTHS.map((_, i) => pages.filter(p => +p.date.slice(5, 7) === i + 1));
  const STARS = [.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5], starLabels = ['½', '1', '1½', '2', '2½', '3', '3½', '4', '4½', '5'];
  const starWorks = STARS.map(v => done.filter(r => (num(r.rating) || num(DB.get(r.workId).rating)) === v).map(r => DB.get(r.workId)));
  return `<div class="between"><div><div class="eyebrow">Tu año en libros</div><h2>Estadísticas</h2></div>${done.length ? shareBtn('year', y) : ''}</div>
  <div class="yearbox section"><div class="stepmid yearstep">${yearArrow(-1, y, years)}<h3>${y}</h3>${yearArrow(1, y, years)}</div><strong>${done.length}</strong><span>${done.length === 1 ? 'lectura terminada' : 'lecturas terminadas'}</span>
  <div class="yfigs"><div><b>${totalPages.toLocaleString('es-ES')}</b>páginas</div><div><b>★ ${avg}</b>nota media</div><div><b>${s.best}</b>mejor racha (días)</div></div></div>
  <div class="tiles">${authorCount ? `<button type="button" class="tile" data-act="authors-year"><span>Autores leídos</span><strong>${authorCount}</strong></button>` : tile('Autores leídos', 0)}${tileButton('Sagas leídas', sagaCount, sagaWorks)}${y === today().slice(0, 4) ? tile('Racha actual', streaks().current + (streaks().current === 1 ? ' día' : ' días')) : ''}${tile('Citas guardadas', DB.all('note').filter(n => n.kind === 'Cita' && (n.date || '').startsWith(y)).length)}</div>
  ${done.length ? favoriteBox(y, favs) : ''}
  <div class="cols section"><div class="panel"><h4>Libros por mes</h4>${chart(byMonth.map(l => l.length), MONTHS, byMonth)}</div>
  <div class="panel"><h4>Páginas por mes</h4>${lineChart(pageMonths.map(l => l.reduce((a, p) => a + p.pages, 0)), MONTHS, pageMonths.map(l => l.filter(p => p.pages).map(p => DB.get(p.workId))))}</div>
  <div class="panel"><h4>Valoraciones</h4>${chart(starWorks.map(l => l.length), starLabels, starWorks, starLabels.map(l => l + ' ★'))}</div>
  <div class="stack"><div class="panel"><div class="between phdr"><h4>Géneros más leídos</h4>${btn('genre-pick', '✎', '', 'small round')}</div>${hbars(count(works, 'genres', hiddenGenres()))}</div><div class="panel"><h4>Tropes más leídos</h4>${hbars(count(works, 'tags'))}</div></div>
  <div class="panel"><h4>Ambientaciones más leídas</h4>${donut(topParts(works.flatMap(w => (w.settings || []).map(k => [k, w]))))}</div>
  <div class="panel"><h4>Número de páginas</h4>${pageDonut(done)}</div>
  <div class="panel"><h4>Tipo de lectura</h4>${donut(groupParts(done.map(r => [readingKind(DB.get(r.workId)), DB.get(r.workId)])))}</div>
  <div class="panel"><h4>Formato</h4>${donut(groupParts(done.map(r => [FORMAT_SHORT[FORMATS.indexOf((DB.get(r.editionId) || r.snapshot)?.format)], DB.get(r.workId)])))}</div>
  <div class="panel"><h4>Idiomas</h4>${donut(topParts(done.map(r => [(DB.get(r.editionId) || r.snapshot)?.language || 'Sin indicar', DB.get(r.workId)])))}</div>
  <div class="panel"><h4>Autores más leídos</h4>${hbars(count(works, 'authors'))}</div>
  <div class="panel"><h4>Género de los autores</h4>${authorDonut(authorNames, a => a.gender ? [GENDER_RING[a.gender] || a.gender] : [])}</div>
  <div class="panel"><h4>Nacionalidad de los autores</h4>${authorDonut(authorNames, a => a.nations || [])}</div>
  <div class="panel"><h4>Huellas emocionales</h4><div class="oneline">${hbars(count(uniq(done.map(r => r.workId)).map(id => DB.get(id)), 'emotions'))}</div></div></div>
  ${heatmap(y)}`;
};

/* La ganadora de los duelos de Vida lectora; si no la hay, la de mayor nota (todas las empatadas). */
function yearFavorites(y, done) {
  const winner = vida(y).winner;
  if (winner) return { list: [DB.get(winner)], duel: true };
  const note = r => num(r.rating) || num(DB.get(r.workId).rating), best = Math.max(0, ...done.map(note));
  return { list: best ? uniq(done.filter(r => note(r) === best).map(r => r.workId)).map(id => DB.get(id)) : [], best };
}
function favoriteBox(y, { list, duel, best }) {
  const cover = w => `<a href="#/libro/${w.id}" title="${esc(w.title)}" aria-label="${esc(w.title)}">${workCover(w)}</a>`;
  const text = !list.length ? 'Valora tus libros para descubrirla.'
    : list.length > 1 ? `${list.length} libros empatados ${stars(best)}`
    : `<b>${esc(list[0].title)}</b> ${duel ? '<br>♛ Ganadora de tus duelos' : stars(best)}`;
  return `<div class="hero section favbox${list.length > 1 ? ' many' : ''}"><div><div class="eyebrow">Tu resumen ${y}</div><h3>${list.length > 1 ? 'Tus favoritas del año' : 'Tu favorita del año'}</h3><p class="muted">${text}</p></div>${list.length ? `<div class="favrow">${list.map(cover).join('')}</div>` : ''}</div>`;
}

V.retos = () => {
  const byEnd = (a, b) => goalRange(a)[1].localeCompare(goalRange(b)[1]);
  const all = DB.all('goal'), active = all.filter(g => goalRange(g)[1] >= today()).sort(byEnd), past = all.filter(g => goalRange(g)[1] < today()).sort(byEnd).reverse();
  return `<div class="between"><div><div class="eyebrow">Tus metas de lectura</div><h2>Retos</h2></div>${btn('new-goal', '＋ Reto', '', 'primary')}</div>
  ${all.length ? '' : empty('Sin retos todavía', 'Elige libros, géneros o tropes y ponte un plazo.')}
  <div class="cols section goals">${active.map(goalHTML).join('')}</div>${past.length ? `<button type="button" class="between fold section" data-act="archive-toggle" aria-expanded="${store.get('archOpen', false)}"><h3>Archivados (${past.length})</h3><span>${store.get('archOpen', false) ? '▴' : '▾'}</span></button>${store.get('archOpen', false) ? `<div class="cols goals">${past.map(goalHTML).join('')}</div>` : ''}` : ''}`;
};

/* ---------- Perfil ---------- */
function spaceHTML() {
  let bytes = 0, photos = 0;
  for (const r of DB.map.values()) {
    if (r.deleted) continue;
    bytes += JSON.stringify(r).length;
    photos += (r.cover?.startsWith('data:') ? 1 : 0) + (r.photos?.length || 0);
  }
  return `<p class="small">Tu biblioteca ocupa <b>${(bytes / 1048576).toFixed(1).replace('.', ',')} MB</b> (${photos} fotos o portadas subidas).</p><div class="bar"><i style="width:${Math.min(100, bytes / 5242880)}%"></i></div><p class="tiny muted">La barra compara con los 500 MB de la base de datos gratuita de Supabase.</p>${oldImages().length ? `<p class="small muted">Puedes liberar espacio pasando a WebP las portadas y fotos que ya tienes. Guarda antes una copia de seguridad.</p><div class="row">${btn('webp', 'Liberar espacio')}</div>` : ''}`;
}
const profile = () => DB.get('pref-profile') || { id: 'pref-profile', type: 'pref', ids: [] };
const profileTabs = on => `<nav class="libtabs profiletabs">${[['', 'Mi perfil'], ['clubs', 'Clubs'], ['ajustes', 'Ajustes']].map(([p, t]) => `<a href="#/perfil${p ? '/' + p : ''}" data-replace class="${p === on ? 'on' : ''}"${p === on ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
let spentShown = false;
const wishWorks = () => DB.all('work').filter(isWish).sort((a, b) => a.title.localeCompare(b.title, 'es'));
/* De más antiguo a más nuevo por la primera lectura terminada (sin fecha de fin, la de inicio). Sin fechas, al final. */
function byFirstRead(works) {
  const when = w => {
    const all = readingsOf(w), done = all.filter(r => r.status === 'Leído');
    return (done.length ? done : all).map(r => (r.status === 'Leído' && r.finish) || r.start).filter(Boolean).sort()[0] || '~';
  };
  return works.map(w => ({ w, at: when(w) })).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0).map(x => x.w);
}
const quoteNotes = () => DB.all('note').filter(n => n.kind === 'Cita' && n.text && DB.get(n.workId)).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created);
function spent(year) {
  return DB.all('copy').filter(c => DB.get(c.workId) && (c.preordered || c.bought || '').startsWith(year) && !['Colaboración', 'Prestado', 'Devuelto', 'Lista de deseos'].includes(c.state)).reduce((a, c) => a + num(c.price), 0);
}
V.perfil = (tab, id) => tab === 'ajustes' ? settingsView() : tab === 'clubs' ? (id ? clubSummary(id) : clubsView()) : profileView();
function profileView() {
  const p = profile(), year = today().slice(0, 4), works = DB.all('work');
  const read = works.filter(w => readingsOf(w).some(r => r.status === 'Leído' || tomesDone(r, w).length));
  const genre = groupParts(read.flatMap(w => (w.genres || []).map(g => [g, w])))[0]?.[0] || '—';
  const { best } = streaks();
  const fan = [0, 1, 2, 3, 4].map(i => {
    const w = p.ids?.[i] && DB.get(p.ids[i]);
    return `<button type="button" class="fcard f${i}" data-act="fav-slot" data-id="${i}" aria-label="${w ? esc(w.title) + ': cambiar favorito' : 'Elegir libro favorito'}">${w ? workCover(w) : '<span class="fempty">＋</span>'}</button>`;
  }).join('');
  const since = monthBefore(monthBefore(today()));
  const recentCollabs = collabCopies().filter(c => c.bought >= since && c.bought <= today() && collabState(c) !== 'Cancelada').length;
  const row = (href, icon, title, note) => `<a class="prow" href="${href}"><i>${icon}</i><span>${title}</span><b>${note}</b><em>›</em></a>`;
  if (organizing === 'profile') return profileTabs('') + organizeView('profile');
  const total = spent(year);
  const blocks = {
    figures: () => `<div class="pfigures"><div><strong>${readCount(read)}</strong><small>${readCount(read) === 1 ? 'libro leído' : 'libros leídos'}</small></div><div><strong class="word">${esc(genre)}</strong><small>género favorito</small></div><div><strong>${best}</strong><small>mejor racha (${best === 1 ? 'día' : 'días'})</small></div></div>`,
    vida: vidaCard,
    favs: () => { const l = byFirstRead(works.filter(w => w.favorite)); return l.length ? `<div class="section"><h3>Favoritos ♥</h3></div><div class="favrow">${l.map(w => `<a href="#/libro/${w.id}" title="${esc(w.title)}" aria-label="${esc(w.title)}">${workCover(w)}</a>`).join('')}</div>` : ''; },
    wishes: () => row('#/deseos', '♡', 'Lista de deseos', wishWorks().length),
    collabs: () => row('#/colaboraciones', '🤝', 'Colaboraciones recientes', recentCollabs),
    quotes: () => row('#/citas', '❝', 'Mis citas', quoteNotes().length),
    spent: () => `<button type="button" class="prow" data-act="spent" aria-expanded="${spentShown}"><i>€</i><span>Gasto en libros este año</span><b>${spentShown ? total.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }) : '••••'}</b><em>${spentShown ? '▴' : '▾'}</em></button>${spentShown ? '<p class="tiny muted">Suma el precio de los ejemplares con fecha de adquisición de este año.</p>' : ''}`
  };
  // Las filas seguidas comparten la misma caja, estén donde estén.
  const rows = ['wishes', 'collabs', 'quotes', 'spent'], hidden = store.get('profHidden', []);
  let body = '', group = '';
  const flush = () => { if (group) body += `<div class="plist">${group}</div>`; group = ''; };
  for (const k of ordered('profile').filter(k => !hidden.includes(k))) {
    if (rows.includes(k)) group += blocks[k]();
    else { flush(); body += blocks[k](); }
  }
  flush();
  return `${profileTabs('')}${organizeBtn('profile')}<div class="phead"><div class="fan">${fan}</div><label class="pphoto" title="Cambiar mi foto">${p.photo ? `<img src="${esc(safeSrc(p.photo))}" alt="Mi foto">` : '<span>＋<small>foto</small></span>'}<input type="file" accept="image/*" data-profilephoto hidden aria-label="Subir mi foto"></label></div>${body}`;
}
function settingsView() {
  const c = Sync.cfg;
  const loans = DB.all('copy').filter(x => x.loanTo && !x.loanBack && DB.get(x.workId));
  return `${profileTabs('ajustes')}
  <div class="stack section">
  <div class="panel"><h3>Copias de seguridad</h3><p class="small muted">${c ? 'Aunque sincronices, guarda una copia de vez en cuando.' : 'Tus libros se guardan solo en este navegador. Guarda una copia a menudo.'}</p><div class="row">${btn('export', '⬇ Guardar copia', '', 'primary')}<label class="btn">⬆ Importar copia (también de la 0.5)<input type="file" accept=".json,application/json" data-import hidden></label></div></div>
  <div class="panel"><h3>Sincronización móvil ↔ ordenador</h3>${c ? `<p class="small">Conectada como <b>${esc(c.email)}</b></p><p class="small muted" id="syncStatus">${esc(Sync.status)}</p><div class="row">${btn('sync-now', 'Sincronizar ahora', '', 'primary')}${btn('sync-out', 'Desconectar')}</div>` : `<p class="small muted">Opcional y gratuita con tu propia cuenta de Supabase. Sigue los pasos del archivo README.</p><form id="syncForm" class="form"><label class="full">Project URL<input name="url" type="url" required placeholder="https://xxxx.supabase.co"></label><label class="full">Clave pública (publishable o anon)<input name="key" required></label><label>Email<input name="email" type="email" required autocomplete="username"></label><label>Contraseña<input name="password" type="password" required autocomplete="current-password"></label><div class="full"><button class="btn primary">Conectar</button></div></form>`}</div>
  ${drivePanel()}
  <p class="tiny muted">Mi biblioteca · versión 11.30</p>
  <div class="panel"><h3>Espacio</h3>${spaceHTML()}</div>
  <div class="panel"><h3>Orden de las pantallas</h3><p class="small muted">Sube, baja u oculta las secciones.</p><div class="row">${btn('organize', 'Organizar Inicio', 'home')}${btn('organize', 'Organizar Perfil', 'profile')}</div></div>
  <div class="panel"><h3>Nombres y etiquetas</h3><p class="small muted">Cambia un nombre, une dos iguales o bórralos en todos los libros a la vez.</p><div class="row">${[...Object.entries(TAXO), ...Object.entries(EDTAXO)].map(([k, [t]]) => btn('manage', t, k)).join('')}</div></div>
  ${hidePanel()}
  <div class="panel"><h3>Ubicaciones</h3>${ubicaciones().map(l => `<div class="between small" style="margin-top:7px"><span>📍 ${esc(l.path)}</span>${btn('del-location', '🗑', l.id, 'small')}</div>`).join('') || '<p class="small muted">Se crean al indicar dónde está un ejemplar.</p>'}</div>
  ${loans.length ? `<div class="panel"><h3>Préstamos pendientes</h3>${loans.map(x => `<div class="small"><a href="#/libro/${x.workId}/ediciones">${esc(DB.get(x.workId).title)}</a> · ${esc(x.loanTo)} ${fdate(x.loanDate)}${x.loanDue ? ' · devolver ' + fdate(x.loanDue) : ''} ${btn('returned', 'Devuelto', x.id, 'small')}</div>`).join('')}</div>` : ''}
  <div class="panel"><h3>Búsqueda con Google Books (opcional)</h3><p class="small muted">Open Library funciona sin nada. Una clave gratuita de Google Books encuentra más ediciones en español.</p><input data-key value="${esc(store.get('googleKey', ''))}" placeholder="Pega aquí tu clave" aria-label="Clave de Google Books"></div>
  </div>`;
};

V.deseos = () => {
  const list = wishWorks();
  return `<a class="small" href="#/perfil">← Perfil</a><h2 class="section">Lista de deseos</h2>${list.length ? `<div class="wishes">${list.map(w => `<div class="item"><a class="wcover" href="#/libro/${w.id}">${workCover(w)}</a><div class="body"><b>${esc(w.title)}</b><div class="small muted">${esc(authorsText(w))}</div><div class="row" style="margin-top:8px">${btn('got-it', '✓ Ya lo tengo', w.id, 'small')}${btn('preorder', 'En preventa', w.id, 'small')}</div></div></div>`).join('')}</div>` : '<p class="muted small">No tienes nada en tu lista de deseos.</p>'}`;
};
V.citas = () => {
  const list = quoteNotes();
  const card = n => { const w = DB.get(n.workId); return `<div class="qcard"><span class="qmark">“</span><p>${esc(n.text)}</p><a href="#/libro/${w.id}/notas">${esc(w.title)} · ${esc(authorsText(w))}${n.page ? ' · pág. ' + esc(n.page) : ''}</a></div>`; };
  return `<a class="small" href="#/perfil">← Perfil</a><h2 class="section">Mis citas</h2>${list.length ? `<div class="quotes">${list.map(card).join('')}</div>` : '<p class="muted small">Guarda una cita desde la ficha de un libro y aparecerá aquí.</p>'}`;
};

/* ---------- Vida lectora: el mejor de cada mes y duelos hasta el libro del año ---------- */
const vidaPref = y => DB.get('pref-vida-' + y) || { id: 'pref-vida-' + y, type: 'pref', picks: {}, duels: {} };
/* Cuadro: ene-feb, mar-abr y sus ganadores; luego contra may-jun. La otra mitad, en espejo. */
const ROUNDS = [
  ['Primera ronda', [['a', 0, 1], ['b', 2, 3], ['e', 4, 5], ['f', 6, 7], ['g', 8, 9], ['h', 10, 11]]],
  ['Segunda ronda', [['c', 'a', 'b'], ['i', 'g', 'h']]],
  ['Semifinales', [['l', 'c', 'e'], ['r', 'f', 'i']]],
  ['Final', [['z', 'l', 'r']]]
];
function vida(y) {
  const pref = vidaPref(y), done = finished().filter(r => (r.finish || '').startsWith(y)).sort(byFinish);
  const months = Array.from({ length: 12 }, (_, i) => {
    const books = uniq(done.filter(r => +r.finish.slice(5, 7) === i + 1).map(r => r.workId));
    const id = books.includes(pref.picks[i]) ? pref.picks[i] : books.length === 1 ? books[0] : null;
    return { books, id, wait: books.length > 0 && !id };
  });
  const node = {}, duels = [];
  months.forEach((m, i) => node[i] = m);
  for (const [round, list] of ROUNDS) for (const [key, x, z] of list) {
    const a = node[x], b = node[z];
    const d = { key, round, a: a.id, b: b.id, id: null, wait: a.wait || b.wait, open: false };
    if (!d.wait) {
      if (!a.id || !b.id || a.id === b.id) d.id = a.id || b.id || null;
      else {
        d.open = true; d.pair = [a.id, b.id].sort().join('|');
        const saved = pref.duels[key];
        if (saved?.pair === d.pair && (saved.id === a.id || saved.id === b.id)) d.id = saved.id;
        d.wait = !d.id;
      }
    }
    node[key] = d; duels.push(d);
  }
  return { pref, months, node, duels, winner: DB.get(node.z.id) ? node.z.id : null, total: done.length, waiting: months.filter(m => m.wait).length, next: duels.find(d => d.open && !d.id) };
}
const yearStepper = (act, y) => `<span class="ystep">${btn(act, '‹', '-1', 'small round')}<b>${y}</b><button type="button" class="btn small round" data-act="${act}" data-id="1"${+y >= +today().slice(0, 4) ? ' disabled' : ''} aria-label="Año siguiente">›</button></span>`;
let cardYear = '';
function vidaCard() {
  const y = cardYear || today().slice(0, 4), v = vida(y), w = v.winner && DB.get(v.winner);
  const emotions = (w?.emotions || []).map(x => x.split(' ')[0]).join(' ');
  return `<div class="vidacard"><div class="vhead"><h3 class="display">Vida lectora</h3>${yearStepper('card-year', y)}</div><div class="vbody">${w ? `<a href="#/libro/${w.id}" class="vcover">${workCover(w)}</a><div class="vtext"><div class="kicker">Libro del año</div><b>${esc(w.title)}</b><i>${esc(authorsText(w))}</i><div>${stars(w.rating)} <span>${emotions}</span></div></div>` : `<div class="vcover"><div class="cover blank">♛</div></div><div class="vtext"><div class="kicker">Libro del año</div><i>${v.total ? 'Elige el mejor de cada mes y enfréntalos en duelos.' : 'No hay libros terminados en ' + y + '.'}</i></div>`}</div>${v.total ? `<a class="vlink" href="#/vida/${y}">${w ? 'ver los duelos' : 'empezar los duelos'}</a>` : ''}</div>`;
}
let vidaYear = '';
V.vida = year => {
  const now = today().slice(0, 4), y = /^\d{4}$/.test(year || '') ? year : now; vidaYear = y;
  const v = vida(y), w = v.winner && DB.get(v.winner);
  const month = (m, i) => {
    const b = m.id && DB.get(m.id);
    return `<button type="button" class="vmonth${m.wait ? ' wait' : ''}" data-act="vida-month" data-id="${i}"${m.books.length ? '' : ' disabled'} aria-label="${FULL_MONTHS[i]}: ${b ? esc(b.title) : m.wait ? 'elige el mejor' : 'sin lecturas'}">${b ? workCover(b) : `<span class="vhole">${m.wait ? '?' : '–'}</span>`}<small>${MONTH_NAMES[i]}${m.books.length > 1 ? ' · ' + m.books.length : ''}</small></button>`;
  };
  const side = (id, win) => { const b = id && DB.get(id); return `<span class="vside${win === id && id ? ' win' : win ? ' lose' : ''}">${b ? workCover(b) : '<span class="vhole">?</span>'}<small>${b ? esc(b.title) : 'Por decidir'}</small></span>`; };
  const rounds = ROUNDS.map(([name], n) => {
    const list = v.duels.filter(d => d.round === name && (d.open || (d.wait && (d.a || d.b))));
    return list.length ? `<h4 class="ihead">${name}</h4><div class="vduels${n ? ' later' : ''}">${list.map(d => `<button type="button" class="vduel" data-act="vida-duel" data-id="${d.key}"${d.open ? '' : ' disabled'}>${side(d.a, d.id)}<em>vs</em>${side(d.b, d.id)}</button>`).join('')}</div>` : '';
  }).join('');
  const status = v.waiting ? `Te falta elegir el mejor de ${v.waiting} ${v.waiting === 1 ? 'mes' : 'meses'}.` : v.next ? 'Quedan duelos por decidir.' : '';
  return `<a class="small" href="#/perfil">← Perfil</a><div class="between section"><h2 class="display">Vida lectora</h2>${yearStepper('vida-year', y)}</div>
  ${w ? `<div class="vchamp"><a href="#/libro/${w.id}">${workCover(w)}</a><div class="ctext"><div class="kicker">♛ Libro del año</div><b>${esc(w.title)}</b><i>${esc(authorsText(w))}</i><div>${stars(w.rating)}</div>${shareBtn('vida', y, ' Compartir el cuadro')}</div></div>` : ''}
  ${v.total ? `<h4 class="ihead">El mejor de cada mes</h4><p class="small muted">Toca un mes para elegir. ${status}</p><div class="vmonths">${v.months.map(month).join('')}</div>
  ${v.next ? `<div class="actions center">${btn('vida-duel', '⚔ Jugar el siguiente duelo', v.next.key, 'primary')}</div>` : ''}${rounds}` : `<p class="muted small">Todavía no hay libros terminados en ${y}.</p>`}`;
};
function pickVidaMonth(i) {
  const y = vidaYear, v = vida(y), m = v.months[i];
  const box = modal(`Mejor libro de ${FULL_MONTHS[i].toLowerCase()}`, `<div class="covergrid">${m.books.map(id => { const w = DB.get(id); return `<button type="button" class="coverpick${m.id === id ? ' on' : ''}" data-pick="${id}" title="${esc(w.title)}" aria-label="${esc(w.title)}">${workCover(w)}<small>${esc(w.title)}</small></button>`; }).join('')}</div>`);
  $('.modal', box).classList.add('fit', 'picks');
  $('.modal', box).style.setProperty('--n', Math.min(4, Math.max(2, m.books.length)));
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const pref = vidaPref(y);
    DB.put({ ...pref, picks: { ...pref.picks, [i]: b.dataset.pick } }); box.close(); App.refresh();
  });
}
/* Al elegir en un duelo pendiente, salta solo al siguiente. */
function playDuel(key) {
  const y = vidaYear, d = vida(y).node[key]; if (!d?.open) return;
  const side = id => { const w = DB.get(id); return `<button type="button" class="coverpick${d.id === id ? ' on' : ''}" data-pick="${id}" aria-label="${esc(w.title)}">${workCover(w)}<small>${esc(w.title)}</small></button>`; };
  const box = modal(d.round === 'Final' ? 'La gran final' : d.round === 'Semifinales' ? 'Semifinal' : 'Duelo', `<p class="small muted">¿Cuál te quedas?</p><div class="duel">${side(d.a)}<em>vs</em>${side(d.b)}</div>`);
  $('.modal', box).classList.add('duelmodal');
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const pref = vidaPref(y), fresh = !d.id;
    DB.put({ ...pref, duels: { ...pref.duels, [key]: { pair: d.pair, id: b.dataset.pick } } });
    box.close(); App.refresh();
    const after = vida(y);
    if (fresh && after.next) setTimeout(() => playDuel(after.next.key), 150);
    else if (fresh && after.winner && !after.waiting) toast('¡Ya tienes tu libro del año! ♛');
  });
}
function pickFavorite(i) {
  const p = profile(), current = p.ids?.[i] && DB.get(p.ids[i]);
  const all = DB.all('work').sort((a, b) => a.title.localeCompare(b.title, 'es'));
  const box = modal('Libro favorito', `<input placeholder="Buscar…" aria-label="Buscar libro"><div class="covergrid favs"></div>${current ? `<div class="actions"><a class="btn small" href="#/libro/${current.id}">Ver el libro</a><button type="button" class="btn small" data-pick="">Quitar</button></div>` : ''}`);
  const draw = q => $('.favs', box).innerHTML = all.filter(w => norm(titlesOf(w) + ' ' + authorFind(w)).includes(norm(q))).map(w => `<button type="button" class="coverpick${current === w ? ' on' : ''}" data-pick="${w.id}" title="${esc(w.title)}" aria-label="${esc(w.title)}">${workCover(w)}<small>${esc(w.title)}</small></button>`).join('') || '<p class="muted">No hay libros que coincidan.</p>';
  $('input', box).oninput = e => draw(e.target.value);
  box.addEventListener('click', e => {
    if (e.target.closest('a')) return box.close();
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const ids = Array.from({ length: 5 }, (_, n) => p.ids?.[n] || '').map(id => id === b.dataset.pick ? '' : id);
    ids[i] = b.dataset.pick;
    DB.put({ ...profile(), ids }); box.close(); App.refresh();
  });
  draw('');
}

/* Descartar (o recuperar) un libro suelto. Los de sagas abandonadas se recuperan desde la saga. */
function discardBtn(w) {
  const state = statusOf(w);
  if (sagaDropped(w) || !['Pendiente', 'Descartado'].includes(state)) return '';
  const off = state === 'Descartado', label = off ? 'Recuperar: volver a pendientes' : 'Descartar este libro';
  return `<button type="button" class="btn small round discard" data-act="discard" data-id="${w.id}" aria-label="${label}" title="${label}">${off ? '↺' : ico('<circle cx="12" cy="12" r="8"/><path d="M6.500 17.500l11-11"/>')}</button>`;
}

/* Botones de la ficha cuando todavía no tienes el libro. */
function ownButtons(w) {
  const copies = DB.where('copy', 'workId', w.id);
  const pre = copies.find(c => c.state === 'En preventa');
  if (pre) { const x = releaseOf(pre); return `<div class="prenote"><span class="pretag ${releaseTone(x)}">En preventa</span><span class="small muted">${[pre.preordered && 'Preventa: ' + fdate(pre.preordered), x.none ? 'Sin fecha de salida' : x.label].filter(Boolean).join(' · ')}</span>${btn('arrived', '✓ Ya lo tengo', pre.id, 'small primary')}</div>`; }
  const mine = copies.filter(c => c.state !== 'Devuelto' && c.state !== 'Colaboración');
  if (mine.some(c => c.state !== 'Lista de deseos')) return '';
  return `<div class="row ownbtns">${mine.length ? '' : btn('wish', '♡ Añadir a deseos', w.id, 'small')}${btn('got-it', '✓ Ya lo tengo', w.id, 'small')}${btn('preorder', 'En preventa', w.id, 'small')}</div>`;
}

/* ---------- colaboraciones ---------- */
const lateBadge = c => !['Completada', 'Cancelada'].includes(collabState(c)) && collabUnpublished(c) ? '<span class="late soon">No publicado</span>' : collabLate(c) ? '<span class="late">⏳ +2 meses</span>' : '';
const collabChecks = c => `<div class="row">${[['collabIg', 'Instagram'], ['collabBlog', 'Blog']].map(([k, t]) => `<label class="row collabcheck"><input type="checkbox" data-check="${k}" data-id="${c.id}"${c[k] ? ' checked' : ''}> ${t}</label>`).join('')}</div>`;
/* Cancelar a mano, o recuperar; si es por el libro, se explica. */
function collabCancelRow(c) {
  const state = collabState(c);
  const link = (act, text) => `<button type="button" class="linkbtn" data-act="${act}" data-id="${c.id}">${text}</button>`;
  if (state === 'Completada') return !c.collabDone ? '' : `<div class="collabfoot">${c.collabWhere ? `<span class="tiny muted">Publicada en ${esc(c.collabWhere)}</span>` : ''}${link('collab-done', 'Deshacer «completada»')}</div>`;
  if (state !== 'Cancelada') return `<div class="collabfoot">${link('collab-done', 'Marcar como completada')}${link('collab-cancel', 'Cancelar colaboración')}</div>`;
  const auto = collabAuto(c);
  return auto ? `<p class="tiny muted">Cancelada porque el libro está ${auto}.</p>` : `<button type="button" class="linkbtn" data-act="collab-cancel" data-id="${c.id}">Recuperar colaboración</button>`;
}
const collabActions = c => (collabState(c) === 'Cancelada' ? '' : collabChecks(c)) + collabCancelRow(c);
const collabEdition = c => { const e = DB.get(c.editionId); return e?.language || ''; };
const collabMeta = c => [c.collabFrom && esc(c.collabFrom), esc(collabEdition(c)), c.bought && 'Recibido el ' + fdate(c.bought)].filter(Boolean).join(' · ');
const collabCopies = () => DB.all('copy').filter(c => c.collab && DB.get(c.workId));
/* Pestaña Colabs: menú por estado de la colaboración; en las pendientes, un grupo por lo que toca hacer. */
const collabUI = { tab: 'Pendientes', late: false, from: '', menu: '' };
const collabTab = c => ({ Completada: 'Completadas', Cancelada: 'Canceladas' })[collabState(c)] || 'Pendientes';
function collabCard(c) {
  const w = DB.get(c.workId), e = DB.get(c.editionId), state = collabState(c), more = collabUI.menu === c.id;
  const act = (name, text, cls = '') => btn(name, text, c.id, 'small ' + cls), site = (key, text) => `<button type="button" class="btn small${c[key] ? ' on' : ''}" data-act="collab-site" data-id="${c.id}" data-v="${key}" aria-pressed="${!!c[key]}">${c[key] ? '✓ ' : ''}${text}</button>`;
  const sites = site('collabIg', 'Instagram') + site('collabBlog', 'Blog') + (c.collabDone ? '' : act('collab-done', 'Otro sitio'));
  let body = '', actions = '';
  if (state === 'Completada') {
    const where = [c.collabIg && 'Instagram', c.collabBlog && 'Blog', c.collabDone && (c.collabWhere || 'otro sitio')].filter(Boolean);
    body = `<div class="cok">✓ Publicada en ${esc(where.length > 1 ? where.slice(0, -1).join(', ') + ' y ' + where[where.length - 1] : where[0])}</div>`;
    if (more) actions = sites + act('collab-undo', 'Volver a pendientes');
  } else if (state === 'Cancelada') {
    const auto = collabAuto(c);
    if (auto) body = `<div class="cmeta">Cancelada porque el libro está ${auto}.</div>`; else actions = act('collab-cancel', 'Recuperar');
  } else {
    const r = readingsOf(w).filter(x => x.status === 'Leyendo' || x.status === 'En pausa').pop();
    if (state === 'Leyendo' && r) body = `<div class="bar"><i style="width:${percent(r)}%"></i></div><div class="cmeta">${r.status === 'En pausa' ? 'En pausa · ' : ''}${progressText(r)}</div>`;
    if (state === 'Falta reseña' && !more) body = '<div class="cmeta">¿Dónde la has publicado?</div>';
    actions = more ? act('collab-done', 'Marcar como completada') + act('collab-cancel', 'Cancelar colaboración')
      : state === 'Falta reseña' ? sites : state === 'Leyendo' ? btn('session', '＋ Sesión', w.id, 'small primary') : act('collab-read', 'Empezar a leer', 'primary');
  }
  return `<div class="ccol"><a href="#/libro/${w.id}" class="ccolcover" tabindex="-1" aria-hidden="true">${coverHTML(w.title, coverOf(e) || coverOf(mainEdition(w)))}</a><div class="ccolbody"><div class="ccoltop"><a href="#/libro/${w.id}">${esc(w.title)}</a>${state === 'Cancelada' ? '' : `<button type="button" class="cdots" data-act="collab-more" data-id="${c.id}" aria-expanded="${more}" aria-label="Más opciones de ${esc(w.title)}">⋯</button>`}</div>
  <div class="cmeta">${[esc(c.collabFrom || ''), esc(collabEdition(c))].filter(Boolean).join(' · ')}${c.bought ? `<div>Recibido el ${fdate(c.bought)}</div>` : ''}</div>${lateBadge(c) ? `<div>${lateBadge(c)}</div>` : ''}${body}${actions ? `<div class="cacts">${actions}</div>` : ''}</div></div>`;
}
V.colaboraciones = () => {
  const every = collabCopies(), ui = collabUI, tabs = ['Pendientes', 'Completadas', 'Canceladas'];
  if (!every.length) return `${libHead('colaboraciones')}<div class="section"></div><p class="muted small">Marca «Es una colaboración» o elige el estado «Colaboración» al añadir un libro o un ejemplar, y aparecerá aquí.</p>`;
  const by = (a, b) => (a.bought || '9999').localeCompare(b.bought || '9999');
  const mine = every.filter(c => collabTab(c) === ui.tab).sort(ui.tab === 'Pendientes' ? (a, b) => collabLate(b) - collabLate(a) || by(a, b) : (a, b) => (b.bought || '').localeCompare(a.bought || ''));
  const late = ui.tab === 'Pendientes' ? mine.filter(collabLate) : [];
  if (!late.length) ui.late = false;
  const base = ui.late ? late : mine, senders = uniq(base.map(c => c.collabFrom).filter(Boolean)).sort((a, b) => a.localeCompare(b, 'es'));
  if (!senders.includes(ui.from)) ui.from = '';
  const list = base.filter(c => !ui.from || c.collabFrom === ui.from), cards = l => `<div class="ccols">${l.map(collabCard).join('')}</div>`;
  const groups = () => ['Falta reseña', 'Leyendo', 'Por leer'].map(s => { const l = list.filter(c => collabState(c) === s); return l.length ? `<h4 class="cgroup">${s} · ${l.length}</h4>${cards(l)}` : ''; }).join('');
  return `${libHead('colaboraciones')}<div class="colabs"><div class="cmenu" role="group" aria-label="Estado de la colaboración">${tabs.map(t => `<button type="button" data-act="collab-tab" data-id="${t}" aria-pressed="${ui.tab === t}"><b>${every.filter(c => collabTab(c) === t).length}</b>${t}</button>`).join('')}</div>
  ${late.length ? `<button type="button" class="clate" data-act="collab-late" aria-pressed="${ui.late}"><span>⏳ ${late.length === 1 ? '1 lleva' : late.length + ' llevan'} más de 2 meses</span><span aria-hidden="true">${ui.late ? '✕' : '›'}</span></button>` : ''}
  <div class="chead"><h3>${ui.late ? 'Más de 2 meses' : ui.tab}</h3>${senders.length ? `<select data-collabfrom aria-label="Quién te envió el libro"><option value="">De todos</option>${senders.map(x => `<option${x === ui.from ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>` : ''}</div>
  ${list.length ? (ui.tab === 'Pendientes' ? groups() : cards(list)) : `<p class="cnone">${ui.tab === 'Pendientes' ? 'No tienes nada pendiente 🎉' : 'Nada por aquí.'}</p>`}</div>`;
};
/* Resumen en la ficha del libro: una caja por ejemplar recibido. */
function collabPanel(w) {
  return DB.where('copy', 'workId', w.id).filter(c => c.collab).map(c => `<div class="panel collabbox"><div class="between"><b>🤝 Colaboración</b><span class="chips"><span class="chip on">${collabState(c)}</span>${lateBadge(c)}</span></div><div class="small muted">${collabMeta(c)}</div>${c.collabNotes ? `<div class="small">${esc(c.collabNotes)}</div>` : ''}${collabActions(c)}</div>`).join('');
}

/* ---------- próximas novedades ---------- */
function upcomingList() {
  const now = today(), year = now.slice(0, 4);
  return DB.all('work').filter(w => !isOut(w) && statusOf(w) !== 'Descartado').map(w => {
    const editions = editionsOf(w);
    const date = editions.map(e => e.published).filter(d => d && d > now).sort()[0];
    const only = editions.map(e => String(e.year || '')).filter(y => y >= year).sort()[0];
    return date ? { w, sort: date, label: fdate(date) } : only ? { w, sort: only + '-99', label: only } : { w, sort: 'z', label: 'Sin fecha' };
  }).sort((a, b) => a.sort.localeCompare(b.sort) || a.w.title.localeCompare(b.w.title, 'es'));
}
const upcomingCard = x => `<a class="book" href="#/libro/${x.w.id}">${workCover(x.w)}<h4>${esc(x.w.title)}</h4><div class="small muted">${x.label}</div></a>`;
/* En Inicio, las 15 primeras y sin las que ya están en preventa; en «Ver más», todas. */
function upcomingBlock() {
  const all = upcomingList(); if (!all.length) return '';
  const bought = new Set(preorders().map(x => x.w.id)), rest = all.filter(x => !bought.has(x.w.id)), dated = rest.filter(x => x.sort !== 'z');
  return `<div class="section between"><h3>Próximas novedades</h3><a class="small" href="#/novedades">Ver más</a></div>${dated.length ? novStrip(dated.slice(0, 15).map(x => novCard(x.w, workCover(x.w), x.label))) : `<p class="muted small">${rest.length ? 'Ninguna con fecha anunciada.' : 'Las que esperas ya están en preventa.'}</p>`}`;
}
V.novedades = () => {
  const all = upcomingList();
  return `<a class="small" href="#/inicio">← Inicio</a><h2 class="section">Próximas novedades</h2>${all.length ? `<div class="recent full"><div class="grid">${all.map(upcomingCard).join('')}</div></div>` : '<p class="muted small">No tienes libros pendientes de publicación.</p>'}`;
};

/* ---------- Valora tus lecturas ---------- */
/* Leídos a los que les faltan estrellas o huellas. El que completas sigue a la vista hasta que pasas a otro. */
function rateQueue() {
  const lastRead = w => readingsOf(w).filter(r => r.status === 'Leído').sort((a, b) => (a.finish || '').localeCompare(b.finish || '')).pop();
  const missing = { all: w => !num(w.rating) || !(w.emotions || []).length, rating: w => !num(w.rating), huellas: w => !(w.emotions || []).length };
  const pick = f => DB.all('work').filter(w => lastRead(w) && missing[f](w))
    .sort((a, b) => (lastRead(b).finish || '').localeCompare(lastRead(a).finish || '')).map(w => w.id);
  let filter = 'all', queue = pick(filter);
  const onResize = () => fit();
  const m = modal('Valora tus lecturas', '<div class="rqfilters"></div><div class="rq"></div>', { onClose: () => { removeEventListener('resize', onResize); App.refresh(); } });
  $('.modal', m).classList.add('rateq');
  const box = $('.rq', m);
  let i = 0;
  /* Todo se encoge lo necesario para no tener barra vertical. */
  const fit = () => {
    const win = $('.modal', m);
    box.style.zoom = '';
    for (let z = 1; z > .55 && win.scrollHeight > win.clientHeight + 1; z -= .04) box.style.zoom = z - .04;
  };
  addEventListener('resize', onResize);
  const filters = $('.rqfilters', m);
  const drawFilters = () => filters.innerHTML = [['all', 'Todos'], ['rating', 'Sin nota'], ['huellas', 'Sin huellas']].map(([f, t]) => `<button type="button" class="chip${f === filter ? ' on' : ''}" data-f="${f}" aria-pressed="${f === filter}">${t} · ${f === filter ? queue.length : pick(f).length}</button>`).join('');
  filters.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; queue = pick(filter); i = 0; draw(); });
  const draw = () => {
    drawFilters();
    const w = queue.length && DB.get(queue[i]);
    if (!w) { box.innerHTML = '<p class="muted" style="text-align:center">¡No queda nada por valorar aquí! 🎉</p>'; box.style.zoom = ''; return; }
    const r = lastRead(w), side = (n, cls) => { const x = queue[n] && DB.get(queue[n]); return `<div class="side ${cls}" data-go="${n - i}">${x ? workCover(x) : ''}</div>`; };
    box.innerHTML = `<div class="rqcount">${i + 1} de ${queue.length}</div>
      <div class="rqstage">${side(i - 1, 'prev')}<div class="now">${workCover(w)}</div>${side(i + 1, 'next')}
      <button type="button" class="rqarrow prev" data-go="-1" aria-label="Libro anterior"${i ? '' : ' hidden'}>${ICONS['‹'][0]}</button><button type="button" class="rqarrow next" data-go="1" aria-label="Libro siguiente"${i < queue.length - 1 ? '' : ' hidden'}>${ICONS['›'][0]}</button></div>
      <h4>${esc(w.title)}</h4><div class="small muted">${esc(authorsText(w))}</div>${r.finish ? `<div class="rqdate">Leído ${fdate(r.finish)}</div>` : ''}
      <div class="rqlabel">Nota</div>${rateHTML('queue', w.rating)}
      <div class="rqlabel">Huellas emocionales</div><div class="chips">${EMOTIONS.map(x => `<button type="button" class="chip${(w.emotions || []).includes(x) ? ' on' : ''}" data-huella="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <details><summary class="small">Reseña (opcional)</summary><textarea rows="4" aria-label="Mi reseña">${esc(w.review)}</textarea></details>`;
    fit();
    $('details', box).addEventListener('toggle', fit);
  };
  const go = step => {
    const n = i + step; if (n < 0 || n >= queue.length) return;
    document.activeElement?.blur();
    const target = queue[n], w = DB.get(queue[i]);
    if (!w || !missing[filter](w)) queue.splice(i, 1); // ya está valorado: sale de la lista
    i = queue.indexOf(target); draw(); $('.modal', m).scrollTop = 0;
  };
  box.addEventListener('click', e => {
    const step = e.target.closest('[data-go]'); if (step) return go(+step.dataset.go);
    const h = e.target.closest('[data-huella]'); if (!h) return;
    const w = DB.get(queue[i]), v = h.dataset.huella, had = (w.emotions || []).includes(v);
    DB.put({ ...w, emotions: had ? w.emotions.filter(x => x !== v) : [...(w.emotions || []), v] });
    h.classList.toggle('on', !had);
    drawFilters();
  });
  box.addEventListener('rated', e => {
    const w = DB.get(queue[i]), r = lastRead(w), value = e.detail.value;
    DB.put({ ...w, rating: value, ratingCleared: !value });
    if (!num(r.rating) && value) DB.put({ ...r, rating: value });
    drawFilters();
  });
  box.addEventListener('change', e => { if (e.target.matches('textarea')) DB.put({ ...DB.get(queue[i]), review: e.target.value }); });
  // Con el dedo: deslizar a la derecha, anterior; a la izquierda, siguiente.
  let from = null;
  box.addEventListener('touchstart', e => from = e.target.closest('textarea, .rate') ? null : [e.touches[0].clientX, e.touches[0].clientY], { passive: true });
  box.addEventListener('touchend', e => {
    if (!from) return;
    const dx = e.changedTouches[0].clientX - from[0], dy = e.changedTouches[0].clientY - from[1]; from = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) go(dx > 0 ? -1 : 1);
  }, { passive: true });
  draw();
}
