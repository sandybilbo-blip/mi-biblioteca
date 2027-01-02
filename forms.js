/* Todas las ventanas de alta y edición. */
'use strict';
const allOf = (type, key) => DB.all(type).flatMap(r => [].concat(r[key] || []));

const preorderField = ['preordered', 'Fecha de la preventa', 'date'];
const buyFields = [['bought', 'Fecha de adquisición', 'date'], ['price', 'Precio (€)', 'number'], ['shop', 'Lugar de compra']];
const isDigital = e => [FORMATS[1], FORMATS[2]].includes(e?.format);
/* Qué se pide según el formato, el estado de posesión y si es colaboración. */
const OWNED = ['En propiedad', 'Vendido', 'Regalado', 'Perdido'];
function copyRules(state, digital, checked) {
  const owned = OWNED.includes(state), implied = state === 'Colaboración', borrowed = ['Prestado', 'Devuelto'].includes(state), pre = state === 'En preventa';
  const collab = implied || !!checked, copy = !!state && state !== 'Lista de deseos';
  return {
    collab, pre,
    bought: owned || implied || borrowed,
    money: pre || (owned && !(collab && !digital)),
    binding: copy && !digital,
    platform: copy && digital && !implied,
    dateLabel: collab ? 'Fecha en que lo recibiste' : borrowed ? 'Fecha en que te lo prestaron' : 'Fecha de adquisición'
  };
}
/* Formato y colaboración, en la misma fila también en el móvil. */
function besideFormat(label, ask) {
  const row = document.createElement('div'); row.className = 'full fmtrow';
  label.before(row); row.append(label, ask);
}
/* «¿Es colaboración?» con dos botones. Sin contestar (null), no se pide nada más. */
function collabChoice(m, place, initial, onChange) {
  const box = m.querySelector('[name=collab]');
  box.closest('label').classList.add('folded');
  const wrap = document.createElement('div'); wrap.className = 'collabask';
  wrap.innerHTML = '<span class="small muted">¿Colaboración?</span><div class="yesno" role="group" aria-label="¿Es colaboración?"><button type="button" data-v="si">Sí</button><button type="button" data-v="no">No</button></div>';
  place(wrap);
  let answer = initial;
  const paint = () => {
    box.checked = answer === true;
    $$('button', wrap).forEach(b => { const on = answer !== null && (b.dataset.v === 'si') === answer; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  };
  wrap.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const next = b.dataset.v === 'si'; if (next === answer) return; answer = next; paint(); onChange(true); });
  paint();
  m.collabAnswer = () => answer;
}
const askCollab = m => { if (m.collabAnswer() !== null) return true; toast('Indica si es una colaboración (Sí o No).'); return false; };
/* Opciones de posesión según la respuesta. full: en un ejemplar caben todos los estados. keep: el valor que ya tenía. */
function stateOptions(sel, digital, answer, { full = false, keep, reset = false, ebook = false } = {}) {
  sel.all ||= [...sel.options].map(o => [o.value, o.text]);
  // Un ebook que no es colaboración no crea ejemplar salvo que se elija.
  const fallback = answer && digital ? 'Colaboración' : ebook && !full && answer === false ? '' : 'En propiedad';
  // En una colaboración no hay preventa.
  const fits = v => v === keep || (answer && v === 'En preventa' ? false : answer ? (digital ? v === 'Colaboración' : full ? v !== 'Colaboración' : v === 'En propiedad') : v !== 'Colaboración');
  const current = reset ? fallback : sel.value;
  sel.innerHTML = sel.all.filter(([v]) => fits(v)).map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
  sel.value = fits(current) ? current : fallback;
}
function applyRules(m, digital) {
  const sel = m.querySelector('[name=own]') || m.querySelector('[name=state]'), box = m.querySelector('[name=collab]');
  const answered = m.collabAnswer() !== null, r = copyRules(sel.value, digital, box.checked);
  const show = (n, on) => { const el = m.querySelector(`[name="${n}"]`) || m.querySelector(`[data-picker="${n}"]`); if (el) el.closest('label, .field').hidden = !on; };
  sel.closest('label').hidden = !answered;
  show('preordered', answered && (r.pre || (sel.value === 'En propiedad' && m.hadPreorder))); show('bought', answered && r.bought); show('price', answered && r.money); show('shop', answered && r.money);
  show('binding', answered && r.binding); show('platform', answered && r.platform);
  collabFields().slice(1).forEach(([k]) => show(k, answered && r.collab));
  const date = m.querySelector('[name=bought]');
  if (date) date.closest('label').firstChild.textContent = r.dateLabel;
}
/* Lo que se guarda: solo los campos que tocan en ese caso. */
function copyData(v, state, digital) {
  const r = copyRules(state, digital, v.collab);
  return {
    preordered: r.pre ? v.preordered : '', bought: r.bought ? v.bought : '', price: r.money ? v.price : '', shop: r.money ? v.shop : '',
    binding: r.binding ? v.binding : '', platform: r.platform ? v.platform : '',
    extra: r.collab ? { ...Object.fromEntries(collabFields().map(([k]) => [k, v[k]])), collab: true } : { collab: false }
  };
}
const editionFields = () => [
  ['title', 'Título de esta edición (si cambia)', 'text', { full: true }],
  ['format', 'Formato', 'select', { options: FORMATS }],
  ['language', 'Idioma', 'picker', { single: true, suggest: allOf('edition', 'language') }],
  ['publisher', 'Editorial', 'picker', { single: true, suggest: allOf('edition', 'publisher') }],
  ['published', 'Fecha de publicación', 'date'], ['year', 'Año (si no sabes el día)', 'number'], ['pages', 'Páginas', 'number'], ['minutes', 'Duración (horas : minutos)', 'number'],
  ['isbn', 'ISBN'], ['binding', 'Encuadernación', 'text', { suggest: ['Tapa dura', 'Tapa blanda', 'Bolsillo'] }],
  ['translator', 'Traducción'], ['illustrator', 'Ilustración'], ['narrator', 'Narración (audiolibro)'],
  ['cover', 'Dirección (URL) de la portada', 'text', { full: true }]
];
const platformField = () => ['platform', 'Plataforma', 'text', { suggest: ['Kindle', 'Kobo', 'Google Play Libros', 'Apple Books', 'Audible', 'Storytel', ...allOf('copy', 'platform')] }];
const collabFields = () => [
  ['collab', '🤝 Es una colaboración', 'checkbox'],
  ['collabFrom', 'Editorial o autor/a', 'picker', { single: true, suggest: [...allOf('copy', 'collabFrom'), ...allOf('edition', 'publisher'), ...allOf('work', 'authors')] }],
  ['collabIg', 'Reseña publicada en Instagram', 'checkbox'], ['collabBlog', 'Reseña publicada en el Blog', 'checkbox'],
  ['collabNotes', 'Notas de la colaboración', 'textarea', { rows: 2 }]
];
/* Libro descartado o abandonado: la colaboración queda cancelada mientras siga así. */
function collabAuto(c) {
  const w = DB.get(c.workId), s = w && statusOf(w);
  return s === 'Descartado' || s === 'Abandonado' ? s.toLowerCase() : '';
}
/* Con una de las dos reseñas publicada, la colaboración está completada. */
function collabState(c) {
  if (c.collabIg || c.collabBlog || c.collabDone) return 'Completada';
  if (c.collabCancel || collabAuto(c)) return 'Cancelada';
  const read = DB.where('reading', 'workId', c.workId).map(r => r.status);
  return read.includes('Leído') ? 'Falta reseña' : read.includes('Leyendo') || read.includes('En pausa') ? 'Leyendo' : 'Por leer';
}
/* Sin fecha de publicación o con fecha futura (un año ya pasado cuenta como publicado). */
function collabUnpublished(c) {
  const w = DB.get(c.workId), e = DB.get(c.editionId), main = w && mainEdition(w);
  const date = e?.published || main?.published, year = num(e?.year || main?.year);
  return date ? date > today() : !(year && year < num(today().slice(0, 4)));
}
function collabLate(c) {
  if (['Completada', 'Cancelada'].includes(collabState(c)) || !c.bought || collabUnpublished(c)) return false;
  const d = new Date(today() + 'T12:00:00'); d.setMonth(d.getMonth() - 2);
  return c.bought <= d.toISOString().slice(0, 10);
}
/* Las colaboraciones marcadas antes en el libro pasan a uno de sus ejemplares. */
function migrateCollab() {
  for (const w of DB.all('work').filter(w => w.collab)) {
    const copies = DB.where('copy', 'workId', w.id).filter(c => c.state !== 'Lista de deseos');
    let c = copies.find(c => c.editionId === mainEdition(w)?.id) || copies[0];
    if (!c) {
      const e = mainEdition(w) || DB.put({ id: 'collab-ed-' + w.id, type: 'edition', workId: w.id, format: FORMATS[0] });
      c = { id: 'collab-' + w.id, type: 'copy', workId: w.id, editionId: e.id, state: 'En propiedad', photos: [], tags: [] };
    }
    DB.put({ ...c, collab: true, collabFrom: w.collabFrom || '', collabIg: !!w.collabIg, collabBlog: !!w.collabBlog, collabNotes: w.collabNotes || '', bought: c.bought || w.collabDate || '' });
    DB.put({ ...w, collab: false });
  }
  for (const c of DB.all('copy').filter(c => c.state === 'Cedido')) DB.put({ ...c, state: 'Colaboración', collab: true });
  migratePlatform();
  dropOldEmotion();
  for (const r of DB.all('reading').filter(r => r.status === 'Abandonado' && r.finish)) DB.put({ ...r, finish: '', finishAuto: false });
  for (const r of DB.all('reading').filter(r => (r.status === 'Leyendo' || r.status === 'En pausa') && DB.get(r.workId))) initialSession(r.id);
}
/* Huellas retiradas o con otra cara: se corrigen en los libros que las tenían. Con updatedAt + 1 no pisa cambios más nuevos de otro dispositivo. */
function dropOldEmotion() {
  const old = x => x.includes('Me ha dejado en paz') || x.includes('Me ha sorprendido') || x.startsWith('😶');
  const fix = list => uniq(list.map(x => x.startsWith('😶') && x.includes('sin palabras') ? '😮 Me ha dejado sin palabras' : x).filter(x => !old(x)));
  const changed = DB.all('work').filter(w => (w.emotions || []).some(old)).map(w => ({ ...w, emotions: fix(w.emotions), updatedAt: (w.updatedAt || 0) + 1, dirty: 1 }));
  if (changed.length) DB.write(changed);
}
/* La plataforma escrita en una edición digital pasa a sus ejemplares (los de colaboración no la llevan). */
function migratePlatform() {
  for (const e of DB.all('edition').filter(e => e.binding && isDigital(e))) {
    const copies = copiesOf(e).filter(c => !['Colaboración', 'Lista de deseos'].includes(c.state));
    if (!copies.length) continue;
    copies.filter(c => !c.platform).forEach(c => DB.put({ ...c, platform: e.binding }));
    DB.put({ ...e, binding: '' });
  }
}
/* Un libro puede ser de más de una saga (casos raros): hasta dos además de la principal, detrás de un enlace. */
const MORE_SAGAS = [2, 3];
const moreSagaFields = () => MORE_SAGAS.flatMap(i => [['saga' + i, 'También es de la saga', 'picker', { single: true, suggest: allSagaNames() }], ['sagaNumber' + i, 'Nº en esa saga', 'number']]);
const moreSagaValues = w => Object.fromEntries(MORE_SAGAS.flatMap((i, n) => [['saga' + i, w?.otherSagas?.[n]?.name || ''], ['sagaNumber' + i, w?.otherSagas?.[n]?.number ?? '']]));
function linkMoreSagas(m, allowed = () => true) {
  const wrap = n => m.querySelector(`[name="${n}"]`).closest('label, .field'), value = n => m.querySelector(`[name="${n}"]`).value;
  const more = document.createElement('div'); more.className = 'full moresagas'; more.innerHTML = '<button type="button" class="linkbtn">＋ También pertenece a otra saga</button>';
  wrap('sagaNumber' + MORE_SAGAS.at(-1)).after(more);
  let shown = MORE_SAGAS.filter(i => value('saga' + i)).length;
  const draw = () => {
    const on = allowed() && !!value('saga');
    // Si se quita la principal, las que ya tengan nombre siguen a la vista.
    MORE_SAGAS.forEach((i, n) => { const hide = !allowed() || n >= shown || (!on && !value('saga' + i)); wrap('saga' + i).hidden = wrap('sagaNumber' + i).hidden = hide; });
    more.hidden = !on || shown >= MORE_SAGAS.length;
  };
  more.firstChild.onclick = () => { shown++; draw(); wrap('saga' + MORE_SAGAS[shown - 1]).querySelector('.pick-q').focus(); };
  m.querySelector('[name=saga]').addEventListener('change', draw); draw();
  return draw;
}
/* Pasa lo escrito en el formulario a { saga, sagaNumber, otherSagas }. Devuelve null si una saga está repetida. */
function takeSagas(v) {
  const l = [{ name: v.saga, number: v.sagaNumber }, ...MORE_SAGAS.map(i => ({ name: v['saga' + i], number: v['sagaNumber' + i] }))].map(s => ({ name: (s.name || '').trim(), number: s.number ?? '' })).filter(s => s.name);
  for (const i of MORE_SAGAS) { delete v['saga' + i]; delete v['sagaNumber' + i]; }
  if (uniq(l.map(s => norm(s.name))).length < l.length) return toast('Has puesto la misma saga dos veces.'), null;
  return { saga: l[0]?.name || '', sagaNumber: l[0] ? l[0].number : v.sagaNumber ?? '', otherSagas: l.slice(1) };
}
const workFields = () => [
  ['title', 'Título', 'text', { required: true, full: true }],
  ['authors', 'Autor/a', 'picker', { full: true, suggest: allOf('work', 'authors') }],
  ['originalTitle', 'Título original'],
  ['genres', 'Géneros y subgéneros', 'picker', { suggest: allOf('work', 'genres') }],
  ['tags', 'Tropes', 'picker', { suggest: allOf('work', 'tags') }],
  ['settings', 'Ambientación', 'picker', { one: true, suggest: allOf('work', 'settings') }],
  ['saga', 'Saga o serie', 'picker', { single: true, suggest: allSagaNames() }], ['sagaNumber', 'Nº en la saga', 'number'],
  ...moreSagaFields(),
  ['isOmni', 'Es un volumen recopilatorio', 'checkbox'], ['omni', '¿Qué contiene?', 'text', { full: true }],
  ['characters', 'Personajes favoritos', 'textarea'], ['synopsis', 'Sinopsis', 'textarea']
];

/* Campos que casi siempre quedan vacíos: detrás de un botoncito, salvo que ya tengan algo. */
function optionalFields(m, items, before) {
  const row = document.createElement('div'); row.className = 'full optrow';
  for (const [wrap, name, filled] of items) {
    if (filled) continue;
    wrap.classList.add('folded');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small opt'; b.textContent = '＋ ' + name;
    b.onclick = () => { wrap.classList.remove('folded'); b.remove(); };
    row.append(b);
  }
  if (row.children.length) before.before(row);
}

/* Añade el campo de subir portada a un formulario de edición */
function coverUpload(m) {
  const input = m.querySelector('[name=cover]');
  const field = input.closest('label'), box = document.createElement('div'); box.className = 'full';
  box.innerHTML = `<div class="small muted">Portada</div><div class="coverline"><input type="file" accept="image/*" aria-label="Subir portada"><label class="row small"><input type="checkbox" class="useurl"> URL</label></div>`;
  field.before(box);
  const useUrl = $('.useurl', box);
  useUrl.checked = /^https?:/i.test(input.value);
  field.classList.toggle('folded', !useUrl.checked);
  useUrl.onchange = () => field.classList.toggle('folded', !useUrl.checked);
  input.addEventListener('paste', async e => {
    const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    try { input.value = await shrinkImage(file); input.dispatchEvent(new Event('change')); toast('Portada pegada. Pulsa Guardar.'); } catch (err) { toast(err.message); }
  });
  $('input[type=file]', box).onchange = async e => {
    if (!e.target.files[0]) return;
    try { input.value = await shrinkImage(e.target.files[0]); input.dispatchEvent(new Event('change')); toast('Portada preparada. Pulsa Guardar.'); }
    catch (err) { toast(err.message); }
  };
}

