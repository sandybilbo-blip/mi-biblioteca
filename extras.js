/* ---------- «Elige por mí», clubs de lectura y copia en Google Drive ---------- */

/* ¿Qué leo ahora? Pendientes al azar; de una saga, solo el tomo que toca. */
const pick = { genre: '', tag: '', short: false, ids: [] };
const pagesOf = w => num(mainEdition(w)?.pages);
const wasRead = w => readingsOf(w).some(r => r.status === 'Leído');
/* Números de una saga ya leídos, sueltos o dentro de un recopilatorio. */
const coveredTomes = books => new Set(books.flatMap(w => volumesOf(w).length ? readingsOf(w).flatMap(r => tomesDone(r, w).map(t => t.n)) : wasRead(w) && String(w.sagaNumber ?? '') !== '' ? [num(w.sagaNumber)] : []));
function sagaNext(name) {
  const books = sagaBooks(norm(name));
  if (books.some(w => ['Leyendo', 'En pausa'].includes(statusOf(w)))) return null;
  const main = books.filter(w => !isExtra(w));
  const covered = coveredTomes(books);
  const done = w => wasRead(w) || (volumesOf(w).length ? volumesOf(w).filter(n => !extraNumber(n)).every(n => covered.has(n)) : covered.has(sagaOrder(w)));
  const next = main.filter(w => !done(w) && !main.some(o => o !== w && sagaOrder(o) === sagaOrder(w) && wasRead(o))).sort((a, b) => sagaOrder(a) - sagaOrder(b))[0];
  if (!next) return null;
  // Sin saltos: los tomos anteriores tienen que estar en la biblioteca (y leídos).
  const n = sagaOrder(next);
  if (n < 1e9) for (let i = 1; i < n; i++) if (!main.some(w => sagaOrder(w) === i || volumesOf(w).includes(i))) return null;
  return next;
}
/* Extras sin leer que van antes del tomo propuesto. */
const extrasBefore = (w, covered = w.saga && coveredTomes(sagaBooks(norm(w.saga)))) => !w.saga || isExtra(w) || sagaOrder(w) === 1e9 ? [] : sagaBooks(norm(w.saga))
  .filter(x => isExtra(x) && sagaOrder(x) < sagaOrder(w) && !wasRead(x) && !covered.has(sagaOrder(x)) && statusOf(x) === 'Pendiente' && !isWish(x) && !isPreorder(x))
  .sort((a, b) => sagaOrder(a) - sagaOrder(b));
/* Sagas (sin contar las abandonadas) en las que a este libro le toca ya. */
const turnIn = (w, next = k => sagaNext(k)?.id) => sagaKeys(w).filter(k => !DB.get(sagaId(k))?.dropped && next(k) === w.id);
function pickBase() {
  const cache = new Map();
  const nextOf = k => { if (!cache.has(k)) cache.set(k, sagaNext(k)?.id); return cache.get(k); };
  return DB.all('work').filter(w => statusOf(w) === 'Pendiente' && !isWish(w) && !isPreorder(w) && isOut(w) && (!sagasOf(w).length || turnIn(w, nextOf).length));
}
const pickPool = (base = pickBase()) => base.filter(w => (!pick.genre || (w.genres || []).includes(pick.genre)) && (!pick.tag || (w.tags || []).includes(pick.tag))
  && (!pick.short || (pagesOf(w) && pagesOf(w) <= 300)));
