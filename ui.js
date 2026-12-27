/* Componentes compartidos: portadas, estrellas, ventanas y formularios. */
'use strict';
const PALETTES = [['#947ca9', '#d6bfdc'], ['#8e9d9a', '#c8d7ce'], ['#bd8d91', '#ead0d0'], ['#7889a7', '#c8d2e5'], ['#b28b68', '#e4c9a7'], ['#8f7892', '#d9c8db']];
/* Iconos de línea para los botones redondos. */
const svg = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  '✎': [svg('<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>'), 'Editar'],
  '🗑': [svg('<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>'), 'Borrar'],
  '‹': [svg('<path d="M14.5 6l-6 6 6 6"/>'), 'Anterior'],
  '›': [svg('<path d="M9.5 6l6 6-6 6"/>'), 'Siguiente'],
  '✕': [svg('<path d="M6 6l12 12M18 6L6 18"/>'), 'Cerrar']
};
function coverHTML(title, src, extra = '') {
  const p = PALETTES[[...String(title || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTES.length];
  return `<div class="cover" style="background:linear-gradient(145deg,${p[0]},${p[1]})"><span>${esc(title)}</span>${safeSrc(src) ? `<img src="${esc(src)}" alt="Portada de ${esc(title)}" loading="lazy" onerror="this.remove()">` : ''}${extra}</div>`;
}
const workCover = (w, extra) => coverHTML(w.title, coverOf(mainEdition(w)), extra);
const starsText = v => { v = num(v); const full = Math.floor(v), half = v % 1 >= .5; return '★'.repeat(full) + (half ? '½' : '') + '☆'.repeat(5 - full - (half ? 1 : 0)); };
const stars = v => num(v) ? `<span class="stars" title="${v} de 5">${starsText(v)}</span>` : '';

function rateHTML(name, value) {
  return `<span class="rate" data-rate="${name}" data-value="${num(value)}">` + [1, 2, 3, 4, 5].map(i =>
    `<span>★<i class="${value >= i ? 'full' : value >= i - .5 ? 'half' : ''}">★</i><button type="button" data-v="${i - .5}" aria-label="${i - .5} estrellas"></button><button type="button" data-v="${i}" aria-label="${i} estrellas"></button></span>`).join('') + '</span>';
}
/* Al pulsar de nuevo la misma puntuación se quita la valoración. */
function clickRate(btn) {
  const box = btn.closest('.rate'), v = num(btn.dataset.v) === num(box.dataset.value) ? 0 : num(btn.dataset.v);
  box.dataset.value = v;
  $$(':scope>span>i', box).forEach((s, i) => s.className = v >= i + 1 ? 'full' : v >= i + .5 ? 'half' : '');
  box.dispatchEvent(new CustomEvent('rated', { bubbles: true, detail: { name: box.dataset.rate, value: v } }));
}
document.addEventListener('click', e => { const b = e.target.closest('.rate button'); if (b) clickRate(b); });

function toast(msg) {
  $('.toast')?.remove();
  const d = document.createElement('div'); d.className = 'toast'; d.role = 'status'; d.textContent = msg; document.body.append(d);
  setTimeout(() => d.remove(), 3500);
}
function modal(title, html, { onClose } = {}) {
  const back = document.createElement('div'); back.className = 'back';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="between"><h3>${esc(title)}</h3><button class="btn small round" data-close aria-label="Cerrar">${ICONS['✕'][0]}</button></div>${html}</div>`;
  document.body.append(back);
  const close = () => { back.remove(); onClose?.(); };
  back.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  back.close = close;
  return back;
}

/* Formulario genérico: fields = [clave, etiqueta, tipo, opciones] */
function fieldHTML([key, label, type = 'text', opts = {}], v) {
  const full = opts.full || type === 'textarea' || type === 'rate' || type === 'multi' ? ' class="full"' : '';
  v = v ?? opts.default ?? '';
  if (type === 'select') {
    const options = opts.options.map(o => Array.isArray(o) ? o : [o, o]);
    return `<label${full}>${label}<select name="${key}">${options.map(([val, txt]) => `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(txt)}</option>`).join('')}</select></label>`;
  }
  if (type === 'textarea') return `<label${full}>${label}<textarea name="${key}" rows="${opts.rows || 3}">${esc(v)}</textarea></label>`;
  if (type === 'checkbox') return `<label class="check full"><input type="checkbox" name="${key}"${v ? ' checked' : ''}> ${label}</label>`;
  if (type === 'rate') return `<div class="full"><div class="tiny muted">${label}</div>${rateHTML(key, v)}</div>`;
  if (type === 'multi') return `<div class="full"><div class="tiny muted">${label}</div><div class="chips" data-multi="${key}">${opts.options.map(o => `<button type="button" class="chip${(v || []).includes(o) ? ' on' : ''}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`;
  if (type === 'picker') return `<div class="field full" data-picker="${key}"${opts.single ? ' data-single' : ''}${opts.one ? ' data-one' : ''}><div class="flabel">${label}</div><input type="hidden" name="${key}" value="${esc(v)}"><div class="pickbox"><span class="picked"></span><input type="text" class="pick-q" placeholder="${esc(opts.placeholder || 'Añadir…')}" aria-label="${esc(label)}" autocomplete="off"><span class="caret" aria-hidden="true">▾</span></div><div class="droplist" hidden><div class="options"></div><button type="button" class="pick-new" hidden></button></div></div>`;
  const dl = opts.suggest ? `<datalist id="dl-${key}">${uniq(opts.suggest).map(s => `<option value="${esc(s)}">`).join('')}</datalist>` : '';
  return `<label${full}>${label}<input name="${key}" type="${type}" value="${esc(v)}"${dl ? ` list="dl-${key}"` : ''}${opts.required ? ' required' : ''}${type === 'number' ? ' min="0" step="any"' : ''} placeholder="${esc(opts.placeholder || '')}">${dl}</label>`;
}
/* Elegir de lo que ya existe (uno o varios) o crear uno nuevo. Guarda texto separado por comas. */
function initPicker(box, suggestions, { comma = true } = {}) {
  const sep = comma ? ', ' : '\u001f', split = s => comma ? list(s) : uniq(String(s || '').split(sep).map(x => x.trim()));
  const single = box.hasAttribute('data-single'), one = box.hasAttribute('data-one'), hidden = $('input[type=hidden]', box), q = $('.pick-q', box);
  const all = () => [...new Map(suggestions.filter(Boolean).map(s => [norm(s), String(s).trim()])).values()].sort((a, b) => a.localeCompare(b, 'es'));
  const values = () => single ? [hidden.value.trim()].filter(Boolean) : split(hidden.value);
  const canon = s => all().find(o => norm(o) === norm(s)) || s.trim();
  const write = next => { hidden.value = uniq(next).join(sep); draw(); hidden.dispatchEvent(new Event('change', { bubbles: true })); };
  const add = text => {
    const parts = (single ? [text] : split(text)).map(canon).filter(Boolean); if (!parts.length) return;
    q.value = ''; write(single || one ? [parts[0]] : [...values(), ...parts]);
  };
  const drop = $('.droplist', box);
  const open = show => { drop.hidden = !show; box.classList.toggle('open', show); };
  const draw = () => {
    const chosen = values(), has = new Set(chosen.map(norm)), text = q.value.trim();
    const matches = all().filter(o => !has.has(norm(o)) && norm(o).includes(norm(text)));
    $('.picked', box).innerHTML = chosen.map(o => `<button type="button" class="tagx" data-off="${esc(o)}" aria-label="Quitar ${esc(o)}">${esc(o)} ×</button>`).join('');
    q.placeholder = chosen.length && single ? '' : 'Añadir…';
    $('.options', box).innerHTML = matches.map(o => `<button type="button" data-on="${esc(o)}">${esc(o)}</button>`).join('') || (text ? '' : '<div class="tiny muted none">Escribe para crear uno nuevo.</div>');
    const create = $('.pick-new', box);
    create.hidden = !text || all().some(o => norm(o) === norm(text)) || has.has(norm(text));
    create.textContent = `＋ Crear «${text}»`;
    at = -1;
  };
  /* Flechas arriba y abajo para moverse por las opciones; Intro elige la marcada. */
  let at = -1;
  const choosable = () => [...$$('.options button', box), $('.pick-new', box)].filter(b => !b.hidden);
  const move = step => {
    if (drop.hidden) { draw(); open(true); }
    const items = choosable(); if (!items.length) return;
    at = at < 0 && step < 0 ? items.length - 1 : (at + step + items.length) % items.length;
    items.forEach((b, i) => b.classList.toggle('cursor', i === at));
    items[at].scrollIntoView({ block: 'nearest' });
  };
  /* Tras elegir: en las de un valor se cierra; en las de varios, la lista se esconde y el cursor se queda. */
  const chosenOne = () => { open(false); if (!single && !one) { if (document.activeElement !== q) q.focus(); open(false); } };
  box.addEventListener('pointerdown', e => { if (e.target !== q && !e.target.closest('.flabel')) e.preventDefault(); });
  box.addEventListener('click', e => {
    const on = e.target.closest('[data-on]'), off = e.target.closest('[data-off]');
    if (off) return write(values().filter(o => o !== off.dataset.off));
    if (on) add(on.dataset.on);
    else if (e.target.closest('.pick-new')) add(q.value);
    else if (e.target.closest('.pickbox')) { q.focus(); return open(true); }
    else return;
    chosenOne();
  });
  q.addEventListener('focus', () => { draw(); open(true); });
  q.addEventListener('input', () => { draw(); open(true); });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const marked = !drop.hidden && choosable()[at];
      if (marked) add(marked.dataset.on ?? q.value); else if (q.value.trim()) add(q.value); else return;
      chosenOne();
    }
    else if (e.key === 'Escape' && !drop.hidden) { e.stopPropagation(); open(false); }
  });
  // Se cierra al pulsar fuera (después del clic, para que la pantalla no se mueva a mitad).
  const outside = e => { if (!box.isConnected) document.removeEventListener('click', outside, true); else if (!box.contains(e.target)) open(false); };
  document.addEventListener('click', outside, true);
  q.addEventListener('keydown', e => { if (e.key === 'Tab') open(false); });
  box.values = values;
  box.commit = () => add(q.value);
  box.set = text => write(single ? [canon(text)] : split(text).slice(0, one ? 1 : undefined).map(canon));
  draw();
}
function readForm(form, fields) {
  $$('[data-picker]', form).forEach(b => b.commit());
  const out = {};
  for (const [key, , type] of fields) {
    if (type === 'rate') out[key] = num($(`[data-rate="${key}"]`, form).dataset.value);
    else if (type === 'multi') out[key] = $$(`[data-multi="${key}"] .on`, form).map(b => b.dataset.v);
    else if (type === 'checkbox') out[key] = form.elements[key].checked;
    else out[key] = form.elements[key].value.trim();
  }
  return out;
}
/* El año sale de la fecha de publicación; páginas o minutos según el formato. */
function linkBookFields(form) {
  const published = form.elements.published, year = form.elements.year;
  if (published && year) ['input', 'change'].forEach(t => published.addEventListener(t, () => { if (published.value) year.value = published.value.slice(0, 4); }));
  const format = form.elements.format, pages = form.elements.pages, minutes = form.elements.minutes;
  if (!format || !pages || !minutes) return;
  const show = () => { const audio = format.value === 'Audiolibro'; pages.closest('label').hidden = audio; minutes.closest('label').hidden = !audio; };
  format.addEventListener('change', show); show();
}
/* «Terminado el mismo día»: copia la fecha de inicio en la de fin. */
function linkSameDay(form) {
  const { sameDay, start, finish, status } = form.elements;
  if (!sameDay) return;
  const sync = () => {
    const done = status.value === 'Leído', on = done && sameDay.checked;
    sameDay.closest('label').hidden = !done;
    finish.readOnly = on;
    if (on) finish.value = start.value;
  };
  [sameDay, start, status].forEach(x => ['input', 'change'].forEach(t => x.addEventListener(t, sync))); sync();
}
function formModal(title, fields, values, onSave, { before = '', save = 'Guardar' } = {}) {
  const m = modal(title, `${before}<form><div class="form">${fields.map(f => fieldHTML(f, values?.[f[0]])).join('')}</div><div class="actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">${save}</button></div></form>`);
  const form = $('form', m);
  fields.filter(f => f[2] === 'picker').forEach(f => initPicker($(`[data-picker="${f[0]}"]`, form), f[3].suggest));
  linkBookFields(form);
  form.addEventListener('click', e => { const c = e.target.closest('[data-multi] .chip'); if (c) c.classList.toggle('on'); });
  form.addEventListener('submit', e => { e.preventDefault(); if (onSave(readForm(form, fields)) !== false) { m.close(); App.refresh(); } });
  return m;
}
/* Preguntas con el estilo de la app. Devuelve true (sí), false (no) o null (cerrada sin contestar). */
function ask(message, { title = '¿Seguro?', yes = 'Sí', no = 'Cancelar', danger = false, icon = '', info = false } = {}) {
  return new Promise(resolve => {
    const [head, ...rest] = String(message).split('\n\n');
    const m = modal(title, `${icon ? `<div class="askicon" aria-hidden="true">${icon}</div>` : ''}<p class="askhead">${esc(head)}</p>${rest.length ? `<p class="askmore">${esc(rest.join('\n\n'))}</p>` : ''}<div class="askbtns"><button type="button" class="btn ${danger ? 'danger solid' : 'primary'}" data-yes>${yes}</button>${info ? '' : `<button type="button" class="btn" data-no>${no}</button>`}</div>`);
    $('.modal', m).classList.add('askmodal');
    let done = false;
    const end = value => { if (done) return; done = true; document.removeEventListener('keydown', key, true); m.remove(); resolve(value); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); end(null); } };
    document.addEventListener('keydown', key, true);
    m.close = () => end(null);
    m.addEventListener('click', e => { if (e.target.closest('[data-yes]')) end(true); else if (e.target.closest('[data-no]')) end(false); else if (e.target.closest('[data-close]') || e.target === m) end(null); });
    $('[data-yes]', m).focus();
  });
}
/* Dentro de un formulario: pregunta y, al contestar, vuelve a guardar. */
function askFirst(m, key, message, options) {
  m.answers ||= {};
  if (key in m.answers) return m.answers[key];
  ask(message, options).then(a => { if (a === null) return; m.answers[key] = a; $('form', m).requestSubmit(); });
}
function confirmDo(message, fn, { yes = 'Eliminar', title = '¿Seguro?', icon = '🗑' } = {}) {
  ask(message, { title, yes, icon, danger: true }).then(ok => { if (ok) { fn(); App.refresh(); } });
}