/* «¿Es otra edición?»: una casilla y, en la misma línea, un buscador entre tus libros. */
function editionPicker(m) {
  const check = m.querySelector('[name=isEdition]'), value = m.querySelector('[name=existing]');
  const line = document.createElement('div'); line.className = 'full editionline';
  check.closest('label').before(line);
  const field = document.createElement('div'); field.className = 'editionfind';
  field.innerHTML = '<input type="search" placeholder="Busca el libro…" aria-label="Libro del que es otra edición" autocomplete="off"><div class="editionlist" hidden></div>';
  line.append(check.closest('label'), field);
  value.closest('label').classList.add('folded'); line.after(value.closest('label'));
  const input = $('input', field), found = $('.editionlist', field);
  const name = w => `${w.title} — ${authorsText(w)}`;
  const taken = () => [m.querySelector('[name=title]'), m.querySelector('[data-picker=authors]')].map(x => x.closest('label, .field'));
  const choose = id => {
    const w = id && DB.get(id);
    value.value = w ? w.id : '';
    if (w) {
      input.value = w.title; input.title = name(w); found.hidden = true;
      m.querySelector('[name=title]').value = w.title;
      m.querySelector('[data-picker=authors]').set((w.authors || []).join(', '));
    }
    taken().forEach(x => x.hidden = !!w);
  };
  const search = () => {
    const words = norm(input.value).split(/\s+/).filter(Boolean);
    const list = DB.all('work').filter(w => words.every(x => norm(name(w) + ' ' + titlesOf(w)).includes(x))).sort((a, b) => a.title.localeCompare(b.title, 'es')).slice(0, 8);
    found.innerHTML = list.map(w => `<button type="button" data-id="${esc(w.id)}">${esc(name(w))}</button>`).join('') || '<div class="small muted">No está en tu biblioteca.</div>';
    found.hidden = false;
  };
  const byCheck = () => {
    field.hidden = !check.checked;
    if (check.checked) return input.focus();
    // Al desmarcarla, título y autor vuelven a quedar libres.
    if (value.value) { m.querySelector('[name=title]').value = ''; m.querySelector('[data-picker=authors]').set(''); }
    input.value = ''; found.hidden = true; choose('');
  };
  check.addEventListener('change', byCheck);
  input.addEventListener('input', () => { if (value.value) { choose(''); m.querySelector('[name=title]').value = ''; m.querySelector('[data-picker=authors]').set(''); } search(); });
  input.addEventListener('focus', () => { if (!cameBack(input) && !value.value) search(); });
  input.addEventListener('click', () => { if (found.hidden && !value.value) search(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); found.querySelector('[data-id]')?.click(); } });
  found.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) choose(b.dataset.id); });
  if (value.value) { check.checked = true; input.value = ''; }
  field.hidden = !check.checked; if (value.value) choose(value.value);
}

/* ---------- añadir un libro ---------- */
function addBook(preset = {}) {
  const dup = [['isEdition', '¿Es otra edición?', 'checkbox'], ['existing', 'Libro que ya tienes']];
  const basic = [
    ...workFields().slice(0, 2),
    ['format', 'Formato', 'select', { options: FORMATS }],
    ['own', '¿Lo tienes?', 'select', { full: true, options: ['En propiedad', 'En preventa', 'Colaboración', 'Lista de deseos', 'Prestado', 'Devuelto', ['', 'No registrar ejemplar']] }],
    preorderField, ...buyFields, editionFields().find(f => f[0] === 'binding'), platformField(),
    ...collabFields(),
    ['status', 'Lectura', 'select', { options: STATUS }],
    ['start', 'Empecé a leerlo (si lo sabes)', 'date'], ['sameDay', 'Terminado el mismo día', 'checkbox'], ['finish', 'Lo terminé (si lo sabes)', 'date'],
    ['rating', 'Mi valoración', 'rate'],
    ['isSaga', '¿Es parte de una saga?', 'checkbox'],
    ['saga', 'Nombre de la saga', 'picker', { single: true, suggest: allSagaNames() }], ['sagaNumber', 'Número en la saga', 'number'],
    ['sagaTotal', 'Libros en la saga (opcional)', 'number'], ...moreSagaFields(),
    ...workFields().filter(f => ['isOmni', 'omni'].includes(f[0])),
    workFields().find(f => f[0] === 'genres'),
    workFields().find(f => f[0] === 'tags'),
    workFields().find(f => f[0] === 'settings'),
    ['copyTags', 'Etiquetas de tu ejemplar (para listas, con comas)', 'text', { full: true, suggest: allOf('copy', 'tags') }]
  ];
  const extra = editionFields().filter(f => !['title', 'format', 'translator', 'illustrator', 'narrator', 'binding'].includes(f[0]));
  let found = {};
  const search = `<div class="panel" style="margin-bottom:14px"><b>Buscar información del libro</b><div class="row" style="flex-wrap:nowrap;margin-top:8px"><input id="q" placeholder="Título, autor o ISBN" aria-label="Buscar en catálogos"><button type="button" class="btn primary" id="go">Buscar</button></div><div class="row" style="margin-top:8px"><button type="button" class="btn small" id="scan">📷 Escanear ISBN</button></div><video id="video" playsinline hidden></video><div id="status" class="small muted" aria-live="polite"></div><div id="results"></div></div>`;
  let stop = null;
  const m = formModal('Añadir un libro', [...dup, ...basic, ...extra], { status: 'Pendiente', own: 'En propiedad', ...preset }, v => {
    if (v.start && v.finish && v.finish < v.start) { toast('La fecha de fin es anterior a la de inicio.'); return false; }
    if (!v.isEdition) v.existing = '';
    else if (!DB.get(v.existing)) { toast('Elige de qué libro es otra edición, o desmarca la casilla.'); return false; }
    if (!askCollab(m)) return false;
    if (!omniOk({ ...v, isOmni: v.isOmni && v.isSaga })) return false;
    const sagas = v.isSaga ? takeSagas(v) : { saga: '', sagaNumber: '', otherSagas: [] }; if (!sagas) return false;
    const existing = v.existing && DB.get(v.existing);
    if (!existing) {
      const same = DB.all('work').find(w => norm(w.title) === norm(v.title) && norm(mainName(w.authors?.[0] || '')) === norm(mainName(list(v.authors)[0] || '')));
      if (same) {
        const other = askFirst(m, 'same-' + same.id, `Ya tienes «${same.title}».\n\n¿Lo añado como otra edición del mismo libro?`, { title: 'Libro repetido', yes: 'Otra edición', no: 'Libro aparte', icon: '📚' });
        if (other === undefined) return false;
        if (other) v.existing = same.id;
      }
    }
    const { work, edition } = createBook({ ...v, ...copyData(v, v.own, isDigital(v)), own: v.own, workId: v.existing, authors: list(v.authors), genres: list(v.genres), tags: list(v.tags), settings: list(v.settings), copyTags: list(v.copyTags), rating: v.status === 'Leído' ? v.rating : 0, ...sagas, synopsis: found.synopsis, olKey: found.olKey });
    if (!existing && v.isSaga && v.isOmni) DB.put({ ...work, omni: v.omni.trim(), sagaNumber: String(work.sagaNumber ?? '') !== '' ? work.sagaNumber : String(volumesOf({ ...work, omni: v.omni })[0] ?? '') });
    // Otra edición sin portada propia: usa la que ya tenía el libro.
    const top = v.existing && !edition.cover && mainEdition(work);
    if (top && top.id !== edition.id && coverOf(top)) DB.put({ ...edition, coverFrom: top.cover ? top.id : top.coverFrom });
    let reading; if (v.status !== 'Pendiente') reading = DB.put({ type: 'reading', workId: work.id, editionId: edition.id, snapshot: snapshot(edition), status: v.status, start: v.start || (v.status === 'Leyendo' ? today() : ''), finish: v.status === 'Leído' ? v.finish : '', unit: unitFor(edition), current: 0, rating: v.status === 'Leído' ? v.rating : 0, review: '' });
    if (reading) sameDaySession(reading.id);
    if (v.isSaga && v.sagaTotal && (work.saga || v.saga)) setSagaTotal(work.saga || v.saga, v.sagaTotal);
    stop?.(); toast('Libro guardado');
    location.hash = `#/libro/${work.id}`;
    if (v.status === 'Leído') {
      if (v.rating) rateReading(reading.id, 0);
      else setTimeout(() => celebrate(reading.id), 200);
    }
  }, { before: search });
  coverUpload(m);
  editionPicker(m); tomesPicker(m);
  // Cada campo aparece solo cuando tiene sentido.
  const el = n => m.querySelector(`[name="${n}"]`), wrap = n => el(n).closest('label, .field');
  const rateBox = m.querySelector('[data-rate=rating]').parentElement;
  const moreSagas = linkMoreSagas(m, () => el('isSaga').checked);
  const toggle = () => {
    const st = el('status').value;
    wrap('start').hidden = st === 'Pendiente'; wrap('finish').hidden = rateBox.hidden = st !== 'Leído';
    wrap('saga').hidden = wrap('sagaNumber').hidden = wrap('sagaTotal').hidden = !el('isSaga').checked; moreSagas();
    wrap('isOmni').hidden = !el('isSaga').checked; wrap('omni').hidden = !el('isSaga').checked || !el('isOmni').checked;
    const digital = isDigital({ format: el('format').value });
    applyRules(m, digital);
    const none = m.collabAnswer() === null || !el('own').value;
    wrap('copyTags').hidden = none;
    const opt = m.querySelector('.optrow'); if (opt) opt.hidden = none;
  };
  const states = reset => { stateOptions(el('own'), isDigital({ format: el('format').value }), m.collabAnswer(), { reset, ebook: el('format').value === FORMATS[1] }); toggle(); };
  collabChoice(m, w => besideFormat(wrap('format'), w), preset.own === 'Colaboración' ? true : null, states);
  el('format').addEventListener('change', () => states(true));
  const tagsWrap = m.querySelector('[name=copyTags]').closest('label');
  optionalFields(m, [[tagsWrap, 'Etiquetas del ejemplar', m.querySelector('[name=copyTags]').value]], tagsWrap);
  linkSameDay(m.querySelector('form'));
  ['status', 'isSaga', 'isOmni', 'own'].forEach(n => el(n).addEventListener('change', toggle)); states();
  const closeOrig = m.close; m.close = () => { stop?.(); closeOrig(); };
  $$('[data-close]', m).forEach(b => b.addEventListener('click', () => stop?.()));
  linkSagaTotal(m);
  // Al elegir una saga que ya existe, trae sus géneros, tropes y ambientación (se pueden quitar).
  const added = { genres: [], tags: [], settings: [] };
  const fillFromSaga = () => {
    const books = el('isSaga').checked && el('saga').value ? sagaBooks(norm(el('saga').value)) : [];
    for (const k of ['genres', 'tags', 'settings']) {
      const mine = list(el(k).value).filter(v => !added[k].some(x => norm(x) === norm(v)));
      // Solo los que comparten todos los libros de la saga que tengan alguno apuntado.
      const lists = books.map(w => w[k] || []).filter(l => l.length);
      const from = uniq(lists[0] || []).filter(v => lists.every(l => l.some(x => norm(x) === norm(v))));
      added[k] = from.filter(v => !mine.some(x => norm(x) === norm(v)));
      m.querySelector(`[data-picker=${k}]`).set([...mine, ...added[k]].join(', '));
    }
  };
  // Idioma y editorial, los del último tomo que los tenga. Lo escrito a mano o traído del buscador no se toca.
  const fromSaga = { language: '', publisher: '' };
  const fillEdition = () => {
    const books = el('isSaga').checked && el('saga').value ? sagaBooks(norm(el('saga').value)) : [];
    const last = [...books.filter(w => sagaOrder(w) < 1e9).reverse(), ...books.filter(w => sagaOrder(w) === 1e9)];
    for (const k of Object.keys(fromSaga)) {
      if (el(k).value && el(k).value !== fromSaga[k]) continue;
      const next = last.flatMap(w => [mainEdition(w), ...editionsOf(w)]).map(e => e?.[k]).find(Boolean) || '';
      if (next !== el(k).value) m.querySelector(`[data-picker=${k}]`).set(next);
      fromSaga[k] = el(k).value;
    }
  };
  ['saga', 'isSaga'].forEach(n => el(n).addEventListener('change', () => { fillFromSaga(); fillEdition(); }));
  const run = async () => {
    const q = $('#q', m).value.trim(); if (!q) return;
    $('#go', m).disabled = true; $('#results', m).innerHTML = ''; $('#status', m).textContent = 'Buscando…';
    try {
      const { results: res, report } = await searchCatalog(q);
      $('#status', m).textContent = (res.length ? `${res.length} resultados. Elige tu edición.` : 'Sin resultados. Rellena título y autor; la portada puedes pegarla o subirla.') + ` (${report})`;
      const { best, rest } = rankResults(q, res);
      if (res.length) $('#status', m).textContent = (best.length ? `${best.length} coincidencia${best.length === 1 ? '' : 's'}. Elige tu edición.` : 'No hay coincidencias exactas; estos se parecen.') + ` (${report})`;
      const add = d => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'result';
        b.innerHTML = `${coverHTML(d.title, d.cover, '', m.querySelector('[name=format]')?.value === FORMATS[2])}<span>${esc(d.title)}<small>${esc([d.authors.join(', '), d.publisher, d.year, d.language, d.isbn, d.source].filter(Boolean).join(' · '))}</small></span>`;
        b.onclick = () => {
          found = d;
          for (const k of [...(el('existing').value ? [] : ['title']), 'year', 'published', 'pages', 'isbn', 'cover']) m.querySelector(`[name="${k}"]`).value = d[k] || '';
          for (const k of ['publisher', 'language']) { fromSaga[k] = ''; m.querySelector(`[data-picker=${k}]`).set(d[k] || ''); }
          fillEdition();
          if (d.authors.length && !el('existing').value) m.querySelector('[data-picker=authors]').set(d.authors.join(', '));
          $('#results', m).innerHTML = ''; $('#status', m).textContent = 'Datos añadidos abajo. Revisa que sean los de tu edición y guarda.';
        };
        $('#results', m).append(b);
      };
      if (res.length) {
        const hide = document.createElement('button'); hide.type = 'button'; hide.className = 'linkbtn hideresults'; hide.textContent = '✕ Ocultar resultados';
        hide.onclick = () => { $('#results', m).innerHTML = ''; $('#status', m).textContent = ''; };
        $('#results', m).append(hide);
      }
      (best.length ? best : rest).forEach(add);
      if (best.length && rest.length) {
        const more = document.createElement('button'); more.type = 'button'; more.className = 'btn small more';
        more.textContent = `Ver más resultados (${rest.length})`;
        more.onclick = () => { more.remove(); rest.forEach(add); };
        $('#results', m).append(more);
      }
    } catch { $('#status', m).textContent = 'No se ha podido conectar con los catálogos. Rellena los datos a mano o inténtalo más tarde.'; }
    $('#go', m).disabled = false;
  };
  $('#go', m).onclick = run;
  $('#q', m).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
  $('#scan', m).onclick = async () => {
    const video = $('#video', m);
    if (stop) { stop(); stop = null; video.hidden = true; return; }
    video.hidden = false; $('#status', m).textContent = 'Apunta al código de barras del libro…';
    try { stop = await startScanner(video, code => { stop = null; video.hidden = true; $('#q', m).value = code; run(); }); }
    catch { video.hidden = true; $('#status', m).textContent = 'No se puede usar la cámara. Necesita permiso y abrir la app desde su dirección https. También puedes escribir el ISBN.'; }
  };
}

