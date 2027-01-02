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
/* Si Google no tiene la portada grande, se prueba con la pequeña. */
const coverFail = img => { const s = img.getAttribute('src'); if (isGoogleCover(s) && s.includes('&fife=')) img.src = googleSmall(s); else img.remove(); };
/* Solo los audiolibros conservan la portada cuadrada; en el resto se recorta al formato de libro. */
function coverHTML(title, src, extra = '', audio = false) {
  const p = PALETTES[[...String(title || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTES.length];
  return `<div class="cover" style="background:linear-gradient(145deg,${p[0]},${p[1]})"><span>${esc(title)}</span>${safeSrc(src) ? `<img src="${esc(src)}" alt="Portada de ${esc(title)}" loading="lazy"${audio ? ` onload="if (Math.abs(this.naturalWidth / this.naturalHeight - 1) < .08) this.parentNode.classList.add('square')"` : ''} onerror="coverFail(this)">` : ''}${extra}</div>`;
}
/* Portada de una edición; si no tiene, la principal del libro. */
const editionCover = (w, e, extra) => coverHTML(w.title, coverOf(e) || coverOf(mainEdition(w)), extra, isAudio(e || mainEdition(w)));
const workCover = (w, extra) => editionCover(w, null, extra);
/* Un ordenador táctil puede decir que no tiene ratón: se sabe al moverlo. */
for (const t of ['pointermove', 'pointerdown']) addEventListener(t, e => { if (e.pointerType !== 'pen') document.documentElement.classList.toggle('mouse', e.pointerType === 'mouse'); }, { passive: true, capture: true });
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

function toast(msg, time = 3500) {
  $('.toast')?.remove();
  const d = document.createElement('div'); d.className = 'toast'; d.role = 'status'; d.textContent = msg; document.body.append(d);
  setTimeout(() => d.remove(), time);
}
/* Sin barra de desplazamiento: un difuminado abajo avisa de que la ventana sigue. */
function fadeEnd(box) {
  const check = () => box.classList.toggle('more', box.scrollHeight - box.scrollTop - box.clientHeight > 14);
  box.addEventListener('scroll', check, { passive: true });
  const sizes = new ResizeObserver(check); sizes.observe(box);
  new MutationObserver(check).observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open', 'style'] });
  box.addEventListener('load', check, true); check();
}
function modal(title, html, { onClose } = {}) {
  const back = document.createElement('div'); back.className = 'back';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="between"><h3>${esc(title)}</h3><button class="btn small round" data-close aria-label="Cerrar">${ICONS['✕'][0]}</button></div>${html}</div>`;
  document.body.append(back); fadeEnd(back.firstChild);
  const close = () => { back.remove(); onClose?.(); };
  back.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  back.close = close;
  return back;
}

/* Pegar una fecha copiada de cualquier sitio (22/08/2022, 22-8-22, 22 de agosto de 2022…). */
function parseDate(text) {
  const t = norm(String(text)).replace(/[\u200e\u200f]/g, '').trim();
  let d, m, y, x;
  if ((x = t.match(/\b(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})\b/))) [, y, m, d] = x;
  else if ((x = t.match(/\b(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{4}|\d{2})\b/))) [, d, m, y] = x;
  else if ((x = t.match(/\b(\d{1,2})\s*(?:de\s+)?([a-z]{3,})\.?\s*(?:de\s+|del\s+|,\s*)?(\d{4})\b/))) {
    [, d, , y] = x;
    m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'].indexOf(x[2].slice(0, 3).replace('set', 'sep')) + 1;
  } else return '';
  y = +y; m = +m; d = +d;
  if (y < 100) y += y > 70 ? 1900 : 2000;
  const date = new Date(y, m - 1, d);
  return m >= 1 && date.getMonth() === m - 1 && date.getDate() === d ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
}
document.addEventListener('paste', e => {
  const input = document.activeElement;
  if (input?.type !== 'date') return;
  e.preventDefault();
  const value = parseDate(e.clipboardData.getData('text'));
  if (!value) return toast('No reconozco esa fecha. Prueba así: 22/08/2022.');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
});

/* Fechas imposibles (año 0025, 2927…): se comprueban al salir de la casilla y al guardar, en todos los formularios. */
const PAST_DATES = ['start', 'finish', 'bought', 'preordered', 'loanDate', 'loanBack', 'date'];
const DATE_FIELDS = 'input[type=date], input[type=month], input[name=year]';
// En los retos, el inicio también puede ser futuro.
const isPastDate = i => i.type === 'date' && PAST_DATES.includes(i.name) && !i.form?.querySelector('[name=end]');
const shownDate = i => i.offsetParent !== null && !i.disabled;
function dateProblem(i) {
  if (i.validity?.badInput) return 'La fecha está incompleta o no existe.';
  if (!i.value || (i.name === 'year' && !num(i.value))) return '';
  const now = today(), year = +i.value.slice(0, i.type === 'date' || i.type === 'month' ? i.value.indexOf('-') : undefined), form = i.form;
  const past = isPastDate(i);
  const min = ['published', 'year'].includes(i.name) ? 1400 : 1900, max = +now.slice(0, 4) + (past ? 0 : 10);
  if (!Number.isInteger(year) || year < min || year > max) return `Revisa el año: ${year}. Tiene que estar entre ${min} y ${max}.`;
  if (past && i.value > now) return 'Esta fecha todavía no ha llegado.';
  const from = { finish: 'start', end: 'start', loanBack: 'loanDate' }[i.name], start = from && form?.querySelector(`[name=${from}]`);
  if (start?.value && shownDate(start) && i.value < start.value) return `Es anterior a la fecha ${from === 'loanDate' ? 'del préstamo' : 'de inicio'}.`;
  return '';
}
function checkDate(i) {
  // Año con dos cifras: 25 es 2025 y 98 es 1998, como al pegar.
  const x = i.type === 'date' ? i.value.match(/^00(\d\d)(-.*)$/) : i.name === 'year' ? i.value.match(/^(\d\d)()$/) : null;
  if (x) { i.value = (+x[1] > 70 ? '19' : '20') + x[1] + x[2]; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }
  const text = dateProblem(i), box = i.closest('label') || i.parentElement;
  box.querySelector('.dateerr')?.remove(); i.toggleAttribute('aria-invalid', !!text);
  if (text) { const e = document.createElement('small'); e.className = 'dateerr'; e.setAttribute('role', 'alert'); e.textContent = text; i.after(e); }
  return !text;
}
/* Con las flechas y el año vacío, el navegador empieza por el máximo; sin máximo, por el año actual.
   Las fechas pasadas acaban en este año; las demás van sin máximo (limitaría también el calendario). */
document.addEventListener('focusin', e => { const i = e.target; if (i.matches?.('input[type=date]') && !i.max && isPastDate(i)) i.max = today().slice(0, 4) + '-12-31'; });
let beforeUp = null;
document.addEventListener('keydown', e => {
  const i = e.target; beforeUp = null; if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
  if (i.matches?.('input[type=date]') && e.key === 'ArrowUp' && i.max) beforeUp = { i, value: i.value };
  if (i.matches?.('input[type=number][name=year]') && !i.value) { e.preventDefault(); i.value = today().slice(0, 4); i.dispatchEvent(new Event('input', { bubbles: true })); }
});
document.addEventListener('input', e => {
  const i = e.target; if (!i.matches?.('input[type=date]') || !i.value) return;
  // Pasado el máximo, el navegador volvería al año 1: se queda donde estaba.
  if (beforeUp?.i === i && beforeUp.value && +i.value.slice(0, 4) < +beforeUp.value.slice(0, 4)) i.value = beforeUp.value;
  // Más de cuatro cifras no es un año.
  const long = i.value.match(/^(\d{4})\d+(-.*)$/); if (long) i.value = long[1] + long[2];
}, true);
document.addEventListener('focusout', e => { if (e.target.matches?.(DATE_FIELDS) && shownDate(e.target)) checkDate(e.target); });
document.addEventListener('input', e => { if (e.target.matches?.(DATE_FIELDS)) { e.target.removeAttribute('aria-invalid'); (e.target.closest('label') || e.target.parentElement).querySelector('.dateerr')?.remove(); } });
document.addEventListener('submit', e => {
  const bad = [...e.target.querySelectorAll(DATE_FIELDS)].filter(shownDate).filter(i => !checkDate(i));
  if (!bad.length) return;
  e.preventDefault(); e.stopImmediatePropagation(); bad[0].focus(); bad[0].scrollIntoView({ block: 'center' });
}, true);

/* «Tu año, día a día» y la fila de favoritos no muestran barra: con ratón se arrastran. */
(() => {
  let drag = null, moved = false;
  document.addEventListener('pointerdown', e => {
    const box = e.pointerType === 'mouse' && e.button === 0 && e.target.closest?.('.heatscroll, .favrow, .mcovers');
    moved = false; drag = box ? { box, x: e.clientX, left: box.scrollLeft } : null;
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 4) moved = true;
    if (moved) drag.box.scrollLeft = drag.left - dx;
  });
  document.addEventListener('pointerup', () => drag = null);
  document.addEventListener('dragstart', e => { if (e.target.closest?.('.favrow, .mcovers')) e.preventDefault(); });
  document.addEventListener('click', e => { if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); } }, true);
})();

/* Flechas de las filas de portadas: solo cuando no caben. */
(() => {
  const fit = strip => {
    const box = strip.parentElement, max = strip.scrollWidth - strip.clientWidth;
    $('.prev', box).hidden = strip.scrollLeft < 4;
    $('.next', box).hidden = strip.scrollLeft > max - 4;
  };
  const sizes = new ResizeObserver(list => list.forEach(e => e.target.isConnected && fit(e.target)));
  new MutationObserver(() => $$('.mstrip > .mcovers:not([data-seen])').forEach(s => { s.dataset.seen = 1; sizes.observe(s); })).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('scroll', e => { if (e.target.matches?.('.mstrip > .mcovers')) fit(e.target); }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-strip]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const strip = $('.mcovers', b.parentElement);
    strip.scrollBy({ left: +b.dataset.strip * strip.clientWidth * .8, behavior: 'smooth' });
  }, true);
})();

/* En el móvil, las ventanas se cierran deslizando hacia abajo. */
(() => {
  let drag = null;
  const phone = () => matchMedia('(max-width: 600px)').matches;
  // Para saber si hay algo escrito que se perdería.
  const touched = e => {
    const back = e.target.closest?.('.back');
    if (!back || e.target.matches('input[type=search], [aria-label^=Buscar], .pick-q')) return;
    if (e.type !== 'click' || e.target.closest('.rate, .feel, .chip, .yesno button, .coverpick, .result')) back.dirty = true;
  };
  ['input', 'change', 'click'].forEach(t => document.addEventListener(t, touched, true));
  // ¿Hay algo por encima que aún se pueda desplazar hacia arriba?
  const scrolled = (el, stop) => { for (; el && el !== stop.parentElement; el = el.parentElement) if (el.scrollTop > 0) return true; return false; };
  document.addEventListener('touchstart', e => {
    drag = null;
    const box = e.target.closest?.('.back > .modal');
    if (!box || !phone() || e.touches.length > 1 || e.target.closest('input[type=range], textarea, canvas') || scrolled(e.target, box)) return;
    drag = { box, x: e.touches[0].clientX, y: e.touches[0].clientY, time: Date.now(), moved: 0, on: false };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!drag) return;
    const dx = e.touches[0].clientX - drag.x, dy = e.touches[0].clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dy <= 0 || Math.abs(dx) > dy) { drag = null; return; }
      drag.on = true; drag.box.style.animation = 'none'; drag.box.style.transition = 'none';
    }
    e.preventDefault();
    drag.moved = Math.max(0, dy); drag.box.style.transform = `translateY(${drag.moved}px)`;
  }, { passive: false });
  const end = () => {
    if (!drag) return;
    const { box, moved, time, on } = drag, back = box.parentElement; drag = null;
    if (!on) return;
    const reset = () => { box.style.transition = 'transform .2s ease'; box.style.transform = ''; };
    const fast = moved > 40 && moved / (Date.now() - time) > .6;
    if (moved < 110 && !fast) return reset();
    const close = () => back.close?.();
    if (back.dirty && box.querySelector('form, [data-save]')) {
      reset();
      return ask('¿Cerrar sin guardar?\n\nLo que has cambiado se perderá.', { title: 'Sin guardar', yes: 'Cerrar sin guardar', no: 'Seguir aquí' }).then(ok => { if (ok) close(); });
    }
    box.style.transition = 'transform .16s ease-in'; box.style.transform = 'translateY(100%)';
    setTimeout(close, 150);
  };
  /* En el ordenador, Escape cierra la ventana de delante. */
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const back = $$('.back').pop(); if (!back) return;
    e.preventDefault();
    if (back.dirty && back.querySelector('form, [data-save]')) return ask('¿Cerrar sin guardar?\n\nLo que has cambiado se perderá.', { title: 'Sin guardar', yes: 'Cerrar sin guardar', no: 'Seguir aquí' }).then(ok => { if (ok) back.close?.(); });
    back.close?.();
  });
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
})();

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
/* Al cambiar de ventana se cierran las listas; al volver, el navegador devuelve el foco a la casilla y eso no debe abrirlas. */
let leftFrom = null;
addEventListener('blur', () => {
  leftFrom = document.activeElement;
  $$('.droplist').forEach(d => { d.hidden = true; d.closest('.field')?.classList.remove('open'); });
  $$('.editionlist').forEach(d => d.hidden = true);
});
const cameBack = input => { const back = leftFrom === input; leftFrom = null; return back; };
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
  let openedAt = 0, pressed = true;
  const open = show => { if (show && drop.hidden) openedAt = performance.now(); drop.hidden = !show; box.classList.toggle('open', show); };
  const draw = () => {
    const chosen = values(), has = new Set(chosen.map(norm)), text = q.value.trim();
    const matches = all().filter(o => !has.has(norm(o)) && norm(o).includes(norm(text)));
    $('.picked', box).innerHTML = chosen.map(o => `<button type="button" class="tagx" data-off="${esc(o)}" aria-label="Quitar ${esc(o)}">${esc(o)} ×</button>`).join('');
    q.placeholder = box.dataset.hint || (chosen.length && single ? '' : 'Añadir…');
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
  // Una pulsación solo elige si la lista ya estaba a la vista antes de pulsar.
  box.addEventListener('pointerdown', () => { pressed = !drop.hidden && performance.now() - openedAt > 250; }, true);
  box.addEventListener('pointerdown', e => { if (e.target !== q && !e.target.closest('.flabel')) e.preventDefault(); });
  box.addEventListener('click', e => {
    const on = e.target.closest('[data-on]'), off = e.target.closest('[data-off]');
    if (e.detail && !pressed && (on || e.target.closest('.pick-new'))) return;
    if (off) return write(values().filter(o => o !== off.dataset.off));
    if (on) add(on.dataset.on);
    else if (e.target.closest('.pick-new')) add(q.value);
    else if (e.target.closest('.pickbox')) { q.focus(); return open(true); }
    else return;
    chosenOne();
  });
  q.addEventListener('focus', () => { if (cameBack(q)) return; draw(); open(true); });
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
/* Cambia una casilla de minutos por dos, horas : minutos. La casilla original sigue guardando los minutos. */
function hmField(input, on = true, text = '') {
  const label = input.closest('label');
  let box = label.querySelector('.hmbox');
  if (text) { label.dataset.text ||= label.firstChild.textContent; label.firstChild.textContent = on ? text : label.dataset.text; }
  if (!on) { if (box) box.hidden = true; input.type = 'number'; return; }
  if (!box) {
    box = document.createElement('span'); box.className = 'hmbox';
    box.innerHTML = '<input type="number" min="0" inputmode="numeric" placeholder="00" aria-label="Horas"><b>:</b><input type="number" min="0" max="59" inputmode="numeric" placeholder="00" aria-label="Minutos">';
    label.append(box);
    const [h, m] = box.querySelectorAll('input');
    box.addEventListener('input', () => input.value = h.value === '' && m.value === '' ? '' : num(h.value) * 60 + num(m.value));
  }
  if (box.hidden || input.type !== 'hidden') {
    const [h, m] = box.querySelectorAll('input'), total = Math.round(num(input.value));
    h.value = input.value === '' ? '' : Math.floor(total / 60); m.value = input.value === '' ? '' : String(total % 60).padStart(2, '0');
  }
  box.hidden = false; input.type = 'hidden';
}
/* El año sale de la fecha de publicación; páginas o minutos según el formato. */
function linkBookFields(form) {
  const published = form.elements.published, year = form.elements.year;
  if (published && year) ['input', 'change'].forEach(t => published.addEventListener(t, () => { if (published.value) year.value = published.value.slice(0, 4); }));
  const format = form.elements.format, pages = form.elements.pages, minutes = form.elements.minutes;
  if (minutes) hmField(minutes);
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
