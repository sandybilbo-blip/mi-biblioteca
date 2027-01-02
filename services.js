/* Catálogos bibliográficos gratuitos, portadas, escáner y sincronización. */
'use strict';
async function getJSON(url, opts) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch(url, { ...opts, signal: c.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
const LANG = { spa: 'Español', es: 'Español', eng: 'Inglés', en: 'Inglés', fre: 'Francés', fr: 'Francés', ger: 'Alemán', de: 'Alemán', ita: 'Italiano', it: 'Italiano', cat: 'Catalán', ca: 'Catalán', baq: 'Euskera', eu: 'Euskera', glg: 'Gallego', gl: 'Gallego', por: 'Portugués', pt: 'Portugués', jpn: 'Japonés', ja: 'Japonés' };
const lang = c => LANG[c] || c || '';
const olCover = id => id && id > 0 ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : '';
/* Google da por defecto una miniatura de 128 px con la esquina doblada: se pide la grande y sin adorno. */
const isGoogleCover = u => /^https?:\/\/books\.google\.[a-z.]+\/books\/content\?/i.test(u || '');
const googleCover = u => isGoogleCover(u) ? u.replace(/^http:/i, 'https:').replace(/&(edge|fife)=[^&]*/g, '') + '&fife=w600-h900' : (u || '').replace(/^http:/i, 'https:');
const googleSmall = u => u.replace(/&fife=[^&]*/, '');
/* Tamaño real de una imagen: null si no existe, 0 si tarda demasiado. */
const imageSize = url => new Promise(ok => { const i = new Image(), t = setTimeout(() => ok({ w: 0, h: 0 }), 7000), end = v => { clearTimeout(t); ok(v); }; i.onload = () => end({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => end(null); i.src = url; });
/* Las portadas de Google guardadas como enlace pasan a la versión grande. */
function fixCovers() { DB.write(DB.all('edition').filter(e => isGoogleCover(e.cover) && googleCover(e.cover) !== e.cover).map(e => DB.stamp({ ...e, cover: googleCover(e.cover) }))); }
const isbnOf = q => { const s = q.replace(/[\s-]/g, '').toUpperCase(); return /^(\d{9}[\dX]|97[89]\d{10})$/.test(s) ? s : ''; };

async function googleSearch(q) {
  const key = store.get('googleKey', '');
  const j = await getJSON(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=20&country=ES${key ? '&key=' + encodeURIComponent(key) : ''}`);
  return (j.items || []).map(x => {
    const v = x.volumeInfo || {}, ids = v.industryIdentifiers || [];
    return { title: v.title, authors: v.authors || [], publisher: v.publisher || '', year: (v.publishedDate || '').slice(0, 4), published: fullDate(v.publishedDate), pages: v.pageCount || '', isbn: (ids.find(i => i.type === 'ISBN_13') || ids.find(i => i.type === 'ISBN_10') || {}).identifier || '', language: lang(v.language), synopsis: v.description || '', cover: googleCover(v.imageLinks?.thumbnail) };
  });
}
async function olSearch(q) {
  const isbn = isbnOf(q);
  const fields = 'key,title,author_name,first_publish_year,cover_i,editions,editions.key,editions.title,editions.publisher,editions.publish_date,editions.language,editions.isbn,editions.cover_i,editions.number_of_pages';
  const j = await getJSON(`https://openlibrary.org/search.json?${isbn ? 'isbn=' + isbn : 'q=' + encodeURIComponent(q)}&lang=es&limit=15&fields=${fields}`);
  return (j.docs || []).map(d => {
    const e = d.editions?.docs?.[0] || {};
    return { title: e.title || d.title, authors: d.author_name || [], publisher: e.publisher?.[0] || '', year: String(e.publish_date?.[0] || d.first_publish_year || '').match(/\d{4}/)?.[0] || '', published: fullDate(e.publish_date?.[0]), pages: e.number_of_pages || '', isbn: isbn || e.isbn?.find(i => i.length === 13) || e.isbn?.[0] || '', language: lang(e.language?.[0]), cover: olCover(e.cover_i || d.cover_i), olKey: d.key };
  });
}
/* Apple Books: gratis y sin clave. Admite JSONP, que funciona desde cualquier web. */
function jsonp(url) {
  return new Promise((ok, ko) => {
    const name = 'mbcb' + Date.now() + Math.floor(Math.random() * 1e6), s = document.createElement('script');
    const end = () => { clearTimeout(t); s.remove(); window[name] = () => {}; };
    const t = setTimeout(() => { end(); ko(new Error('tiempo')); }, 12000);
    window[name] = data => { end(); ok(data); };
    s.onerror = () => { end(); ko(new Error('red')); };
    s.src = url + '&callback=' + name; document.head.append(s);
  });
}
async function appleSearch(q) {
  const isbn = isbnOf(q);
  const j = await jsonp(isbn ? `https://itunes.apple.com/lookup?isbn=${isbn}&country=es` : `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=es&media=ebook&limit=20`);
  return (j.results || []).map(x => ({ title: x.trackName, authors: list(String(x.artistName || '').replace(/ & /g, ', ')), publisher: '', year: String(x.releaseDate || '').slice(0, 4), published: fullDate(x.releaseDate), pages: '', isbn, language: '', synopsis: x.description || '', cover: (x.artworkUrl100 || '').replace(/\/\d+x\d+bb\./, '/600x900bb.'), source: 'Apple Books' }));
}
/* Consulta las tres fuentes; si una falla, sirven las otras. */
async function searchCatalog(q) {
  const isbn = isbnOf(q), names = ['Google Books', 'Open Library', 'Apple Books'];
  const res = await Promise.allSettled([googleSearch(isbn ? 'isbn:' + isbn : q), olSearch(q), appleSearch(q)]);
  if (res.every(r => r.status === 'rejected')) throw new Error('sin conexión');
  const seen = new Set();
  const results = res.flatMap((r, i) => (r.value || []).map(x => ({ ...x, source: names[i] }))).filter(x => {
    if (!x.title) return false;
    const k = x.isbn && x.source !== 'Apple Books' ? x.isbn : norm(x.title + x.publisher + x.year + x.source);
    return !seen.has(k) && seen.add(k);
  });
  const report = res.map((r, i) => `${names[i]}: ${r.status === 'fulfilled' ? r.value.length : /429|403/.test(r.reason?.message) ? (i ? 'no disponible' : store.get('googleKey', '') ? 'clave rechazada o sin cupo' : 'necesita tu clave gratuita (Perfil)') : 'sin respuesta'}`).join(' · ');
  return { results, report };
}
/* Separa los resultados que tienen todas las palabras buscadas (en título o autor) del resto. */
function rankResults(q, results) {
  if (isbnOf(q)) return { best: results, rest: [] };
  const split = s => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
  const skip = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'de', 'del', 'al', 'a', 'y', 'e', 'o', 'en', 'the', 'of', 'and']);
  const all = split(q), words = all.filter(w => !skip.has(w)), need = words.length ? words : all;
  const phrase = all.join(' ');
  const score = d => {
    const title = split(d.title).join(' ');
    return (title === phrase ? 8 : title.startsWith(phrase) ? 4 : 0) + (d.language === 'Español' || d.source === 'Apple Books' ? 2 : 0) + (d.cover ? 1 : 0);
  };
  const match = d => { const have = split(`${d.title} ${d.authors.join(' ')}`); return need.every(w => have.some(h => h.startsWith(w))); };
  const sorted = results.map((d, i) => [d, score(d), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0]);
  return { best: sorted.filter(match), rest: sorted.filter(d => !match(d)) };
}

async function searchEditions(work) {
  let key = work.olKey;
  if (!key) {
    const j = await getJSON(`https://openlibrary.org/search.json?title=${encodeURIComponent(work.title)}${work.authors?.[0] ? '&author=' + encodeURIComponent(work.authors[0]) : ''}&limit=1&fields=key`);
    key = j.docs?.[0]?.key;
  }
  const [ol, gb] = await Promise.allSettled([
    key ? getJSON(`https://openlibrary.org${key}/editions.json?limit=200`) : Promise.resolve({ entries: [] }),
    googleSearch(`intitle:"${work.title}"` + (work.authors?.[0] ? ` inauthor:"${work.authors[0]}"` : ''))
  ]);
  if (ol.status === 'rejected' && gb.status === 'rejected') throw new Error('sin conexión');
  const fromOL = (ol.value?.entries || []).map(e => ({ title: e.title, publisher: e.publishers?.[0] || '', year: String(e.publish_date || '').match(/\d{4}/)?.[0] || '', published: fullDate(e.publish_date), pages: e.number_of_pages || '', isbn: e.isbn_13?.[0] || e.isbn_10?.[0] || '', language: lang(e.languages?.[0]?.key?.split('/').pop()), cover: olCover(e.covers?.[0]) }));
  const rank = e => (e.language === 'Español' ? 4 : 0) + (e.cover ? 2 : 0) + (e.isbn ? 1 : 0);
  return { olKey: key, editions: [...(gb.value || []), ...fromOL].sort((a, b) => rank(b) - rank(a)) };
}

/* Reduce las fotos antes de guardarlas para no llenar el dispositivo. */
function shrinkImage(file, max = 700) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      // WebP ocupa bastante menos con la misma calidad; si el navegador no sabe crearlo, JPEG.
      const webp = c.toDataURL('image/webp', .8);
      ok(webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', .82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('No se ha podido leer la imagen')); };
    img.src = url;
  });
}

/* Convierte a WebP las portadas y fotos ya guardadas, sin cambiar su tamaño. Solo si así ocupan menos. */
const oldImage = v => typeof v === 'string' && /^data:image\/(jpe?g|png)/.test(v);
const oldImages = () => ['edition', 'copy', 'reading'].flatMap(t => DB.all(t)).filter(r => oldImage(r.cover) || oldImage(r.snapshot?.cover) || (r.photos || []).some(oldImage));
function toWebp(src) {
  return new Promise(ok => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      const out = c.toDataURL('image/webp', .8);
      ok(out.startsWith('data:image/webp') && out.length < src.length ? out : src);
    };
    img.onerror = () => ok(src);
    img.src = src;
  });
}
async function convertImages() {
  let saved = 0;
  const conv = async v => { if (!oldImage(v)) return v; const out = await toWebp(v); saved += v.length - out.length; return out; };
  for (const r of oldImages()) {
    const before = saved, next = {};
    if (r.cover) next.cover = await conv(r.cover);
    if (r.snapshot?.cover) next.snapshot = { ...r.snapshot, cover: await conv(r.snapshot.cover) };
    if (r.photos?.length) { next.photos = []; for (const p of r.photos) next.photos.push(await conv(p)); }
    // Se vuelve a leer por si el registro cambió mientras se convertía.
    if (saved > before && DB.get(r.id)) DB.put({ ...DB.get(r.id), ...next });
  }
  return saved;
}