/* ---------- obra y ediciones ---------- */
function editWork(w) {
  const e = mainEdition(w), fields = workFields();
  fields.splice(fields.findIndex(x => x[0] === 'sagaNumber') + 1, 0, ['sagaTotal', 'Libros en la saga (opcional)', 'number']);
  if (e) fields.splice(3, 0, ['published', 'Fecha de publicación (edición de portada)', 'date']);
  const form = formModal('Editar ficha', fields, { ...w, ...moreSagaValues(w), sagaTotal: sagaTotal(w.saga) || '', isOmni: !!w.omni, published: e?.published, authors: (w.authors || []).join(', '), genres: (w.genres || []).join(', '), tags: (w.tags || []).join(', '), settings: (w.settings || []).join(', ') }, v => {
    const { published: date, sagaTotal: total, isOmni, ...rest } = v;
    if (!omniOk(v)) return false;
    const sagas = takeSagas(rest); if (!sagas) return false;
    Object.assign(rest, sagas); if (!sagas.otherSagas.length && !w.otherSagas) delete rest.otherSagas;
    rest.omni = isOmni ? v.omni.trim() : '';
    if (isOmni && String(rest.sagaNumber ?? '') === '') rest.sagaNumber = String(volumesOf(rest)[0] ?? '');
    setSagaTotal(v.saga, total);
    // Al corregir el título, se corrige el que se esté usando (el original o el de una edición).
    if (w.baseTitle && rest.title !== w.title) {
      if (w.title === w.baseTitle) rest.baseTitle = rest.title;
      else for (const x of editionsOf(w)) if (x.title === w.title) DB.put({ ...x, title: rest.title });
    }
    DB.put({ ...w, ...rest, authors: list(v.authors), genres: list(v.genres), tags: list(v.tags), settings: list(v.settings) });
    if (e && date !== (e.published || '')) DB.put({ ...e, published: date, year: date ? date.slice(0, 4) : e.year });
  });
  linkSagaTotal(form); linkMoreSagas(form);
  tomesPicker(form, w.id); linkOmni(form);
}
function linkOmni(form) {
  const check = form.querySelector('[name=isOmni]'), field = form.querySelector('[name=omni]').closest('.field');
  const fit = () => field.hidden = !check.checked;
  check.addEventListener('change', fit); fit();
}
/* Qué trae un recopilatorio: botones con los números de la saga, extras incluidos. */
function tomesPicker(form, self = '') {
  const old = form.querySelector('[name=omni]'), saga = form.querySelector('[name=saga]'), box = document.createElement('div');
  box.className = 'field full tomespick';
  box.innerHTML = `<div class="small muted">¿Qué contiene? Toca los números</div><input type="hidden" name="omni"><div class="chips tomechips"></div><div class="row tomeadd"><input type="text" inputmode="text" placeholder="Otro número: 2,5 o 1-6" aria-label="Otro número"><button type="button" class="btn small">＋ Añadir</button></div>`;
  const value = $('[name=omni]', box), chips = $('.chips', box), extra = $('.tomeadd input', box);
  value.value = old.value; old.closest('label').replaceWith(box);
  let all = /^\s*tod/i.test(value.value), on = new Set(all ? [] : parseNumbers(value.value));
  const seen = new Set(on);
  const draw = () => {
    const key = norm(saga.value), books = key ? sagaBooks(key).filter(w => w.id !== self) : [];
    const known = books.flatMap(w => /^\s*tod/i.test(w.omni || '') ? [] : volumesOf(w).length ? volumesOf(w) : String(w.sagaNumber ?? '').trim() === '' ? [] : [num(w.sagaNumber)]);
    const last = Math.min(60, Math.max(3, sagaTotal(saga.value), num(form.querySelector('[name=sagaTotal]')?.value), ...known.map(Math.floor)));
    const list = [...new Set([...Array.from({ length: last }, (_, i) => i + 1), ...known, ...seen])].sort((a, b) => a - b);
    chips.innerHTML = `<button type="button" class="chip${all ? ' on' : ''}" data-all aria-pressed="${all}">Toda la saga</button>` + list.map(n => `<button type="button" class="chip${on.has(n) ? ' on' : ''}" data-n="${n}" aria-pressed="${on.has(n)}">#${showNumber(n)}</button>`).join('');
    value.value = all ? 'toda' : [...on].sort((a, b) => a - b).join('; ');
  };
  chips.onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    if ('all' in b.dataset) { all = !all; if (all) on.clear(); }
    else { const n = +b.dataset.n; all = false; on.has(n) ? on.delete(n) : on.add(n); }
    draw();
  };
  const add = () => {
    const list = parseNumbers(extra.value); if (!list.length) return toast('Escribe un número, por ejemplo 2,5.');
    all = false; list.forEach(n => { on.add(n); seen.add(n); }); extra.value = ''; draw();
  };
  $('.tomeadd button', box).onclick = add;
  extra.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  // Lo escrito y no añadido también cuenta al guardar.
  form.addEventListener('submit', () => { if (extra.value.trim() && parseNumbers(extra.value).length) add(); }, true);
  saga.addEventListener('change', draw);
  form.querySelector('[name=sagaTotal]')?.addEventListener('change', draw);
  draw();
}
function omniOk(v) {
  if (!v.isOmni) return true;
  if (!v.saga) return toast('Un recopilatorio necesita el nombre de la saga.'), false;
  if (!/^\s*tod|\d/i.test(v.omni || '')) return toast('Marca qué libros contiene el recopilatorio.'), false;
  return true;
}
/* Al cambiar de saga, muestra el total de la saga elegida. */
function linkSagaTotal(m) {
  m.querySelector('[name=saga]').addEventListener('change', e => { m.querySelector('[name=sagaTotal]').value = sagaTotal(e.target.value) || ''; });
}
function deleteWork(w) {
  confirmDo(`¿Eliminar «${w.title}»?\n\nSe borrarán también sus ediciones, ejemplares, lecturas, sesiones y notas.`, () => {
    const ids = [w.id];
    for (const t of ['edition', 'copy', 'reading', 'session', 'note', 'clubbook']) ids.push(...DB.where(t, 'workId', w.id).map(r => r.id));
    ids.push(...DB.all('link').filter(l => l.a === 'w:' + w.id || l.b === 'w:' + w.id).map(l => l.id));
    DB.remove(...ids); location.hash = '#/biblioteca';
  });
}
function editEdition(w, e) {
  const own = ['own', '¿Lo tienes?', 'select', { options: ['En propiedad', 'En preventa', 'Colaboración', 'Lista de deseos', 'Devuelto', ['', 'No registrar ejemplar']] }];
  const all = editionFields(), format0 = all.find(f => f[0] === 'format');
  // Al añadir: primero formato y colaboración, después lo del ejemplar y por último la edición.
  const fields = e ? all : [all[0], format0, [own[0], own[1], own[2], { ...own[3], full: true }], preorderField, ...buyFields, platformField(), ...collabFields(), ...all.slice(1).filter(f => f !== format0)];
  const main = mainEdition(w), source = coverOf(main) ? (main.cover ? main.id : main.coverFrom) : '';
  const others = otherCovers(w, e);
  let fresh = !source, chosen = e ? (!e.cover && e.coverFrom) || '' : source;
  const m = formModal(e ? 'Editar edición' : 'Añadir edición', fields, e || { own: 'En propiedad' }, v => {
    if (e) {
      // Si otras ediciones usaban la portada de esta, la conservan.
      if (chosen && e.cover) freeCovers(e);
      DB.put({ ...e, ...v, ...(chosen ? { cover: '', coverFrom: chosen } : { coverFrom: '' }) });
    }
    else if (!askCollab(m)) return false;
    else {
      const { edition } = createBook({ ...v, cover: fresh ? v.cover : '', ...copyData(v, v.own, isDigital(v)), own: v.own, editionTitle: v.title, workId: w.id, binding: isDigital(v) ? '' : v.binding });
      if (!fresh && chosen) DB.put({ ...edition, coverFrom: chosen });
    }
  });
  coverUpload(m);
  if (!e && source) {
    askNewCover(m, others.length > 1 ? '' : coverHTML(w.title, coverOf(main), '', isAudio(main)), yes => fresh = yes);
    if (others.length > 1) { const box = $('.keepcover', m); box.innerHTML = '<div></div>'; coverPicks(box.firstChild, others, () => chosen, id => chosen = id || chosen); }
  }
  if (e && others.length) {
    const input = m.querySelector('[name=cover]'), box = document.createElement('div'); box.className = 'full';
    m.querySelector('.coverline').after(box);
    const draw = coverPicks(box, others, () => chosen, id => chosen = id, () => input.value && { id: '', src: input.value, audio: m.querySelector('[name=format]').value === FORMATS[2], text: input.value === e.cover ? 'La actual' : 'Nueva' });
    input.addEventListener('change', () => { if (input.value) chosen = ''; draw(); });
  }
  const format = m.querySelector('[name=format]');
  const byFormat = () => {
    const digital = isDigital({ format: format.value });
    m.querySelector('[name=narrator]').closest('label').hidden = format.value !== FORMATS[2];
    if (e) { m.querySelector('[name=binding]').closest('label').hidden = digital; return; }
    applyRules(m, digital);
    // La encuadernación también es un dato de la edición, haya ejemplar o no.
    m.querySelector('[name=binding]').closest('label').hidden = digital;
  };
  const states = reset => { if (!e) stateOptions(m.querySelector('[name=own]'), isDigital({ format: format.value }), m.collabAnswer(), { reset, ebook: format.value === FORMATS[1] }); byFormat(); };
  if (!e) {
    collabChoice(m, w => besideFormat(format.closest('label'), w), null, states);
    m.querySelector('[name=own]').addEventListener('change', byFormat);
  }
  format.addEventListener('change', () => states(true));
  states();
}
/* Portadas de las otras ediciones del libro, sin repetir imagen. */
function otherCovers(w, e) {
  const seen = new Set(e?.cover ? [e.cover] : []);
  return editionsOf(w).filter(x => x.id !== e?.id && x.cover && !seen.has(x.cover) && seen.add(x.cover)).map(x => ({ id: x.id, src: x.cover, audio: isAudio(x), text: [x.language, isDigital(x) ? (x.format === FORMATS[2] ? 'Audiolibro' : 'Ebook') : 'Físico'].filter(Boolean).join(' · ') }));
}
/* Fila de miniaturas para elegir una. «own» es la portada propia de la edición, si la tiene. */
function coverPicks(box, others, get, set, own = () => null) {
  const draw = () => {
    const mine = own(), list = [...(mine ? [mine] : []), ...others];
    box.innerHTML = `<div class="tiny muted">Portadas de este libro: toca la que quieras usar.</div><div class="cpicks">${list.map(o => `<button type="button" data-id="${esc(o.id)}" class="${get() === o.id ? 'on' : ''}" aria-pressed="${get() === o.id}">${coverHTML('', o.src, '', o.audio)}<small>${esc(o.text)}</small></button>`).join('')}</div>`;
  };
  box.addEventListener('click', ev => { const b = ev.target.closest('[data-id]'); if (!b) return; set(b.dataset.id && b.dataset.id === get() ? '' : b.dataset.id); draw(); });
  draw(); return draw;
}
/* Las ediciones que usan la portada de «e» se quedan con ella. */
const freeCovers = e => DB.all('edition').filter(x => x.coverFrom === e.id && !x.cover).forEach(x => DB.put({ ...x, cover: e.cover, coverFrom: '' }));
/* «¿Portada nueva?»: si no, la edición usa la que ya tienes. */
function askNewCover(m, preview, onChange) {
  const input = m.querySelector('[name=cover]'), upload = m.querySelector('.coverline').parentElement, urlField = input.closest('label');
  const wrap = document.createElement('div'); wrap.className = 'full newcover';
  wrap.innerHTML = `<div class="collabask"><span class="small muted">¿Portada nueva?</span><div class="yesno" role="group" aria-label="¿Portada nueva?"><button type="button" data-v="si">Sí</button><button type="button" data-v="no">No</button></div></div><div class="keepcover">${preview}<span class="tiny muted">Se usará la portada que ya tienes.</span></div>`;
  upload.before(wrap);
  const set = yes => {
    $$('button', wrap).forEach(b => { const on = (b.dataset.v === 'si') === yes; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('.keepcover', wrap).hidden = yes; upload.hidden = !yes;
    urlField.hidden = !yes; onChange(yes);
  };
  wrap.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) set(b.dataset.v === 'si'); });
  input.addEventListener('change', () => { if (input.value) set(true); });
  set(false);
}
function deleteEdition(e) {
  confirmDo('¿Eliminar esta edición y sus ejemplares?\n\nTus lecturas hechas con ella se conservan en el historial.', () => {
    DB.where('reading', 'editionId', e.id).forEach(r => DB.put({ ...r, snapshot: snapshot(e) }));
    // Las ediciones que usaban su portada se quedan con ella; si daba el título, vuelve el original.
    freeCovers(e);
    const w = DB.get(e.workId);
    if (w?.baseTitle && e.title === w.title) DB.put({ ...w, title: w.baseTitle });
    DB.remove(e.id, ...copiesOf(e).map(c => c.id));
  });
}
function findEditions(w) {
  const m = modal('Buscar otras ediciones', `<div id="status" class="small muted">Buscando ediciones de «${esc(w.title)}»…</div><div class="chips" id="langs" style="margin-top:8px"></div><div id="results"></div>`);
  searchEditions(w).then(({ olKey, editions }) => {
    if (olKey && !w.olKey) w = DB.put({ ...w, olKey });
    const mine = new Set(editionsOf(w).map(e => e.isbn).filter(Boolean));
    let filter = '';
    const draw = () => {
      const show = editions.filter(e => !filter || e.language === filter).slice(0, 80);
      $('#status', m).textContent = editions.length ? `${editions.length} ediciones encontradas. Pulsa la tuya para añadirla.` : 'No he encontrado otras ediciones. Puedes añadirla a mano.';
      $('#results', m).innerHTML = show.map((e, i) => `<button class="result" data-i="${i}">${coverHTML(e.title, e.cover)}<span>${esc(e.title)}<small>${esc([e.language, e.publisher, e.year, e.pages && e.pages + ' págs.', e.isbn].filter(Boolean).join(' · '))}</small>${mine.has(e.isbn) ? '<small>✓ Ya la tienes</small>' : ''}</span></button>`).join('');
      $$('#results .result', m).forEach(b => b.onclick = () => {
        const e = show[b.dataset.i];
        m.close(); editEdition(w, null);
        const form = $$('.back form').pop();
        for (const [k, v] of Object.entries(e)) if (form.elements[k]) form.elements[k].value = v ?? '';
        form.elements.cover.dispatchEvent(new Event('change'));
        form.elements.format.dispatchEvent(new Event('change'));
      });
    };
    const langs = uniq(editions.map(e => e.language)).slice(0, 8);
    $('#langs', m).innerHTML = ['', ...langs].map(l => `<button class="chip${l === '' ? ' on' : ''}" data-l="${esc(l)}">${esc(l || 'Todos')}</button>`).join('');
    $('#langs', m).onclick = ev => { const b = ev.target.closest('[data-l]'); if (!b) return; filter = b.dataset.l; $$('#langs .chip', m).forEach(x => x.classList.toggle('on', x === b)); draw(); };
    draw();
  }).catch(() => $('#status', m).textContent = 'No se ha podido conectar con los catálogos.');
}

