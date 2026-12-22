/* VIP Shop — comportamiento compartido: header, menú móvil, horario vivo, toast, motion (GSAP) y tarjetas */
(function () {
  'use strict';
  var doc = document.documentElement;
  var cfg = window.VIP_CONFIG || {};

  /* ---------- header ---------- */
  var header = document.getElementById('site-header');
  function onScroll() { if (header) header.classList.toggle('is-scrolled', window.scrollY > 40); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- menú móvil ---------- */
  var burger = document.getElementById('burger');
  function setMenu(open) {
    if (!burger) return;
    if (open && header) doc.style.setProperty('--nav-top', Math.round(header.getBoundingClientRect().bottom) + 'px');
    document.body.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
  }
  if (burger) {
    burger.addEventListener('click', function () { setMenu(burger.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
    document.querySelectorAll('#site-nav a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    window.matchMedia('(min-width:960px)').addEventListener('change', function () { setMenu(false); });
  }

  /* ---------- toast ---------- */
  var toastTimer;
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    var dlg = document.querySelector('dialog[open]');
    var parent = dlg || document.body;
    if (t.parentNode !== parent) parent.appendChild(t);
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2600);
  }

  /* ---------- horario vivo ---------- */
  function nowInZone() {
    var tz = cfg.zonaHoraria || 'America/Chihuahua';
    var parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    var get = function (t) { return parts.filter(function (p) { return p.type === t; })[0].value; };
    var dow = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[get('weekday')];
    return { dow: dow, min: parseInt(get('hour'), 10) * 60 + parseInt(get('minute'), 10) };
  }
  function toMin(hhmm) { var p = hhmm.split(':'); return parseInt(p[0], 10) * 60 + parseInt(p[1], 10); }
  function slotFor(dow) {
    var h = cfg.horario || [];
    for (var i = 0; i < h.length; i++) if (h[i].dow.indexOf(dow) !== -1) return h[i];
    return null;
  }
  function openStatus() {
    if (!cfg.horario) return null;
    var n = nowInZone(), slot = slotFor(n.dow);
    if (slot && n.min >= toMin(slot.abre) && n.min < toMin(slot.cierra)) {
      return { open: true, text: 'Abierto ahora · cierra a las ' + slot.cierra };
    }
    if (slot && n.min < toMin(slot.abre)) return { open: false, text: 'Cerrado ahora · abre hoy a las ' + slot.abre };
    for (var i = 1; i <= 7; i++) {
      var s = slotFor((n.dow + i) % 7);
      if (s) return { open: false, text: 'Cerrado ahora · abre ' + (i === 1 ? 'mañana' : 'el ' + ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][(n.dow + i) % 7]) + ' a las ' + s.abre };
    }
    return null;
  }
  function paintOpenNow() {
    var st;
    try { st = openStatus(); } catch (e) { st = null; }
    document.querySelectorAll('[data-open-now]').forEach(function (box) {
      if (!st) { box.hidden = true; return; }
      box.classList.toggle('is-open', st.open);
      box.querySelector('[data-open-text]').textContent = st.text + (cfg.demo ? ' (horario demo)' : '');
    });
  }
  paintOpenNow();
  setInterval(paintOpenNow, 60000);

  /* ---------- tarjeta de producto (DOM seguro: nunca innerHTML con datos de la hoja) ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function priceBlock(p, cls) {
    var wrap = el('span', cls);
    var C = window.VIPCatalog;
    wrap.appendChild(document.createTextNode(p.precio != null ? C.formatPrice(p.precio) : 'Consultar precio'));
    if (p.precioAnterior) {
      var s = el('s', null, C.formatPrice(p.precioAnterior));
      s.setAttribute('aria-label', 'precio anterior ' + C.formatPrice(p.precioAnterior));
      wrap.appendChild(s);
    }
    return wrap;
  }
  function badgeFor(p) {
    if (p.estado === 'agotado') return el('span', 'badge badge--sold', 'Agotado');
    if (p.estado === 'pocas_piezas') return el('span', 'badge badge--last', 'Últimas piezas');
    return null;
  }
  function createCard(p, href) {
    var a = el('a', 'card' + (p.estado === 'agotado' ? ' is-soldout' : ''));
    a.href = href;
    a.setAttribute('data-id', p.id);
    var media = el('div', 'card__media');
    if (p.imagen) {
      var img = document.createElement('img');
      img.src = p.imagen; img.alt = p.nombre; img.width = 800; img.height = 1000;
      img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', function () { img.remove(); media.appendChild(el('span', 'card__ph', 'VIP')); });
      media.appendChild(img);
    } else {
      media.appendChild(el('span', 'card__ph', 'VIP'));
    }
    var b = badgeFor(p);
    if (b) media.appendChild(b);
    var body = el('div', 'card__body');
    body.appendChild(el('span', 'card__cat', p.categoria));
    body.appendChild(el('span', 'card__name', p.nombre));
    body.appendChild(priceBlock(p, 'card__price'));
    a.appendChild(media); a.appendChild(body);
    return a;
  }

  /* ---------- motion (GSAP) ---------- */
  var motionOn = false;
  function animateIn(nodes) {
    if (!motionOn || !window.gsap || !nodes || !nodes.length) return;
    gsap.fromTo(nodes, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: .5, ease: 'power2.out', stagger: .04, clearProps: 'transform,opacity' });
  }

  function initMotion() {
    if (!doc.classList.contains('has-motion')) return;
    if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') { doc.classList.remove('has-motion'); return; }
    gsap.registerPlugin(ScrollTrigger);
    var mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', function () {
      motionOn = true;
      var tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      var lines = document.querySelectorAll('[data-hero-title] .line > span');
      if (lines.length) tl.fromTo(lines, { yPercent: 105, y: 0 }, { yPercent: 0, y: 0, duration: .9, stagger: .12 }, 0);
      var heroEls = document.querySelectorAll('[data-hero]');
      if (heroEls.length) tl.fromTo(heroEls, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .8, stagger: .12 }, .25);
      var media = document.querySelector('[data-hero-media]');
      if (media) {
        tl.fromTo(media, { opacity: 0 }, { opacity: 1, duration: 1 }, .1);
        var img = media.querySelector('img');
        if (img) tl.fromTo(img, { scale: 1.26 }, { scale: 1.14, duration: 1.4, ease: 'power2.out' }, .1);
      }
      document.querySelectorAll('[data-reveal]').forEach(function (n) {
        gsap.fromTo(n, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: .75, ease: 'power2.out', scrollTrigger: { trigger: n, start: 'top 92%', once: true } });
      });
      document.querySelectorAll('[data-stagger]').forEach(function (g) {
        gsap.fromTo(g.children, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: .75, ease: 'power2.out', stagger: .1, scrollTrigger: { trigger: g, start: 'top 92%', once: true } });
      });
      window.addEventListener('load', function () { ScrollTrigger.refresh(); }, { once: true });
      var parallaxImg = document.querySelector('[data-hero-media] img');
      if (parallaxImg) {
        var mq = window.matchMedia('(min-width:1024px)');
        if (mq.matches) {
          gsap.fromTo(parallaxImg, { yPercent: -4 }, { yPercent: 4, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
        }
      }
      return function () { motionOn = false; };
    });
    mm.add('(prefers-reduced-motion: reduce)', function () { doc.classList.remove('has-motion'); });
  }
  if (typeof gsap === 'undefined') doc.classList.remove('has-motion');
  initMotion();

  function refreshMotion() { if (window.ScrollTrigger) ScrollTrigger.refresh(); }

  window.VIPUI = { toast: toast, createCard: createCard, el: el, priceBlock: priceBlock, badgeFor: badgeFor, animateIn: animateIn, refreshMotion: refreshMotion };
})();

