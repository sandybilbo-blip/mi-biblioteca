/* ---------- Imágenes para redes (1080 × 1920), dibujadas en el propio dispositivo ---------- */

/* Lo que no debe salir en las imágenes. Se gestiona en Perfil. */
const HIDE_KEYS = [['authors', 'Autores'], ['sagas', 'Sagas'], ['genres', 'Géneros'], ['tags', 'Tropes'], ['works', 'Libros']];
const hidePref = () => DB.get('pref-hide') || { id: 'pref-hide', type: 'pref' };
function hiddenValue(kind, value, off) {
  // Ocultar un nombre oculta también sus otros nombres.
  const all = kind === 'authors' ? uniq([value, ...namesOf(value)]).map(norm) : [norm(value)];
  return all.some(v => off?.has(kind + ':' + v)) || (hidePref()[kind] || []).some(x => all.includes(norm(x)));
}
function hiddenWork(w, off) {
  if (!w) return false;
  return off?.has('book:' + w.id) || hiddenValue('works', w.title, off) || sagasOf(w).some(s => hiddenValue('sagas', s.name, off))
    || ['authors', 'genres', 'tags'].some(k => (w[k] || []).some(v => hiddenValue(k, v, off)));
}

const Art = (() => {
  const W = 270, H = 480, SERIF = 'Georgia, "Noto Serif", serif', SANS = 'Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  const INK = '#2e2640', MUTED = '#6b6280', ACCENT = '#8a63b8', DEEP = '#6d3fa8', GOLD = '#d9a21b';
  const TONES = [['#8a63b8', '#c4a8ee'], ['#d9679b', '#f3b9d2'], ['#5f83c9', '#a9c2ee'], ['#6d3fa8', '#d9679b'], ['#a98bd6', '#e6c3f0']];
  const images = new Map();
  let failed = new Set();

  /* Las portadas por enlace solo se pueden copiar si la web de origen lo permite. */
  function load(src) {
    if (!safeSrc(src)) return Promise.resolve(null);
    if (!images.has(src)) images.set(src, (async () => {
      try {
        let url = src;
        if (!src.startsWith('data:')) {
          const r = await fetch(src.replace(/^http:/, 'https:'), { mode: 'cors', cache: 'reload', signal: AbortSignal.timeout?.(9000) });
          if (!r.ok) throw new Error('no');
          url = URL.createObjectURL(await r.blob());
        }
        const img = new Image(); img.src = url; await img.decode();
        return img.width > 2 ? img : null;
      } catch { images.delete(src); return null; }
    })());
    return images.get(src);
  }

  /* ---------- piezas ---------- */
  const font = (size, { serif, bold, italic } = {}) => `${italic ? 'italic ' : ''}${bold ? '700 ' : '400 '}${size}px ${serif ? SERIF : SANS}`;
  function write(c, text, x, y, size, o = {}) {
    c.font = font(size, o); c.fillStyle = o.color || INK; c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
    if (o.spacing && 'letterSpacing' in c) c.letterSpacing = o.spacing + 'px';
    c.fillText(text, x, y); if ('letterSpacing' in c) c.letterSpacing = '0px';
  }
  function wrap(c, text, width, size, o = {}, max = 20) {
    c.font = font(size, o);
    const lines = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (let word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? line + ' ' + word : word;
        if (c.measureText(next).width <= width) { line = next; continue; }
        if (line) lines.push(line);
        while (c.measureText(word).width > width && word.length > 1) {
          let n = word.length - 1; while (n > 1 && c.measureText(word.slice(0, n)).width > width) n--;
          lines.push(word.slice(0, n)); word = word.slice(n);
        }
        line = word;
      }
      if (line) lines.push(line);
    }
    if (lines.length > max) { lines.length = max; lines[max - 1] = lines[max - 1].replace(/.{2}$/, '') + '…'; }
    return lines;
  }
  function box(c, x, y, w, h, r, fill, shadow) {
    c.save();
    if (shadow) { c.shadowColor = 'rgba(70,40,110,.3)'; c.shadowBlur = shadow * 4; c.shadowOffsetY = shadow * 1.6; }
    c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); c.fillStyle = fill; c.fill();
    c.restore();
  }
  const gradient = (c, x, y, w, h, [a, b]) => { const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  /* book = { w, img, audio, hidden }. Censurado: portada lisa con una flor. */
  function cover(c, book, x, y, w, h, { r = Math.max(2, w / 14), alpha = 1 } = {}) {
    const title = book.w?.title || '';
    // Portada cuadrada (audiolibro): entera y apoyada abajo en su hueco.
    if (book.audio && !book.hidden && book.img && Math.abs(book.img.width / book.img.height - 1) < .08 && h > w) { y += h - w; h = w; }
    const tone = TONES[[...title].reduce((a, ch) => a + ch.charCodeAt(0), 0) % TONES.length];
    c.save(); c.globalAlpha = alpha;
    box(c, x, y, w, h, r, gradient(c, x, y, w, h, book.hidden ? ['#c9b8e8', '#e6dafa'] : tone), Math.min(4, w / 24 + .6));
    const img = !book.hidden && book.img;
    if (img) {
      c.beginPath(); c.roundRect(x, y, w, h, r); c.clip();
      const k = Math.max(w / img.width, h / img.height), iw = img.width * k, ih = img.height * k;
      c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
    } else if (book.hidden) write(c, '✿', x + w / 2, y + h / 2, w * .4, { color: '#fff' });
    else if (w >= 26) {
      const size = Math.max(5, Math.min(14, w / 7)), lines = wrap(c, title, w - 6, size, { serif: true }, 5);
      lines.forEach((l, i) => write(c, l, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.2, size, { serif: true, color: '#fff' }));
    }
    c.restore();
  }
  function stars(c, value, cx, cy, size) {
    c.font = font(size); c.textAlign = 'left'; c.textBaseline = 'middle';
    const step = c.measureText('★').width + size * .18, x0 = cx - (step * 5 - size * .18) / 2;
    for (let i = 0; i < 5; i++) {
      const x = x0 + i * step, part = Math.max(0, Math.min(1, value - i));
      c.fillStyle = '#cfc5de'; c.fillText('★', x, cy);
      if (part) { c.save(); c.beginPath(); c.rect(x, cy - size, c.measureText('★').width * part, size * 2); c.clip(); c.fillStyle = GOLD; c.fillText('★', x, cy); c.restore(); }
    }
  }
  function tag(c, text, right, bottom, size) {
    c.font = font(size, { bold: true });
    const w = c.measureText(text).width + size * .9, h = size * 1.5;
    box(c, right - w, bottom - h, w, h, h / 2, 'rgba(0,0,0,.68)');
    write(c, text, right - w / 2, bottom - h / 2 + .3, size, { bold: true, color: '#fff' });
  }
  function bar(c, x, y, w, pct, h = 7) {
    box(c, x, y, w, h, h / 2, '#fff');
    if (pct > 0) box(c, x, y, Math.max(h, w * Math.min(1, pct)), h, h / 2, gradient(c, x, y, w, 0, ['#8a63b8', '#d9679b']));
  }
  function donut(c, parts, cx, cy, radius, thick) {
    const total = parts.reduce((a, p) => a + p[1], 0) || 1;
    let at = -Math.PI / 2;
    c.lineWidth = thick;
    if (!parts.length) parts = [['', 1, '#e6dafa']];
    for (const [, v, color] of parts) {
      const end = at + v / total * Math.PI * 2;
      c.beginPath(); c.arc(cx, cy, radius, at, end); c.strokeStyle = color; c.stroke(); at = end;
    }
  }

  /* ---------- bloques apilados y centrados en vertical ---------- */
  const gap = h => ({ h, draw() { } });
  const line = (c, text, size, o = {}, max = 2) => {
    const lines = wrap(c, text, o.width || 236, size, o, max), lh = size * (o.lh || 1.25);
    return { h: lines.length * lh, draw: y => lines.forEach((l, i) => write(c, l, W / 2, y + lh * (i + .5), size, o)) };
  };
  const eyebrow = (c, text) => line(c, text, 10, { color: ACCENT, spacing: 2 }, 1);
  const note = (c, text) => text ? line(c, '“' + text.trim() + '”', 10, { serif: true, italic: true, width: 230, lh: 1.4 }, 22) : null;
  const figures = (c, list) => ({ h: 34, draw: y => list.forEach(([value, label], i) => {
    const x = 14 + 242 / list.length * (i + .5);
    write(c, value, x, y + 11, 17, { bold: true, color: DEEP });
    write(c, label, x, y + 27, 9, { color: MUTED });
  }) });
  function stack(c, blocks, { top = 0, bottom = H } = {}) {
    const list = blocks.filter(Boolean), total = list.reduce((a, b) => a + b.h, 0);
    let y = top + Math.max(8, (bottom - top - total) / 2);
    for (const b of list) { b.draw(y); y += b.h; }
  }
  /* Portadas en filas centradas: se reducen lo necesario para que quepan todas. */
  function grid(c, cells, maxW, height, width = 242, { labels = false } = {}) {
    let w = maxW, space, cols, lab;
    for (; ; w -= .5) {
      space = Math.max(4, Math.min(8, w * .26)); lab = labels && w >= 34 ? 11 : 0;
      cols = Math.max(1, Math.floor((width + space) / (w + space)));
      if (w <= 6 || Math.ceil(cells.length / cols) * (w * 1.5 + lab + space) - space <= height) break;
    }
    const rows = Math.ceil(cells.length / cols);
    return { h: Math.max(0, rows * (w * 1.5 + lab + space) - space), draw: y => cells.forEach((cell, i) => {
      const row = Math.floor(i / cols), inRow = Math.min(cols, cells.length - row * cols);
      const x = (W - (inRow * (w + space) - space)) / 2 + (i % cols) * (w + space), cy = y + row * (w * 1.5 + lab + space);
      cell.draw(x, cy, w, w * 1.5);
      if (lab && cell.label) write(c, wrap(c, cell.label, w + 4, 7, {}, 1)[0] || '', x + w / 2, cy + w * 1.5 + 6, 7, { color: MUTED });
    }) };
  }
  function background(c) {
    const g = c.createLinearGradient(60, 0, 210, H);
    g.addColorStop(0, '#eee5fb'); g.addColorStop(.55, '#fbe8f1'); g.addColorStop(1, '#e6eefb');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  return { W, H, INK, MUTED, ACCENT, DEEP, GOLD, load, write, wrap, box, cover, stars, tag, bar, donut, gap, line, eyebrow, note, figures, stack, grid, background };
})();