/* ---------- ejemplares y ubicaciones ---------- */
function editCopy(e, c) {
  let photos = [...(c?.photos || [])];
  const m = formModal(c ? 'Editar ejemplar' : 'Añadir ejemplar', [
    ['state', 'Estado de posesión', 'select', { options: OWN }],
    ['location', 'Ubicación (Sala > Mueble > Balda)', 'text', { suggest: ubicaciones().map(l => l.path), placeholder: 'Salón > Estantería grande > Balda 3' }],
    ['position', 'Posición / detalle'], ['condition', 'Conservación', 'select', { options: [['', 'Sin indicar'], 'Como nuevo', 'Muy bueno', 'Bueno', 'Usado', 'Deteriorado'] }],
    preorderField, ...buyFields, editionFields().find(f => f[0] === 'binding'), platformField(),
    ...collabFields(),
    ['loanTo', 'Prestado a'], ['loanDate', 'Fecha del préstamo', 'date'], ['loanDue', 'Devolución prevista', 'date'], ['loanBack', 'Devuelto el', 'date'],
    ['tags', 'Etiquetas (para listas, con comas)', 'text', { full: true, suggest: allOf('copy', 'tags') }],
    ['notes', 'Notas del ejemplar', 'textarea']
  ].filter(x => (!x[0].startsWith('loan') || c?.loanTo) && !(isDigital(e) && ['location', 'position', 'condition'].includes(x[0])) && (x[0] !== 'platform' || isDigital(e)) && (x[0] !== 'binding' || !isDigital(e))), c ? { ...c, binding: e.binding, tags: (c.tags || []).join(', ') } : { state: 'En propiedad', binding: e.binding }, v => {
    if (!askCollab(m)) return false;
    v.tags = list(v.tags);
    const { extra, binding, ...data } = copyData(v, v.state, isDigital(e));
    // Al pasar a «En propiedad» se conserva la fecha de la preventa.
    if (v.state === 'En propiedad' && m.hadPreorder) data.preordered = v.preordered;
    Object.assign(v, data, extra);
    if (!isDigital(e)) delete v.platform;
    // La encuadernación es de la edición: solo se cambia si estaba a la vista.
    if (!isDigital(e) && copyRules(v.state, false, v.collab).binding && v.binding !== (e.binding || '')) DB.put({ ...e, binding: v.binding });
    delete v.binding;
    if (v.location !== undefined) v.location = v.location.split('>').map(x => x.trim()).filter(Boolean).join(' > ');
    if (v.location && !ubicaciones().some(l => l.path === v.location)) DB.put({ type: 'location', path: v.location });
    DB.put({ ...c, ...v, type: 'copy', editionId: e.id, workId: e.workId, photos });
  });
  const sel = m.querySelector('[name=state]');
  m.hadPreorder = !!c?.preordered || c?.state === 'En preventa';
  const byState = () => {
    applyRules(m, isDigital(e));
    const date = m.querySelector('[name=bought]');
    if (c?.state === 'En preventa' && sel.value === 'En propiedad' && !date.value) date.value = today();
  };
  // Al editar se conserva el estado que ya tenía, aunque se salga de lo habitual.
  const states = reset => { stateOptions(sel, isDigital(e), m.collabAnswer(), { full: true, keep: reset ? undefined : c?.state, reset: reset && !c }); byState(); };
  collabChoice(m, w => sel.closest('label').before(w), c ? !!(c.collab || c.state === 'Colaboración') : null, () => states(true));
  sel.addEventListener('change', byState); states();
  const box = document.createElement('div');
  box.innerHTML = `<label class="small muted">Fotos de tu ejemplar (dedicatorias, anotaciones…)<input type="file" accept="image/*" multiple></label><div class="thumbs" style="margin-top:8px"></div>`;
  $('.actions', m).before(box);
  const draw = () => {
    $('.thumbs', box).innerHTML = photos.map((p, i) => `<figure><img src="${esc(safeSrc(p))}" alt="Foto ${i + 1}"><button type="button" data-i="${i}" aria-label="Quitar foto">×</button></figure>`).join('');
    $$('.thumbs button', box).forEach(b => b.onclick = () => { photos.splice(b.dataset.i, 1); draw(); });
    $$('.thumbs img', box).forEach(img => img.onclick = () => showPhoto(img.src));
  };
  $('input', box).onchange = async ev => { for (const f of ev.target.files) { try { photos.push(await shrinkImage(f, 900)); } catch (err) { toast(err.message); } } ev.target.value = ''; draw(); };
  draw();
  const wrapOf = n => m.querySelector(`[name="${n}"]`).closest('label');
  const end = document.createElement('span'); end.hidden = true; $('.actions', m).before(end);
  optionalFields(m, [[wrapOf('tags'), 'Etiquetas', c?.tags?.length], [wrapOf('notes'), 'Notas', c?.notes], [box, 'Fotos', photos.length]], end);
}
const showPhoto = src => modal('Foto', `<img src="${esc(src)}" alt="Foto del ejemplar" style="width:100%;border-radius:12px">`);

