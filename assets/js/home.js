/* VIP Shop — Inicio: prendas destacadas y conteo por categoría */
(function () {
  'use strict';
  var C = window.VIPCatalog, UI = window.VIPUI, cfg = window.VIP_CONFIG || {};
  var base = (typeof cfg.basePath === 'string' ? cfg.basePath : '/tienda-de-ropa').replace(/\/+$/, '');
  var box = document.getElementById('featured');
  if (!C || !UI || !box) return;

  C.loadCatalog().then(function (res) {
    var list = res.products;
    var feat = list.filter(function (p) { return p.destacado && p.estado !== 'agotado'; }).slice(0, 6);
    if (feat.length < 4) {   // completa con las siguientes disponibles si hay pocas destacadas
      list.forEach(function (p) { if (feat.length < 4 && p.estado !== 'agotado' && feat.indexOf(p) === -1) feat.push(p); });
    }
    var cards = feat.map(function (p) { return UI.createCard(p, base + '/catalogo/#producto=' + encodeURIComponent(p.id)); });
    box.replaceChildren.apply(box, cards);
    UI.animateIn(cards);
    if (UI.refreshMotion) UI.refreshMotion();

    var counts = {};
    C.categoriesWithCount(list).forEach(function (c) { counts[c.nombre] = c.total; });
    document.querySelectorAll('[data-count]').forEach(function (n) {
      var t = counts[n.getAttribute('data-count')] || 0;
      if (!t) { var li = n.closest('li'); if (li) li.hidden = true; return; }
      n.textContent = t + (t === 1 ? ' prenda' : ' prendas');
    });
  }).catch(function () {
    var p = document.createElement('p');
    p.className = 'note';
    p.textContent = 'No pudimos cargar las prendas ahora. Entra al catálogo o escríbenos por WhatsApp.';
    box.replaceChildren(p);
  });
})();
