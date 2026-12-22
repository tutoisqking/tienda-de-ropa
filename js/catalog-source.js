/*!
 * VIP Shop — Capa de datos del catálogo (Google Sheets como CMS + fallback demo)
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │  ÚNICA CONSTANTE A EDITAR: pega aquí el link CSV de tu hoja publicada │
 * │  (Archivo → Compartir → Publicar en la Web → CSV).                    │
 * │  Vacío = modo DEMO con /data/productos_demo.json                      │
 * └──────────────────────────────────────────────────────────────────────┘
 */
const SHEET_CSV_URL = '';

(function (root) {
  'use strict';

  var BASE_PATH = (root.VIP_CONFIG && typeof root.VIP_CONFIG.basePath === 'string')
    ? root.VIP_CONFIG.basePath.replace(/\/+$/, '')
    : '/tienda-de-ropa';
  var DEMO_JSON_URL = BASE_PATH + '/data/productos_demo.json';
  var CACHE_KEY = 'vipshop_catalog_csv_v1';
  var FETCH_TIMEOUT_MS = 9000;

  var COLUMNS = ['orden', 'id', 'nombre', 'categoria', 'precio', 'precio_anterior', 'tallas', 'colores',
    'estado', 'destacado', 'visible', 'imagen_url', 'imagenes_extra', 'descripcion', 'material'];

  var CATEGORY_ORDER = ['Playeras', 'Camisas', 'Pantalones', 'Chamarras', 'Calzado', 'Accesorios'];
  var SIZE_ORDER = ['XXS', 'XS', 'CH', 'S', 'M', 'MD', 'L', 'G', 'XL', 'XXL', 'XXXL', 'UNICA', 'UNICO'];

  /* ---------- utilidades de texto ---------- */
  function strip(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function norm(s) { return strip(s).toLowerCase().trim(); }
  function slugify(s) {
    return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function yes(v) { return ['si', 'sí', 'yes', 'true', '1', 'x'].indexOf(norm(v)) !== -1 || norm(v) === 'si'; }
  function isNo(v) { return ['no', 'false', '0', 'n'].indexOf(norm(v)) !== -1; }

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var firstLine = text.split(/\r?\n/, 1)[0] || '';
    var delim = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';
    var rows = [], row = [], field = '', inQ = false, i = 0, c;
    while (i < text.length) {
      c = text[i];
      if (inQ) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQ = false; i++; continue;
        }
        field += c; i++; continue;
      }
      if (c === '"') { inQ = true; i++; continue; }
      if (c === delim) { row.push(field); field = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += c; i++;
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  }

  function csvToObjects(text) {
    var rows = parseCSV(text);
    if (!rows.length) return [];
    var headers = rows[0].map(function (h) { return norm(h).replace(/[\s-]+/g, '_'); });
    return rows.slice(1).map(function (r) {
      var o = {};
      headers.forEach(function (h, idx) { if (h) o[h] = r[idx] == null ? '' : r[idx]; });
      return o;
    });
  }

  /* ---------- normalización de filas ---------- */
  function toNumber(v) {
    if (v == null) return null;
    var s = String(v).replace(/[^0-9.,-]/g, '');
    if (!s) return null;
    // "1,299.50" -> 1299.50 ; "1.299,50" -> 1299.50 ; "1299,50" -> 1299.50
    if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (s.indexOf(',') !== -1) {
      var parts = s.split(',');
      s = (parts.length === 2 && parts[1].length <= 2) ? parts[0] + '.' + parts[1] : s.replace(/,/g, '');
    }
    var n = parseFloat(s);
    return isFinite(n) && n > 0 ? n : null;
  }

  function splitList(v) {
    if (Array.isArray(v)) return v.map(function (x) { return String(x).trim(); }).filter(Boolean);
    return String(v == null ? '' : v).split(/\s*[|;,]\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
  }

  function normalizeEstado(v) {
    var s = norm(v).replace(/[\s-]+/g, '_');
    if (s === 'agotado' || s === 'agotada' || s === 'sin_stock') return 'agotado';
    if (s === 'pocas_piezas' || s === 'pocas' || s === 'ultimas_piezas' || s === 'ultimas') return 'pocas_piezas';
    return 'disponible';
  }

  /** Convierte links de Google Drive a un link de imagen directa; bloquea esquemas peligrosos. */
  function normalizeImageUrl(u) {
    u = String(u == null ? '' : u).trim();
    if (!u) return '';
    var m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/) ||
            u.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?(?:[^#]*&)?id=([\w-]+)/);
    if (m) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1200';
    if (/^https?:\/\//i.test(u)) return u;
    if (u.charAt(0) === '/') {
      if (BASE_PATH && u.indexOf(BASE_PATH + '/') !== 0 && /^\/(?:assets|data)\//i.test(u)) return BASE_PATH + u;
      return u;
    }
    if (/^[\w.\-\/]+\.(jpe?g|png|webp|avif|gif)$/i.test(u)) return BASE_PATH + '/' + u.replace(/^\.?\//, '');
    return '';
  }

  function canonicalCategory(v) {
    var key = norm(v).replace(/s$/, '');
    for (var i = 0; i < CATEGORY_ORDER.length; i++) {
      if (norm(CATEGORY_ORDER[i]).replace(/s$/, '') === key) return CATEGORY_ORDER[i];
    }
    var t = String(v || '').trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Otros';
  }

  function normalizeRows(rawRows) {
    var seen = {};
    var out = [];
    (rawRows || []).forEach(function (raw, idx) {
      var r = {};
      Object.keys(raw || {}).forEach(function (k) { r[norm(k).replace(/[\s-]+/g, '_')] = raw[k]; });
      var nombre = String(r.nombre || '').trim();
      if (!nombre) return;                                  // fila vacía
      if (isNo(r.visible)) return;                          // visible = no → oculta
      var id = slugify(r.id || nombre) || ('prenda-' + (idx + 1));
      if (seen[id]) { seen[id]++; id = id + '-' + seen[id]; } else { seen[id] = 1; }
      var ordenNum = parseFloat(String(r.orden == null ? '' : r.orden).replace(',', '.'));
      out.push({
        orden: isFinite(ordenNum) ? ordenNum : 9999,
        id: id,
        nombre: nombre,
        categoria: canonicalCategory(r.categoria),
        precio: toNumber(r.precio),
        precioAnterior: toNumber(r.precio_anterior),
        tallas: splitList(r.tallas),
        colores: splitList(r.colores),
        estado: normalizeEstado(r.estado),
        destacado: yes(r.destacado),
        imagen: normalizeImageUrl(r.imagen_url),
        extras: splitList(String(r.imagenes_extra || '').replace(/\s+/g, ' ').replace(/\s*(?=https?:\/\/)/g, '|')).map(normalizeImageUrl).filter(Boolean),
        descripcion: String(r.descripcion || '').trim(),
        material: String(r.material || '').trim(),
        fila: idx
      });
    });
    // precio_anterior solo cuenta si es mayor al precio vigente
    out.forEach(function (p) { if (p.precioAnterior && p.precio && p.precioAnterior <= p.precio) p.precioAnterior = null; });
    return sortProducts(out, 'destacados');
  }

  /* ---------- orden / filtros ---------- */
  function sortProducts(list, mode) {
    var a = list.slice();
    var byOrder = function (x, y) {
      if (x.orden !== y.orden) return x.orden - y.orden;
      if (x.destacado !== y.destacado) return x.destacado ? -1 : 1;   // empate: destacados primero
      return x.fila - y.fila;
    };
    var price = function (p, dir) { return p.precio == null ? (dir > 0 ? Infinity : -Infinity) : p.precio; };
    if (mode === 'menor-precio') a.sort(function (x, y) { return (price(x, 1) - price(y, 1)) || byOrder(x, y); });
    else if (mode === 'mayor-precio') a.sort(function (x, y) { return (price(y, -1) - price(x, -1)) || byOrder(x, y); });
    else if (mode === 'novedades') a.sort(function (x, y) { return y.fila - x.fila; });  // últimas filas de la hoja = más nuevas
    else a.sort(byOrder);
    return a;
  }

  function filterProducts(list, f) {
    f = f || {};
    var q = norm(f.q || '');
    var cat = norm(f.categoria || '');
    var talla = norm(f.talla || '');
    return list.filter(function (p) {
      if (f.soloDisponibles && p.estado === 'agotado') return false;
      if (cat && norm(p.categoria) !== cat) return false;
      if (talla && !p.tallas.some(function (t) { return norm(t) === talla; })) return false;
      if (q) {
        var hay = norm([p.nombre, p.categoria, p.material].join(' '));
        if (!q.split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; })) return false;
      }
      return true;
    });
  }

  function allSizes(list) {
    var map = {};
    list.forEach(function (p) { p.tallas.forEach(function (t) { map[norm(t)] = map[norm(t)] || t; }); });
    var arr = Object.keys(map).map(function (k) { return map[k]; });
    var rank = function (t) {
      var u = strip(t).toUpperCase();
      var i = SIZE_ORDER.indexOf(u);
      if (i !== -1) return [0, i];
      var n = parseFloat(t);
      return isFinite(n) ? [1, n] : [2, 0];
    };
    arr.sort(function (a, b) {
      var ra = rank(a), rb = rank(b);
      return ra[0] - rb[0] || ra[1] - rb[1] || String(a).localeCompare(String(b));
    });
    return arr;
  }

  function categoriesWithCount(list) {
    var counts = {};
    list.forEach(function (p) { counts[p.categoria] = (counts[p.categoria] || 0) + 1; });
    var known = CATEGORY_ORDER.filter(function (c) { return counts[c]; });
    var extra = Object.keys(counts).filter(function (c) { return CATEGORY_ORDER.indexOf(c) === -1; }).sort();
    return known.concat(extra).map(function (c) { return { nombre: c, total: counts[c] }; });
  }

  /* ---------- precio y WhatsApp ---------- */
  function formatPrice(n) {
    if (n == null) return '';
    var hasCents = Math.round(n * 100) % 100 !== 0;
    return '$' + n.toLocaleString('es-MX', { minimumFractionDigits: hasCents ? 2 : 0, maximumFractionDigits: 2 });
  }

  /** Mensaje exacto solicitado por el cliente. */
  function buildWhatsAppMessage(p, talla, color) {
    if (p.estado === 'agotado') {
      var extra = [];
      if (talla) extra.push('talla ' + talla);
      if (color) extra.push('color ' + color);
      return 'Hola VIP Shop, vi ' + p.nombre + ' en el catálogo y está agotada. ¿Va a volver a llegar?' +
        (extra.length ? ' Me interesa en ' + extra.join(', ') + '.' : '');
    }
    var parts = ['me interesa ' + p.nombre];
    if (talla) parts.push('talla ' + talla);
    if (color) parts.push('color ' + color);
    var msg = 'Hola VIP Shop, ' + parts.join(', ');
    if (p.precio != null) msg += ' (' + formatPrice(p.precio) + ' MXN)';
    return msg + '. ¿Aún la tienen disponible?';
  }

  function buildWhatsAppUrl(number10, message) {
    var n = String(number10 || '').replace(/\D/g, '');
    if (n.length === 10) n = '52' + n;
    return 'https://wa.me/' + n + '?text=' + encodeURIComponent(message);
  }

  /* ---------- carga ---------- */
  function fetchWithTimeout(url, opts) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, FETCH_TIMEOUT_MS) : null;
    opts = opts || {};
    if (ctl) opts.signal = ctl.signal;
    return fetch(url, opts).finally(function () { if (timer) clearTimeout(timer); });
  }

  function readCache() {
    try { return localStorage.getItem(CACHE_KEY) || ''; } catch (e) { return ''; }
  }
  function writeCache(csv) {
    try { localStorage.setItem(CACHE_KEY, csv); } catch (e) { /* modo privado: ignorar */ }
  }

  /**
   * Devuelve { products, source: 'demo' | 'sheet' | 'cache', demo: boolean, aviso: string }
   * Lanza Error si hay SHEET_CSV_URL pero no se pudo leer ni hay copia guardada.
   */
  function loadCatalog() {
    var url = (typeof SHEET_CSV_URL === 'string' ? SHEET_CSV_URL : '').trim();
    if (!url) {
      return fetchWithTimeout(DEMO_JSON_URL).then(function (r) {
        if (!r.ok) throw new Error('No se pudo leer el catálogo demo');
        return r.json();
      }).then(function (json) {
        var rows = Array.isArray(json) ? json : (json.productos || []);
        return { products: normalizeRows(rows), source: 'demo', demo: true, aviso: json._aviso || 'Datos ilustrativos / Web Demo' };
      });
    }
    return fetchWithTimeout(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (csv) {
      if (!/nombre/i.test(csv.slice(0, 600))) throw new Error('La hoja publicada no parece ser el catálogo (falta la columna "nombre")');
      writeCache(csv);
      return { products: normalizeRows(csvToObjects(csv)), source: 'sheet', demo: false, aviso: '' };
    }).catch(function (err) {
      var cached = readCache();
      if (cached) {
        return { products: normalizeRows(csvToObjects(cached)), source: 'cache', demo: false, aviso: 'Mostrando la última versión guardada del catálogo.' };
      }
      throw err;
    });
  }

  var api = {
    SHEET_CSV_URL: SHEET_CSV_URL,
    COLUMNS: COLUMNS,
    CATEGORY_ORDER: CATEGORY_ORDER,
    parseCSV: parseCSV, csvToObjects: csvToObjects, normalizeRows: normalizeRows,
    sortProducts: sortProducts, filterProducts: filterProducts, allSizes: allSizes, categoriesWithCount: categoriesWithCount,
    formatPrice: formatPrice, buildWhatsAppMessage: buildWhatsAppMessage, buildWhatsAppUrl: buildWhatsAppUrl,
    normalizeImageUrl: normalizeImageUrl, loadCatalog: loadCatalog, norm: norm
  };
  root.VIPCatalog = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
