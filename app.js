/* Navegación y acciones. */
'use strict';
/* Camino recorrido: el enlace «←» vuelve a la pantalla de la que vienes. */
const Trail = {
  stack: [],
  names: { inicio: 'Inicio', biblioteca: 'Biblioteca', diario: 'Diario', estadisticas: 'Estadísticas', perfil: 'Perfil', deseos: 'Deseos', citas: 'Mis citas', vida: 'Vida lectora', retos: 'Retos', autores: 'Autores', sagas: 'Sagas', universos: 'Universos', colecciones: 'Listas', colaboraciones: 'Colabs', novedades: 'Novedades' },
  label(hash) {
    const [page, a] = hash.replace(/^#\/?/, '').split('/').map(p => { try { return decodeURIComponent(p); } catch { return p; } });
    if (page === 'libro') return DB.get(a)?.title;
    if (page === 'autores' && a) return a;
    if (page === 'universos' && a) return DB.get(a)?.name || 'Universos';
    if (page === 'colecciones' && a) return DB.get(a)?.name || 'Listas';
    return this.names[page || 'inicio'];
  },
  visit(hash) {
    // Las pestañas de una misma ficha cuentan como una sola pantalla.
    const key = h => h.startsWith('#/libro/') ? h.split('/').slice(0, 3).join('/') : h;
    hash = hash || '#/inicio';
    const s = this.stack, last = s[s.length - 1], before = s[s.length - 2];
    if (last && key(last) === key(hash)) s[s.length - 1] = hash;
    else if (before && key(before) === key(hash)) s.splice(-1, 1);
    else s.push(hash);
    if (s.length > 30) s.shift();
  },
  apply() {
    this.visit(location.hash);
    const link = [...document.querySelectorAll('#view a.small')].find(a => a.textContent.startsWith('← '));
    if (!link) return;
    for (let i = this.stack.length - 2; i >= 0; i--) {
      const name = this.label(this.stack[i]);
      if (name) { link.setAttribute('href', this.stack[i]); link.textContent = '← ' + name; return; }
    }
  }
};

const App = {
  route() { return location.hash.replace(/^#\/?/, '').split('/').map(p => { try { return decodeURIComponent(p); } catch { return p; } }); },
  refresh() {
    applyLayout(); fixAudio();
    let [page, a, b] = this.route(); if (!V[page]) page = 'inicio';
    const y = scrollY;
    $('#view').innerHTML = V[page](a, b);
    const section = { deseos: 'perfil', citas: 'perfil', vida: 'perfil', libro: 'biblioteca', colecciones: 'biblioteca', autores: 'biblioteca', sagas: 'biblioteca', universos: 'biblioteca', novedades: 'inicio', colaboraciones: 'biblioteca' }[page] || page;
    $$('.nav a').forEach(n => n.classList.toggle('on', n.hash === '#/' + section));
    $('#rateBtn').hidden = $('#fillBtn').hidden = section !== 'biblioteca' || page === 'libro';
    if (!$('#fillBtn').hidden) $('#fillBtn').classList.toggle('dot', anyMissing());
    // «Organizar», en la cabecera: solo donde hay secciones que mover.
    const screen = organizing ? '' : page === 'inicio' && DB.all('work').length ? 'home' : page === 'perfil' && !a ? 'profile' : '';
    $('#orgBtn').hidden = !screen; $('#orgBtn').dataset.id = screen;
    // En el mapa de un universo, los botones flotantes estorbarían.
    $('#fabs').hidden = page === 'universos' && !!a;
    Trail.apply(); fitRecent(); fitQuote(); mountUniverse(); scrollTo(0, y); Timer.draw(); bindHidePanel(); showToday();
  }
};

/* La tira de la racha se coloca para que se vea hoy. */
function showToday() {
  const strip = document.querySelector('.sdays'), now = strip?.querySelector('.now');
  if (now) strip.scrollLeft = now.offsetLeft - strip.offsetLeft - strip.clientWidth + now.offsetWidth * 2.4;
}

/* «Añadidos recientemente»: una sola fila con los libros que quepan. */
function fitRecent() {
  document.querySelectorAll('.recent:not(.full) .grid').forEach(g => {
    const columns = getComputedStyle(g).gridTemplateColumns.split(' ').length;
    [...g.children].forEach((c, i) => c.hidden = i >= columns);
  });
}
addEventListener('resize', fitRecent);
/* El «Ver más» de la cita del día, solo si no cabe entera. */
function fitQuote() {
  const box = document.querySelector('.quoteday'), more = box?.querySelector('.qmore'); if (!more) return;
  const p = box.querySelector('p'), open = box.classList.contains('open');
  box.classList.remove('open'); more.hidden = p.scrollHeight <= p.clientHeight + 2; box.classList.toggle('open', open);
}
addEventListener('resize', fitQuote);
document.fonts?.addEventListener('loadingdone', fitQuote);
/* «¿Qué leo ahora?» enseña más o menos propuestas según el ancho de la ventana. */
addEventListener('resize', () => { const shown = document.querySelector('.pickcard[data-n]'); if (shown && +shown.dataset.n !== pickCount() && !document.querySelector('.back')) App.refresh(); });

const ACTIONS = {
  ...UNI_ACTIONS,
  add: () => addBook(),
  share: (id, el) => { const [kind, ...rest] = id.split('|'); if (kind === 'saga') el.closest('.back')?.close(); shareImage(kind, rest.join('|')); },
  'home-goal': id => { const open = store.get('homeGoals', []); store.set('homeGoals', open.includes(id) ? open.filter(x => x !== id) : [...open, id]); App.refresh(); },
  'pick-short': () => { pick.short = !pick.short; App.refresh(); },
  'pick-other': () => { otherPicks(); App.refresh(); },
  organize: screen => { organizing = screen; if (location.hash === SCREENS[screen].hash) { App.refresh(); scrollTo(0, 0); } else location.hash = SCREENS[screen].hash; },
  'org-done': () => { organizing = ''; App.refresh(); scrollTo(0, 0); },
  'org-move': id => {
    const [screen, k, step] = id.split('|'), order = ordered(screen), i = order.indexOf(k), j = i + +step;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]]; store.set(SCREENS[screen].key, order); App.refresh();
  },
  'org-show': id => {
    const [screen, k] = id.split('|'), key = screen === 'home' ? 'home2' : 'profHidden';
    const now = screen === 'home' ? homeShown() : store.get('profHidden', []);
    store.set(key, now.includes(k) ? now.filter(x => x !== k) : [...now, k]); App.refresh();
  },
  'org-send': () => sendLayout(),
  'collab-cancel': id => {
    const c = DB.get(id), off = !!c.collabCancel;
    const set = () => { DB.put({ ...DB.get(id), collabCancel: !off }); App.refresh(); toast(off ? 'Colaboración recuperada.' : 'Colaboración cancelada.'); };
    if (off) return set();
    ask('¿Cancelar esta colaboración?\n\nEl libro se queda como está y podrás recuperarla.', { title: 'Colaboración', yes: 'Cancelar colaboración', no: 'Volver', icon: '🤝' }).then(ok => { if (ok) set(); });
  },
  'collab-tab': id => { Object.assign(collabUI, { tab: id, late: false }); App.refresh(); },
  'collab-late': () => { collabUI.late = !collabUI.late; App.refresh(); },
  'collab-more': (id, el) => { if (el.getAttribute('aria-expanded') === 'true') closePop(); else collabMenu(id, el); },
  'book-more': (id, el) => { if (el.getAttribute('aria-expanded') === 'true') return closePop(); const r = el.getBoundingClientRect(); bookMenu(id, r.left, r.bottom + 6, el); },
  'complete-data': () => completeData(),
  'collab-site': (id, el) => {
    const c = DB.get(id), k = el.dataset.v, before = collabState(c);
    const next = DB.put({ ...c, [k]: !c[k] }); App.refresh();
    if (before !== 'Completada' && collabState(next) === 'Completada') toast('Colaboración completada.');
    else if (before === 'Completada' && collabState(next) !== 'Completada') toast('Vuelve a estar pendiente.');
  },
  'collab-undo': id => { DB.put({ ...DB.get(id), collabIg: false, collabBlog: false, collabDone: false, collabWhere: '' }); App.refresh(); toast('Vuelve a estar pendiente.'); },
  'collab-read': id => {
    const c = DB.get(id); editReading(DB.get(c.workId));
    const sel = document.querySelector('.back [name=editionId]');
    if (sel && DB.get(c.editionId)) { sel.value = c.editionId; sel.dispatchEvent(new Event('change', { bubbles: true })); }
  },
  'collab-done': id => {
    const c = DB.get(id);
    if (c.collabDone) { DB.put({ ...c, collabDone: false, collabWhere: '' }); App.refresh(); return toast('Vuelve a estar pendiente.'); }
    formModal('Colaboración completada', [['where', '¿Dónde la has publicado? (opcional)', 'text', { full: true, suggest: ['TikTok', 'Goodreads', 'Amazon', 'NetGalley', 'YouTube', ...allOf('copy', 'collabWhere')] }]], {}, v => {
      DB.put({ ...DB.get(id), collabDone: true, collabCancel: false, collabWhere: v.where }); toast('Colaboración completada.');
    }, { save: 'Marcar completada' });
  },
  'club-new': () => newClub(),
  'club-year': step => { clubYear = String(+(clubYear || today().slice(0, 4)) + +step); App.refresh(); },
  'pick-queue': id => pickToNext(id),
  'club-month': step => { const [y, m] = (clubMonth || today().slice(0, 7)).split('-').map(Number); clubMonth = today(new Date(y, m - 1 + +step, 1, 12)).slice(0, 7); App.refresh(); },
  'club-add': id => addClubBook(id),
  'club-entry': id => editClubBook(id),
  'club-rename': id => renameClub(id),
  'club-del': id => deleteClub(id),
  'drive-save': () => saveToDrive(),
  'drive-later': () => { store.set('driveLater', today(new Date(Date.now() + 3 * 864e5))); App.refresh(); },
  'card-year': step => { cardYear = String(+(cardYear || today().slice(0, 4)) + +step); App.refresh(); },
  'vida-year': step => { location.hash = '#/vida/' + (+vidaYear + +step); },
  spent: () => { spentShown = !spentShown; App.refresh(); },
  'fav-slot': i => pickFavorite(+i),
  'vida-month': i => pickVidaMonth(+i),
  'vida-duel': key => playDuel(key),
  'see-goal': id => { const open = store.get('openGoals', []); if (!open.includes(id)) store.set('openGoals', [...open, id]); location.hash = '#/retos'; },
  'quote-more': id => { quoteOpen = quoteOpen === id ? '' : id; App.refresh(); },
  'streak-toggle': () => { store.set('streakOpen', !store.get('streakOpen', true)); App.refresh(); },
  'saga-review': () => {
    for (const box of $$('[data-closed]')) if (box.checked) { const x = sagaInfo(box.dataset.closed); DB.put({ ...sagaRecord(x.name), closed: x.total, dropped: false }); }
    DB.put({ id: 'pref-sagareview', type: 'pref' }); App.refresh();
  },
  heat: id => { Object.assign(diary, { month: id.slice(0, 7), day: id }); location.hash = '#/diario'; },
  'pick-next': () => pickNext(),
  'go-lib': status => { Object.assign(lib, { q: '', status, format: '', language: '', genre: '', location: '' }); location.hash = '#/biblioteca'; },
  'months-toggle': () => { store.set('monthsOpen', !store.get('monthsOpen', true)); App.refresh(); },
  'home-year': step => { home.year = String(+home.year + +step); App.refresh(); },
  'reading-session': id => { const r = DB.get(id); addSession(DB.get(r.workId), { readingId: id }); },
  'lib-status': id => { lib.status = id; App.refresh(); },
  view: id => { store.set('view', id); App.refresh(); },
  'edit-work': id => editWork(DB.get(id)),
  'del-work': id => deleteWork(DB.get(id)),
  'find-editions': id => findEditions(DB.get(id)),
  'add-edition': id => editEdition(DB.get(id)),
  'edit-edition': id => { const e = DB.get(id); editEdition(DB.get(e.workId), e); },
  'del-edition': id => deleteEdition(DB.get(id)),
  'main-edition': id => { const e = DB.get(id); DB.put({ ...DB.get(e.workId), coverEditionId: id }); App.refresh(); },
  'main-title': id => {
    const e = DB.get(id), w = DB.get(e.workId), base = w.baseTitle || w.title;
    DB.put({ ...w, baseTitle: base, title: e.title || base }); App.refresh();
  },
  'add-copy': id => editCopy(DB.get(id)),
  'edit-copy': id => { const c = DB.get(id); editCopy(DB.get(c.editionId), c); },
  'del-copy': id => confirmDo('¿Eliminar este ejemplar?', () => DB.remove(id)),
  'add-reading': id => {
    const w = DB.get(id);
    if (readingsOf(w).some(r => r.status === 'Leyendo')) return ask('Ya tienes una lectura en curso de este libro.\n\nPara apuntar avances usa «Actualizar» o «Sesión». ¿Quieres abrir otra lectura distinta?', { title: 'Lectura en curso', yes: 'Abrir otra', icon: '📖' }).then(ok => { if (ok) editReading(w); });
    editReading(w);
  },
  'edit-reading': id => { const r = DB.get(id); editReading(DB.get(r.workId), r); },
  'del-reading': id => confirmDo('¿Eliminar esta lectura y sus sesiones?', () => DB.remove(id, ...DB.where('session', 'readingId', id).map(s => s.id))),
  session: id => addSession(DB.get(id)),
  'pick-session': () => {
    const works = DB.all('work').sort((a, b) => (statusOf(b) === 'Leyendo') - (statusOf(a) === 'Leyendo') || a.title.localeCompare(b.title));
    if (!works.length) return toast('Primero añade un libro.');
    formModal('¿Qué has leído?', [['id', 'Libro', 'select', { full: true, options: works.map(w => [w.id, w.title]) }]], {}, v => { setTimeout(() => addSession(DB.get(v.id))); }, { save: 'Continuar' });
  },
  timer: id => Timer.start(id),
  'del-session': id => deleteSession(id),
  'edit-session': id => editSession(DB.get(id)),
  shelf: kind => showShelf(kind),
  saga: key => showSaga(key),
  bar: i => showBar(+i),
  'author-info': name => editAuthorInfo(name),
  'authors-fill': id => fillAuthors(id === 'year' ? uniq(finished().filter(r => (r.finish || '').startsWith(stats.year)).flatMap(r => peopleOf(DB.get(r.workId)))) : null),
  'authors-unread': (id, el) => { authorsUI.unread = !authorsUI.unread; el.classList.toggle('on', authorsUI.unread); el.setAttribute('aria-pressed', authorsUI.unread); $('#authorResults').innerHTML = authorResults(); },
  pens: name => editPens(name),
  'pens-sign': name => signBooks(namesOf(name)),
  'list-add': id => addToLists(DB.get(id)),
  'authors-year': () => showAuthors(stats.year),
  search: () => quickSearch(),
  'rate-queue': () => rateQueue(),
  webp: async (id, el) => {
    el.disabled = true; el.textContent = 'Convirtiendo…';
    const saved = await convertImages(); App.refresh();
    toast(saved ? `Has liberado ${saved < 104858 ? Math.ceil(saved / 1024) + ' KB' : (saved / 1048576).toFixed(1).replace('.', ',') + ' MB'}.` : 'No se podía reducir más.');
  },
  wish: id => addWish(DB.get(id)),
  'got-it': id => gotIt(DB.get(id)),
  preorder: id => addPreorder(DB.get(id)),
  arrived: id => preorderArrived(DB.get(id)),
  manage: key => manageList(key),
  'add-note': id => editNote(null, id && DB.get(id)),
  'edit-note': id => editNote(DB.get(id)),
  'del-note': id => confirmDo('¿Eliminar esta anotación?', () => DB.remove(id)),
  discard: id => { const w = DB.get(id), off = statusOf(w) === 'Descartado'; DB.put({ ...w, discarded: !off }); App.refresh(); toast(off ? 'Vuelve a tus pendientes.' : 'Libro descartado.'); },
  favorite: id => { const w = DB.get(id); DB.put({ ...w, favorite: !w.favorite }); App.refresh(); },
  emotion: (id, el) => { const w = DB.get(id), v = el.dataset.v, list = w.emotions || []; DB.put({ ...w, emotions: list.includes(v) ? list.filter(x => x !== v) : [...list, v] }); App.refresh(); },
  'new-collection': () => editCollection(),
  'edit-collection': id => editCollection(DB.get(id)),
  'del-collection': id => confirmDo('¿Eliminar esta lista? Los libros no se borran.', () => { DB.remove(id); location.hash = '#/colecciones'; }),
  pick: id => pickBooks(DB.get(id)),
  'new-goal': () => editGoal(),
  'repeat-goal': id => repeatGoal(DB.get(id)),
  'edit-goal': id => editGoal(DB.get(id)),
  slot: id => pickSlot(id),
  'toggle-goal': id => { const open = store.get('openGoals', []); store.set('openGoals', open.includes(id) ? open.filter(x => x !== id) : [...open, id]); App.refresh(); },
  'lib-filters': () => openFilters(),
  'lib-view': () => openViewOptions(),
  'lib-drop': key => { lib[key] = ''; App.refresh(); },
  'add-favs': () => addFavorites(),
  'rate-mode': (id, el) => { setRateMode(id, el.dataset.v); App.refresh(); },
  'archive-toggle': () => { store.set('archOpen', !store.get('archOpen', false)); App.refresh(); },
  'time-today': () => { reading_.year = today().slice(0, 4); reading_.month = today().slice(0, 7); App.refresh(); },
  'month-today': () => { diary.month = today().slice(0, 7); diary.day = ''; App.refresh(); },
  'stats-year': step => { stats.year = String(+stats.year + +step); App.refresh(); },
  'genre-pick': () => pickGenres(),
  time: id => { const [k, v] = id.split(':'); reading_[k] = v; App.refresh(); },
  'time-step': step => {
    if (reading_.by === 'months') reading_.year = String(+reading_.year + +step);
    else { const [y, m] = reading_.month.split('-').map(Number); reading_.month = today(new Date(y, m - 1 + +step, 1)).slice(0, 7); }
    App.refresh();
  },
  'del-goal': id => confirmDo('¿Eliminar este objetivo?', () => DB.remove(id)),
  month: step => { const [y, m] = diary.month.split('-').map(Number); diary.month = today(new Date(y, m - 1 + +step, 1)).slice(0, 7); diary.day = ''; App.refresh(); },
  day: id => { diary.day = diary.day === id ? '' : id; App.refresh(); },
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(exportData())], { type: 'application/json' }));
    a.download = `mi-biblioteca-copia-${today()}.json`; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  },
  'sync-now': async () => { await Sync.run(); toast(Sync.status || 'Sin conexión'); },
  'sync-out': () => { Sync.logout(); App.refresh(); },
  'del-location': id => confirmDo('¿Quitar esta ubicación de la lista?\n\nLos ejemplares conservan el texto.', () => DB.remove(id), { yes: 'Quitar' }),
  returned: id => { const c = DB.get(id); DB.put({ ...c, loanBack: today(), state: c.state === 'Prestado' ? 'En propiedad' : c.state }); App.refresh(); }
};