/* ---------- lecturas, sesiones y notas ---------- */
const editionOptions = w => [...editionsOf(w).map(e => [e.id, editionLabel(e)]), ['', 'Sin indicar']];
const inProgress = status => status === 'Leyendo' || status === 'En pausa';
/* Sin fecha de fin: lo que se está leyendo y lo abandonado (su fecha es la de la última sesión). */
const noEnd = status => inProgress(status) || status === 'Abandonado';
function editReading(w, r) {
  const fields = [
    ['editionId', 'Edición utilizada', 'select', { full: true, options: editionOptions(w) }],
    ['status', 'Estado', 'select', { options: STATUS.slice(1) }],
    ['unit', 'Medir el progreso en', 'select', { options: [['pages', 'Páginas'], ['percent', 'Porcentaje'], ['minutes', 'Tiempo escuchado']] }],
    ['current', 'Voy por (página, % o minuto)', 'number'],
    ['start', 'Fecha de inicio', 'date'], ['sameDay', 'Terminado el mismo día', 'checkbox'], ['finish', 'Fecha de fin', 'date'],
    ['rating', 'Valoración de esta lectura (opcional)', 'rate'], ['review', 'Impresiones de esta lectura', 'textarea']
  ];
  const first = mainEdition(w);
  const m = formModal(r ? 'Editar lectura' : 'Nueva lectura', fields, r ? { ...r, sameDay: !!r.start && r.start === r.finish } : { editionId: first?.id || '', status: 'Leyendo', unit: unitFor(first), start: today() }, v => {
    const e = DB.get(v.editionId);
    const { sameDay, ...values } = v;
    const next = { ...r, ...values, type: 'reading', workId: w.id, snapshot: e ? snapshot(e) : r?.snapshot || null };
    if (noEnd(next.status)) next.finish = '';
    const justFinished = next.status !== 'Leído' && r?.status !== 'Leído' && reachedEnd(next, next.current);
    if (justFinished) next.status = 'Leído';
    if (next.status === 'Leído' && !next.finish && (justFinished || (r && r.status !== 'Leído'))) next.finish = today();
    if (next.start && next.finish && next.finish < next.start) { toast('La fecha de fin es anterior a la de inicio.'); return false; }
    if (next.status !== 'Leído' || num(next.current) !== num(r?.current)) next.finishedBy = '';
    if (next.start !== (r?.start || '')) next.startAuto = false;
    if (next.finish !== (r?.finish || '')) next.finishAuto = false;
    const saved = DB.put(next);
    sameDaySession(saved.id);
    initialSession(saved.id);
    if (saved.status === 'Leído' && r?.status !== 'Leído' && !saved.rating) setTimeout(() => celebrate(saved.id));
    else rateReading(saved.id, num(r?.rating));
  });
  linkSameDay(m.querySelector('form'));
  // Mientras se está leyendo no hay fecha de fin, valoración ni impresiones.
  const wrap = n => m.querySelector(`[name="${n}"]`).closest('label, .field'), status = m.querySelector('[name=status]');
  const review = m.querySelector('[name=review]'), rate = m.querySelector('[data-rate=rating]').parentElement;
  let add = null, open = !!review.value;
  if (!open) {
    add = document.createElement('button'); add.type = 'button'; add.className = 'addreview full'; add.textContent = '✎ Añadir impresiones';
    wrap('review').before(add);
    add.onclick = () => { open = true; fit(); review.focus(); };
  }
  const unit = m.querySelector('[name=unit]'), current = m.querySelector('[name=current]');
  const inHours = () => {
    hmField(current, unit.value === 'minutes', 'Voy por (horas : minutos)');
    unit.closest('label').hidden = unit.value === 'minutes' && isAudio(DB.get(m.querySelector('[name=editionId]').value) || r?.snapshot || first);
  };
  unit.addEventListener('change', inHours); inHours();
  const fit = () => {
    const busy = inProgress(status.value);
    wrap('finish').hidden = wrap('sameDay').hidden = noEnd(status.value);
    rate.hidden = busy;
    wrap('review').hidden = busy || !open;
    if (add) add.hidden = busy || open;
  };
  status.addEventListener('change', fit); fit();
  if (!r) m.querySelector('[name=editionId]').onchange = e => { unit.value = unitFor(DB.get(e.target.value)); inHours(); };
}
/* Si empieza y termina el mismo día, apunta sola la sesión con todo el libro. */
/* Lectura con fecha de inicio y página, pero sin sesiones: se anota sola la del primer día. */
function initialSession(id) {
  const r = DB.get(id), key = 'ini-' + id;
  if (!r || r.status === 'Leído' || r.status === 'Pendiente' || !r.start || !num(r.current) || DB.map.has(key) || DB.where('session', 'readingId', id).length) return;
  const total = totalOf(r), now = num(r.current);
  const pages = r.unit === 'pages' ? now : r.unit === 'percent' ? Math.round(now / 100 * num((DB.get(r.editionId) || r.snapshot)?.pages)) : 0;
  DB.put({ id: key, type: 'session', workId: r.workId, readingId: id, date: r.start, minutes: r.unit === 'minutes' ? now : 0, pages, from: 0, to: total ? Math.min(total, now) : now, note: '', initial: true });
  recalcReading(id, 0);
}
/* Tras marcar tomos: ventana de terminado y, si ya están todos, preguntar por el volumen. */
function afterTomes(id, fresh, all, date) {
  setTimeout(() => celebrate(id, { tomes: fresh, then: all ? () => askOmniEnd(id, date) : null }), 200);
}
/* Recopilatorio con todos los tomos marcados. */
async function askOmniEnd(id, date) {
  const yes = await ask('¿Terminas el volumen entero?\n\nHas marcado todos sus libros.', { title: 'Recopilatorio', yes: 'Sí, terminado', no: 'Todavía no', icon: '📚' });
  const r = DB.get(id);
  if (!yes || !r || r.status === 'Leído') return;
  DB.put({ ...r, status: 'Leído', finish: date });
  App.refresh();
  // Libro a libro ya se ha ido valorando: no se vuelve a preguntar.
  if (byVolumes(DB.get(r.workId))) { askSagaEnd(id); toast('Volumen terminado'); } else celebrate(id);
}
/* Un recopilatorio se puede valorar como obra o libro a libro. */
const byVolumes = w => volumesOf(w).length > 0 && (w.rateMode ? w.rateMode === 'vols' : Object.keys(w.volRatings || {}).length > 0);
const volumesAverage = ratings => { const n = Object.values(ratings || {}).map(num); return n.length ? Math.round(n.reduce((a, b) => a + b, 0) / n.length * 2) / 2 : 0; };
function setRateMode(id, mode) {
  const w = DB.get(id);
  DB.put({ ...w, rateMode: mode, ...(mode === 'vols' && volumesAverage(w.volRatings) ? { rating: volumesAverage(w.volRatings), ratingCleared: false } : {}) });
}
/* Nota de un tomo: la del volumen es la media. */
function rateTome(id, n, value) {
  const w = DB.get(id), volRatings = { ...w.volRatings };
  if (value) volRatings[n] = value; else delete volRatings[n];
  const rating = volumesAverage(volRatings);
  DB.put({ ...w, volRatings, rateMode: 'vols', rating, ratingCleared: !rating });
}
function sameDaySession(id) {
  const r = DB.get(id); if (!r) return;
  const sessions = DB.where('session', 'readingId', id), auto = sessions.find(s => s.auto);
  const same = r.status === 'Leído' && r.start && r.start === r.finish;
  if (auto) DB.remove(auto.id);
  if (!same || sessions.some(s => !s.auto)) return;
  const e = DB.get(r.editionId) || r.snapshot || {}, total = totalOf(r);
  DB.put({ type: 'session', workId: r.workId, readingId: id, date: r.start, minutes: r.unit === 'minutes' ? num(e.minutes) : 0, pages: r.unit === 'minutes' ? 0 : num(e.pages), from: 0, ...(total ? { to: total } : {}), note: '', auto: true });
  recalcReading(id, 0);
}
/* Una sola valoración: la primera lectura fija la del libro; en relecturas se pregunta. */
function rateReading(readingId, previous) {
  const r = DB.get(readingId), w = r && DB.get(r.workId), rating = num(r?.rating);
  if (w) askSagaEnd(readingId);
  if (!w || !rating || rating === previous) return;
  const current = num(w.rating);
  if (current === rating || byVolumes(w) && current) return;
  const reread = readingsOf(w).some(x => x.id !== r.id && (x.status === 'Leído' || num(x.rating)));
  const apply = () => DB.put({ ...DB.get(w.id), rating, ratingCleared: false });
  if (!current || !reread) return apply();
  ask(`Antes le diste ${starsText(current)} y ahora ${starsText(rating)}.\n\n¿Cambio la valoración general del libro?`, { title: 'Valoración', yes: 'Cambiarla', no: 'Dejar la de antes', icon: '⭐' }).then(ok => { if (ok) { apply(); App.refresh(); } });
}
/* Al acabar el último libro de una saga, pregunta si la saga termina ahí (cuando no hay otra ventana abierta). */
function askSagaEnd(readingId) {
  if (DB.get(readingId)?.status !== 'Leído') return;
  const wait = () => {
    if ($('.back')) return setTimeout(wait, 400);
    const w = DB.get(DB.get(readingId)?.workId);
    const info = sagaKeys(w).map(sagaInfo).find(x => x.state === 'uptodate' && x.read >= x.total && sagaRecord(x.name).asked !== x.total); if (!info) return;
    const m = modal('¿La saga termina aquí?', `<p>Has leído todo lo que tienes de <b>${esc(info.name)}</b>.</p><div class="actions"><button type="button" class="btn" data-no>Aún no / No lo sé</button><button type="button" class="btn primary" data-yes>Sí, está terminada</button></div>`);
    const answer = yes => { DB.put({ ...sagaRecord(info.name), asked: info.total, ...(yes ? { closed: info.total } : {}) }); m.close(); App.refresh(); if (sagaKeys(w).length > 1) setTimeout(wait, 400); };
    $('[data-no]', m).onclick = () => answer(false);
    $('[data-yes]', m).onclick = () => answer(true);
  };
  setTimeout(wait, 700);
}
/* Al terminar un libro: valoración, huellas y, si apetece, reseña. Nada es obligatorio. */
/* tomes: libros de un recopilatorio recién terminados con el volumen aún abierto. */
function celebrate(readingId, { tomes = null, then = null } = {}) {
  const r = DB.get(readingId), w = r && DB.get(r.workId); if (!w) return;
  const vols = volumesOf(w), partial = !!tomes;
  let mode = !vols.length ? 'work' : byVolumes(w) ? 'vols' : w.rateMode === 'work' ? 'work' : '';
  // Valorado como obra: un tomo suelto no abre nada.
  if (partial && mode === 'work') return then?.();
  askSagaEnd(readingId);
  const listed = tomes || vols.map(String);
  const stars = () => mode === 'vols' ? listed.map(n => `<div class="donetome" data-tome="${n}"><b>#${showNumber(n)}</b>${rateHTML('done', DB.get(w.id).volRatings?.[n])}</div>`).join('') : rateHTML('done', r.rating || (partial ? w.rating : ''));
  const e = DB.get(r.editionId) || r.snapshot || {};
  const days = r.start && r.finish ? Math.round((Date.parse(r.finish) - Date.parse(r.start)) / 864e5) + 1 : 0;
  const size = e.format === 'Audiolibro' ? (num(e.minutes) ? hhmm(e.minutes) + ' h' : '') : num(e.pages) ? num(e.pages) + ' páginas' : '';
  const facts = [days > 0 && days + (days === 1 ? ' día' : ' días'), size].filter(Boolean).join(' · ');
  const felt = new Set(w.emotions || []);
  const names = () => [...felt].map(x => x.slice(x.indexOf(' ') + 1)).join(' · ');
  const m = modal('¡Libro terminado!', `<p class="done-sub">${esc(w.title)}${partial ? ' · ' + listed.map(n => '#' + showNumber(n)).join(' · ') : ''} · ${esc(authorsText(w))}</p>${facts && !partial ? `<p class="done-facts">${facts}</p>` : ''}
  <div class="done-cover">${editionCover(w, e)}</div>
  ${mode ? '' : '<div class="done-mode"><div class="done-label">¿Cómo quieres valorarlo?</div><div class="chips">' + [['work', 'Obra'], ['vols', 'Volúmenes']].map(([v, t]) => `<button type="button" class="chip fchip" data-mode="${v}">${t}</button>`).join('') + '</div></div>'}
  <div class="done-body"${mode ? '' : ' hidden'}><div class="done-rate">${mode ? stars() : ''}</div>
  <div class="done-label">¿Qué has sentido?</div>
  <div class="feels">${EMOTIONS.map(x => `<button type="button" class="feel${felt.has(x) ? ' on' : ''}" data-feel="${esc(x)}" aria-pressed="${felt.has(x)}" aria-label="${esc(x.slice(x.indexOf(' ') + 1))}" title="${esc(x.slice(x.indexOf(' ') + 1))}">${x.split(' ')[0]}</button>`).join('')}</div>
  <p class="feelnames" aria-live="polite">${esc(names())}</p>
  <button type="button" class="addreview" data-review>✎ ${w.review ? 'Ver o editar mi reseña' : 'Añadir reseña'}</button>
  <div class="reviewbox" hidden><textarea rows="5" aria-label="Mi reseña" placeholder="Qué te ha parecido…">${esc(w.review)}</textarea></div>
  <div class="done-btns"><button type="button" class="btn primary" data-save>Guardar</button>${partial ? '' : '<button type="button" class="linkbtn" data-image>Guardar y crear imagen</button>'}</div></div>`, { onClose: () => then && setTimeout(then, 250) });
  $('.modal', m).classList.add('donemodal');
  petals(m);
  const save = () => {
    const previous = num(DB.get(readingId).rating);
    const text = $('textarea', m).value.trim(), work = DB.get(w.id);
    DB.put({ ...work, emotions: [...felt], review: text });
    if (mode === 'vols') {
      setRateMode(w.id, 'vols');
      $$('.donetome', m).forEach(row => { const v = num($('.rate', row).dataset.value); if (v) rateTome(w.id, row.dataset.tome, v); });
      m.close(); App.refresh(); return;
    }
    const rating = num($('.done-rate .rate', m).dataset.value);
    if (vols.length) DB.put({ ...DB.get(w.id), rateMode: 'work', ...(partial && rating ? { rating, ratingCleared: false } : {}) });
    DB.put({ ...DB.get(readingId), rating });
    m.close(); App.refresh(); rateReading(readingId, previous); App.refresh();
  };
  m.addEventListener('click', ev => {
    const chosen = ev.target.closest('[data-mode]');
    if (chosen) { mode = chosen.dataset.mode; $('.done-mode', m).remove(); $('.done-rate', m).innerHTML = stars(); $('.done-body', m).hidden = false; }
    const f = ev.target.closest('[data-feel]');
    if (f) {
      const v = f.dataset.feel; felt.has(v) ? felt.delete(v) : felt.add(v);
      f.classList.toggle('on', felt.has(v)); f.setAttribute('aria-pressed', felt.has(v)); $('.feelnames', m).textContent = names();
    }
    if (ev.target.closest('[data-review]')) { $('.reviewbox', m).hidden = false; ev.target.closest('[data-review]').hidden = true; $('textarea', m).focus(); }
    if (ev.target.closest('[data-save]')) save();
    if (ev.target.closest('[data-image]')) { save(); shareImage('finished', readingId); }
  });
}
/* Una lluvia corta de pétalos, que no estorba. */
function petals(back) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'petals'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: 26 }, (_, i) => `<i style="left:${Math.random() * 100}%;animation-delay:${(Math.random() * .9).toFixed(2)}s;animation-duration:${(2 + Math.random() * 1.4).toFixed(2)}s;--drift:${Math.round(Math.random() * 90 - 45)}px;--spin:${Math.round(Math.random() * 540 - 270)}deg;background:${['#f3b9d2', '#e6c3f0', '#c9b0ee', '#f8cfdc'][i % 4]};width:${8 + i % 4 * 2}px"></i>`).join('');
  back.append(box); setTimeout(() => box.remove(), 4500);
}
function addSession(w, preset = {}) {
  const all = readingsOf(w), active = all.filter(r => r.status === 'Leyendo' || r.status === 'En pausa');
  const eds = editionsOf(w);
  const label = r => `${r.status}${r.finish ? ' (' + fdate(r.finish) + ')' : ''} · ${editionLabel(DB.get(r.editionId) || r.snapshot)}`;
  const dropped = id => DB.get(id)?.status === 'Abandonado';
  const wanted = preset.readingId ?? active[active.length - 1]?.id ?? '';
  const chosen = dropped(wanted) ? '' : wanted;
  const first = DB.get(chosen);
  const fields = [
    ['readingId', 'Lectura', 'select', { full: true, options: [...all.map(r => [r.id, label(r)]), ['', 'Empezar una lectura nueva']] }],
    ['editionId', 'Edición (solo para una lectura nueva)', 'select', { full: true, options: editionOptions(w) }],
    ['date', 'Día', 'date', { required: true }], ['minutes', 'Tiempo escuchado (horas : minutos)', 'number'],
    ['to', 'He llegado hasta (página, % o minuto)', 'number'], ['pages', 'Páginas leídas', 'number'],
    ['note', 'Nota de la sesión', 'textarea']
  ];
  const m = formModal(`Sesión de lectura · ${w.title}`, fields, { readingId: chosen, editionId: mainEdition(w)?.id, date: first?.status === 'Leído' && first.finish ? first.finish : today(), ...preset, readingId: chosen }, v => {
    let reading = v.readingId && DB.get(v.readingId);
    if (!reading) {
      const e = DB.get(v.editionId) || eds[0];
      reading = DB.put({ type: 'reading', workId: w.id, editionId: e?.id || '', snapshot: snapshot(e), status: 'Leyendo', start: v.date, finish: '', unit: unitFor(e), current: 0, rating: 0, review: '' });
    }
    const done = reading.status === 'Leído', total = totalOf(reading);
    let others = DB.where('session', 'readingId', reading.id);
    // Sesión creada sola con la página por la que ibas: lo que anotes de ese día o anterior sale de ella.
    const first0 = others.find(s => s.initial && v.date <= s.date);
    if (first0) others = others.filter(s => s !== first0);
    const before = others.filter(s => s.date <= v.date);
    // Al añadir al final de una lectura en curso se parte de donde vas; si es atrasada, de la sesión anterior.
    const from = !first0 && !done && before.length === others.length ? num(reading.current) : reachedAfter(reading, before);
    let { pages, to, minutes, autoPages } = progressOf(reading, v, from, m.lastField());
    const session = { type: 'session', workId: w.id, readingId: reading.id, date: v.date, minutes, pages, autoPages, note: v.note, from };
    if (to !== null) session.to = to;
    if (first0) {
      const rest = num(first0.to) - num(session.to);
      // La posición inicial deja hueco a lo que ahora se detalla, para no sumarlo dos veces.
      if (session.to === undefined) {} else if (rest > 0) DB.put({ ...first0, from: num(session.to), pages: reading.unit === 'pages' ? rest : num(first0.pages), created: Date.now() + 1 });
      else DB.remove(first0.id);
    }
    DB.put(session);
    const marked = vols.length && !done ? tomeBox.marked() : [];
    const fresh = marked.filter(n => !DB.get(reading.id).vols?.[n]);
    if (vols.length && !done) saveTomes(reading.id, marked, v.date);
    if (recalcReading(reading.id, num(reading.current)).finishedNow) setTimeout(() => celebrate(reading.id));
    else { toast('Sesión guardada'); if (fresh.length) afterTomes(reading.id, fresh, marked.length === vols.length, v.date); }
  });
  // Lectura y punto de partida con lo que haya elegido ahora en el formulario.
  const info = () => {
    const chosenReading = DB.get(select.value), e = DB.get(editionSelect.value) || eds[0];
    const reading = chosenReading || { editionId: e?.id || '', unit: unitFor(e) };
    if (!chosenReading) return { reading, from: 0 };
    const date = m.querySelector('[name=date]').value || today();
    let others = DB.where('session', 'readingId', reading.id);
    const first0 = others.find(s => s.initial && date <= s.date); if (first0) others = others.filter(s => s !== first0);
    const before = others.filter(s => s.date <= date);
    return { reading, from: !first0 && reading.status !== 'Leído' && before.length === others.length ? num(reading.current) : reachedAfter(reading, before) };
  };
  const select = m.querySelector('[name=readingId]'), edition = m.querySelector('[name=editionId]').closest('label');
  const sync = () => edition.hidden = !!select.value;
  const editionSelect = m.querySelector('[name=editionId]');
  const audio = () => {
    const r = DB.get(select.value);
    return isAudio(r ? DB.get(r.editionId) || r.snapshot : DB.get(editionSelect.value) || eds[0]);
  };
  const unitNow = () => DB.get(select.value)?.unit || unitFor(DB.get(editionSelect.value) || eds[0]);
  const fit = () => {
    sync(); m.querySelector('[name=minutes]').closest('label').hidden = !audio();
    hmField(m.querySelector('[name=minutes]'));
    m.querySelector('[name=pages]').closest('label').hidden = audio();
    hmField(m.querySelector('[name=to]'), unitNow() === 'minutes', 'He llegado hasta (horas : minutos)');
  };
  editionSelect.onchange = fit;
  const vols = volumesOf(w), tomeBox = vols.length && tomeField(vols);
  const tomes = () => { const r = DB.get(select.value); tomeBox.fill(r?.vols); tomeBox.hidden = r?.status === 'Leído'; };
  if (vols.length) {
    m.querySelector('[name=note]').closest('label').before(tomeBox);
    select.addEventListener('change', tomes); tomes();
  }
  select.onchange = () => { fit(); const r = DB.get(select.value); if (r?.status === 'Leído' && r.finish) m.querySelector('[name=date]').value = r.finish; };
  fit();
  linkProgress(m, info);
  optionalNote(m);
}
const isAudio = e => e?.format === 'Audiolibro';
/* Páginas (o tiempo) y «He llegado hasta» salen una de la otra: manda la última que se ha escrito. */
function progressOf(reading, v, from, by) {
  const total = totalOf(reading), cap = x => total ? Math.min(total, x) : x, book = pagesOfReading(reading);
  let pages = num(v.pages), minutes = num(v.minutes), to = v.to === '' || v.to === undefined ? null : num(v.to), autoPages = false;
  if (reading.unit === 'minutes') {
    pages = 0;
    if (to === null && minutes) to = cap(from + minutes);
    else if (!minutes && to !== null) minutes = Math.max(0, to - from);
  } else if (pages && (by === 'pages' || to === null)) {
    if (reading.unit === 'pages') to = cap(from + pages);
    else if (book) to = cap(Math.round((from + pages / book * 100) * 10) / 10);
  } else if (to !== null) {
    const known = pagesBetween(reading, from, to);
    if (known !== null) { pages = known; autoPages = true; }
  }
  return { pages, minutes, to, autoPages };
}
/* La otra casilla se rellena a la vista. info() da la lectura y el punto en el que empieza la sesión. */
function linkProgress(m, info) {
  const f = n => m.querySelector(`[name=${n}]`), typed = new Set();
  let last = '';
  m.lastField = () => last;
  const put = (el, v) => { el.value = v; if (el.type === 'hidden') { el.type = 'number'; hmField(el); } };
  const derive = () => {
    if (!last) return;
    const { reading, from } = info(), audio = reading.unit === 'minutes', other = audio ? 'minutes' : 'pages';
    if (last !== 'to' && last !== other) return;
    const target = last === 'to' ? other : 'to', empty = f(last).value === '';
    // En audiolibros pueden no coincidir (otra velocidad): no se pisa lo escrito a mano.
    if (audio && typed.has(target)) return;
    if (empty) return;
    const got = progressOf(reading, { pages: '', minutes: '', to: '', [last]: f(last).value }, from, last);
    if (got[target] !== null && (target === 'to' || audio || got.autoPages)) put(f(target), String(got[target]));
  };
  for (const n of ['to', 'pages', 'minutes']) {
    const box = f(n).closest('label');
    box.addEventListener('input', () => {
      const partner = n === 'to' ? (info().reading.unit === 'minutes' ? 'minutes' : 'pages') : 'to';
      // Una casilla vacía no manda: se calcula con la otra al salir de ella.
      if (f(n).value === '') { typed.delete(n); last = f(partner).value === '' ? '' : partner; if (!last) return; }
      else { typed.add(n); last = n; derive(); }
    });
    box.addEventListener('change', () => { if (f(n).value === '') derive(); });
  }
  for (const n of ['date', 'readingId', 'editionId']) f(n)?.addEventListener('change', () => setTimeout(derive));
}
/* La nota de la sesión solo se abre si se quiere. */
function optionalNote(m) {
  const box = m.querySelector('[name=note]'), label = box.closest('label');
  if (box.value) return;
  const add = document.createElement('button'); add.type = 'button'; add.className = 'addreview full'; add.textContent = '✎ Añadir nota';
  label.hidden = true; label.before(add);
  add.onclick = () => { add.remove(); label.hidden = false; box.focus(); };
}
/* Botones «#1 #2…» para dar por terminado un libro del recopilatorio. */
function tomeField(vols) {
  const box = document.createElement('div');
  box.className = 'full tomefield';
  box.fill = old => box.innerHTML = `<div class="small muted">¿Has terminado algún libro?</div><div class="chips tomechips">${vols.map(n => `<button type="button" class="chip${old?.[n] ? ' on' : ''}" data-tome="${n}" aria-pressed="${!!old?.[n]}">#${showNumber(n)}</button>`).join('')}</div>`;
  box.marked = () => $$('[data-tome].on', box).map(c => c.dataset.tome);
  box.onclick = e => { const c = e.target.closest('[data-tome]'); if (c) c.setAttribute('aria-pressed', c.classList.toggle('on')); };
  return box;
}
function saveTomes(readingId, marked, date) {
  const r = DB.get(readingId), old = r.vols || {};
  // put() mezcla con lo guardado, pero «vols» se sustituye entero: así también se desmarca.
  DB.put({ ...r, vols: Object.fromEntries(marked.map(n => [n, old[n] || date])) });
}
function editSession(s) {
  const reading = DB.get(s.readingId), audio = isAudio(DB.get(reading?.editionId) || reading?.snapshot);
  const m = formModal('Editar sesión', [
    ['date', 'Día', 'date', { required: true }], ['minutes', 'Tiempo escuchado (horas : minutos)', 'number'],
    ['to', 'He llegado hasta (página, % o minuto)', 'number'], ['pages', 'Páginas leídas', 'number'], ['note', 'Nota de la sesión', 'textarea']
  ], s, v => {
    const last = m.lastField(), next = { ...s, auto: false, date: v.date, minutes: num(v.minutes), note: v.note, pages: audio ? 0 : num(v.pages) };
    if (v.to === '') delete next.to; else next.to = num(v.to);
    if (reading) {
      const { from } = info();
      next.from = from;
      if (last || (!num(v.pages) && !audio)) {
        const got = progressOf(reading, v, from, last);
        Object.assign(next, { pages: got.pages, minutes: got.minutes, autoPages: got.autoPages });
        if (got.to !== null) next.to = got.to;
      }
    }
    // put() mezcla con lo guardado, así que si se borra la posición hay que quitarla antes.
    if (next.to === undefined) DB.map.set(s.id, { ...DB.map.get(s.id), to: undefined, fromPct: undefined, toPct: undefined });
    DB.put(next);
    const marked = tomeBox ? tomeBox.marked() : [], fresh = marked.filter(n => !DB.get(s.readingId).vols?.[n]);
    if (tomeBox) saveTomes(s.readingId, marked, v.date);
    if (recalcReading(s.readingId, num(s.from)).finishedNow) setTimeout(() => celebrate(s.readingId));
    else if (fresh.length) afterTomes(s.readingId, fresh, marked.length === vols.length, v.date);
  });
  const vols = reading && reading.status !== 'Leído' ? volumesOf(DB.get(s.workId)) : [], tomeBox = vols.length && tomeField(vols);
  if (tomeBox) { tomeBox.fill(reading.vols); m.querySelector('[name=note]').closest('label').before(tomeBox); }
  if (!audio) m.querySelector('[name=minutes]').closest('label').hidden = true;
  else m.querySelector('[name=pages]').closest('label').hidden = true;
  hmField(m.querySelector('[name=minutes]'));
  hmField(m.querySelector('[name=to]'), reading?.unit === 'minutes', 'He llegado hasta (horas : minutos)');
  const info = () => {
    const moved = { ...s, date: m.querySelector('[name=date]').value || s.date };
    const all = DB.where('session', 'readingId', s.readingId), before = all.filter(x => x.id !== s.id && bySession(x, moved) < 0);
    const wasFirst = !all.some(x => x.id !== s.id && bySession(x, s) < 0);
    return { reading, from: before.length ? reachedAfter(reading, before) : wasFirst ? num(s.from) : 0 };
  };
  m.lastField = () => '';
  if (reading) linkProgress(m, info);
  optionalNote(m);
}
function deleteSession(id) {
  const s = DB.get(id);
  confirmDo('¿Eliminar esta sesión?', () => { DB.remove(id); recalcReading(s.readingId, num(s.from)); });
}
/* Portadas en estantería: "Actual", "Próxima" y las barras de Estadísticas. */
function shelfPop(title, items, { empty = '', footer = '' } = {}) {
  const books = items.map(({ w, cover, note = '' }) => `<a class="sbook" href="#/libro/${w.id}" title="${esc(w.title)}"><span class="scover">${cover}</span><b>${esc(w.title)}</b>${note ? `<small>${esc(note)}</small>` : ''}</a>`).join('');
  const m = modal(title, `${items.length ? `<div class="shelves">${books}</div>` : `<p class="muted">${empty}</p>`}${footer}`);
  $('.modal', m).classList.add('shelfpop');
  m.addEventListener('click', e => { if (e.target === m) m.close(); });
  return m;
}
function showShelf(kind) {
  const next = kind === 'next';
  const items = next
    ? nextIds().map(id => { const w = DB.get(id); return { w, cover: workCover(w), note: authorsText(w) }; })
    : DB.all('reading').filter(r => r.status === 'Leyendo' && DB.get(r.workId)).reverse().map(r => ({ w: DB.get(r.workId), cover: coverOfReading(r), note: Math.round(percent(r)) + ' %' }));
  const m = shelfPop(next ? 'Lo siguiente' : 'Leyendo ahora', items, {
    empty: next ? 'Todavía no has elegido tus próximas lecturas.' : 'No estás leyendo nada ahora.',
    footer: next ? '<div class="done-btns"><button type="button" class="btn primary" data-edit>Elegir libros</button></div>' : ''
  });
  m.addEventListener('click', e => { if (e.target.closest('[data-edit]')) { m.close(); pickNext(); } });
}
function showSaga(key) {
  const books = sagaBooks(key); if (!books.length) return;
  const name = books[0].saga, info = sagaInfo(key), done = info.closed, dropped = info.dropped;
  const next = dropped ? null : sagaNext(name);
  const covered = coveredTomes(books);
  const label = w => {
    const status = statusOf(w), vols = volumesOf(w), got = vols.filter(n => covered.has(n)).length;
    if (vols.length && got && got < vols.length && !wasRead(w)) return [`${got} de ${vols.length}`, 'now'];
    if (!vols.length && !wasRead(w) && String(w.sagaNumber ?? '') !== '' && covered.has(num(w.sagaNumber))) return ['Leído', 'read'];
    if (wasRead(w)) return [num(w.rating) ? '★ ' + String(num(w.rating)).replace('.', ',') : 'Leído', 'read'];
    if (status === 'Leyendo' || status === 'En pausa') return [status, 'now'];
    if (next && w.id === next.id && isOut(w)) return ['Te toca', 'next'];
    if (!isOut(w)) { const d = editionsOf(w).map(e => e.published).filter(x => x > today()).sort()[0]; return [d ? 'Sale ' + shortDate(d) : 'Sin publicar', 'off']; }
    return [status === 'Pendiente' ? (isWish(w) ? 'En deseos' : isPreorder(w) ? 'En preventa' : 'Pendiente') : status, 'off'];
  };
  const counted = books.filter(w => !isExtra(w)), total = info.total, read = info.read;
  const state = dropped ? 'Abandonada' : info.state === 'done' ? 'Terminada' : done ? 'Marcada como terminada' : '';
  const shelf = books.map(w => {
    const [text, cls] = label(w), n = numberLabel(w).slice(1);
    return `<a class="sbook ${cls}${isExtra(w) ? ' extra' : ''}" href="#/libro/${w.id}" title="${esc(w.title)}" aria-label="${n ? '#' + esc(n) + ' ' : ''}${esc(w.title)}: ${text}"><span class="scover">${workCover(w)}</span><b>${n ? '#' + esc(n) : ''}</b><small>${text}</small></a>`;
  }).join('');
  const icon = (cls, on, title, content) => `<button type="button" class="pencil ${cls}${on ? ' on' : ''}" aria-label="${title}" title="${title}">${content}</button>`;
  const m = modal(name, `<p class="sagasub">${read} de ${total} leídos${state ? ' · ' + state : ''}${universesWith(sagaRef(key)).map(u => ` · <a href="#/universos/${u.id}">✦ ${esc(u.name)}</a>`).join('')}</p>${sagaLinksLine(key)}<div class="sagabar"><i style="width:${total ? Math.min(100, read / total * 100) : 0}%"></i></div>
  <div class="shelves">${shelf}</div>
  <div class="sagaacts">${completeSaga(key) ? shareBtn('saga', key) : '<span></span>'}<span class="marksaga">${icon('slink', false, 'Conectar con otra saga o libro', CHAIN)}${icon('sclose', done, done ? 'Desmarcar como terminada' : 'Marcar como terminada', '✓')}${icon('sdrop', dropped, dropped ? 'Volver a seguirla' : 'Abandonar la saga', '✕')}${icon('sedit', false, 'Editar saga', ICONS['✎'][0])}</span></div>`);
  $('.modal', m).classList.add('sagamodal'); m.dataset.saga = key;
  $('.slink', m).onclick = () => linkForm({ a: sagaRef(key) });
  const linked = $('.slinks', m); if (linked) linked.onclick = () => showLinks(key);
  m.addEventListener('click', e => { if (e.target === m) m.close(); });
  const mark = (change, text) => { DB.put({ ...sagaRecord(name), ...change }); m.close(); toast(text); App.refresh(); setTimeout(() => showSaga(key)); };
  $('.sclose', m).onclick = () => mark(done ? { closed: 0 } : { closed: info.total, dropped: false }, done ? 'Ya no está marcada como terminada.' : info.read >= info.total ? 'Saga terminada 🎉' : 'Marcada: saldrá terminada cuando la leas entera.');
  $('.sdrop', m).onclick = () => mark({ dropped: !dropped }, dropped ? 'Vuelves a seguir la saga.' : 'Saga abandonada.');
  $('.sedit', m).onclick = () => {
    const edit = formModal('Editar saga', [['name', 'Nombre de la saga', 'text', { required: true }], ['total', 'N.º libros', 'number']], { name, total: sagaTotal(name) || '' }, v => {
      if (!v.name) { toast('Escribe el nombre de la saga.'); return false; }
      const next = norm(v.name), other = next !== key && sagaBooks(next);
      if (other?.length && !askFirst(edit, 'merge-' + next, `Ya tienes la saga «${other[0].saga}».\n\n¿Unir las dos?`, { title: 'Unir sagas', yes: 'Unirlas', icon: '📚' })) return false;
      const finalName = other?.length ? other[0].saga : v.name;
      renameSaga(name, finalName, v.total);
      m.close(); toast('Guardado'); setTimeout(() => showSaga(next));
    });
    $('.modal', edit).classList.add('sagaedit');
  };
}
function renameSaga(old, name, total) {
  const key = norm(old), next = norm(name);
  for (const w of DB.all('work').filter(x => sagaKeys(x).includes(key))) {
    // Al unir dos sagas, un libro que estaba en ambas se queda una sola vez.
    const l = sagasOf(w).map(s => norm(s.name) === key ? { ...s, name } : s).filter((s, i, all) => all.findIndex(x => norm(x.name) === norm(s.name)) === i);
    DB.put({ ...w, saga: l[0].name, sagaNumber: l[0].number ?? '', ...(w.otherSagas ? { otherSagas: l.slice(1) } : {}) });
  }
  const kept = DB.get(sagaId(old));
  if (next !== key && kept) { DB.remove(sagaId(old)); DB.put({ ...sagaRecord(name), name, closed: kept.closed, dropped: kept.dropped, asked: kept.asked }); }
  setSagaTotal(name, total);
  renameSagaRefs(key, next);
  for (const type of ['collection', 'goal']) for (const c of DB.all(type)) {
    if (c.field === 'saga' && norm(c.value) === key && c.value !== name) DB.put({ ...c, value: name });
  }
}
function pickNext() {
  const all = DB.all('work').sort((a, b) => a.title.localeCompare(b.title, 'es'));
  const chosen = new Set(nextIds()), picked = { ...DB.get('pref-next')?.picked };
  const m = modal('Mis próximas lecturas', `<p class="small muted">Elige hasta 3. Para una relectura, búscala por su título.</p><input placeholder="Buscar…" aria-label="Buscar libro"><div id="picks" class="covergrid"></div><div class="actions"><button class="btn primary" data-save>Guardar</button></div>`);
  const draw = q => {
    const text = norm(q);
    const shown = all.filter(w => { const s = statusOf(w); return (s === 'Pendiente' || chosen.has(w.id) || (text && s === 'Leído')) && norm(titlesOf(w) + ' ' + authorFind(w)).includes(text); });
    $('#picks', m).innerHTML = shown.map(w => `<label class="coverpick" title="${esc(w.title + ' — ' + authorsText(w))}"><input type="checkbox" value="${esc(w.id)}" aria-label="${esc(w.title)}"${chosen.has(w.id) ? ' checked' : ''}>${workCover(w)}<small>${esc(w.title)}${statusOf(w) === 'Leído' ? ' · <b>Leído</b>' : ''}</small></label>`).join('') || '<p class="muted">No hay libros que coincidan.</p>';
  };
  $('input', m).oninput = e => draw(e.target.value);
  $('#picks', m).onchange = e => {
    const id = e.target.value;
    if (!e.target.checked) return chosen.delete(id);
    if (chosen.size >= 3) { e.target.checked = false; return toast('Como máximo 3. Quita uno antes.'); }
    chosen.add(id); picked[id] = Date.now();
  };
  $('[data-save]', m).onclick = () => { DB.put({ id: 'pref-next', type: 'pref', ids: [...chosen], picked }); m.close(); App.refresh(); };
  draw('');
}
/* Una relectura elegida se queda hasta que empiezas a leerla. */
const nextIds = () => {
  const pref = DB.get('pref-next');
  return (pref?.ids || []).filter(id => {
    const w = DB.get(id); if (!w) return false;
    const s = statusOf(w);
    return s === 'Pendiente' || (s === 'Leído' && !!pref.picked?.[id] && !readingsOf(w).some(r => r.created > pref.picked[id]));
  });
};
function editNote(n, w) {
  formModal(n ? 'Editar anotación' : 'Nueva anotación', [
    ['workId', 'Libro', 'select', { full: true, options: [['', 'Sin libro (diario general)'], ...DB.all('work').map(x => [x.id, x.title])] }],
    ['kind', 'Tipo', 'select', { options: ['Cita', 'Nota', 'Recuerdo'] }], ['date', 'Fecha', 'date'],
    ['page', 'Página o capítulo'], ['text', 'Texto', 'textarea', { rows: 6 }]
  ], n || { workId: w?.id || '', kind: 'Cita', date: today() }, v => {
    if (!v.text) { toast('Escribe algo antes de guardar.'); return false; }
    DB.put({ ...n, ...v, type: 'note' });
  });
}

