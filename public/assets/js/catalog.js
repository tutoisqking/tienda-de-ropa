/* VIP Shop — Catálogo: filtros combinables, buscador, modal de producto, #producto=id y mensaje de WhatsApp */
(function () {
  'use strict';
  var C = window.VIPCatalog, UI = window.VIPUI, cfg = window.VIP_CONFIG || {};
  if (!C || !UI) return;

  var $ = function (id) { return document.getElementById(id); };
  var grid = $('grid'), emptyBox = $('empty'), errorBox = $('error'), countEl = $('count'), clearBtn = $('clear-filters');
  var qEl = $('q'), tallaEl = $('talla'), ordenEl = $('orden'), dispEl = $('solo-disp'), chipsEl = $('cat-chips');
  var dlg = $('pdp');

  var products = [], byId = {}, loaded = false, current = null, lastFocus = null;
  var state = { q: '', categoria: '', talla: '', soloDisponibles: false, orden: 'destacados' };

  var ESTADO_LABEL = { disponible: 'Disponible', pocas_piezas: 'Últimas piezas', agotado: 'Agotado' };
  var COLOR_HEX = { negro: '#141413', blanco: '#ffffff', hueso: '#ece5d6', crema: '#efe6d2', arena: '#d6bf99', beige: '#d9c7a6', gris: '#8d8b86', azul: '#3f6c9e', 'azul cielo': '#9fc3e2', indigo: '#26344f', oliva: '#6b6a3a', verde: '#3f6b4a', cafe: '#5a3a26', rojo: '#b5402a', vino: '#6a1f2b', rosa: '#e3a3ae', amarillo: '#e2b93b', naranja: '#d9772b', caqui: '#a8946a', camel: '#b98a55' };

  /* ---------- URL (filtros compartibles) ---------- */
  function readQuery() {
    var sp = new URLSearchParams(location.search);
    state.q = sp.get('q') || '';
    state.talla = sp.get('talla') || '';
    state.soloDisponibles = sp.get('disp') === '1';
    state.orden = ['destacados', 'menor-precio', 'mayor-precio', 'novedades'].indexOf(sp.get('orden')) !== -1 ? sp.get('orden') : 'destacados';
    state.categoria = sp.get('categoria') || '';
  }
  function writeQuery() {
    var sp = new URLSearchParams();
    if (state.q) sp.set('q', state.q);
    if (state.categoria) sp.set('categoria', C.norm(state.categoria));
    if (state.talla) sp.set('talla', state.talla);
    if (state.soloDisponibles) sp.set('disp', '1');
    if (state.orden !== 'destacados') sp.set('orden', state.orden);
    var qs = sp.toString();
    history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }

  /* ---------- filtros ---------- */
  function hasFilters() { return !!(state.q || state.categoria || state.talla || state.soloDisponibles); }

  function buildControls() {
    var cats = C.categoriesWithCount(products);
    var all = [{ nombre: '', label: 'Todos' }].concat(cats.map(function (c) { return { nombre: c.nombre, label: c.nombre }; }));
    // categoría de la URL → nombre canónico
    if (state.categoria) {
      var key = C.norm(state.categoria).replace(/s$/, '');
      var hit = cats.filter(function (c) { return C.norm(c.nombre).replace(/s$/, '') === key; })[0];
      state.categoria = hit ? hit.nombre : '';
    }
    chipsEl.replaceChildren.apply(chipsEl, all.map(function (c) {
      var b = UI.el('button', 'chipbtn', c.label);
      b.type = 'button'; b.setAttribute('data-cat', c.nombre);
      b.addEventListener('click', function () { state.categoria = c.nombre; apply(); });
      return b;
    }));
    var opts = [new Option('Todas', '')].concat(C.allSizes(products).map(function (t) { return new Option(t, t); }));
    tallaEl.replaceChildren.apply(tallaEl, opts);
    if (state.talla && !C.allSizes(products).some(function (t) { return C.norm(t) === C.norm(state.talla); })) state.talla = '';
    qEl.value = state.q; tallaEl.value = state.talla; ordenEl.value = state.orden; dispEl.checked = state.soloDisponibles;
  }

  function syncControls() {
    chipsEl.querySelectorAll('.chipbtn').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-cat') === state.categoria));
    });
  }

  var firstRender = true;
  function apply() {
    syncControls(); writeQuery();
    var list = C.sortProducts(C.filterProducts(products, state), state.orden);
    var cards = list.map(function (p) { return UI.createCard(p, '#producto=' + encodeURIComponent(p.id)); });
    grid.replaceChildren.apply(grid, cards);
    grid.hidden = list.length === 0;
    emptyBox.hidden = list.length !== 0;
    countEl.textContent = list.length + (list.length === 1 ? ' prenda' : ' prendas') + (hasFilters() ? ' con tus filtros' : '');
    clearBtn.hidden = !hasFilters();
    if (!firstRender) UI.animateIn(cards); firstRender = false;
  }

  function clearAll() {
    state.q = ''; state.categoria = ''; state.talla = ''; state.soloDisponibles = false;
    qEl.value = ''; tallaEl.value = ''; dispEl.checked = false;
    apply();
  }

  qEl.addEventListener('input', function () { state.q = qEl.value.trim(); apply(); });
  tallaEl.addEventListener('change', function () { state.talla = tallaEl.value; apply(); });
  ordenEl.addEventListener('change', function () { state.orden = ordenEl.value; apply(); });
  dispEl.addEventListener('change', function () { state.soloDisponibles = dispEl.checked; apply(); });
  clearBtn.addEventListener('click', clearAll);
  $('empty-clear').addEventListener('click', clearAll);
  $('retry').addEventListener('click', function () { init(); });

  /* ---------- grid: abrir modal ---------- */
  grid.addEventListener('click', function (e) {
    var a = e.target.closest('a.card');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    var p = byId[a.getAttribute('data-id')];
    if (p) openProduct(p, true);
  });

  /* ---------- modal ---------- */
  var elImg = $('pdp-img'), elThumbs = $('pdp-thumbs'), elBadge = $('pdp-badge'), elSizes = $('pdp-sizes'), elColors = $('pdp-colors');
  var elWa = $('pdp-wa'), elHint = $('pdp-hint'), elMain = dlg.querySelector('.pdp__main');
  var sel = { talla: '', color: '' };

  function colorHex(name) {
    var k = C.norm(name);
    if (COLOR_HEX[k]) return COLOR_HEX[k];
    var keys = Object.keys(COLOR_HEX);
    for (var i = 0; i < keys.length; i++) if (k.indexOf(keys[i]) !== -1) return COLOR_HEX[keys[i]];
    return '';
  }

  function choice(name, value, checked, withSwatch) {
    var lab = UI.el('label', 'choice');
    var inp = document.createElement('input');
    inp.type = 'radio'; inp.name = name; inp.value = value; inp.checked = checked;
    var span = UI.el('span');
    if (withSwatch) {
      var hex = colorHex(value);
      if (hex) { var sw = UI.el('i', 'swatch'); sw.style.background = hex; span.appendChild(sw); }
    }
    span.appendChild(document.createTextNode(value));
    lab.appendChild(inp); lab.appendChild(span);
    inp.addEventListener('change', function () {
      sel[name] = value; updateCta(); elHint.textContent = '';
    });
    return lab;
  }

  function setMainImage(src, alt) {
    elImg.src = src || ''; elImg.alt = alt || '';
    elImg.referrerPolicy = 'no-referrer';
    elImg.style.visibility = src ? '' : 'hidden';
  }

  function missingSelection() {
    if (!current || current.estado === 'agotado') return '';
    if (current.tallas.length && !sel.talla) return 'talla';
    if (current.colores.length && !sel.color) return 'color';
    return '';
  }

  function updateCta() {
    var p = current;
    var msg = C.buildWhatsAppMessage(p, sel.talla, sel.color);
    elWa.href = C.buildWhatsAppUrl(cfg.whatsapp10, msg);
    elWa.textContent = p.estado === 'agotado' ? 'Preguntar si vuelve a llegar' : 'Apartar / Preguntar por WhatsApp';
    var m = missingSelection();
    if (m && !elHint.textContent) elHint.textContent = '';
    elWa.setAttribute('data-missing', m);
  }

  function fill(p) {
    current = p; sel.talla = ''; sel.color = '';
    var imgs = [p.imagen].concat(p.extras).filter(Boolean);
    setMainImage(imgs[0], p.nombre);
    elMain.classList.toggle('is-soldout', p.estado === 'agotado');
    elThumbs.replaceChildren();
    if (imgs.length > 1) {
      imgs.forEach(function (src, i) {
        var b = UI.el('button', 'thumb'); b.type = 'button';
        b.setAttribute('aria-label', 'Ver foto ' + (i + 1) + ' de ' + imgs.length);
        b.setAttribute('aria-current', String(i === 0));
        var im = document.createElement('img'); im.src = src; im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer';
        b.appendChild(im);
        b.addEventListener('click', function () {
          setMainImage(src, p.nombre + ' (foto ' + (i + 1) + ')');
          elThumbs.querySelectorAll('.thumb').forEach(function (t) { t.setAttribute('aria-current', 'false'); });
          b.setAttribute('aria-current', 'true');
        });
        elThumbs.appendChild(b);
      });
    }
    var badge = UI.badgeFor(p);
    elBadge.hidden = !badge;
    if (badge) { elBadge.className = badge.className; elBadge.textContent = badge.textContent; }

    $('pdp-cat').textContent = p.categoria;
    $('pdp-title').textContent = p.nombre;
    $('pdp-price').textContent = p.precio != null ? C.formatPrice(p.precio) : 'Consultar precio';
    var old = $('pdp-old');
    old.hidden = !p.precioAnterior;
    old.textContent = p.precioAnterior ? C.formatPrice(p.precioAnterior) : '';
    var desc = $('pdp-desc'); desc.textContent = p.descripcion; desc.hidden = !p.descripcion;

    // tallas y colores (si solo hay una opción, queda elegida)
    $('pdp-sizes-wrap').hidden = p.tallas.length === 0;
    elSizes.replaceChildren.apply(elSizes, p.tallas.map(function (t) { return choice('talla', t, p.tallas.length === 1, false); }));
    $('pdp-colors-wrap').hidden = p.colores.length === 0;
    elColors.replaceChildren.apply(elColors, p.colores.map(function (c) { return choice('color', c, p.colores.length === 1, true); }));
    if (p.tallas.length === 1) sel.talla = p.tallas[0];
    if (p.colores.length === 1) sel.color = p.colores[0];

    var st = $('pdp-estado'); st.replaceChildren();
    var pill = UI.el('span', 'pill-state', ESTADO_LABEL[p.estado]); pill.setAttribute('data-estado', p.estado); st.appendChild(pill);
    var p2 = $('pdp-price2'); p2.replaceChildren();
    p2.appendChild(document.createTextNode(p.precio != null ? C.formatPrice(p.precio) + ' MXN' : 'Consultar por WhatsApp'));
    if (p.precioAnterior) p2.appendChild(UI.el('s', null, C.formatPrice(p.precioAnterior)));
    $('pdp-mat').textContent = p.material; $('pdp-mat-row').hidden = !p.material;

    elHint.textContent = p.estado === 'agotado'
      ? 'Está agotada. Escríbenos y te avisamos si vuelve a llegar.'
      : (p.tallas.length || p.colores.length ? 'Elige ' + [p.tallas.length > 1 ? 'talla' : '', p.colores.length > 1 ? 'color' : ''].filter(Boolean).join(' y ') + ' para armar tu mensaje.' : '');
    if (p.estado !== 'agotado' && !missingSelection()) elHint.textContent = '';
    dlg.querySelector('.pdp__sheet').scrollTop = 0;
    $('pdp-title').parentNode.scrollTop = 0;
    updateCta();
  }

  function productUrl(p) { return location.origin + location.pathname + '#producto=' + encodeURIComponent(p.id); }

  function openProduct(p, pushHash) {
    if (dlg.open && current && current.id === p.id) return;
    if (!dlg.open) lastFocus = document.activeElement;
    fill(p);
    if (pushHash) history.pushState({ pdp: 1 }, '', '#producto=' + encodeURIComponent(p.id));
    if (!dlg.open) {
      dlg.showModal();
      document.documentElement.classList.add('modal-open');
      requestAnimationFrame(function () { requestAnimationFrame(function () { dlg.classList.add('is-in'); }); });
    }
    document.title = p.nombre + ' | VIP Shop';
  }

  var origTitle = document.title;
  function hideDialog() {
    if (!dlg.open) return;
    dlg.classList.remove('is-in');
    document.documentElement.classList.remove('modal-open');
    document.title = origTitle;
    var done = false;
    var finish = function () {
      if (done) return; done = true;
      if (dlg.open) dlg.close();
      current = null;
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    };
    dlg.querySelector('.pdp__sheet').addEventListener('transitionend', finish, { once: true });
    setTimeout(finish, 420);
  }

  function closeProduct() {
    if (history.state && history.state.pdp) { history.back(); return; }   // popstate cierra
    history.replaceState(null, '', location.pathname + location.search);
    hideDialog();
  }

  function idFromHash() {
    var m = location.hash.match(/^#producto=(.+)$/);
    if (!m) return '';
    try { return decodeURIComponent(m[1]); } catch (e) { return ''; }
  }

  function syncFromHash() {
    if (!loaded) return;
    var id = idFromHash();
    if (!id) { hideDialog(); return; }
    var p = byId[id];
    if (p) { openProduct(p, false); return; }
    hideDialog();
    history.replaceState(null, '', location.pathname + location.search);
    UI.toast('Esa prenda ya no está en el catálogo.');
  }
  window.addEventListener('hashchange', syncFromHash);
  window.addEventListener('popstate', syncFromHash);

  $('pdp-close').addEventListener('click', closeProduct);
  dlg.addEventListener('click', function (e) { if (e.target === dlg) closeProduct(); });
  dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeProduct(); });

  // WhatsApp: exige talla/color cuando la prenda los tiene
  elWa.addEventListener('click', function (e) {
    var m = missingSelection();
    if (!m) return;
    e.preventDefault();
    elHint.textContent = m === 'talla' ? 'Elige tu talla para armar el mensaje.' : 'Elige tu color para armar el mensaje.';
    var box = $(m === 'talla' ? 'pdp-sizes-wrap' : 'pdp-colors-wrap');
    box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
  });

  $('pdp-copy').addEventListener('click', function () {
    if (!current) return;
    var url = productUrl(current);
    var ok = function () { UI.toast('¡Link copiado!'); };
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = url; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (err) { UI.toast(url); }
      ta.remove();
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(ok, fallback);
    else fallback();
  });

  /* ---------- carga ---------- */
  function init() {
    errorBox.hidden = true;
    countEl.textContent = 'Cargando prendas…';
    C.loadCatalog().then(function (res) {
      products = res.products; byId = {};
      products.forEach(function (p) { byId[p.id] = p; });
      loaded = true;
      var note = $('demo-note');
      if (res.demo) { note.hidden = false; note.textContent = 'Web Demo · datos ilustrativos. El catálogo real se conecta con una hoja de Google Sheets.'; }
      else if (res.aviso) { note.hidden = false; note.textContent = res.aviso; }
      readQuery(); buildControls(); apply();
      syncFromHash();
    }).catch(function () {
      loaded = false; grid.hidden = true; emptyBox.hidden = true; errorBox.hidden = false;
      countEl.textContent = '';
    });
  }
  init();
})();
