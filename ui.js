/* Componentes compartidos: portadas, estrellas, ventanas y formularios. */
'use strict';
const PALETTES = [['#947ca9', '#d6bfdc'], ['#8e9d9a', '#c8d7ce'], ['#bd8d91', '#ead0d0'], ['#7889a7', '#c8d2e5'], ['#b28b68', '#e4c9a7'], ['#8f7892', '#d9c8db']];
function coverHTML(title, src, extra = '') {
  const p = PALETTES[[...String(title || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTES.length];
  return `<div class="cover" style="background:linear-gradient(145deg,${p[0]},${p[1]})"><span>${esc(title)}</span>${safeSrc(src) ? `<img src="${esc(src)}" alt="Portada de ${esc(title)}" loading="lazy" onerror="this.remove()">` : ''}${extra}</div>`;
}
const workCover = (w, extra) => coverHTML(w.title, mainEdition(w)?.cover, extra);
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
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="between"><h3>${esc(title)}</h3><button class="btn small" data-close aria-label="Cerrar">✕</button></div>${html}</div>`;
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
  const dl = opts.suggest ? `<datalist id="dl-${key}">${uniq(opts.suggest).map(s => `<option value="${esc(s)}">`).join('')}</datalist>` : '';
  return `<label${full}>${label}<input name="${key}" type="${type}" value="${esc(v)}"${dl ? ` list="dl-${key}"` : ''}${opts.required ? ' required' : ''}${type === 'number' ? ' min="0" step="any"' : ''} placeholder="${esc(opts.placeholder || '')}">${dl}</label>`;
}
function readForm(form, fields) {
  const out = {};
  for (const [key, , type] of fields) {
    if (type === 'rate') out[key] = num($(`[data-rate="${key}"]`, form).dataset.value);
    else if (type === 'multi') out[key] = $$(`[data-multi="${key}"] .on`, form).map(b => b.dataset.v);
    else if (type === 'checkbox') out[key] = form.elements[key].checked;
    else out[key] = form.elements[key].value.trim();
  }
  return out;
}
function formModal(title, fields, values, onSave, { before = '', save = 'Guardar' } = {}) {
  const m = modal(title, `${before}<form><div class="form">${fields.map(f => fieldHTML(f, values?.[f[0]])).join('')}</div><div class="actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">${save}</button></div></form>`);
  const form = $('form', m);
  form.addEventListener('click', e => { const c = e.target.closest('[data-multi] .chip'); if (c) c.classList.toggle('on'); });
  form.addEventListener('submit', e => { e.preventDefault(); if (onSave(readForm(form, fields)) !== false) { m.close(); App.refresh(); } });
  return m;
}
function confirmDo(message, fn) { if (confirm(message)) { fn(); App.refresh(); } }