/* ---------- temporizador (sigue contando aunque cierres la app) ---------- */
const Timer = {
  start(workId) {
    if (store.get('timer')) return toast('Ya hay un temporizador en marcha.');
    store.set('timer', { workId, since: Date.now(), acc: 0 }); this.draw(); toast('Temporizador en marcha. ¡Disfruta!');
  },
  seconds(t) { return t.acc + (t.since ? (Date.now() - t.since) / 1000 : 0); },
  draw() {
    const t = store.get('timer'), el = $('#timer'), w = t && DB.get(t.workId);
    el.hidden = !w; if (!w) return;
    el.innerHTML = `<span>⏱ ${clock(this.seconds(t))}</span><button data-t="pause">${t.since ? 'Pausa' : 'Seguir'}</button><button data-t="stop">Terminar</button>`;
    el.title = w.title;
  },
  click(action) {
    const t = store.get('timer'); if (!t) return;
    if (action === 'pause') { t.acc = this.seconds(t); t.since = t.since ? 0 : Date.now(); store.set('timer', t); }
    else {
      const minutes = Math.max(1, Math.round(this.seconds(t) / 60)); store.set('timer', null);
      const w = DB.get(t.workId); if (w) addSession(w, { minutes });
    }
    this.draw();
  }
};

/* ---------- colecciones y objetivos ---------- */
const RULES = [['status', 'Estado de lectura'], ['genre', 'Género'], ['tag', 'Etiqueta del ejemplar'], ['setting', 'Ambientación'], ['author', 'Autor/a'], ['saga', 'Saga'], ['format', 'Formato'], ['language', 'Idioma'], ['rating', 'Valoración mínima'], ['favorite', 'Favoritos'], ['wish', 'Lista de deseos'], ['own', 'Posesión']];
/* Opciones de «Valor» según la regla. Favoritos y deseos no necesitan ninguna. */
function ruleValues(field) {
  const sorted = l => uniq(l.filter(Boolean)).sort((a, b) => a.localeCompare(b, 'es')).map(x => [x, x]);
  switch (field) {
    case 'status': return STATUS.map(x => [x, x]);
    case 'genre': return sorted(allOf('work', 'genres'));
    case 'tag': return sorted(allOf('copy', 'tags'));
    case 'setting': return sorted(allOf('work', 'settings'));
    case 'author': return sorted(allOf('work', 'authors'));
    case 'saga': return sorted(allSagaNames());
    case 'format': return FORMATS.map(x => [x, x]);
    case 'language': return sorted(allOf('edition', 'language'));
    case 'rating': return [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1].map(n => [String(n), n === 5 ? '5 ★' : `${String(n).replace('.', ',')} ★ o más`]);
    case 'own': return OWN.map(x => [x, x]);
    default: return [];
  }
}
function matches(w, field, value) {
  const v = norm(value);
  switch (field) {
    case 'status': return norm(statusOf(w)) === v;
    case 'genre': return (w.genres || []).some(g => norm(g) === v);
    case 'tag': return (w.tags || []).some(g => norm(g) === v);
    case 'setting': return (w.settings || []).some(g => norm(g) === v);
    case 'author': { const names = namesOf(value).map(norm); return (w.authors || []).some(g => names.includes(norm(g)) || norm(mainName(g)) === names[0]); }
    case 'saga': return sagaKeys(w).includes(v);
    case 'format': return editionsOf(w).some(e => norm(e.format).includes(v));
    case 'language': return editionsOf(w).some(e => norm(e.language) === v);
    case 'rating': return num(w.rating) >= num(value);
    case 'favorite': return !!w.favorite;
    case 'wish': return isWish(w);
    default: return false;
  }
}
/* Las colecciones son de ejemplares: así decides qué edición se ve. */
const allCopies = () => DB.all('copy').map(c => ({ c, e: DB.get(c.editionId), w: DB.get(c.workId) })).filter(x => x.e && x.w);
function copyMatches({ c, e, w }, field, value) {
  const v = norm(value);
  if (field === 'tag') return (c.tags || []).some(t => norm(t) === v);
  if (field === 'format') return norm(e.format).includes(v);
  if (field === 'language') return norm(e.language) === v;
  if (field === 'wish') return c.state === 'Lista de deseos';
  if (field === 'own') return c.state === value;
  return matches(w, field, value);
}
/* Colecciones manuales creadas antes (por obra): un ejemplar de cada libro. */
function chosenCopies(col) {
  if (col.copyIds) return col.copyIds;
  return (col.workIds || []).map(id => { const w = DB.get(id); if (!w) return null; const l = ownedCopies(w); return (l.find(c => c.editionId === mainEdition(w)?.id) || l[0])?.id; }).filter(Boolean);
}
function collectionItems(col) {
  if (col.smart) return allCopies().filter(x => copyMatches(x, col.field, col.value));
  const ids = new Set(chosenCopies(col));
  return allCopies().filter(x => ids.has(x.c.id));
}
function editCollection(c) {
  const m = formModal(c ? 'Editar lista' : 'Nueva lista', [
    ['name', 'Nombre', 'text', { required: true, full: true }], ['description', 'Descripción', 'textarea', { rows: 2 }],
    ['color', 'Color', 'color'], ['smart', 'Lista inteligente (se rellena sola)', 'checkbox'],
    ['field', 'Regla: incluir libros por…', 'select', { options: RULES }],
    ['value', 'Valor', 'select', { options: [] }]
  ], c || { color: '#d9c8ee' }, v => { DB.put({ ...c, ...v, type: 'collection', workIds: c?.workIds || [] }); });
  const el = n => m.querySelector(`[name="${n}"]`);
  const show = () => {
    el('field').closest('label').hidden = !el('smart').checked;
    el('value').closest('label').hidden = !el('smart').checked || !ruleValues(el('field').value).length;
  };
  const fill = wanted => {
    const options = ruleValues(el('field').value);
    el('value').innerHTML = options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('') || '<option value=""></option>';
    const found = options.find(([v]) => norm(v) === norm(wanted));
    if (found) el('value').value = found[0];
    show();
  };
  el('field').addEventListener('change', () => fill(''));
  el('smart').addEventListener('change', show);
  fill(c?.value || '');
}
/* Desde la ficha: en qué listas está (las inteligentes se rellenan solas). */
function addToLists(w) {
  const lists = DB.all('collection').filter(c => !c.smart), copies = ownedCopies(w), mine = new Set(copies.map(c => c.id));
  if (!lists.length) { toast('Todavía no tienes listas. Crea la primera y luego añade el libro.'); return editCollection(); }
  const copy = copies.find(c => c.editionId === mainEdition(w)?.id) || copies[0];
  const m = modal('Añadir a una lista', `<div class="taxo">${lists.map(c => `<label class="row listpick"><input type="checkbox" value="${esc(c.id)}"${chosenCopies(c).some(id => mine.has(id)) ? ' checked' : ''}> ${esc(c.name)}</label>`).join('')}</div><div class="actions"><button type="button" class="btn" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button></div>`);
  $('[data-save]', m).onclick = () => {
    for (const box of $$('input', m)) {
      const c = DB.get(box.value), ids = chosenCopies(c), was = ids.some(id => mine.has(id));
      if (box.checked !== was) DB.put({ ...c, copyIds: box.checked ? [...ids, copy.id] : ids.filter(id => !mine.has(id)) });
    }
    m.close(); App.refresh();
  };
}
function pickBooks(col) {
  const items = allCopies().sort((a, b) => a.w.title.localeCompare(b.w.title, 'es')), chosen = new Set(chosenCopies(col));
  const m = modal(`Ejemplares de «${col.name}»`, `<input placeholder="Buscar…" aria-label="Buscar libro"><div id="picks" style="max-height:45vh;overflow:auto;margin:10px 0"></div><p class="tiny muted">Solo aparecen los libros que tienen algún ejemplar registrado.</p><div class="actions"><button class="btn primary" data-save>Guardar</button></div>`);
  const draw = q => $('#picks', m).innerHTML = items.filter(x => norm(titlesOf(x.w) + ' ' + authorFind(x.w)).includes(norm(q))).map(x => `<label class="pickrow"><input type="checkbox" value="${esc(x.c.id)}"${chosen.has(x.c.id) ? ' checked' : ''}>${coverHTML(x.w.title, x.e.cover, '', isAudio(x.e))}<span>${esc(x.w.title)}<small>${esc([editionLabel(x.e), x.c.location].filter(Boolean).join(' · '))}</small></span></label>`).join('') || '<p class="muted">No hay ejemplares.</p>';
  $('input', m).oninput = e => draw(e.target.value);
  $('#picks', m).onchange = e => e.target.checked ? chosen.add(e.target.value) : chosen.delete(e.target.value);
  $('[data-save]', m).onclick = () => { DB.put({ ...col, copyIds: [...chosen] }); m.close(); App.refresh(); };
  draw('');
}
const CHALLENGE_KINDS = [['genres', 'Género'], ['tags', 'Trope'], ['settings', 'Ambientación']];
/* Un reto nuevo a partir de uno pasado, con las fechas puestas al día. */
function repeatGoal(old) {
  const [start, end] = goalRange(old), day = d => new Date(d + 'T12:00');
  const wholeYear = start.slice(5) === '01-01' && end.slice(5) === '12-31', year = today().slice(0, 4);
  let from = year + '-01-01', to = year + '-12-31';
  if (!wholeYear || end.slice(0, 4) >= year) { from = today(); const d = day(from); d.setDate(d.getDate() + Math.round((day(end) - day(start)) / 864e5)); to = today(d); }
  const { name, type_, metric, target, field, value, per, items, bookIds } = old;
  editGoal(null, { name, type_: type_ || 'count', metric: metric || 'books', target, field, value, per, items, bookIds, start: from, end: to });
}
function editGoal(g, base) {
  const from = g || base, type = from?.type_ || 'count', [start, end] = from ? goalRange(from) : [today().slice(0, 4) + '-01-01', today().slice(0, 4) + '-12-31'];
  const chosen = new Set((from?.bookIds || []).filter(id => DB.get(id)));
  const itemsOf = k => (from?.items || []).filter(i => i.kind === k).map(i => i.value).join(', ');
  const fields = [
    ['name', 'Nombre del reto', 'text', { required: true, full: true }],
    ['type_', 'Tipo de reto', 'select', { full: true, options: [['count', 'Cantidad de libros o páginas'], ['books', 'Libros elegidos'], ['tags', 'Géneros, tropes o ambientación']] }],
    ['start', 'Empieza', 'date', { required: true }], ['end', 'Termina', 'date', { required: true }],
    ['metric', 'Contar', 'select', { options: [['books', 'Libros leídos'], ['pages', 'Páginas leídas']] }], ['target', 'Meta', 'number'],
    ['field', 'Solo libros de… (opcional)', 'select', { options: [['', 'Todos'], ['genre', 'Un género'], ['author', 'Un autor/a'], ['saga', 'Una saga'], ['tag', 'Un trope'], ['setting', 'Una ambientación']] }],
    ['value', 'Cuál', 'text', { suggest: [...allOf('work', 'genres'), ...allOf('work', 'tags'), ...allOf('work', 'settings'), ...allOf('work', 'authors'), ...allSagaNames()] }],
    ...CHALLENGE_KINDS.map(([k, t]) => ['g_' + k, k === 'settings' ? 'Ambientaciones' : t + 's', 'picker', { suggest: allOf('work', k) }]),
    ['per', 'Libros por cada casilla', 'number']
  ];
  const values = { metric: 'books', per: 1, ...from, type_: type, start, end, g_genres: itemsOf('genres'), g_tags: itemsOf('tags'), g_settings: itemsOf('settings') };
  const m = formModal(g ? 'Editar reto' : base?.name ? 'Repetir reto' : 'Nuevo reto', fields, values, v => {
    if (!v.start || !v.end || v.end < v.start) { toast('Revisa las fechas de inicio y fin.'); return false; }
    const items = CHALLENGE_KINDS.flatMap(([k]) => list(v['g_' + k]).map(value => ({ kind: k, value })));
    if (v.type_ === 'count' && !num(v.target)) { toast('Indica la meta.'); return false; }
    if (v.type_ === 'books' && !chosen.size) { toast('Elige al menos un libro.'); return false; }
    if (v.type_ === 'tags' && !items.length) { toast('Elige al menos un género, trope o ambientación.'); return false; }
    DB.put({ ...g, type: 'goal', name: v.name, type_: v.type_, start: v.start, end: v.end, metric: v.metric, target: v.target, field: v.type_ === 'count' ? v.field : '', value: v.value, per: Math.max(1, Math.round(num(v.per)) || 1), items, bookIds: [...chosen] });
  });
  const box = document.createElement('div');
  box.innerHTML = '<input type="text" placeholder="Buscar libro…" aria-label="Buscar libro"><div class="small muted picked-n"></div><div class="covergrid"></div>';
  $('.actions', m).before(box);
  const q = $('input', box), grid = $('.covergrid', box);
  const draw = () => {
    const works = DB.all('work').filter(w => norm(titlesOf(w) + ' ' + authorFind(w) + ' ' + sagaText(w)).includes(norm(q.value))).sort((a, b) => chosen.has(b.id) - chosen.has(a.id) || a.title.localeCompare(b.title, 'es'));
    grid.innerHTML = works.map(w => `<label class="coverpick" title="${esc(w.title)}"><input type="checkbox" value="${esc(w.id)}" aria-label="${esc(w.title)}"${chosen.has(w.id) ? ' checked' : ''}>${workCover(w)}<small>${esc(w.title)}</small></label>`).join('');
    $('.picked-n', box).textContent = `${chosen.size} elegidos`;
  };
  q.addEventListener('input', draw);
  q.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
  grid.addEventListener('change', e => { e.target.checked ? chosen.add(e.target.value) : chosen.delete(e.target.value); $('.picked-n', box).textContent = `${chosen.size} elegidos`; });
  draw();
  const el = n => m.querySelector(`[name="${n}"]`), wrap = n => el(n).closest('label, .field');
  const toggle = () => {
    const t = el('type_').value;
    ['metric', 'target', 'field', 'value'].forEach(n => wrap(n).hidden = t !== 'count');
    ['g_genres', 'g_tags', 'g_settings', 'per'].forEach(n => wrap(n).hidden = t !== 'tags');
    box.hidden = t !== 'books';
  };
  el('type_').addEventListener('change', toggle); toggle();
}