/* 3 a pantalla completa, 2 a media pantalla, 1 en el móvil. */
const pickCount = () => innerWidth >= 1040 ? 3 : innerWidth >= 600 ? 2 : 1;
const shuffled = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
function currentPicks(pool, n) {
  const kept = pick.ids.map(id => pool.find(w => w.id === id)).filter(Boolean);
  const more = shuffled(pool.filter(w => !kept.includes(w))).slice(0, Math.max(0, n - kept.length));
  const all = [...kept, ...more];
  pick.ids = all.map(w => w.id);
  return all.slice(0, n);
}
function otherPicks() {
  const pool = pickPool(), n = pickCount(), shown = pick.ids.slice(0, n);
  // Primero los que no se están viendo; si no hay bastantes, se repite alguno.
  const fresh = shuffled(pool.filter(w => !shown.includes(w.id))), rest = shuffled(pool.filter(w => shown.includes(w.id)));
  pick.ids = [...fresh, ...rest].slice(0, n).map(w => w.id);
}
function pickBlock() {
  const base = pickBase();
  if (!base.length) return '';
  const pool = pickPool(base), n = pickCount(), list = currentPicks(pool, n);
  const select = (key, label) => {
    const values = uniq(base.flatMap(x => x[key === 'genre' ? 'genres' : 'tags'] || [])).sort((a, b) => a.localeCompare(b, 'es'));
    return values.length ? `<select data-pickf="${key}" aria-label="${label}" class="pchip${pick[key] ? ' on' : ''}"><option value="">${label}</option>${values.map(v => `<option${v === pick[key] ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>` : '';
  };
  const other = btn('pick-other', n > 1 ? '↻ Otros' : '↻ Otro', '', 'small');
  const card = w => {
    const extras = turnIn(w).flatMap(k => extrasBefore(inSaga(w, k))).filter((x, i, all) => all.findIndex(y => y.id === x.id) === i);
    return `<div class="pitem"><div class="pbody"><a href="#/libro/${w.id}" class="pcover">${workCover(w)}</a><div><h4>${esc(w.title)}</h4><div class="small muted">${esc(authorsText(w))}${pagesOf(w) ? ' · ' + pagesOf(w) + ' págs.' : ''}</div>${extras.length ? `<div class="pextra">Antes de este tienes ${extras.length === 1 ? 'un extra' : extras.length + ' extras'} sin leer: ${extras.map(x => `<a href="#/libro/${x.id}">${esc(numberLabel(x))}</a>`).join(', ')}</div>` : ''}</div></div>
  <div class="row pbtns">${btn('add-reading', 'Empezar a leer', w.id, 'small primary')}${btn('pick-queue', 'A próximas', w.id, 'small')}${n === 1 ? other : ''}</div></div>`;
  };
  return `<div class="section pickcard" data-n="${n}"><div class="between"><h3>¿Qué leo ahora?</h3>${n > 1 && pool.length > n ? other : ''}</div><div class="pfilters">${select('genre', 'Género')}${select('tag', 'Trope')}<button type="button" class="pchip${pick.short ? ' on' : ''}" data-act="pick-short" aria-pressed="${pick.short}" title="Hasta 300 páginas">Cortito</button></div>
  ${list.length ? `<div class="pgrid n${n}">${list.map(card).join('')}</div>` : '<p class="small muted">Ningún pendiente cumple esos filtros.</p>'}</div>`;
}
function pickToNext(id) {
  const pref = DB.get('pref-next'), ids = nextIds();
  if (ids.includes(id)) return toast('Ya está en tus próximas lecturas.');
  if (ids.length >= 3) return toast('Ya tienes 3 próximas lecturas. Quita una antes.');
  DB.put({ ...pref, id: 'pref-next', type: 'pref', ids: [...ids, id] }); App.refresh(); toast('Añadido a tus próximas lecturas.');
}

/* ---------- clubs de lectura ---------- */
const CLUB_STATES = {
  done: ['Cumplido', 'ok'], already: ['Ya lo había leído', 'ok'], late: ['Leído tarde', 'late'],
  reading: ['Leyendo', 'now'], pending: ['Pendiente', 'wait'], unfinished: ['Inconcluso', 'bad'], unread: ['No leído', 'bad'], skip: ['Me lo salto', 'skip']
};
const monthBefore = d => { const [y, m, n] = d.split('-').map(Number), last = new Date(y, m - 1, 0).getDate(); return today(new Date(y, m - 2, Math.min(n, last), 12)); };
/* Mes al que pertenece el libro. En los ya guardados, una reunión del día 1 al 10 es la del mes anterior. */
const clubMonthOf = x => x.month || (+x.meeting.slice(8, 10) <= 10 ? monthBefore(x.meeting) : x.meeting).slice(0, 7);
const clubEntries = () => DB.all('clubbook').filter(x => DB.get(x.workId) && DB.get(x.clubId)).sort((a, b) => clubMonthOf(a).localeCompare(clubMonthOf(b)) || a.meeting.localeCompare(b.meeting) || a.created - b.created);
/* El plazo empieza en la reunión anterior del mismo club (la primera, un mes antes). */
function clubState(x) {
  if (x.manual) return { key: x.manual };
  const before = DB.all('clubbook').filter(o => o.clubId === x.clubId && o.id !== x.id && o.meeting < x.meeting).map(o => o.meeting).sort().pop();
  const from = before || monthBefore(x.meeting), w = DB.get(x.workId), readings = readingsOf(w);
  const finishes = readings.filter(r => r.status === 'Leído' && r.finish > from).map(r => r.finish).sort();
  if (finishes[0] && finishes[0] <= x.meeting) return { key: 'done' };
  if (finishes.length) return { key: 'late' };
  const open = readings.find(r => ['Leyendo', 'En pausa', 'Abandonado'].includes(r.status) && (!r.start || r.start <= x.meeting));
  const over = today() > x.meeting;
  if (open) return over || open.status === 'Abandonado' ? { key: 'unfinished' } : { key: 'reading', percent: Math.round(percent(open)) };
  return { key: over ? 'unread' : 'pending' };
}
function clubPill(x) {
  const s = clubState(x), [label, tone] = CLUB_STATES[s.key];
  return `<span class="cpill ${tone}">${label}${s.percent ? ' ' + s.percent + ' %' : ''}</span>`;
}
function clubTally(list) {
  const keys = list.map(x => clubState(x).key);
  const total = keys.filter(k => !['skip', 'pending', 'reading'].includes(k)).length;
  return { total, done: keys.filter(k => k === 'done' || k === 'already').length };
}
const clubRow = x => {
  const w = DB.get(x.workId);
  return `<div class="crow"><a href="#/libro/${w.id}" class="ccover">${workCover(w)}</a><button type="button" class="cinfo" data-act="club-entry" data-id="${x.id}" aria-label="${esc(w.title)}: cambiar"><span><b>${esc(w.title)}</b><small>${esc(DB.get(x.clubId).name)} · reunión ${fdate(x.meeting)}</small></span>${clubPill(x)}</button></div>`;
};
/* Días que faltan, para el contador de Inicio: solo los diez últimos y sin terminar. */
function clubCountdown(x) {
  const k = clubState(x).key, days = Math.round((Date.parse(x.meeting) - Date.parse(today())) / 864e5);
  return (k === 'pending' || k === 'reading') && days >= 0 && days <= 10 ? days : null;
}
function homeClubRow(x) {
  const w = DB.get(x.workId), days = clubCountdown(x);
  if (days === null) return clubRow(x);
  const s = clubState(x), label = days === 0 ? '¡Hoy!' : days === 1 ? '1 día' : days + ' días';
  return `<div class="crow count${days <= 3 ? ' soon' : ''}"><a href="#/libro/${w.id}" class="ccover">${workCover(w)}</a><button type="button" class="cinfo" data-act="club-entry" data-id="${x.id}" aria-label="${esc(w.title)}: ${days === 0 ? 'la reunión es hoy' : 'quedan ' + label}. Cambiar">
    <span class="ctxt"><b>${esc(w.title)}</b><small>${esc(DB.get(x.clubId).name)} · reunión ${fdate(x.meeting)}</small></span>
    <span class="cring"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28"/><circle class="arc" cx="32" cy="32" r="28" pathLength="100" stroke-dasharray="${days * 10} 100" transform="rotate(-90 32 32)"/></svg><em>${days === 0 ? '¡Hoy!' : `<strong>${days}</strong>${days === 1 ? 'día' : 'días'}`}</em></span>
    <span class="cprog"><i class="bar"><i style="width:${s.percent || 0}%"></i></i><small>${s.key === 'reading' ? 'Leído ' + s.percent + ' %' : 'Sin empezar'}</small></span></button></div>`;
}
/* Pestaña Clubs: el libro manda; el club y la fecha van debajo. */
function clubCard(x) {
  const w = DB.get(x.workId);
  return `<div class="ccard"><div class="cbig"><a href="#/libro/${w.id}" title="${esc(w.title)}">${workCover(w)}</a>${clubPill(x)}</div><button type="button" data-act="club-entry" data-id="${x.id}" aria-label="${esc(w.title)}: cambiar"><b>${esc(w.title)}</b><span>${esc(authorsText(w))}</span><small>${esc(DB.get(x.clubId).name)} · reunión ${fdate(x.meeting)}</small></button></div>`;
}
let clubMonth = '';
function clubsView() {
  const month = clubMonth || today().slice(0, 7), [y, m] = month.split('-').map(Number);
  const all = clubEntries(), list = all.filter(x => clubMonthOf(x) === month), t = clubTally(list);
  const clubs = DB.all('club').sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return `${profileTabs('clubs')}<div class="cmonth">${btn('club-month', '‹', '-1', 'small round')}<h2 class="display">${FULL_MONTHS[m - 1]} ${y}</h2>${btn('club-month', '›', '1', 'small round')}</div>
  <div class="ccards">${list.map(clubCard).join('') || '<p class="muted small">No hay libro de club de este mes.</p>'}</div>
  <div class="cadd">${btn('club-add', '＋ Libro del mes', '', 'primary')}</div>
  <h4 class="clubshead">Mis clubs</h4><div class="chips clubchips">${clubs.map(c => `<a class="chip" href="#/perfil/clubs/${c.id}">${esc(c.name)} ›</a>`).join('')}<button type="button" class="chip newchip" data-act="club-new">＋ Nuevo club</button></div>
  ${t.total ? `<p class="small muted">Este mes: ${t.done} de ${t.total} cumplidos</p>` : ''}`;
}
function newClub() {
  formModal('Nuevo club', [['name', 'Nombre del club', 'text', { required: true, full: true }]], {}, v => {
    const name = v.name.trim();
    if (!name) return false;
    if (DB.all('club').some(c => norm(c.name) === norm(name))) { toast('Ya tienes un club con ese nombre.'); return false; }
    DB.put({ type: 'club', name });
  });
}
/* Resumen de un club en un año. */
let clubYear = '';
const clubYearList = (id, year) => clubEntries().filter(x => x.clubId === id && clubMonthOf(x).startsWith(year));
function clubFigures(list) {
  const keys = list.map(x => clubState(x).key), count = (...k) => keys.filter(x => k.includes(x)).length;
  const done = count('done', 'already'), late = count('late'), unfinished = count('unfinished'), unread = count('unread'), closed = done + late + unfinished + unread;
  const figures = [[done, done === 1 ? 'cumplido' : 'cumplidos']];
  if (late) figures.push([late, 'tarde']);
  if (unfinished) figures.push([unfinished, unfinished === 1 ? 'inconcluso' : 'inconclusos']);
  if (unread) figures.push([unread, unread === 1 ? 'no leído' : 'no leídos']);
  if (closed) figures.push([Math.round(done / closed * 100) + ' %', 'a tiempo']);
  return figures;
}
const shortState = k => ({ done: 'Cumplido', already: 'Ya leído', late: 'Tarde', reading: 'Leyendo', pending: 'Pendiente', unfinished: 'Inconcluso', unread: 'No leído', skip: 'Saltado' })[k];
function clubSummary(id) {
  const c = DB.get(id);
  if (!c || c.type !== 'club') return clubsView();
  const year = clubYear || today().slice(0, 4), list = clubYearList(id, year);
  return `${profileTabs('clubs')}<a class="small" href="#/perfil/clubs">← Clubs</a><div class="between chead"><h2 class="display">${esc(c.name)}</h2><span class="row"><span class="myear">${btn('club-year', '‹', '-1', 'small round')}<b>${year}</b>${btn('club-year', '›', '1', 'small round')}</span>${list.length ? shareBtn('club', id + '~' + year) : ''}</span></div>
  ${list.length ? `<div class="cfigures">${clubFigures(list).map(([v, t]) => `<div><strong>${v}</strong><small>${t}</small></div>`).join('')}</div>
  <div class="cgrid">${list.map(x => {
    const w = DB.get(x.workId), k = clubState(x).key;
    return `<button type="button" class="cbook s-${k}" data-act="club-entry" data-id="${x.id}" aria-label="${esc(w.title)}: ${shortState(k)}. Cambiar"><small>${MONTH_NAMES[+clubMonthOf(x).slice(5) - 1]}</small><span>${workCover(w)}</span><b>${shortState(k)}</b></button>`;
  }).join('')}</div>` : `<p class="muted small">No hay libros de este club en ${year}.</p>`}
  <div class="actions center">${btn('club-add', '＋ Libro del mes', id, 'primary small')}</div>
  <div class="row">${btn('club-rename', 'Cambiar nombre', id, 'small')}${btn('club-del', 'Eliminar club', id, 'small danger')}</div>`;
}
/* En Inicio: lo de este mes y lo que tengas pendiente más adelante. */
function clubsBlock() {
  const month = today().slice(0, 7);
  const list = clubEntries().filter(x => clubMonthOf(x) === month || (x.meeting >= today() && ['pending', 'reading'].includes(clubState(x).key)));
  if (!list.length) return '';
  return `<div class="section between"><h3>Mis clubs</h3><a class="small" href="#/perfil/clubs">Ver todo</a></div><div class="clist home">${list.map(homeClubRow).join('')}</div>`;
}
const manualOptions = [['', 'Automático (según tus lecturas)'], ...Object.entries(CLUB_STATES).filter(([k]) => !['reading', 'pending'].includes(k)).map(([k, [t]]) => [k, t])];
function addClubBook(preset) {
  const clubs = DB.all('club').sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const works = DB.all('work').sort((a, b) => a.title.localeCompare(b.title, 'es'));
  let chosen = '';
  const month = clubMonth && clubMonth !== today().slice(0, 7) ? clubMonth + '-15' : '';
  const box = modal('Libro del mes', `<form class="form clubform">
    ${clubs.length ? `<label class="full">Club<select name="club">${clubs.map(c => `<option value="${c.id}"${c.id === preset ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="">＋ Otro club…</option></select></label>` : ''}
    <label class="full newclub">Nombre del club<input name="clubname"></label>
    <label class="full">Libro del mes de<input name="month" type="month" required value="${clubMonth || today().slice(0, 7)}"></label>
    <label class="full">Fecha de la reunión<input name="meeting" type="date" required value="${month}"></label>
    <label class="full">Libro<input class="clubq" placeholder="Busca en tu biblioteca…" autocomplete="off"></label>
    <div class="full covergrid clubpicks"></div>
    <details class="full newbook"><summary>No está en mi biblioteca</summary><label>Título<input name="title"></label><label>Autor/a<input name="author"></label><p class="tiny muted">Se añade como pendiente, sin ejemplar.</p></details>
    <label class="full">Resultado<select name="manual">${manualOptions.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
    <div class="actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
  const form = $('form', box), sel = form.elements.club;
  const showNew = () => $('.newclub', box).hidden = !!sel?.value;
  if (sel) sel.onchange = showNew;
  showNew();
  const draw = q => {
    const found = norm(q) ? works.filter(w => norm(titlesOf(w) + ' ' + authorFind(w)).includes(norm(q))).slice(0, 24) : works.filter(w => w.id === chosen);
    $('.clubpicks', box).innerHTML = found.map(w => `<button type="button" class="coverpick${w.id === chosen ? ' on' : ''}" data-pick="${w.id}" title="${esc(w.title)}" aria-label="${esc(w.title)}">${workCover(w)}<small>${esc(w.title)}</small></button>`).join('');
  };
  $('.clubq', box).oninput = e => draw(e.target.value);
  $('.clubq', box).onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  $('.clubpicks', box).onclick = e => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    chosen = b.dataset.pick; $$('.clubpicks .coverpick', box).forEach(x => x.classList.toggle('on', x === b));
  };
  form.onsubmit = e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form)), name = (v.clubname || '').trim(), title = (v.title || '').trim();
    if (!sel?.value && !name) return toast('Escribe el nombre del club.');
    if (!chosen && !title) return toast('Elige el libro, o escribe su título.');
    const clubId = sel?.value || (clubs.find(c => norm(c.name) === norm(name)) || DB.put({ type: 'club', name })).id;
    const workId = chosen || (works.find(w => norm(w.title) === norm(title)) || createBook({ title, authors: list(v.author), own: '' }).work).id;
    DB.put({ type: 'clubbook', clubId, workId, month: v.month, meeting: v.meeting, manual: v.manual });
    clubMonth = v.month; box.close(); App.refresh(); toast('Guardado');
  };
}
function editClubBook(id) {
  const x = DB.get(id), w = DB.get(x.workId);
  const m = formModal(w.title, [['month', 'Libro del mes de', 'month', { full: true, required: true }], ['meeting', 'Fecha de la reunión', 'date', { full: true }], ['manual', 'Resultado', 'select', { full: true, options: manualOptions }]], { ...x, month: clubMonthOf(x) }, v => {
    if (!v.month) { toast('Elige de qué mes es el libro.'); return false; }
    if (!v.meeting) { toast('Pon la fecha de la reunión.'); return false; }
    DB.put({ ...x, ...v });
  });
  $('.actions', m).insertAdjacentHTML('afterbegin', `<a class="btn small" href="#/libro/${w.id}">Ver el libro</a><button type="button" class="btn small danger" data-remove>Quitar</button>`);
  $('a', $('.actions', m)).onclick = () => m.close();
  $('[data-remove]', m).onclick = () => confirmDo('¿Quitar este libro del club?\n\nEl libro sigue en tu biblioteca.', () => { DB.remove(id); m.close(); }, { yes: 'Quitar' });
}
function renameClub(id) {
  const c = DB.get(id);
  formModal('Nombre del club', [['name', 'Nombre', 'text', { required: true, full: true }]], c, v => { if (!v.name) return false; DB.put({ ...c, name: v.name }); });
}
const deleteClub = id => confirmDo(`¿Eliminar el club «${DB.get(id).name}» y su historial? Los libros siguen en tu biblioteca.`, () => { DB.remove(id, ...DB.all('clubbook').filter(x => x.clubId === id).map(x => x.id)); location.hash = '#/perfil/clubs'; });

/* ---------- copia de seguridad en Google Drive ---------- */
/* Permiso mínimo (drive.file): la app solo ve los archivos que ella misma crea. */
const DRIVE_KEEP = 5, DRIVE_DAYS = 14;
const drivePref = () => DB.get('pref-drive') || { id: 'pref-drive', type: 'pref', client: '', last: '' };
let driveLib = null, driveBusy = false;
function loadDrive() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return driveLib ||= new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = ok; s.onerror = () => { driveLib = null; s.remove(); ko(new Error('No se ha podido conectar con Google.')); };
    document.head.append(s);
  });
}
const driveDays = () => drivePref().last ? Math.floor((Date.parse(today()) - Date.parse(drivePref().last)) / 864e5) : null;
function driveBanner() {
  const days = driveDays();
  if ((days !== null && days < DRIVE_DAYS) || store.get('driveLater', '') > today()) return '';
  const ready = !!drivePref().client;
  if (ready) loadDrive().catch(() => { });
  return `<div class="drivebanner"><span>☁</span><p>${!ready ? 'Activa tu copia de seguridad en Google Drive.' : days === null ? 'Todavía no has guardado ninguna copia en Drive.' : `Hace ${days} días de tu última copia en Drive.`}</p>${ready ? btn('drive-save', 'Guardar en Drive', '', 'small primary') : '<a class="btn small primary" href="#/perfil/ajustes">Activar</a>'}${btn('drive-later', 'Luego', '', 'small')}</div>`;
}
function drivePanel() {
  const p = drivePref(), days = driveDays();
  if (p.client) loadDrive().catch(() => { });
  return `<div class="panel"><h3>Copia en Google Drive</h3>${p.client ? `<p class="small muted">${p.last ? `Última copia: ${fdate(p.last)}.` : 'Todavía no hay ninguna copia.'} Se guardan las ${DRIVE_KEEP} últimas en la carpeta «Mi biblioteca (copias)».</p><div class="row">${btn('drive-save', '☁ Guardar en Drive', '', 'primary')}</div>` : '<p class="small muted">Para activarla hay que crear un identificador gratuito en Google Cloud (una sola vez; los pasos están en el README).</p>'}
  <details class="drivecfg"${p.client ? '' : ' open'}><summary class="small">Identificador de Google</summary><input data-driveclient value="${esc(p.client)}" placeholder="…apps.googleusercontent.com" aria-label="ID de cliente de Google" autocomplete="off"></details></div>`;
}
const driveToken = client => new Promise((ok, ko) => {
  google.accounts.oauth2.initTokenClient({
    client_id: client, scope: 'https://www.googleapis.com/auth/drive.file',
    callback: r => r.access_token ? ok(r.access_token) : ko(new Error('Google no ha dado permiso.')),
    error_callback: e => ko(new Error(e.type === 'popup_closed' ? 'Has cerrado la ventana de Google.' : 'No se ha podido abrir la ventana de Google. Revisa que el navegador permita ventanas emergentes.'))
  }).requestAccessToken();
});
async function uploadBackup(token) {
  const api = 'https://www.googleapis.com/drive/v3/files', auth = { Authorization: 'Bearer ' + token };
  const call = async (url, options = {}) => {
    const r = await fetch(url, { ...options, headers: { ...auth, ...options.headers } });
    if (!r.ok) throw new Error('Google Drive ha respondido con un error (' + r.status + ').');
    return r;
  };
  const find = async q => (await (await call(`${api}?q=${encodeURIComponent(q + ' and trashed=false')}&orderBy=createdTime%20desc&fields=files(id,name)&pageSize=100`)).json()).files || [];
  const json = { 'Content-Type': 'application/json' };
  let [folder] = await find("mimeType='application/vnd.google-apps.folder' and appProperties has { key='mibib' and value='folder' }");
  folder ||= await (await call(api, { method: 'POST', headers: json, body: JSON.stringify({ name: 'Mi biblioteca (copias)', mimeType: 'application/vnd.google-apps.folder', appProperties: { mibib: 'folder' } }) })).json();
  const d = new Date(), name = `mi-biblioteca-copia-${today()}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.json`;
  const body = new Blob([JSON.stringify(exportData())], { type: 'application/json' });
  // Subida «reanudable»: admite copias grandes.
  const start = await call('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', { method: 'POST', headers: json, body: JSON.stringify({ name, parents: [folder.id], appProperties: { mibib: 'backup' } }) });
  await call(start.headers.get('Location'), { method: 'PUT', headers: json, body });
  // Solo se borran copias creadas por la app, y solo después de subir la nueva.
  const old = (await find("appProperties has { key='mibib' and value='backup' }")).slice(DRIVE_KEEP);
  for (const f of old) await call(`${api}/${f.id}`, { method: 'DELETE' }).catch(() => { });
}
async function saveToDrive() {
  if (driveBusy) return;
  const p = drivePref();
  if (!window.google?.accounts?.oauth2) {
    try { await loadDrive(); toast('Listo. Pulsa otra vez «Guardar en Drive».'); } catch (e) { toast(e.message); }
    return;
  }
  driveBusy = true;
  try {
    const token = await driveToken(p.client);
    toast('Guardando en Drive…');
    await uploadBackup(token);
    DB.put({ ...drivePref(), last: today() }); App.refresh(); toast('Copia guardada en tu Drive ✓');
  } catch (e) { toast(e.message || 'No se ha podido guardar en Drive.'); }
  finally { driveBusy = false; }
}