function bind() {
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (a) return ACTIONS[a.dataset.act]?.(a.dataset.id, a);
    const t = e.target.closest('[data-t]'); if (t) return Timer.click(t.dataset.t);
    if (e.target.matches('[data-photo]')) return showPhoto(e.target.src);
    const month = e.target.closest('.mrow');
    if (month) {
      const big = month.classList.contains('open'), head = e.target.closest('.mhead');
      // Cerrado: tocar en cualquier sitio lo agranda. Abierto: la portada lleva a la ficha y el mes lo cierra.
      if (!big || head) {
        e.preventDefault();
        month.classList.toggle('open', !big);
        openMonths[big ? 'delete' : 'add'](month.dataset.month);
        $('.mhead', month).setAttribute('aria-expanded', !big);
        $$('.mcovers a', month).forEach(a => a.tabIndex = big ? -1 : 0);
        return;
      }
    }
    const tab = e.target.closest('a[data-replace]'); if (tab) { e.preventDefault(); openFolds.clear(); history.replaceState(null, '', tab.hash); App.refresh(); }
  });
  const view = $('#view');
  view.addEventListener('input', e => {
    const fold = e.target.closest('.tfold');
    if (fold) { fold.classList.toggle('has', !!e.target.value.trim()); $('small', fold).textContent = foldPreview(e.target.value); }
    if ('authorq' in e.target.dataset) { authorsUI.q = e.target.value; $('#authorResults').innerHTML = authorResults(); }
    if (e.target.dataset.lib === 'q') { lib.q = e.target.value; $('#libResults').innerHTML = libResults(); }
    if ('size' in e.target.dataset) { store.set('size', +e.target.value); document.documentElement.style.setProperty('--cover', e.target.value + 'px'); }
  });
  view.addEventListener('change', async e => {
    const t = e.target, d = t.dataset;
    if (d.lib && d.lib !== 'q') { lib[d.lib] = t.value; $('#libResults').innerHTML = libResults(); }
    if (d.authorf) { authorsUI[d.authorf] = t.value; t.classList.toggle('on', d.authorf !== 'sort' && !!t.value); $('#authorResults').innerHTML = authorResults(); }
    if ('year' in d) { stats.year = t.value; App.refresh(); }
    if (d.pickf) { pick[d.pickf] = t.value; App.refresh(); }
    if ('driveclient' in d) {
      const client = t.value.trim();
      if (client && !client.endsWith('.apps.googleusercontent.com')) return toast('Ese no parece el ID de cliente: termina en .apps.googleusercontent.com');
      DB.put({ ...drivePref(), client }); store.set('driveLater', ''); App.refresh(); return;
    }
    if ('profilephoto' in d && t.files[0]) {
      try { DB.put({ ...profile(), photo: await shrinkImage(t.files[0], 320) }); App.refresh(); } catch (err) { toast(err.message); }
      return;
    }
    if (d.text) DB.put({ ...DB.get(d.id), [d.text]: t.value });
    if (d.check) { DB.put({ ...DB.get(d.id), [d.check]: t.checked }); if (d.check.startsWith('collab')) App.refresh(); }
    if ('sagafilter' in d) { sagaFilter = t.value; App.refresh(); }
    if ('collabfrom' in d) { collabUI.from = t.value; App.refresh(); }
    if (d.author !== undefined) DB.put({ ...authorRecord(d.author), type: 'author', name: authorRecord(d.author)?.name || d.author, bio: t.value });
    if ('key' in d) { store.set('googleKey', t.value.trim()); toast('Clave guardada'); }
    if ('import' in d && t.files[0]) {
      try { toast(await importData(JSON.parse(await t.files[0].text()))); fillRatings(); fillDates(); fixPages(); fixCovers(); migrateCollab(); App.refresh(); }
      catch (err) { ask('No se ha podido importar.\n\n' + err.message, { title: 'Importar', yes: 'Entendido', info: true }); }
    }
  });
  view.addEventListener('submit', async e => {
    if (e.target.id !== 'syncForm') return;
    e.preventDefault();
    const f = e.target.elements, button = $('button', e.target); button.disabled = true;
    try { await Sync.login(f.url.value, f.key.value, f.email.value, f.password.value); App.refresh(); toast(Sync.status); }
    catch (err) { button.disabled = false; ask(err.message, { title: 'Sincronización', yes: 'Entendido', info: true }); }
  });
  view.addEventListener('toggle', e => { if (e.target.isConnected && e.target.matches('.tfold')) openFolds[e.target.open ? 'add' : 'delete'](e.target.dataset.fold); }, true);
  view.addEventListener('rated', e => {
    const reading = e.target.closest('[data-reading]');
    if (reading) {
      const r = DB.get(reading.dataset.reading), previous = num(r.rating);
      DB.put({ ...r, rating: e.detail.value });
      rateReading(r.id, previous); App.refresh(); return;
    }
    const box = e.target.closest('[data-work]');
    if (box && e.detail.name.startsWith('vol:')) { rateTome(box.dataset.work, e.detail.name.slice(4), e.detail.value); return App.refresh(); }
    if (box && e.detail.name === 'work') { DB.put({ ...DB.get(box.dataset.work), rating: e.detail.value, ratingCleared: !e.detail.value }); App.refresh(); }
  });
  $('.nav').addEventListener('click', e => { if (e.target.closest('a')) Trail.stack = []; });
  addEventListener('hashchange', () => { openFolds.clear(); if (organizing && location.hash !== SCREENS[organizing].hash) organizing = ''; $$('.back').forEach(m => m.close()); App.refresh(); scrollTo(0, 0); });
  addEventListener('online', () => Sync.run());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) Sync.run(); });
}

(async () => {
  try { await DB.open(); }
  catch { $('#view').innerHTML = '<div class="empty"><b>No se puede abrir el almacenamiento</b>Comprueba que no estés en una ventana privada.</div>'; return; }
  DB.onChange = () => Sync.schedule();
  document.documentElement.style.setProperty('--cover', store.get('size', 150) + 'px');
  fillRatings(); fillDates(); fixPages(); fixCovers(); migrateCollab(); bind(); App.refresh(); Sync.run();
  setInterval(() => Timer.draw(), 1000);
  setInterval(() => { if (!document.hidden) Sync.run(); }, 60000);
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
})();