/* Qué géneros cuentan en «Géneros más leídos»; los libros no cambian. */
function pickGenres() {
  const off = new Set(hiddenGenres()), all = uniq(allOf('work', 'genres')).sort((a, b) => a.localeCompare(b, 'es'));
  const m = modal('Géneros que cuentan', `<p class="small muted">Desmarca los que no quieras ver en la gráfica. Tus libros no cambian.</p><div class="chips genrepick">${all.map(g => `<button type="button" class="chip${off.has(g) ? '' : ' on'}" data-genre="${esc(g)}" aria-pressed="${!off.has(g)}">${esc(g)}</button>`).join('') || '<span class="muted small">Todavía no hay géneros.</span>'}</div><div class="actions"><button type="button" class="btn" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button></div>`);
  m.addEventListener('click', e => {
    const chip = e.target.closest('[data-genre]');
    if (chip) { const on = chip.classList.toggle('on'); chip.setAttribute('aria-pressed', on); on ? off.delete(chip.dataset.genre) : off.add(chip.dataset.genre); }
    if (e.target.closest('[data-save]')) { DB.put({ ...DB.get('pref-genrehide'), id: 'pref-genrehide', type: 'pref', hidden: [...off] }); m.close(); App.refresh(); }
  });
}

/* ---------- renombrar, unir y borrar géneros, tropes y autores ---------- */
const TAXO = { genres: ['Géneros', 'genre'], tags: ['Tropes', 'tag'], settings: ['Ambientación', 'setting'], authors: ['Autores', 'author'] };
const EDTAXO = { publisher: ['Editoriales'], language: ['Idiomas'] };
const taxoValues = key => uniq(allOf(EDTAXO[key] ? 'edition' : 'work', key)).sort((a, b) => a.localeCompare(b, 'es'));
function manageList(key) {
  const [title] = TAXO[key] || EDTAXO[key];
  const m = modal(title, '<input type="text" class="filter" placeholder="Buscar…" aria-label="Buscar"><div class="taxo"></div>');
  const draw = () => {
    const q = norm($('.filter', m).value), works = DB.all(EDTAXO[key] ? 'edition' : 'work');
    $('.taxo', m).innerHTML = taxoValues(key).filter(v => norm(v).includes(q)).map(v => `<div class="between"><span>${esc(v)} <small class="muted">· ${EDTAXO[key] ? uniq(works.filter(e => e[key] === v).map(e => e.workId)).length : works.filter(w => (w[key] || []).includes(v)).length}</small></span><span class="row" style="flex-wrap:nowrap">${key === 'authors' || EDTAXO[key] ? '' : `<button type="button" class="btn small" data-addto="${esc(v)}" aria-label="Añadir ${esc(v)} a más libros" title="Añadir a más libros">＋</button>`}<button type="button" class="btn small" data-ren="${esc(v)}" aria-label="Cambiar ${esc(v)}">${ICONS['✎'][0]}</button>${key === 'authors' || EDTAXO[key] ? '' : `<button type="button" class="btn small" data-mv="${esc(v)}" aria-label="Mover ${esc(v)} a otra categoría" title="Mover a otra categoría">⇄</button>`}<button type="button" class="btn small danger" data-rm="${esc(v)}" aria-label="Borrar ${esc(v)}">${ICONS['🗑'][0]}</button></span></div>`).join('') || '<p class="muted small">No hay nada que mostrar.</p>';
  };
  $('.filter', m).oninput = draw;
  m.addEventListener('click', e => {
    const ren = e.target.closest('[data-ren]'), rm = e.target.closest('[data-rm]');
    if (ren) {
      const old = ren.dataset.ren;
      formModal(`Cambiar «${old}»`, [['to', 'Cambiar por (elige uno para unirlos, o escribe el nombre correcto)', 'picker', { single: true, suggest: taxoValues(key).filter(v => v !== old) }]], {}, v => {
        if (!v.to) { toast('Elige o escribe el nuevo nombre.'); return false; }
        replaceValue(key, old, v.to); toast('Cambiado en todos los libros'); draw(); App.refresh();
      });
    }
    const add = e.target.closest('[data-addto]');
    if (add) addToBooks(key, add.dataset.addto, draw);
    const mv = e.target.closest('[data-mv]');
    if (mv) {
      const v = mv.dataset.mv;
      formModal(`Mover «${v}»`, [['to', 'Pasarlo a', 'select', { full: true, options: Object.entries(TAXO).filter(([k]) => k !== key && k !== 'authors').map(([k, [t]]) => [k, t]) }]], {}, x => {
        moveValue(key, x.to, v); toast(`Movido a ${TAXO[x.to][0]}`); draw();
      });
    }
    if (rm) { const value = rm.dataset.rm; ask(`¿Quitar «${value}» de todos los libros?\n\nLos libros no se borran.`, { yes: 'Quitar', danger: true, icon: '🗑' }).then(ok => { if (ok) { replaceValue(key, value, ''); draw(); App.refresh(); } }); }
  });
  draw();
}
function addToBooks(key, value, done) {
  const one = key === 'settings', chosen = new Set();
  const works = DB.all('work').filter(w => !(w[key] || []).some(x => norm(x) === norm(value))).sort((a, b) => a.title.localeCompare(b.title, 'es'));
  const m = modal(`Añadir «${value}»`, `<p class="small muted">Marca los libros a los que quieras ponérselo.${one ? ' Los que ya tienen otra ambientación la cambiarán por esta.' : ''}</p><input placeholder="Buscar título, autor o saga…" aria-label="Buscar libro"><div class="covergrid"></div><div class="actions"><button type="button" class="btn primary" data-save disabled>Añadir</button></div>`);
  const grid = $('.covergrid', m), save = $('[data-save]', m);
  const draw = q => grid.innerHTML = works.filter(w => norm([titlesOf(w), authorFind(w), sagaText(w)].join(' ')).includes(norm(q))).map(w => `<label class="coverpick" title="${esc(w.title)}"><input type="checkbox" value="${esc(w.id)}" aria-label="${esc(w.title)}"${chosen.has(w.id) ? ' checked' : ''}>${workCover(w)}<small>${esc(w.title)}</small>${one && w.settings?.length ? `<small class="has">Tiene: ${esc(w.settings.join(', '))}</small>` : ''}</label>`).join('') || '<p class="muted">No hay libros que mostrar.</p>';
  $('input', m).oninput = e => draw(e.target.value);
  grid.onchange = e => {
    e.target.checked ? chosen.add(e.target.value) : chosen.delete(e.target.value);
    save.disabled = !chosen.size; save.textContent = chosen.size ? `Añadir a ${chosen.size} ${chosen.size === 1 ? 'libro' : 'libros'}` : 'Añadir';
  };
  save.onclick = async () => {
    const picked = [...chosen].map(id => DB.get(id));
    const replaced = one ? picked.filter(w => w.settings?.length).length : 0;
    if (replaced && !await ask(`${replaced} ${replaced === 1 ? 'libro ya tiene otra ambientación' : 'libros ya tienen otra ambientación'}.\n\n¿La cambio por «${value}»?`, { title: 'Ambientación', yes: 'Cambiarla' })) return;
    picked.forEach(w => DB.put({ ...w, [key]: one ? [value] : [...(w[key] || []), value] }));
    m.close(); toast(`Añadido a ${picked.length} ${picked.length === 1 ? 'libro' : 'libros'}`); done(); App.refresh();
  };
  draw('');
}
function moveValue(from, to, value) {
  renameChallengeItem(from, value, to, value);
  for (const w of DB.all('work')) {
    if (!(w[from] || []).includes(value)) continue;
    const dest = w[to] || [];
    DB.put({ ...w, [from]: w[from].filter(v => v !== value), [to]: dest.some(x => norm(x) === norm(value)) ? dest : [...dest, value] });
  }
  for (const type of ['collection', 'goal']) for (const c of DB.all(type)) {
    if (c.field === TAXO[from][1] && !(type === 'collection' && from === 'tags') && norm(c.value) === norm(value)) DB.put({ ...c, field: type === 'collection' && to === 'tags' ? c.field : TAXO[to][1] });
  }
}
function renameChallengeItem(key, old, to, next) {
  for (const g of DB.all('goal')) {
    if (!(g.items || []).some(i => i.kind === key && norm(i.value) === norm(old))) continue;
    DB.put({ ...g, items: g.items.map(i => i.kind === key && norm(i.value) === norm(old) ? { kind: to, value: next } : i) });
  }
}
function replaceValue(key, old, next) {
  if (EDTAXO[key]) {
    for (const e of DB.all('edition')) if (e[key] === old) DB.put({ ...e, [key]: next });
    if (key === 'publisher' && next) for (const c of DB.all('copy')) if (c.collabFrom === old) DB.put({ ...c, collabFrom: next });
    if (next) for (const c of DB.all('collection')) if (c.field === key && norm(c.value) === norm(old)) DB.put({ ...c, value: next });
    return;
  }
  for (const w of DB.all('work')) {
    if ((w[key] || []).includes(old)) DB.put({ ...w, [key]: uniq(w[key].map(v => v === old ? next : v)) });
  }
  if (key === 'authors') renameAuthor(old, next);
  if (!next) return;
  renameChallengeItem(key, old, key, next);
  // Colecciones y objetivos que usaban el nombre antiguo.
  for (const type of ['collection', 'goal']) for (const c of DB.all(type)) {
    if (c.field === TAXO[key][1] && !(type === 'collection' && key === 'tags') && norm(c.value) === norm(old)) DB.put({ ...c, value: next });
  }
}