/* ---------- datos comunes ---------- */
const comma = v => String(Math.round(v * 10) / 10).replace('.', ',');
const thousands = v => Math.round(v).toLocaleString('es-ES', { useGrouping: 'always' });
const ratingOf = (w, r) => num(r?.rating) || num(w?.rating);
const editionOf = r => DB.get(r.editionId) || r.snapshot || {};
const emoji = text => String(text).split(' ')[0];
const byline = w => (w.authors || []).join(', ');
const longMonth = m => { const t = new Date(m + '-15T12:00').toLocaleDateString('es-ES', { month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
const shortDate = d => new Date(d + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

/* Lo leído cada día de un mes (sesiones y libros terminados). Lo usan el calendario y su imagen. */
function monthDays(month) {
  const inMonth = d => (d || '').startsWith(month);
  const done = finished().filter(r => inMonth(r.finish)).sort(byFinish);
  const byDay = {};
  const mark = (date, reading, workId, end, at) => {
    const list = byDay[date] ||= new Map(), key = reading?.id || workId, old = list.get(key);
    list.set(key, { reading, workId, end: end || old?.end, at: Math.max(at || 0, old?.at || 0) });
  };
  DB.all('session').filter(s => DB.get(s.workId) && inMonth(s.date)).forEach(s => mark(s.date, DB.get(s.readingId), s.workId, false, s.created));
  done.forEach(r => mark(r.finish, r, r.workId, true));
  // El último de la lista va delante: lo terminado y, después, lo último apuntado.
  for (const d in byDay) byDay[d] = [...byDay[d].values()].sort((a, b) => !!a.end - !!b.end || a.at - b.at);
  return { byDay, done };
}
const completeSaga = key => sagaInfo(key).state === 'done';

const MONTHS_SHORT = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

/* ---------- cada tipo de imagen ----------
   Devuelve { title, books: [obras que aparecen], values: [[clase, valor]], comment, fields, draw(c, estado) } */
const Kinds = {
  calendar(month) {
    const { byDay, done } = monthDays(month);
    const works = uniq([...Object.values(byDay).flat().map(x => x.workId), ...done.map(r => r.workId)]).map(id => DB.get(id));
    const pages = pagesByDay().filter(p => p.date.startsWith(month)).reduce((a, p) => a + p.pages, 0);
    return {
      title: 'Calendario de ' + longMonth(month).toLowerCase(), works, empty: !works.length,
      draw(c, s) {
        const [y, m] = month.split('-').map(Number), first = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
        const rows = Math.ceil((first + days) / 7);
        const small = done.map(r => ({ draw: (x, cy, w, h) => {
          const rating = ratingOf(DB.get(r.workId), r);
          Art.cover(c, s.book(DB.get(r.workId), r), x, cy, w, h);
          if (rating && w >= 20) Art.write(c, '★' + comma(rating), x + w / 2, cy + h + 7, 7.5, { color: Art.DEEP });
        } }));
        const shelf = done.length ? Art.grid(c, small, 28, done.length > 7 ? 92 : 45, 242) : null;
        const shelfBlock = shelf && { h: shelf.h + 12, draw: at => shelf.draw(at) };
        const cellW = Math.min(31, (480 - 16 - 190 - (shelfBlock?.h || 0)) / rows / 1.5 - 3), cellH = cellW * 1.5;
        const calendar = { h: 14 + rows * (cellH + 5), draw: top => {
          const x0 = (Art.W - (7 * cellW + 6 * 4)) / 2;
          'LMXJVSD'.split('').forEach((d, i) => Art.write(c, d, x0 + i * (cellW + 4) + cellW / 2, top + 5, 9, { color: Art.MUTED, bold: true }));
          for (let day = 1; day <= days; day++) {
            const i = first + day - 1, x = x0 + (i % 7) * (cellW + 4), cy = top + 14 + Math.floor(i / 7) * (cellH + 5);
            const items = byDay[`${month}-${String(day).padStart(2, '0')}`] || [];
            if (!items.length) { Art.box(c, x, cy, cellW, cellH, 4, 'rgba(255,255,255,.72)'); Art.write(c, String(day), x + cellW / 2, cy + cellH / 2, 8, { color: '#8d84a0' }); continue; }
            const two = items.slice(-2);
            two.forEach((it, k) => {
              const front = k === two.length - 1;
              c.save(); c.translate(x + cellW / 2, cy + cellH / 2);
              if (two.length > 1) { c.translate(front ? -2.5 : 3, front ? -2.5 : 3); c.rotate((front ? -5 : 7) * Math.PI / 180); }
              Art.cover(c, s.book(DB.get(it.workId), it.reading), -cellW / 2, -cellH / 2, cellW, cellH, { r: 4 });
              const rating = it.end && ratingOf(DB.get(it.workId), it.reading);
              if (rating) Art.tag(c, '★' + comma(rating), cellW / 2 - 1, cellH / 2 - 1, 6.5);
              c.restore();
            });
            if (items.length > 2) Art.tag(c, '+' + (items.length - 2), x + cellW + 3, cy + 7, 6.5);
          }
        } };
        Art.stack(c, [
          Art.eyebrow(c, 'MIS LECTURAS'),
          Art.line(c, longMonth(month) + (String(y) === today().slice(0, 4) ? '' : ' ' + y), 24, { serif: true }),
          Art.gap(8), calendar, shelfBlock, Art.gap(10),
          Art.figures(c, [[String(done.length), done.length === 1 ? 'libro' : 'libros'], [thousands(pages), 'páginas'], [String(Object.keys(byDay).length), 'días leyendo']])
        ]);
      }
    };
  },

  finished(id) {
    const r = DB.get(id), w = DB.get(r.workId), e = editionOf(r);
    return {
      title: '¡Terminado!', works: [w], comment: true,
      draw(c, s) {
        const text = s.comment.trim(), cw = !text ? 128 : text.length > 280 ? 84 : 100, rating = ratingOf(w, r);
        const book = s.book(w, r), huellas = (w.emotions || []).map(emoji).join(' ');
        const when = [r.start && r.finish && r.start !== r.finish ? shortDate(r.start) + ' – ' + shortDate(r.finish) : r.finish && shortDate(r.finish),
          e.format === 'Audiolibro' ? num(e.minutes) && hhmm(e.minutes) + ' h' : num(e.pages) && num(e.pages) + ' páginas'].filter(Boolean).join(' · ');
        Art.stack(c, [
          Art.eyebrow(c, '¡TERMINADO!'), Art.gap(12),
          { h: cw * 1.5, draw: y => Art.cover(c, book, (Art.W - cw) / 2, y, cw, cw * 1.5) }, Art.gap(10),
          Art.line(c, book.hidden ? 'Lectura secreta' : w.title, 19, { serif: true }),
          !book.hidden && byline(w) ? Art.line(c, byline(w), 11, { color: Art.MUTED }, 1) : null,
          rating ? { h: 28, draw: y => Art.stars(c, rating, Art.W / 2, y + 16, 20) } : null,
          huellas ? Art.line(c, huellas, 20, {}, 2) : null,
          when ? Art.gap(8) : null, when ? Art.line(c, when, 11, { color: Art.MUTED }, 1) : null,
          text ? Art.gap(12) : null, Art.note(c, text)
        ]);
      }
    };
  },

  reading(id) {
    const r = DB.get(id), w = DB.get(r.workId);
    return {
      title: 'Leyendo ahora', works: [w], comment: true,
      draw(c, s) {
        const book = s.book(w, r), pct = percent(r) / 100, text = s.comment.trim();
        // Debajo queda siempre un hueco: para el comentario o para escribir en la story.
        Art.stack(c, [
          Art.eyebrow(c, 'LEYENDO AHORA'), Art.gap(12),
          { h: text.length > 280 ? 126 : 150, draw: y => Art.cover(c, book, text.length > 280 ? 93 : 85, y, text.length > 280 ? 84 : 100, text.length > 280 ? 126 : 150) }, Art.gap(10),
          Art.line(c, book.hidden ? 'Lectura secreta' : w.title, 17, { serif: true }),
          !book.hidden && byline(w) ? Art.line(c, byline(w), 10, { color: Art.MUTED }, 1) : null,
          Art.gap(8), { h: 26, draw: y => { Art.bar(c, 75, y, 120, pct, 6); Art.write(c, Math.round(pct * 100) + ' %', Art.W / 2, y + 18, 10, { color: Art.MUTED }); } },
          Art.gap(8), { h: Math.max(150, Art.note(c, text)?.h || 0), draw: y => { const n = Art.note(c, text); if (n) n.draw(y + Math.max(0, (150 - n.h) / 2)); } }
        ]);
      }
    };
  },

  saga(key) {
    const { books, name } = sagaInfo(key);
    const authors = uniq(books.flatMap(w => w.authors || [])).join(', ');
    return {
      title: 'Saga completada', works: books, comment: true,
      draw(c, s) {
        const reads = books.map(w => readingsOf(w).filter(r => r.status === 'Leído').pop());
        const pages = reads.reduce((a, r) => a + (r ? num(editionOf(r).pages) : 0), 0);
        const rated = books.map((w, i) => ratingOf(w, reads[i])).filter(Boolean);
        const text = s.comment.trim(), secret = hiddenValue('sagas', name, s.off);
        const max = books.length <= 2 ? 105 : books.length <= 4 ? 92 : books.length <= 9 ? 70 : books.length <= 16 ? 52 : books.length <= 30 ? 38 : 33;
        const note = Art.note(c, text);
        Art.stack(c, [
          Art.eyebrow(c, '¡SAGA COMPLETADA!'), Art.gap(4),
          Art.line(c, secret ? 'Saga secreta' : name, 21, { serif: true }),
          !secret && authors && !authors.split(', ').some(a => hiddenValue('authors', a, s.off)) ? Art.line(c, authors, 11, { color: Art.MUTED }, 1) : null,
          Art.gap(14),
          Art.grid(c, books.map((w, i) => ({ draw: (x, y, cw, ch) => Art.cover(c, s.book(w, reads[i]), x, y, cw, ch) })), max, note ? Math.max(90, 300 - note.h) : 300),
          Art.gap(14),
          Art.figures(c, [[String(books.filter(w => !isExtra(w)).length || books.length), (books.filter(w => !isExtra(w)).length || books.length) === 1 ? 'libro' : 'libros'], ...(pages ? [[thousands(pages), 'páginas']] : []), ...(rated.length ? [['★ ' + comma(rated.reduce((a, b) => a + b) / rated.length), 'nota media']] : [])]),
          note ? Art.gap(12) : null, note
        ]);
      }
    };
  },

  vida(y) {
    const v = vida(y), champ = v.winner && DB.get(v.winner);
    const ids = uniq([...v.months.map(m => m.id), ...v.duels.map(d => d.id)].filter(Boolean));
    const reads = finished().filter(r => (r.finish || '').startsWith(y)).sort(byFinish);
    const readingFor = w => reads.filter(r => r.workId === w.id).pop();
    return {
      title: 'Libro del año ' + y, works: ids.map(id => DB.get(id)), empty: !champ,
      draw(c, s) {
        Art.write(c, 'MI VIDA LECTORA', Art.W / 2, 24, 10, { color: Art.ACCENT, spacing: 2.5 });
        Art.write(c, y, Art.W / 2, 45, 24, { serif: true });
        const W = 22, H = 33, pos = {};
        // Meses en los bordes; cada ronda avanza una columna hacia el centro.
        const cx = (col, right) => { const x = 7 + col * 31; return right ? Art.W - x - W : x; };
        for (let i = 0; i < 12; i++) pos[i] = { x: cx(0, i > 5), y: 66 + (i % 6) * 42, right: i > 5 };
        const COL = { a: 1, b: 1, e: 1, f: 1, g: 1, h: 1, c: 2, i: 2, l: 3, r: 3 };
        for (const d of v.duels) if (d.key !== 'z') {
          const [, x, z] = ROUNDS.flatMap(r => r[1]).find(q => q[0] === d.key), a = pos[x], b = pos[z];
          pos[d.key] = { x: cx(COL[d.key], a.right), y: (a.y + b.y) / 2, right: a.right, from: [a, b] };
        }
        c.save(); c.strokeStyle = '#a98bd6'; c.lineWidth = 1.2;
        const line = (...pts) => { c.beginPath(); pts.forEach(([x, y], n) => n ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
        for (const p of Object.values(pos)) for (const q of p.from || []) {
          const out = q.right ? q.x : q.x + W, into = p.right ? p.x + W : p.x, mid = q.right ? into + 4.5 : into - 4.5;
          line([out, q.y + H / 2], [mid, q.y + H / 2], [mid, p.y + H / 2], [into, p.y + H / 2]);
        }
        const L = pos.l, R = pos.r, join = L.y + H / 2;
        line([L.x + W, join], [Art.W / 2, join], [Art.W / 2, 318]);
        line([R.x, R.y + H / 2], [Art.W / 2, R.y + H / 2], [Art.W / 2, join]);
        c.restore();
        const slot = (p, id) => {
          if (id) Art.cover(c, s.book(DB.get(id), readingFor(DB.get(id))), p.x, p.y, W, H, { r: 3 });
          else Art.box(c, p.x, p.y, W, H, 3, 'rgba(255,255,255,.55)');
        };
        for (let i = 0; i < 12; i++) { slot(pos[i], v.months[i].id); Art.write(c, MONTHS_SHORT[i], pos[i].x + W / 2, pos[i].y + H + 5, 5.5, { color: Art.MUTED }); }
        for (const d of v.duels) if (d.key !== 'z') slot(pos[d.key], d.id);
        Art.write(c, '♛ LIBRO DEL AÑO', Art.W / 2, 328, 9, { color: Art.ACCENT, spacing: 1.5, bold: true });
        Art.cover(c, s.book(champ, readingFor(champ)), Art.W / 2 - 34, 337, 68, 102);
        const secret = hiddenWork(champ, s.off), rating = ratingOf(champ, readingFor(champ));
        Art.write(c, secret ? 'Libro secreto' : Art.wrap(c, champ.title, 240, 13, { serif: true }, 1)[0], Art.W / 2, 451, 13, { serif: true });
        if (!secret) Art.write(c, Art.wrap(c, authorsText(champ), 240, 9, {}, 1)[0], Art.W / 2, 464, 9, { color: Art.MUTED });
        if (rating) Art.stars(c, rating, Art.W / 2, 475, 9);
      }
    };
  },

  goal(id) {
    const g = DB.get(id), st = goalStatus(g), [start, end] = goalRange(g);
    const complete = st.target > 0 && st.done >= st.target, over = end < today();
    let cells = [], works = [];
    const readingFor = w => finished().filter(r => r.workId === w.id && r.finish >= start && r.finish <= end).pop();
    if (st.slots) cells = st.slots.map(slot => ({ w: slot.reading && DB.get(slot.reading.workId), r: slot.reading, label: slot.value }));
    else if (g.type_ === 'books') cells = st.books.map(b => ({ w: b.w, r: readingFor(b.w), pending: !b.ok, label: '' }));
    else if (g.metric !== 'pages') cells = Array.from({ length: Math.min(200, Math.max(st.target, st.done)) }, (_, i) => ({ w: st.books[i]?.w, r: st.books[i] && readingFor(st.books[i].w) }));
    works = uniq(cells.map(x => x.w).filter(Boolean));
    const head = complete ? '¡RETO CONSEGUIDO!' : over ? 'RETO TERMINADO' : st.done ? 'ASÍ VA MI RETO' : '¡NUEVO RETO!';
    const left = Math.round((Date.parse(end) - Date.parse(today())) / 864e5);
    const unit = st.slots ? 'libros' : st.unit;
    // En cuántos días se consiguió: hasta la fecha del libro que completó el reto.
    const dates = works.map(w => readingFor(w)?.finish).filter(Boolean).sort();
    const last = st.metric !== 'pages' && g.metric !== 'pages' && dates.length ? dates[Math.min(dates.length, st.target) - 1] : '';
    const took = last ? Math.max(1, Math.round((Date.parse(last) - Date.parse(start)) / 864e5) + 1) : 0;
    const remaining = left > 1 ? `quedan ${left} días` : left === 1 ? 'queda 1 día' : 'último día';
    const amount = `${thousands(st.done)} de ${thousands(st.target)}`;
    const foot = complete ? (st.done > st.target ? `${thousands(st.done)} ${unit} · objetivo: ${thousands(st.target)}` : `${amount} ${unit}${took ? ` en ${took} ${took === 1 ? 'día' : 'días'}` : ''}`)
      : over ? `${amount} ${unit}` : !st.done ? `${thousands(st.target)} ${unit} por delante` : `${amount} · ${remaining}`;
    return {
      title: 'Reto', works, comment: true,
      values: st.slots ? uniq(st.slots.map(x => x.kind + '|' + x.value)).map(x => x.split('|')) : g.field ? [[g.field, g.value]] : [],
      draw(c, s) {
        const note = Art.note(c, s.comment);
        const secretName = g.field && hiddenValue(g.field, g.value, s.off);
        const content = cells.length
          ? Art.grid(c, cells.map(x => ({
            label: x.label && !hiddenValue(st.slots.find(z => z.value === x.label)?.kind, x.label, s.off) ? x.label : '',
            draw: (cx, cy, cw, ch) => {
              if (x.w) return Art.cover(c, s.book(x.w, x.r), cx, cy, cw, ch, { alpha: x.pending ? .35 : 1 });
              c.save(); Art.box(c, cx, cy, cw, ch, cw / 10, 'rgba(255,255,255,.55)');
              c.setLineDash([3, 2.5]); c.lineWidth = 1.2; c.strokeStyle = '#c4a8ee'; c.beginPath(); c.roundRect(cx, cy, cw, ch, cw / 10); c.stroke(); c.restore();
              if (cw >= 16) Art.write(c, '?', cx + cw / 2, cy + ch / 2, cw * .32, { color: '#a77fd0' });
            }
          })), cells.length <= 4 ? 92 : cells.length <= 9 ? 68 : cells.length <= 16 ? 50 : cells.length <= 30 ? 38 : 32, note ? Math.max(90, 345 - note.h) : 345, 246, { labels: !!st.slots })
          : { h: 110, draw: y => { Art.write(c, thousands(st.done), Art.W / 2, y + 45, 56, { serif: true, color: Art.DEEP }); Art.write(c, 'de ' + thousands(st.target) + ' páginas', Art.W / 2, y + 90, 13, { color: Art.MUTED }); } };
        Art.stack(c, [
          Art.eyebrow(c, head), Art.gap(4),
          Art.line(c, secretName ? 'Mi reto' : g.name, 22, { serif: true }),
          Art.line(c, shortDate(start) + ' – ' + shortDate(end), 11, { color: Art.MUTED }, 1),
          Art.gap(14), content, Art.gap(14),
          st.done && !complete ? { h: 14, draw: y => Art.bar(c, 60, y, 150, st.done / st.target) } : null,
          complete ? Art.line(c, '🏆', 26, {}, 1) : null,
          !cells.length && !complete ? (over ? null : Art.line(c, remaining[0].toUpperCase() + remaining.slice(1), 11, { color: Art.MUTED }, 1)) : Art.line(c, foot, 11, { color: Art.MUTED }, 1),
          note ? Art.gap(12) : null, note
        ]);
      }
    };
  },

  list(id) {
    const col = DB.get(id);
    const books = [...new Map(collectionItems(col).map(x => [x.w.id, x])).values()].sort((a, b) => num(b.w.rating) - num(a.w.rating) || a.w.title.localeCompare(b.w.title, 'es'));
    return {
      title: 'Lista', works: books.map(x => x.w), comment: true, empty: !books.length,
      draw(c, s) {
        const n = books.length, max = n <= 2 ? 110 : n <= 4 ? 100 : n <= 9 ? 72 : n <= 16 ? 52 : 38, note = Art.note(c, s.comment);
        Art.stack(c, [
          Art.eyebrow(c, 'MI LISTA'), Art.gap(4),
          Art.line(c, col.name, 22, { serif: true }), Art.gap(14),
          Art.grid(c, books.map(x => ({ draw: (cx, cy, cw, ch) => {
            const book = s.book(x.w, null, x.e), rating = num(x.w.rating);
            Art.cover(c, book, cx, cy, cw, ch);
            if (rating && !book.hidden && cw >= 26) Art.tag(c, '★ ' + comma(rating), cx + cw - 2, cy + ch - 2, cw >= 65 ? 10 : cw >= 45 ? 8 : 6);
          } })), max, note ? Math.max(100, 350 - note.h) : 350),
          note ? Art.gap(14) : null, note
        ]);
      }
    };
  },

  /* Un año de un club: portadas con el borde del color de su estado. */
  club(key) {
    const [id, year] = key.split('~'), c_ = DB.get(id), list = clubYearList(id, year);
    const books = list.map(x => ({ w: DB.get(x.workId), month: MONTH_NAMES[+clubMonthOf(x).slice(5) - 1], state: clubState(x).key }));
    const COLORS = { done: '#5f9e78', already: '#5f9e78', late: '#d9a13f', unfinished: '#9a72c4', unread: '#cc627a', skip: '#aaa3ae', pending: '#ffffff', reading: '#6f8fd0' };
    return {
      title: 'Club ' + c_.name + ' ' + year, works: books.map(x => x.w), comment: true, empty: !books.length,
      draw(c, s) {
        const n = books.length, note = Art.note(c, s.comment), figures = clubFigures(list);
        const max = n <= 2 ? 100 : n <= 4 ? 90 : n <= 9 ? 62 : n <= 16 ? 46 : 36;
        Art.stack(c, [
          Art.eyebrow(c, 'CLUB DE LECTURA'), Art.gap(4),
          Art.line(c, c_.name, 22, { serif: true }),
          Art.line(c, year, 13, { color: Art.MUTED }, 1), Art.gap(14),
          Art.grid(c, books.map(x => ({
            label: x.month + ' · ' + shortState(x.state),
            draw: (cx, cy, cw, ch) => {
              const edge = Math.max(2, cw / 18);
              Art.box(c, cx, cy, cw, ch, cw / 9, COLORS[x.state]);
              Art.cover(c, s.book(x.w), cx + edge, cy + edge, cw - edge * 2, ch - edge * 2, { r: cw / 12, alpha: x.state === 'skip' ? .55 : 1 });
            }
          })), max, note ? Math.max(90, 295 - note.h) : 295, 246, { labels: true }),
          Art.gap(16), Art.figures(c, figures),
          note ? Art.gap(12) : null, note
        ]);
      }
    };
  },

  /* Resumen del año: tres imágenes (cifras, favoritos y perfil lector). */
  year(y) {
    const done = finished().filter(r => (r.finish || '').startsWith(y)).sort(byFinish);
    const works = uniq(done.map(r => r.workId)).map(id => DB.get(id));
    const readingFor = w => done.filter(r => r.workId === w.id).pop();
    const ranked = [...works].sort((a, b) => ratingOf(b, readingFor(b)) - ratingOf(a, readingFor(a)) || (readingFor(b).finish).localeCompare(readingFor(a).finish));
    // Si ya has jugado los duelos, el ganador es el libro del año.
    const champion = vida(y).winner;
    if (champion) ranked.sort((a, b) => (b.id === champion) - (a.id === champion));
    const sessions = DB.all('session').filter(x => DB.get(x.workId) && x.date.startsWith(y));
    const days = uniq([...sessions.map(x => x.date), ...done.map(r => r.finish)]);
    const pages = pagesByDay().filter(p => p.date.startsWith(y)).reduce((a, p) => a + p.pages, 0);
    let best = 0, run = 0, prev = 0;
    for (const d of uniq(sessions.map(x => x.date)).sort()) { const t = Date.parse(d) / 864e5; run = t - prev === 1 ? run + 1 : 1; prev = t; best = Math.max(best, run); }
    const tally = (key, off) => Object.entries(works.reduce((a, w) => { if (!(key !== 'emotions' && hiddenWork(w, off))) (key === 'authors' ? peopleOf(w) : w[key] || []).forEach(v => { if (key === 'emotions' || !hiddenValue(key, v, off)) a[v] = (a[v] || 0) + 1; }); return a; }, {})).sort((a, b) => b[1] - a[1]);
    return {
      title: 'Resumen de ' + y, works, year: true, yearId: y, champion, readingFor, empty: !done.length, ranked,
      values: ['genres', 'tags', 'authors'].flatMap(k => tally(k).slice(0, 4).map(([v]) => [k, v])),
      draw(c, s) {
        const header = (eyebrow, size = 28) => [Art.eyebrow(c, eyebrow), Art.line(c, y, size, { serif: true }, 1)];
        if (s.page === 1) {
          const months = Array.from({ length: 12 }, (_, i) => done.filter(r => +r.finish.slice(5, 7) === i + 1).length), max = Math.max(1, ...months);
          return Art.stack(c, [
            ...header('MI AÑO EN LIBROS', 32), Art.gap(18),
            Art.line(c, String(done.length), 88, { serif: true, color: Art.DEEP, lh: 1.05 }, 1),
            Art.line(c, done.length === 1 ? 'libro leído' : 'libros leídos', 13, { color: Art.MUTED }, 1), Art.gap(24),
            Art.figures(c, [[thousands(pages), 'páginas'], [String(days.length), 'días leyendo']]), Art.gap(22),
            { h: 92, draw: top => {
              months.forEach((v, i) => {
                const x = 31 + i * 18, h = Math.max(3, v / max * 62);
                Art.box(c, x, top + 74 - h, 11, h, 4, v ? '#9d79d0' : 'rgba(255,255,255,.75)');
                if (v) Art.write(c, String(v), x + 5.5, top + 68 - h, 8, { color: Art.DEEP, bold: true });
                Art.write(c, MONTHS[i], x + 5.5, top + 83, 8, { color: Art.MUTED });
              });
            } }
          ]);
        }
        if (s.page === 2) {
          const visible = ranked.filter(w => !hiddenWork(w, s.off));
          const { top, others } = yearPicks(y, visible, readingFor, champion, s.best);
          if (!top) return Art.stack(c, [...header('MIS FAVORITOS'), Art.gap(20), Art.line(c, 'Sin libros para mostrar', 13, { color: Art.MUTED })]);
          const rating = ratingOf(top, readingFor(top));
          return Art.stack(c, [
            ...header('MIS FAVORITOS'), Art.gap(16),
            { h: 186, draw: at => Art.cover(c, s.book(top, readingFor(top)), 73, at, 124, 186) }, Art.gap(12),
            Art.line(c, 'El libro del año', 17, { serif: true }),
            Art.line(c, top.title, 11, { color: Art.MUTED }, 2),
            rating ? { h: 28, draw: at => Art.stars(c, rating, Art.W / 2, at + 15, 19) } : null, Art.gap(16),
            others.length ? Art.grid(c, others.map(w => ({ draw: (x, at, cw, ch) => Art.cover(c, s.book(w, readingFor(w)), x, at, cw, ch) })), 46, 72) : null
          ]);
        }
        const panel = (x, top, w, h, label) => { Art.box(c, x, top, w, h, 12, 'rgba(255,255,255,.74)'); if (label) Art.write(c, label, x + w / 2, top + 11, 8, { color: Art.ACCENT, spacing: 1.5 }); };
        const top3 = list => { const total = list.reduce((a, x) => a + x[1], 0), parts = list.slice(0, 2); if (list.length > 2) parts.push(['Otros', total - parts.reduce((a, x) => a + x[1], 0)]); return parts.map(([k, v], i) => [k, v, ['#8a63b8', '#d9679b', '#8fb4e8'][i], Math.round(v / (total || 1) * 100)]); };
        const genres = top3(tally('genres', s.off));
        const kinds = top3(Object.entries(done.reduce((a, r) => { const w = DB.get(r.workId); if (!hiddenWork(w, s.off)) { const k = readingKind(w); a[k] = (a[k] || 0) + 1; } return a; }, {})).sort((a, b) => b[1] - a[1]));
        const ring = (x, top, label, parts) => {
          panel(x, top, 117, 128, label);
          const cx = x + 58.5, cy = top + 67;
          Art.donut(c, parts, cx, cy, 20, 11);
          arrows(c, parts, x, top, cx, cy);
        };
        const tropes = tally('tags', s.off).slice(0, 3), author = tally('authors', s.off)[0], huella = tally('emotions', s.off)[0];
        const books = author ? works.filter(w => peopleOf(w).includes(author[0]) && !hiddenWork(w, s.off)) : [];
        Art.stack(c, [
          ...header('MI PERFIL LECTOR', 24), Art.gap(10),
          { h: 128, draw: top => { ring(14, top, 'GÉNEROS', genres); ring(139, top, 'TIPO', kinds); } },
          tropes.length ? Art.gap(8) : null,
          tropes.length ? { h: 24 + tropes.length * 15, draw: top => {
            panel(14, top, 242, 24 + tropes.length * 15, 'MIS TROPES');
            tropes.forEach(([name, v], i) => {
              const at = top + 28 + i * 15;
              Art.write(c, Art.wrap(c, name, 92, 9, {}, 1)[0], 24, at, 9, { align: 'left' });
              Art.bar(c, 122, at - 3.5, 108 * v / tropes[0][1], 1);
              Art.write(c, String(v), 246, at, 9, { align: 'right', color: Art.MUTED });
            });
          } } : null,
          author ? Art.gap(8) : null,
          author ? { h: 56, draw: top => {
            panel(14, top, 242, 56);
            Art.write(c, authorRecord(author[0])?.gender === 'Hombre' ? 'MI AUTOR DEL AÑO' : 'MI AUTORA DEL AÑO', 24, top + 13, 8, { align: 'left', color: Art.ACCENT, spacing: 1.5 });
            Art.write(c, Art.wrap(c, author[0], 126, 13, { serif: true }, 1)[0], 24, top + 29, 13, { serif: true, align: 'left' });
            Art.write(c, author[1] === 1 ? '1 libro' : author[1] + ' libros', 24, top + 45, 9, { align: 'left', color: Art.MUTED });
            books.slice(0, 3).forEach((w, i) => Art.cover(c, s.book(w, readingFor(w)), 162 + i * 29, top + 9, 25, 38));
          } } : null,
          Art.gap(8),
          { h: 72, draw: top => {
            panel(14, top, 117, 72); panel(139, top, 117, 72);
            Art.write(c, huella ? emoji(huella[0]) : '—', 72, top + 24, 26);
            Art.write(c, 'Mi huella del año', 72, top + 48, 8.5, { color: Art.MUTED });
            if (huella) Art.write(c, huella[1] === 1 ? '1 libro' : huella[1] + ' libros', 72, top + 61, 8.5, { color: Art.MUTED });
            Art.write(c, '🔥', 197, top + 24, 26);
            Art.write(c, 'Mejor racha', 197, top + 48, 8.5, { color: Art.MUTED });
            Art.write(c, best === 1 ? '1 día' : best + ' días', 197, top + 61, 8.5, { color: Art.MUTED });
          } }
        ]);
      }
    };
  }
};

/* Etiquetas de un anillo en las esquinas de su caja, unidas con una línea a su porción. */
function arrows(c, parts, x, top, cx, cy) {
  const total = parts.reduce((a, p) => a + p[1], 0) || 1;
  // Esquinas: ángulo desde arriba, en el sentido del reloj.
  const corners = [{ a: 50, dx: 87, high: true }, { a: 130, dx: 87 }, { a: 230, dx: 30 }, { a: 310, dx: 30, high: true }];
  const far = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  let start = 0;
  parts.forEach(([name, v, , pct]) => {
    const mid = (start + v / total / 2) * 360; start += v / total;
    const spot = corners.filter(k => !k.used).sort((p, q) => far(p.a, mid) - far(q.a, mid))[0];
    spot.used = true;
    const at = r => [cx + r * Math.sin(mid * Math.PI / 180), cy - r * Math.cos(mid * Math.PI / 180)];
    const lx = x + spot.dx;
    c.beginPath(); c.moveTo(...at(26)); c.lineTo(...at(31)); c.lineTo(lx, top + (spot.high ? 40 : 98));
    c.lineWidth = .7; c.strokeStyle = '#9a89ad'; c.stroke();
    Art.write(c, Art.wrap(c, name, 56, 8.5, {}, 1)[0], lx, top + (spot.high ? 25 : 106), 8.5);
    Art.write(c, pct + ' %', lx, top + (spot.high ? 35 : 117), 8, { color: Art.MUTED });
  });
}

/* ---------- favoritos del año a elegir ---------- */
const favKey = y => 'pref-favimg-' + y;
/* El libro del año es el de tu Vida lectora; los otros cuatro, los que elijas entre tus cinco estrellas. */
function yearPicks(y, visible, readingFor, champion, best) {
  const top = visible.find(w => w.id === (champion || best)) || visible[0];
  const rest = visible.filter(w => w !== top);
  const fives = rest.filter(w => ratingOf(w, readingFor(w)) >= 5);
  const saved = DB.get(favKey(y))?.picks || [];
  let others = saved.map(id => fives.find(w => w.id === id)).filter(Boolean).slice(0, 4);
  if (!others.length) others = fives.slice(0, 4);
  // Si uno de los elegidos ha pasado a ser el libro del año, entra otro en su hueco.
  else if (top && saved.includes(top.id)) others = [...others, ...fives.filter(w => !others.includes(w))].slice(0, 4);
  // Con menos de cuatro cinco estrellas, los huecos son para los siguientes mejor valorados.
  if (fives.length < 4) others = [...others, ...rest.filter(w => !others.includes(w))].slice(0, 4);
  return { top, fives, others };
}

/* ---------- ventana con vista previa ---------- */
const HIDE_LABEL = { authors: 'Autor/a', sagas: 'Saga', genres: 'Género', tags: 'Trope', settings: 'Ambientación' };
function shareImage(kind, id) {
  // «Leyendo ahora»: si hay varios libros, se elige cuál.
  const active = kind === 'reading' ? DB.all('reading').filter(r => r.status === 'Leyendo' && DB.get(r.workId)).reverse() : [];
  if (kind === 'reading' && !DB.get(id)) id = active[0]?.id;
  if (kind === 'reading' && !id) return toast('No estás leyendo nada ahora.');
  let spec = Kinds[kind](id);
  if (spec.empty) return toast('Todavía no hay nada que mostrar en esta imagen.');
  const state = { comment: '', off: new Set(), page: 1, best: '', book: null, opts: Object.fromEntries((spec.options || []).map(([k, , on]) => [k, on])) };
  const controls = [
    active.length > 1 ? `<label>¿Sobre qué lectura?<select data-reading>${active.map(r => `<option value="${r.id}"${r.id === id ? ' selected' : ''}>${esc(DB.get(r.workId).title)}</option>`).join('')}</select></label>` : '',
    spec.year ? `<div class="chips pages">${[[1, 'Cifras'], [2, 'Favoritos'], [3, 'Perfil lector']].map(([n, t]) => `<button type="button" class="chip${n === 1 ? ' on' : ''}" data-page="${n}">${n} · ${t}</button>`).join('')}</div>
      ${spec.champion && !hiddenWork(DB.get(spec.champion)) ? '<p class="small muted" data-best hidden>👑 El libro del año es el ganador de tu Vida lectora.</p>' : `<label data-best hidden>Libro del año<select>${spec.ranked.filter(w => !hiddenWork(w)).slice(0, 15).map(w => `<option value="${w.id}">${esc(w.title)}</option>`).join('')}</select></label>`}
      <div data-favs hidden></div>` : '',
    spec.options ? `<div class="shareopts">${spec.options.map(([k, t, on]) => `<label class="row small"><input type="checkbox" data-opt="${k}"${on ? ' checked' : ''}> ${t}</label>`).join('')}</div>` : '',
    spec.comment ? `<label>Tu comentario (opcional) · <span data-count>0</span>/500<textarea rows="3" maxlength="500" placeholder="Qué te está pareciendo, tu opinión…"></textarea></label>` : ''
  ].join('');
  const m = modal('Crear imagen', `<div class="shareform">${controls}</div><canvas width="1080" height="1920" role="img" aria-label="Vista previa de la imagen"></canvas><p class="tiny muted" data-status aria-live="polite">Preparando…</p><details class="sharehide"><summary>Elegir qué sale</summary><div></div></details><div class="actions">${navigator.canShare ? '<button type="button" class="btn" data-send>Compartir</button>' : ''}<button type="button" class="btn primary" data-download>⬇ Descargar</button></div>`);
  $('.modal', m).classList.add('sharemodal');
  const canvas = $('canvas', m), ctx = canvas.getContext('2d');
  let turn = 0, loaded = new Map();
  const sourceOf = (w, r, e) => coverOf(e || (r && (DB.get(r.editionId) || r.snapshot))) || coverOf(mainEdition(w));
  state.book = (w, r, e) => ({ w, audio: isAudio(e || (r && (DB.get(r.editionId) || r.snapshot)) || mainEdition(w)), img: loaded.get(sourceOf(w, r, e)), hidden: hiddenWork(w, state.off) });
  const paint = () => { ctx.setTransform(4, 0, 0, 4, 0, 0); ctx.clearRect(0, 0, 270, 480); Art.background(ctx); spec.draw(ctx, state); };
  const refresh = async () => {
    const mine = ++turn;
    // Primera pasada: averigua qué portadas hacen falta; después se cargan y se vuelve a dibujar.
    const wanted = new Map(), book = state.book;
    state.book = (w, r, e) => { const src = sourceOf(w, r, e); if (src && !hiddenWork(w, state.off)) wanted.set(src, w); return book(w, r, e); };
    paint(); state.book = book;
    const got = await Promise.all([...wanted.keys()].map(async src => [src, await Art.load(src)]));
    if (mine !== turn || !m.isConnected) return;
    loaded = new Map(got); paint();
    const missing = uniq(got.filter(x => !x[1]).map(x => wanted.get(x[0]).title));
    $('[data-status]', m).textContent = missing.length ? `No se ha podido copiar la portada de: ${missing.join(', ')}. Súbela como archivo en esa edición y saldrá.` : '';
  };
  const choices = () => {
    const books = spec.works.filter(w => !hiddenWork(w)).map(w => ['book:' + w.id, w.title]);
    const values = (spec.values || []).filter(([k, v]) => !hiddenValue(k, v)).map(([k, v]) => [k + ':' + norm(v), `${HIDE_LABEL[k] || ''}: ${v}`]);
    $('.sharehide > div', m).innerHTML = [...(spec.choices || []), ...values, ...books].map(([k, t]) => `<label class="row small"><input type="checkbox" data-key="${esc(k)}"${state.off.has(k) ? '' : ' checked'}> ${esc(t)}</label>`).join('') || '<p class="small muted">Nada que elegir.</p>';
  };
  const favPicker = () => {
    const box = $('[data-favs]', m); if (!box) return;
    box.hidden = state.page !== 2;
    const visible = spec.ranked.filter(w => !hiddenWork(w, state.off));
    const { fives, others } = yearPicks(spec.yearId, visible, spec.readingFor, spec.champion, state.best);
    const open = $('details', box)?.open;
    box.innerHTML = fives.length > 4 ? `<details class="favchoose"${open ? ' open' : ''}><summary>Elegir mis favoritos · ${others.length} de 4</summary><p class="tiny muted">Tus libros de 5 estrellas del año. Quita uno para poner otro.</p><div class="covergrid favpick">${fives.map(w => `<label class="coverpick" title="${esc(w.title)}"><input type="checkbox" data-fav="${esc(w.id)}" aria-label="${esc(w.title)}"${others.includes(w) ? ' checked' : ''}>${workCover(w)}<small>${esc(w.title)}</small></label>`).join('')}</div></details>` : '';
  };
  m.addEventListener('change', e => {
    if (e.target.matches('[data-fav]')) {
      const picks = $$('[data-fav]', m).filter(x => x.checked).map(x => x.dataset.fav);
      if (picks.length > 4) { e.target.checked = false; return toast('Ya tienes 4. Quita uno para elegir otro.'); }
      DB.put({ id: favKey(spec.yearId), type: 'pref', picks }); favPicker(); return refresh();
    }
    if (e.target.matches('[data-opt]')) { state.opts[e.target.dataset.opt] = e.target.checked; refresh(); }
    if (e.target.matches('[data-key]')) { e.target.checked ? state.off.delete(e.target.dataset.key) : state.off.add(e.target.dataset.key); favPicker(); refresh(); }
    if (e.target.matches('[data-reading]')) { id = e.target.value; spec = Kinds.reading(id); state.off.clear(); choices(); refresh(); }
    if (e.target.matches('[data-best] select')) { state.best = e.target.value; favPicker(); refresh(); }
  });
  let wait;
  m.addEventListener('input', e => {
    if (!e.target.matches('textarea')) return;
    state.comment = e.target.value; $('[data-count]', m).textContent = state.comment.length;
    clearTimeout(wait); wait = setTimeout(refresh, 150);
  });
  m.addEventListener('click', async e => {
    const page = e.target.closest('[data-page]');
    if (page) {
      state.page = +page.dataset.page;
      $$('[data-page]', m).forEach(b => b.classList.toggle('on', b === page));
      $('[data-best]', m).hidden = state.page !== 2;
      favPicker(); return refresh();
    }
    const send = e.target.closest('[data-send]'), down = e.target.closest('[data-download]');
    if (!send && !down) return;
    clearTimeout(wait); await refresh();
    canvas.toBlob(async blob => {
      if (!blob) return toast('No se ha podido crear la imagen.');
      const name = norm(spec.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + (spec.year ? '-' + state.page : '') + '.png';
      if (send) {
        const file = new File([blob], name, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) return navigator.share({ files: [file] }).catch(() => { });
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('Imagen descargada.');
    }, 'image/png');
  });
  choices(); refresh();
  return m;
}

/* Botón «Crear imagen» que se coloca donde corresponde. */
const SHARE_ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4M6 12H5v8h14v-8h-1"/></svg>';
const shareBtn = (kind, id, label = '') => `<button type="button" class="btn small share${label ? '' : ' round'}" data-act="share" data-id="${kind}|${esc(id)}" aria-label="Crear imagen para compartir" title="Crear imagen para compartir">${SHARE_ICON}${label}</button>`;

/* Panel de Perfil: autores, sagas, géneros, tropes o libros que no salen en las imágenes. */
function hidePanel() {
  const h = hidePref(), count = HIDE_KEYS.reduce((a, [k]) => a + (h[k] || []).length, 0);
  return `<details class="panel hidepanel"${store.get('hideOpen', false) ? ' open' : ''}><summary><h3>Ocultar en imágenes${count ? ` (${count})` : ''}</h3></summary><p class="small muted">Lo que añadas aquí no saldrá en las imágenes que compartas: se ocultan su nombre y las portadas de sus libros. En la app lo sigues viendo todo.</p>${HIDE_KEYS.map(([k, t]) => fieldHTML(['hide-' + k, t, 'picker'], (h[k] || []).join(k === 'works' ? '\u001f' : ', '))).join('')}</details>`;
}
function bindHidePanel() {
  const panel = $('.hidepanel'); if (!panel) return;
  panel.addEventListener('toggle', () => store.set('hideOpen', panel.open));
  const works = DB.all('work');
  const options = { authors: works.flatMap(w => w.authors || []), sagas: works.flatMap(w => sagasOf(w).map(s => s.name)), genres: works.flatMap(w => w.genres || []), tags: works.flatMap(w => w.tags || []), works: works.map(w => w.title) };
  HIDE_KEYS.forEach(([k]) => {
    const box = $(`[data-picker="hide-${k}"]`, panel);
    // Los títulos pueden llevar comas: se eligen de uno en uno.
    initPicker(box, options[k] || [], { comma: k !== 'works' });
    $('input[type=hidden]', box).addEventListener('change', () => DB.put({ ...hidePref(), [k]: box.values() }));
  });
}
