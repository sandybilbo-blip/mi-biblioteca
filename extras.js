/* ---------- «Elige por mí», clubs de lectura y copia en Google Drive ---------- */

/* ¿Qué leo ahora? Un pendiente al azar, con filtros. */
const pick = { genre: '', tag: '', short: false, id: '' };
const pagesOf = w => num(mainEdition(w)?.pages);
function pickPool() {
  return DB.all('work').filter(w => statusOf(w) === 'Pendiente' && !isWish(w) && isOut(w)
    && (!pick.genre || (w.genres || []).includes(pick.genre)) && (!pick.tag || (w.tags || []).includes(pick.tag))
    && (!pick.short || (pagesOf(w) && pagesOf(w) <= 300)));
}
const another = pool => { const rest = pool.filter(w => w.id !== pick.id), list = rest.length ? rest : pool; return list[Math.floor(Math.random() * list.length)]; };
function pickBlock() {
  const base = DB.all('work').filter(w => statusOf(w) === 'Pendiente' && !isWish(w) && isOut(w));
  if (!base.length) return '';
  const pool = pickPool();
  let w = pool.find(x => x.id === pick.id);
  if (!w && pool.length) { w = another(pool); pick.id = w.id; }
  const select = (key, label) => {
    const values = uniq(base.flatMap(x => x[key === 'genre' ? 'genres' : 'tags'] || [])).sort((a, b) => a.localeCompare(b, 'es'));
    return values.length ? `<select data-pickf="${key}" aria-label="${label}" class="pchip${pick[key] ? ' on' : ''}"><option value="">${label}</option>${values.map(v => `<option${v === pick[key] ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>` : '';
  };
  return `<div class="section pickcard"><h3>¿Qué leo ahora?</h3><div class="pfilters">${select('genre', 'Género')}${select('tag', 'Trope')}<button type="button" class="pchip${pick.short ? ' on' : ''}" data-act="pick-short" aria-pressed="${pick.short}" title="Hasta 300 páginas">Cortito</button></div>
  ${w ? `<div class="pbody"><a href="#/libro/${w.id}" class="pcover">${workCover(w)}</a><div><h4>${esc(w.title)}</h4><div class="small muted">${esc(authorsText(w))}${pagesOf(w) ? ' · ' + pagesOf(w) + ' págs.' : ''}</div></div></div>
  <div class="row pbtns">${btn('add-reading', 'Empezar a leer', w.id, 'small primary')}${btn('pick-queue', 'A próximas', w.id, 'small')}${btn('pick-other', '↻ Otro', '', 'small')}</div>` : '<p class="small muted">Ningún pendiente cumple esos filtros.</p>'}</div>`;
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
const clubEntries = () => DB.all('clubbook').filter(x => DB.get(x.workId) && DB.get(x.clubId)).sort((a, b) => a.meeting.localeCompare(b.meeting) || a.created - b.created);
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
let clubMonth = '';
function clubsView() {
  const month = clubMonth || today().slice(0, 7), [y, m] = month.split('-').map(Number);
  const all = clubEntries(), list = all.filter(x => x.meeting.startsWith(month)), t = clubTally(list);
  const clubs = DB.all('club').sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return `${profileTabs('clubs')}<div class="between chead"><h2 class="display">Mis clubs</h2><span class="myear">${btn('club-month', '‹', '-1', 'small round')}<b>${FULL_MONTHS[m - 1]} ${y}</b>${btn('club-month', '›', '1', 'small round')}</span></div>
  ${t.total ? `<p class="small muted">Este mes: ${t.done} de ${t.total} cumplidos</p>` : ''}
  <div class="clist">${list.map(clubRow).join('') || '<p class="muted small">No hay libros de club con reunión este mes.</p>'}</div>
  <div class="actions center">${btn('club-add', '＋ Libro del mes', '', 'primary')}</div>
  ${clubs.length ? `<h4 class="ihead">Historial por club</h4>${clubs.map(c => {
    const mine = all.filter(x => x.clubId === c.id), year = clubTally(mine.filter(x => x.meeting.startsWith(String(y))));
    return `<details class="panel clubfold" data-club="${c.id}"${openClubs.has(c.id) ? ' open' : ''}><summary><h3>${esc(c.name)}</h3><span class="small muted">${year.total ? `${y}: ${year.done} de ${year.total}` : mine.length + (mine.length === 1 ? ' libro' : ' libros')}</span></summary><div class="clist">${[...mine].reverse().map(clubRow).join('')}</div><div class="row">${btn('club-rename', 'Cambiar nombre', c.id, 'small')}${btn('club-del', 'Eliminar club', c.id, 'small danger')}</div></details>`;
  }).join('')}` : ''}`;
}
const openClubs = new Set();
document.addEventListener('toggle', e => { const id = e.target.dataset?.club; if (id) openClubs[e.target.open ? 'add' : 'delete'](id); }, true);
/* En Inicio: lo de este mes y lo que tengas pendiente más adelante. */
function clubsBlock() {
  const month = today().slice(0, 7);
  const list = clubEntries().filter(x => x.meeting.startsWith(month) || (x.meeting > today() && ['pending', 'reading'].includes(clubState(x).key)));
  if (!list.length) return '';
  return `<div class="section between"><h3>Mis clubs</h3><a class="small" href="#/perfil/clubs">Ver todo</a></div><div class="clist">${list.map(clubRow).join('')}</div>`;
}
const manualOptions = [['', 'Automático (según tus lecturas)'], ...Object.entries(CLUB_STATES).filter(([k]) => !['reading', 'pending'].includes(k)).map(([k, [t]]) => [k, t])];
function addClubBook() {
  const clubs = DB.all('club').sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const works = DB.all('work').sort((a, b) => a.title.localeCompare(b.title, 'es'));
  let chosen = '';
  const month = clubMonth && clubMonth !== today().slice(0, 7) ? clubMonth + '-15' : '';
  const box = modal('Libro del mes', `<form class="form clubform">
    ${clubs.length ? `<label class="full">Club<select name="club">${clubs.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}<option value="">＋ Otro club…</option></select></label>` : ''}
    <label class="full newclub">Nombre del club<input name="clubname"></label>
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
    const found = norm(q) ? works.filter(w => norm(w.title + authorsText(w)).includes(norm(q))).slice(0, 24) : works.filter(w => w.id === chosen);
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
    DB.put({ type: 'clubbook', clubId, workId, meeting: v.meeting, manual: v.manual });
    clubMonth = v.meeting.slice(0, 7); box.close(); App.refresh(); toast('Guardado');
  };
}
function editClubBook(id) {
  const x = DB.get(id), w = DB.get(x.workId);
  const m = formModal(w.title, [['meeting', 'Fecha de la reunión', 'date', { full: true }], ['manual', 'Resultado', 'select', { full: true, options: manualOptions }]], x, v => {
    if (!v.meeting) { toast('Pon la fecha de la reunión.'); return false; }
    DB.put({ ...x, ...v });
  });
  $('.actions', m).insertAdjacentHTML('afterbegin', `<a class="btn small" href="#/libro/${w.id}">Ver el libro</a><button type="button" class="btn small danger" data-remove>Quitar</button>`);
  $('a', $('.actions', m)).onclick = () => m.close();
  $('[data-remove]', m).onclick = () => { if (confirm('¿Quitar este libro del club? El libro sigue en tu biblioteca.')) { DB.remove(id); m.close(); App.refresh(); } };
}
function renameClub(id) {
  const c = DB.get(id);
  formModal('Nombre del club', [['name', 'Nombre', 'text', { required: true, full: true }]], c, v => { if (!v.name) return false; DB.put({ ...c, name: v.name }); });
}
const deleteClub = id => confirmDo(`¿Eliminar el club «${DB.get(id).name}» y su historial? Los libros siguen en tu biblioteca.`, () => DB.remove(id, ...DB.all('clubbook').filter(x => x.clubId === id).map(x => x.id)));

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