/* Escáner de códigos de barras (ZXing, incluido en la app). */
async function startScanner(video, onCode) {
  if (!window.ZXing) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'zxing.min.js'; s.onload = ok; s.onerror = ko; document.head.append(s); });
  const reader = new ZXing.BrowserMultiFormatReader();
  await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video, res => {
    const code = res?.getText();
    if (code && /^97[89]\d{10}$/.test(code)) { reader.reset(); onCode(code); }
  });
  return () => reader.reset();
}

/* ---------- Sincronización con Supabase (opcional, plan gratuito) ---------- */
const Sync = {
  busy: false, timer: null, status: '',
  get cfg() { return store.get('sync', null); },
  set cfg(v) { store.set('sync', v); },
  async auth(url, key, body, grant) {
    const r = await fetch(`${url}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error_description || j.msg || 'No se ha podido iniciar sesión (' + r.status + ')'); e.status = r.status; throw e; }
    return { url, key, token: j.access_token, refresh: j.refresh_token, expires: Date.now() + (j.expires_in - 60) * 1000, user: j.user.id, email: j.user.email, since: 0 };
  },
  async login(url, key, email, password) {
    url = url.trim().replace(/\/(rest\/v1)?\/*$/, '');
    if (!/^https:\/\/|^http:\/\/(localhost|127\.)/.test(url)) throw new Error('La dirección debe empezar por https://');
    const prev = store.get('syncUser', null);
    const cfg = await this.auth(url, key.trim(), { email, password }, 'password');
    this.cfg = cfg;
    // Cuenta nueva o distinta: se sube todo lo que haya en este dispositivo.
    if (prev !== cfg.user) await DB.write([...DB.map.values()].map(r => ({ ...r, dirty: 1 })));
    store.set('syncUser', cfg.user);
    await this.run();
  },
  logout() { this.cfg = null; this.status = ''; },
  async token() {
    let c = this.cfg;
    if (Date.now() > c.expires) {
      const n = await this.auth(c.url, c.key, { refresh_token: c.refresh }, 'refresh_token');
      c = this.cfg = { ...n, since: c.since };
    }
    return c;
  },
  schedule() { if (!this.cfg) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 2500); },
  async run() {
    if (!this.cfg || this.busy || !navigator.onLine) return;
    this.busy = true;
    try {
      const c = await this.token();
      const base = c.url + '/rest/v1/records';
      const headers = { apikey: c.key, Authorization: 'Bearer ' + c.token, 'Content-Type': 'application/json' };
      // 1) Bajar cambios (con 5 s de margen). Gana siempre la modificación más reciente.
      let changed = 0, cursor = c.since ? new Date(c.since - 5000).toISOString() : '1970-01-01T00:00:00Z', since = c.since || 0, offset = 0;
      for (;;) {
        const rows = await getJSON(`${base}?select=data,synced_at&synced_at=gt.${encodeURIComponent(cursor)}&order=synced_at.asc,id.asc&limit=200&offset=${offset}`, { headers });
        const incoming = rows.map(x => ({ ...x.data, dirty: 0 })).filter(r => !DB.map.has(r.id) || DB.map.get(r.id).updatedAt < r.updatedAt);
        await DB.write(incoming); changed += incoming.length;
        rows.forEach(x => since = Math.max(since, Date.parse(x.synced_at)));
        if (rows.length < 200) break;
        offset += rows.length;
      }
      // 2) Subir lo pendiente
      const dirty = [...DB.map.values()].filter(r => r.dirty);
      for (let i = 0; i < dirty.length; i += 40) {
        const batch = dirty.slice(i, i + 40);
        const res = await fetch(base + '?on_conflict=user_id,id', { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(batch.map(({ dirty, ...data }) => ({ user_id: c.user, id: data.id, updated_at: data.updatedAt, data }))) });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        await DB.write(batch.filter(r => DB.map.get(r.id) === r).map(r => ({ ...r, dirty: 0 })));
      }
      this.cfg = { ...this.cfg, since };
      this.status = 'Sincronizado a las ' + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
      if (changed) { fillRatings(); fillDates(); fixPages(); fixCovers(); migrateCollab(); }
      if (changed && !document.activeElement?.matches('#view input, #view textarea, #view select')) App.refresh();
    } catch (e) {
      this.status = e.status === 400 ? 'La sesión ha caducado: desconecta y vuelve a entrar.' : 'Sin sincronizar (se reintentará). ¿Está pausado el proyecto de Supabase o no hay conexión?';
    } finally {
      this.busy = false;
      const el = $('#syncStatus'); if (el) el.textContent = this.status;
    }
  }
};