/* ---------- pseudónimos ---------- */
const authorRecord = name => DB.all('author').find(a => norm(a.name) === norm(name));
/* Género y nacionalidad: opcionales y una vez por persona (valen para todos sus nombres). */
const GENDERS = ['Mujer', 'Hombre', 'No binario', 'Dúo o varios'];
const NATIONS = 'Alemana,Argentina,Australiana,Austriaca,Belga,Bielorrusa,Boliviana,Brasileña,Británica,Búlgara,Canadiense,Checa,Chilena,China,Colombiana,Coreana,Costarricense,Croata,Cubana,Danesa,Dominicana,Ecuatoriana,Egipcia,Escocesa,Eslovaca,Eslovena,Española,Estadounidense,Estonia,Filipina,Finlandesa,Francesa,Galesa,Georgiana,Griega,Guatemalteca,Hondureña,Húngara,India,Indonesia,Inglesa,Iraní,Irlandesa,Islandesa,Israelí,Italiana,Jamaicana,Japonesa,Keniana,Libanesa,Lituana,Malasia,Marroquí,Mexicana,Neerlandesa,Neozelandesa,Nicaragüense,Nigeriana,Noruega,Pakistaní,Palestina,Panameña,Paraguaya,Peruana,Polaca,Portuguesa,Puertorriqueña,Rumana,Rusa,Salvadoreña,Serbia,Singapurense,Siria,Sudafricana,Sueca,Suiza,Tailandesa,Taiwanesa,Turca,Ucraniana,Uruguaya,Venezolana,Vietnamita'.split(',');
const nationList = () => uniq([...NATIONS, ...DB.all('author').flatMap(a => a.nations || [])]).sort((a, b) => a.localeCompare(b, 'es'));
function saveAuthorInfo(name, gender, nations) {
  const a = authorRecord(name), known = nationList();
  nations = uniq(nations.map(n => known.find(k => norm(k) === norm(n)) || n[0].toUpperCase() + n.slice(1)));
  if ((a?.gender || '') === gender && (a?.nations || []).join() === nations.join()) return;
  DB.put({ ...a, type: 'author', name: a?.name || name, gender, nations });
}
function editAuthorInfo(name) {
  const a = authorRecord(name) || {};
  formModal(name, [['gender', 'Género (opcional)', 'select', { full: true, options: [['', 'Sin indicar'], ...GENDERS] }], ['nations', 'Nacionalidad (opcional; puedes poner más de una)', 'picker', { suggest: nationList() }]],
    { gender: a.gender || '', nations: (a.nations || []).join(', ') }, v => { saveAuthorInfo(name, v.gender, list(v.nations)); toast('Guardado'); });
}
/* Varios autores seguidos: cada fila se guarda sola. */
function fillAuthors(only) {
  const people = authorList().filter(a => (!only || only.includes(a.name)) && (!a.info.gender || !a.info.nations?.length)).sort((a, b) => b.read - a.read || a.name.localeCompare(b.name, 'es'));
  if (!people.length) return toast('Ya están todos completos.');
  const save = row => saveAuthorInfo(row.dataset.name, $('select', row).value, list($('input', row).value));
  const m = modal('Completar datos', `<p class="small muted">Rellena solo lo que quieras. Se guarda solo; lo que dejes vacío no sale en ningún sitio.</p><datalist id="dl-nations">${nationList().map(n => `<option value="${esc(n)}">`).join('')}</datalist><div class="afill">${people.map(a => `<div data-name="${esc(a.name)}">${avatar(a.name)}<b>${esc(a.name)}</b><select aria-label="Género de ${esc(a.name)}">${[['', 'Género'], ...GENDERS.map(g => [g, g])].map(([k, t]) => `<option value="${esc(k)}"${(a.info.gender || '') === k ? ' selected' : ''}>${t}</option>`).join('')}</select><input type="text" list="dl-nations" value="${esc((a.info.nations || []).join(', '))}" placeholder="Nacionalidad" aria-label="Nacionalidad de ${esc(a.name)}" autocomplete="off"></div>`).join('')}</div><div class="actions"><button type="button" class="btn primary" data-close>Listo</button></div>`,
    { onClose: () => { $$('.afill > div', m).forEach(save); App.refresh(); } });
  m.addEventListener('change', e => { const row = e.target.closest('.afill > div'); if (row) save(row); });
}
/* Deja en un solo registro los nombres de una persona y sus notas. Con un solo nombre, los separa. */
function savePens(before, names) {
  const keep = authorRecord(names[0]), group = new Set(names.map(norm)), joined = n => splitNames(n).length > 0 && splitNames(n).every(p => group.has(norm(p)));
  const old = uniq([...[...before, ...names].map(authorRecord), ...DB.all('author').filter(a => joined(a.name))]);
  // Un nombre está en un solo grupo.
  for (const a of DB.all('author')) if (a.alias?.length && !group.has(norm(a.name))) { const alias = a.alias.filter(n => !group.has(norm(n))); if (alias.length !== a.alias.length) DB.put({ ...a, alias }); }
  const bio = uniq(old.filter(a => group.has(norm(a.name)) || joined(a.name) || a.alias?.some(n => group.has(norm(n)))).map(a => (a.bio || '').trim())).join('\n');
  const from = [keep, ...old].filter(Boolean), gender = from.find(a => a.gender)?.gender || '', nations = from.find(a => a.nations?.length)?.nations || [];
  DB.put({ ...keep, type: 'author', name: names[0], bio, gender, nations, alias: names.slice(1) });
  for (const a of old) if (a.id !== keep?.id && (group.has(norm(a.name)) || joined(a.name))) DB.remove(a.id);
  // Al separar, los que salen del grupo dejan de estar unidos a él.
  for (const n of before) if (!group.has(norm(n))) { const a = authorRecord(n); if (a?.alias?.length) DB.put({ ...a, alias: [] }); }
}
function renameAuthor(old, next) {
  const from = authorRecord(old), names = namesOf(old);
  for (const a of DB.all('author')) if (a.alias?.some(n => norm(n) === norm(old))) DB.put({ ...a, alias: uniq(a.alias.map(n => norm(n) === norm(old) ? next : n)).filter(n => norm(n) !== norm(a.name)) });
  if (!from) return;
  const rest = (from.alias || []).filter(n => norm(n) !== norm(next));
  if (!next) { if (rest.length) DB.put({ ...from, name: rest[0], alias: rest.slice(1) }); return; }
  const to = authorRecord(next);
  if (!to || to.id === from.id) return void DB.put({ ...from, name: next, alias: rest });
  DB.put({ ...to, gender: to.gender || from.gender || '', nations: to.nations?.length ? to.nations : from.nations || [], bio: uniq([to.bio, from.bio]).join('\n'), alias: uniq([...(to.alias || []), ...rest]).filter(n => norm(n) !== norm(next)) }); DB.remove(from.id);
}
/* Unir los nombres con los que firma una misma persona. */
function editPens(name) {
  const known = namesOf(name), before = known.length > 1 ? known : splitNames(name).length ? splitNames(name) : [name], linked = known.length > 1;
  const m = modal('También escribe como…', `<p class="small muted">Añade todos los nombres con los que firma. En cada libro seguirá saliendo solo el suyo.</p><form><div class="form">${fieldHTML(['names', 'Sus nombres', 'picker', { full: true }], before.join(', '))}<label class="full">Nombre principal<select name="main"></select></label></div><p class="tiny muted">El principal es el que sale en las estadísticas y en «Mi autora del año».</p><div class="actions">${linked ? '<button type="button" class="btn" data-split style="margin-right:auto">Separar</button>' : ''}<button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
  const box = $('[data-picker=names]', m), main = $('[name=main]', m);
  initPicker(box, uniq(DB.all('work').flatMap(w => w.authors || [])).filter(n => !splitNames(n).length));
  const fill = () => { const now = main.value || before[0], names = box.values(); main.innerHTML = names.map(n => `<option${n === now ? ' selected' : ''}>${esc(n)}</option>`).join(''); };
  $('input[type=hidden]', box).addEventListener('change', fill); fill();
  const done = (names, text) => { savePens(before, names); m.close(); location.hash = '#/autores/' + encodeURIComponent(names[0]); App.refresh(); toast(text); };
  if (linked) $('[data-split]', m).onclick = () => done([before[0]], 'Nombres separados. Tus libros no han cambiado.');
  $('form', m).onsubmit = e => {
    e.preventDefault(); box.commit(); fill();
    // Si uno de los nombres ya estaba unido a otros, vienen todos.
    const picked = box.values(), names = uniq([main.value, ...picked, ...picked.filter(n => !before.some(b => norm(b) === norm(n))).flatMap(namesOf)]);
    if (!names.length) return toast('Escribe al menos un nombre.');
    if (names.length < 2 && !linked) return toast('Añade otro nombre para unirlos.');
    done(names, names.length > 1 ? 'Nombres unidos' : 'Nombres separados. Tus libros no han cambiado.'); // Al cambiar de pantalla se cierran las ventanas: esta se abre después.
    if (names.length > 1) setTimeout(() => signBooks(names), 150);
  };
}
/* Libros que llevan puestos varios nombres de la misma persona: con cuál está firmado cada uno. */
const doubleSigned = names => DB.all('work').filter(w => {
  const mine = (w.authors || []).filter(a => norm(mainName(a)) === norm(names[0]));
  return mine.length > 1 || mine.some(a => !names.some(n => norm(n) === norm(a)));
}).sort((a, b) => a.title.localeCompare(b.title, 'es'));
function signBooks(names) {
  const works = doubleSigned(names); if (!works.length) return;
  const opts = names.map(n => `<option>${esc(n)}</option>`).join('');
  const m = modal('¿Con qué nombre está firmado?', `<p class="small muted">${works.length === 1 ? 'Este libro lleva' : 'Estos libros llevan'} puestos varios nombres. Elige el de la portada; los que dejes sin elegir se quedan como están.</p>${works.length > 1 ? `<label class="signall">Poner en todos<select data-every><option value="">Elige…</option>${opts}</select></label>` : ''}<div class="signlist">${works.map(w => `<label class="signrow">${workCover(w)}<span><b>${esc(w.title)}</b><select data-sign="${esc(w.id)}" aria-label="Firma de ${esc(w.title)}"><option value="">Dejar como está</option>${opts}</select></span></label>`).join('')}</div><div class="actions"><button type="button" class="btn" data-close>Ahora no</button><button type="button" class="btn primary" data-save>Guardar</button></div>`);
  const every = $('[data-every]', m); if (every) every.onchange = () => { if (every.value) $$('[data-sign]', m).forEach(s => s.value = every.value); };
  $('[data-save]', m).onclick = () => {
    let n = 0;
    for (const s of $$('[data-sign]', m)) {
      if (!s.value) continue;
      const w = DB.get(s.dataset.sign); if (!w) continue;
      DB.put({ ...w, authors: uniq(w.authors.map(a => norm(mainName(a)) === norm(names[0]) ? s.value : a)) }); n++;
    }
    m.close(); App.refresh(); if (n) toast(n === 1 ? '1 libro cambiado' : n + ' libros cambiados');
  };
}

/* ---------- deseos y compra desde la ficha ---------- */
function addWish(w) {
  const e = mainEdition(w) || DB.put({ type: 'edition', workId: w.id, format: FORMATS[0] });
  DB.put({ type: 'copy', editionId: e.id, workId: w.id, state: 'Lista de deseos', photos: [], tags: [] });
  App.refresh(); toast('Añadido a tu lista de deseos');
}
function gotIt(w) {
  const wish = DB.where('copy', 'workId', w.id).find(c => c.state === 'Lista de deseos');
  formModal('Ya lo tengo', buyFields, { bought: today() }, v => {
    const e = wish ? DB.get(wish.editionId) : mainEdition(w) || DB.put({ type: 'edition', workId: w.id, format: FORMATS[0] });
    DB.put({ photos: [], tags: [], ...wish, ...v, type: 'copy', editionId: e.id, workId: w.id, state: 'En propiedad' });
    toast('Añadido a tus libros');
  });
}

/* ---------- preventas ---------- */
/* Cuándo sale la edición comprada: con día, solo con año o sin fecha. */
function releaseOf(c) {
  const e = DB.get(c.editionId), w = DB.get(c.workId), main = w && mainEdition(w);
  const date = e?.published || main?.published, year = String(e?.year || main?.year || ''), now = today();
  if (date) return date <= now ? { out: true, sort: '0' + date, label: 'Salió el ' + fdate(date) } : { sort: '1' + date, label: 'Sale el ' + fdate(date) };
  if (num(year)) return num(year) < num(now.slice(0, 4)) ? { out: true, sort: '0' + year, label: 'Salió en ' + year } : { sort: '1' + year + '-99', label: 'Sale en ' + year };
  return { none: true, sort: '2', label: 'Sin fecha' };
}
const releaseTone = x => x.out ? 'out' : x.none ? 'none' : 'soon';
const preorders = () => DB.all('copy').filter(c => c.state === 'En preventa' && DB.get(c.workId)).map(c => ({ c, w: DB.get(c.workId), ...releaseOf(c) })).sort((a, b) => a.sort.localeCompare(b.sort) || a.w.title.localeCompare(b.w.title, 'es'));
/* Apuntar una preventa desde la ficha o desde la lista de deseos. */
function addPreorder(w) {
  const wish = DB.where('copy', 'workId', w.id).find(c => c.state === 'Lista de deseos');
  const e0 = (wish && DB.get(wish.editionId)) || mainEdition(w);
  formModal('Comprado en preventa', [preorderField, ['published', 'Fecha de salida (si la sabes)', 'date'], ...buyFields.slice(1)], { preordered: today(), published: e0?.published || '' }, ({ published, ...v }) => {
    const e = e0 || DB.put({ type: 'edition', workId: w.id, format: FORMATS[0] });
    if (published !== (e.published || '')) DB.put({ ...e, published, ...(published ? { year: published.slice(0, 4) } : {}) });
    DB.put({ photos: [], tags: [], ...wish, ...v, type: 'copy', editionId: e.id, workId: w.id, state: 'En preventa' });
    toast('Preventa apuntada');
  });
}
/* Ha llegado: pasa a «En propiedad» con la fecha de hoy, que se puede cambiar. */
function preorderArrived(c) {
  const w = DB.get(c.workId), e = DB.get(c.editionId);
  const m = modal('¡Ya ha llegado!', `<p class="done-sub">${esc(w.title)} · ${esc(authorsText(w))}</p><div class="done-cover">${editionCover(w, e)}</div><form><label>Fecha de adquisición<input type="date" name="bought" value="${today()}"></label><div class="done-btns"><button class="btn primary">Guardar en mi biblioteca</button><button type="button" class="linkbtn" data-close>Todavía no</button></div></form>`);
  $('.modal', m).classList.add('arrivemodal');
  $('form', m).addEventListener('submit', ev => {
    ev.preventDefault();
    const bought = $('[name=bought]', m).value || today();
    DB.put({ ...DB.get(c.id), state: 'En propiedad', bought });
    m.close(); App.refresh(); toast('En propiedad desde el ' + fdate(bought));
  });
}
