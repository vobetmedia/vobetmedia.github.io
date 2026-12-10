/* Vobet AI motion layer (vanilla JS, no dependencies). Styles in /motion.css.
 *
 * Hooks
 *   [data-reveal]            block fades up 16px when it enters view
 *                            (optional data-reveal-delay="ms", data-reveal="fade" = opacity only)
 *   [data-reveal-stagger]    parent: each direct child reveals, 80ms apart (or the attr value in ms)
 *   [data-words]             heading words rise in one by one (blur 6px -> 0, y .4em -> 0, 40ms apart)
 *   [data-lines]             hero h1: each .f-line rises in (blur + y), 160ms apart, on load
 *   [data-letter]            each <p>/<li> goes 25% -> 100% opacity as it crosses 70% of the viewport
 *   [data-count]             counts up once in view (data-prefix, data-suffix, data-decimals);
 *                            counters inside .viz are left to script.js
 *   [data-tilt]              subtle pointer tilt (max 3deg) + 4px lift, fine pointers only
 *   details.f-faq__item      smooth height open/close
 *   .f-header                gets .is-scrolled after 10px of scroll
 *
 * Content is visible if this file never runs: every hidden start state in motion.css is
 * scoped under html.motion-ready, which is only added here (and never with reduced motion).
 * Entrance animations use the Web Animations API on opacity / translate / filter only,
 * so they never fight the `transform` or `transition` rules a stylesheet puts on the same element.
 */
(function () {
  'use strict';
  if (window.__vmMotion) return;
  window.__vmMotion = true;

  var doc = document;
  var root = doc.documentElement;
  var mq = function (q) { return window.matchMedia ? window.matchMedia(q) : { matches: false, addEventListener: null }; };
  var reduceMQ = mq('(prefers-reduced-motion: reduce)');
  var reduce = reduceMQ.matches;
  var hasIO = 'IntersectionObserver' in window;
  var canAnimate = typeof Element !== 'undefined' && !!Element.prototype.animate;
  var animate = hasIO && canAnimate && !reduce;

  /* timings (ms) */
  var EASE_OUT = 'cubic-bezier(.22, 1, .36, 1)';   // soft ease-out (quint-like)
  var EASE_LINE = 'cubic-bezier(.16, 1, .3, 1)';   // expo-like, for the hero lines
  var EASE_INOUT = 'cubic-bezier(.65, 0, .35, 1)'; // FAQ height, same curve as the reference "+" icon
  var REVEAL_MS = 700, REVEAL_Y = '16px', STAGGER = 80;
  var WORD_MS = 700, WORD_STAGGER = 40;
  var LINE_MS = 1100, LINE_STAGGER = 160;
  var COUNT_MS = 1600;
  var FAQ_MS = 360;
  var FIRST_BATCH_STEP = 90; // items visible on load reveal in document order, 90ms apart

  if (animate) root.classList.add('motion-ready');
  else root.classList.remove('motion-ready');

  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function num(v, d) { v = parseFloat(v); return isNaN(v) ? d : v; }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function docOrder(a, b) { return a === b ? 0 : (a.compareDocumentPosition(b) & 4 ? -1 : 1); }
  function warn(e) { if (window.console && console.warn) console.warn('[motion]', e); }

  /* ------------------------------------------------------------------
   * Gradient-text guard. A heading painted with background-clip:text loses
   * any child that gets its own transform/opacity/filter (the child is drawn
   * as a separate layer with transparent text). While a word or line animates
   * we give it a copy of the ancestor's gradient, sized and offset so it lines
   * up exactly, then remove it when the animation ends.
   * ------------------------------------------------------------------ */
  function clipAncestor(el, stop) {
    for (var n = el.parentElement; n; n = n.parentElement) {
      var cs = getComputedStyle(n);
      var clip = cs.webkitBackgroundClip || cs.backgroundClip;
      if (clip === 'text' && cs.backgroundImage && cs.backgroundImage !== 'none') return n;
      if (n === stop) break;
    }
    return null;
  }
  function paintGradient(piece, stop) {
    var own = getComputedStyle(piece);
    if ((own.webkitBackgroundClip || own.backgroundClip) === 'text') return null;
    var anc = clipAncestor(piece, stop);
    if (!anc) return null;
    var a = anc.getBoundingClientRect(), r = piece.getBoundingClientRect();
    var s = piece.style;
    s.backgroundImage = getComputedStyle(anc).backgroundImage;
    s.backgroundSize = a.width + 'px ' + a.height + 'px';
    s.backgroundPosition = (a.left - r.left) + 'px ' + (a.top - r.top) + 'px';
    s.backgroundRepeat = 'no-repeat';
    s.webkitBackgroundClip = 'text';
    s.backgroundClip = 'text';
    s.color = 'transparent';
    s.webkitTextFillColor = 'transparent';
    return function () {
      ['backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat',
       'webkitBackgroundClip', 'backgroundClip', 'color', 'webkitTextFillColor'].forEach(function (k) { s[k] = ''; });
    };
  }

  function run(el, frames, opts, after) {
    var a;
    try { a = el.animate(frames, opts); } catch (e) { if (after) after(); return null; }
    var done = false;
    var fin = function () { if (done) return; done = true; if (after) after(); };
    a.onfinish = fin;
    a.oncancel = fin;
    return a;
  }

  /* ---------- word splitting for [data-words] ---------- */
  function splitWords(el) {
    if (el.__vmWords) return el.__vmWords;
    var words = [];
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var parts = child.nodeValue.split(/(\s+)/);
          if (parts.length === 1 && !parts[0].trim()) return;
          var frag = doc.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (!p.trim()) { frag.appendChild(doc.createTextNode(p)); return; }
            var s = doc.createElement('span');
            s.className = 'mw';
            s.textContent = p;
            words.push(s);
            frag.appendChild(s);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1 && !/^(BR|SVG|IMG|SCRIPT|STYLE|PICTURE|VIDEO)$/i.test(child.tagName) &&
                   !child.classList.contains('mw')) {
          walk(child);
        }
      });
    })(el);
    el.__vmWords = words;
    el.setAttribute('data-words-ready', '');
    return words;
  }

  /* ---------- reveal runners (each returns how long it keeps the batch busy) ---------- */
  function revealBlock(el, delay) {
    var fade = el.getAttribute('data-reveal') === 'fade';
    el.classList.add('is-in');
    var from = fade ? { opacity: 0 } : { opacity: 0, translate: '0 ' + REVEAL_Y };
    var to = fade ? { opacity: 1 } : { opacity: 1, translate: '0 0' };
    run(el, [from, to], { duration: REVEAL_MS, delay: delay, easing: EASE_OUT, fill: 'backwards' });
  }

  function revealWords(el, delay) {
    var words = splitWords(el);
    el.classList.add('is-in');
    words.forEach(function (w, i) {
      var undo = paintGradient(w, el);
      run(w, [
        { opacity: 0, transform: 'translate3d(0,.4em,0)', filter: 'blur(6px)' },
        { opacity: 1, transform: 'translate3d(0,0,0)', filter: 'blur(0px)' }
      ], { duration: WORD_MS, delay: delay + i * WORD_STAGGER, easing: EASE_OUT, fill: 'backwards' }, undo);
    });
    return words.length * WORD_STAGGER;
  }

  function revealLines(el, delay) {
    var lines = $all('.f-line', el);
    if (!lines.length) lines = [el];
    el.classList.add('is-in');
    lines.forEach(function (ln, i) {
      // keep any filter the stylesheet already gives the line (e.g. a glow) and add blur in front
      var f = getComputedStyle(ln).filter;
      f = (f && f !== 'none') ? ' ' + f : '';
      var undo = ln === el ? null : paintGradient(ln, el);
      run(ln, [
        { opacity: 0, translate: '0 .35em', filter: 'blur(10px)' + f },
        { opacity: 1, offset: 0.6 },
        { opacity: 1, translate: '0 0', filter: 'blur(0px)' + f }
      ], { duration: LINE_MS, delay: delay + i * LINE_STAGGER, easing: EASE_LINE, fill: 'backwards' }, undo);
    });
    return lines.length * LINE_STAGGER;
  }

  /* ---------- counters ---------- */
  function countSetup(el) {
    if (el.__vmCount) return el.__vmCount;
    var text = el.textContent.trim();
    var m = text.match(/^([^\d\-]*)(-?[\d,]*\.?\d+)(.*)$/);
    var attr = (el.getAttribute('data-count') || '').replace(/,/g, '');
    var target = num(attr, m ? num(m[2].replace(/,/g, ''), NaN) : NaN);
    if (isNaN(target)) return null;
    var decAttr = el.getAttribute('data-decimals');
    var dec = decAttr != null && decAttr !== '' ? Math.max(0, parseInt(decAttr, 10) || 0)
      : Math.max((attr.split('.')[1] || '').length, m ? (m[2].split('.')[1] || '').length : 0);
    var pre = el.getAttribute('data-prefix'), suf = el.getAttribute('data-suffix');
    return (el.__vmCount = {
      html: el.innerHTML,
      target: target,
      dec: dec,
      comma: /\d,\d/.test(text) || (!m && Math.abs(target) >= 1000),
      prefix: pre != null ? pre : (m ? m[1] : ''),
      suffix: suf != null ? suf : (m ? m[3] : '')
    });
  }
  function countFmt(c, v) {
    var s = v.toFixed(c.dec);
    if (c.comma) { var p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); s = p.join('.'); }
    return c.prefix + s + c.suffix;
  }
  // freeze the element at its final width so nothing around it moves while digits change
  function countLock(el) {
    var cs = getComputedStyle(el);
    var w = el.getBoundingClientRect().width;
    var pd = el.parentElement ? getComputedStyle(el.parentElement).display : '';
    if (cs.display === 'inline') {
      el.style.display = 'inline-block';
      el.style.width = Math.ceil(w) + 'px';
    } else if (/flex|grid/.test(pd) || cs.position === 'absolute' || cs.cssFloat !== 'none') {
      el.style.minWidth = el.style.maxWidth = Math.ceil(w) + 'px';
    }
    el.style.whiteSpace = 'nowrap';
  }
  function countUnlock(el) {
    ['display', 'width', 'minWidth', 'maxWidth', 'whiteSpace'].forEach(function (k) { el.style[k] = ''; });
  }
  function countPrime(el) {
    var c = countSetup(el);
    if (!c || el.__vmPrimed) return;
    el.__vmPrimed = true;
    countLock(el);
    el.textContent = countFmt(c, 0);
  }
  function countRun(el, delay) {
    var c = countSetup(el);
    if (!c || el.__vmCounted) return;
    countPrime(el);
    el.__vmCounted = true;
    setTimeout(function () {
      var t0 = now();
      (function tick() {
        var t = Math.min(1, (now() - t0) / COUNT_MS);
        var e = t === 1 ? 1 : 1 - Math.pow(2, -10 * t); // easeOutExpo
        if (t < 1) { el.textContent = countFmt(c, c.target * e); requestAnimationFrame(tick); }
        else { el.innerHTML = c.html; countUnlock(el); }
      })();
    }, delay || 0);
  }

  /* ---------- reveal orchestration ---------- */
  function initReveals() {
    if (!animate) return;
    var items = [];
    var seen = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
    function add(el, kind, extra) {
      if (seen) { if (seen.has(el)) return; seen.add(el); }
      el.__vmKind = kind;
      if (extra) for (var k in extra) el[k] = extra[k];
      items.push(el);
    }
    // stagger groups: each direct child is its own item, delayed by its index within the batch
    $all('[data-reveal-stagger]').forEach(function (p) {
      var step = num(p.getAttribute('data-reveal-stagger'), STAGGER);
      p.classList.add('is-stagger');
      Array.prototype.slice.call(p.children).forEach(function (c) {
        add(c, 'block', { __vmGroup: p, __vmStep: step });
      });
    });
    $all('[data-lines]').forEach(function (el) { add(el, 'lines'); });
    $all('[data-words]').forEach(function (el) { splitWords(el); add(el, 'words'); });
    $all('[data-reveal]').forEach(function (el) { add(el, 'block'); });

    var first = true;
    var pending = items.length;
    function fire(list) {
      list.sort(docOrder);
      var groupIdx = new Map();
      var batchStep = 0;
      list.forEach(function (el) {
        if (el.__vmDone) return;
        el.__vmDone = true;
        pending--;
        var delay = 0;
        if (first) delay = Math.min(batchStep * FIRST_BATCH_STEP, 720);
        // inside a block that is revealing now: start a little after it
        var host = el.parentElement && el.parentElement.closest('[data-reveal].is-in, .is-stagger > .is-in');
        if (host && host.__vmAt && now() - host.__vmAt < 300) delay = Math.max(delay, 140);
        if (el.__vmGroup) {
          var gi = groupIdx.get(el.__vmGroup) || 0;
          groupIdx.set(el.__vmGroup, gi + 1);
          delay += gi * el.__vmStep;
        }
        delay += num(el.getAttribute('data-reveal-delay'), 0) + num(el.getAttribute('data-words-delay'), 0);
        el.__vmAt = now() + delay;
        if (el.__vmKind === 'lines') revealLines(el, delay);
        else if (el.__vmKind === 'words') revealWords(el, delay);
        else revealBlock(el, delay);
        if (!el.__vmGroup || groupIdx.get(el.__vmGroup) === 1) batchStep++;
      });
      first = false;
    }

    var io = new IntersectionObserver(function (entries) {
      var list = [];
      entries.forEach(function (e) {
        if (e.isIntersecting) { list.push(e.target); io.unobserve(e.target); }
      });
      if (list.length) fire(list);
      else first = false;
    }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });

    // never leave anything hidden: things the observer can't reach (end of page, print, anchors
    // that land between two items) are revealed once the user is at the bottom or on beforeprint
    function flushAll() {
      if (!pending) return;
      var rest = items.filter(function (el) { return !el.__vmDone; });
      rest.forEach(function (el) { io.unobserve(el); });
      fire(rest);
    }
    window.addEventListener('scroll', function () {
      if (!pending) return;
      if (window.innerHeight + window.pageYOffset >= root.scrollHeight - 4) flushAll();
    }, { passive: true });
    window.addEventListener('beforeprint', flushAll);
  }

  function initCounts() {
    var counts = $all('[data-count]').filter(function (el) { return !el.closest('.viz'); });
    if (!counts.length || !animate) return;
    // prime (show the start value) just before it scrolls into view, count once it is well in view
    var prime = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var el = e.target;
        if (e.isIntersecting) { countPrime(el); return; }
        // scrolled (or jumped) past it before it counted: show the final value straight away
        if (el.__vmPrimed && !el.__vmCounted && e.boundingClientRect.bottom <= 0) {
          el.__vmCounted = true;
          go.unobserve(el);
          el.innerHTML = el.__vmCount.html;
          countUnlock(el);
        }
        if (el.__vmCounted) prime.unobserve(el);
      });
    }, { rootMargin: '0px 0px 25% 0px' });
    var go = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        go.unobserve(e.target);
        // if it sits in a block that is still fading in, wait for that
        var host = e.target.closest('[data-reveal], [data-reveal-stagger] > *');
        var wait = host && host.__vmAt ? Math.max(0, host.__vmAt - now()) + 200 : 150;
        countRun(e.target, wait);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0 });
    counts.forEach(function (el) { prime.observe(el); go.observe(el); });
  }

  /* ---------- [data-letter]: scroll-linked reading effect ---------- */
  function initLetter() {
    var letters = $all('[data-letter]');
    if (!letters.length || reduce) return;
    var MIN = 0.25;
    var parts = [];
    letters.forEach(function (L) {
      $all('p, li', L).forEach(function (p) {
        if (p.parentElement.closest('p') || (p.tagName === 'P' && p.closest('li'))) return;
        parts.push({ el: p, o: -1 });
      });
    });
    if (!parts.length) return;
    root.classList.add('has-letter');
    var active = false, ticking = false;
    function update() {
      ticking = false;
      var vh = window.innerHeight || root.clientHeight;
      var atEnd = window.innerHeight + window.pageYOffset >= root.scrollHeight - 2;
      var start = vh * 0.82, end = vh * 0.58; // midpoint = 70% of the viewport height
      for (var i = 0; i < parts.length; i++) {
        var it = parts[i];
        var r = it.el.getBoundingClientRect();
        // the reading line is the paragraph's first line, not its top edge
        var y = r.top + Math.min(r.height, 28);
        var t = atEnd ? 1 : Math.max(0, Math.min(1, (start - y) / (start - end)));
        t = t * t * (3 - 2 * t); // smoothstep
        var o = Math.round((MIN + (1 - MIN) * t) * 1000) / 1000;
        if (o !== it.o) { it.o = o; it.el.style.opacity = o; }
      }
    }
    function onScroll() { if (active && !ticking) { ticking = true; requestAnimationFrame(update); } }
    if (hasIO) {
      var io = new IntersectionObserver(function (entries) {
        active = entries.some(function (e) { return e.isIntersecting; }) ||
                 letters.some(function (L) { var r = L.getBoundingClientRect(); return r.bottom > -200 && r.top < (window.innerHeight || 0) + 200; });
        if (active) onScroll();
      }, { rootMargin: '200px 0px 200px 0px' });
      letters.forEach(function (L) { io.observe(L); });
    } else active = true;
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
    var stopRM = function (e) { if (e.matches) parts.forEach(function (it) { it.el.style.opacity = ''; }); };
    if (reduceMQ.addEventListener) reduceMQ.addEventListener('change', stopRM);
  }

  /* ---------- [data-tilt] ---------- */
  function initTilt() {
    var fine = mq('(hover: hover) and (pointer: fine)');
    if (reduce || !fine.matches) return;
    var MAX = 3, LIFT = 4;
    $all('[data-tilt]').forEach(function (el) {
      var cur = { x: 0, y: 0, l: 0 }, tgt = { x: 0, y: 0, l: 0 }, raf = 0, rect = null;
      function frame() {
        raf = 0;
        var k = 0.14;
        cur.x += (tgt.x - cur.x) * k; cur.y += (tgt.y - cur.y) * k; cur.l += (tgt.l - cur.l) * k;
        var settled = Math.abs(tgt.x - cur.x) < 0.01 && Math.abs(tgt.y - cur.y) < 0.01 && Math.abs(tgt.l - cur.l) < 0.02;
        if (settled) { cur.x = tgt.x; cur.y = tgt.y; cur.l = tgt.l; }
        if (!cur.x && !cur.y && !cur.l) { el.style.transform = ''; el.style.willChange = ''; return; }
        el.style.transform = 'perspective(1000px) rotateX(' + cur.x.toFixed(3) + 'deg) rotateY(' + cur.y.toFixed(3) + 'deg) translate3d(0,' + (-cur.l).toFixed(2) + 'px,0)';
        if (!settled) raf = requestAnimationFrame(frame);
      }
      function kick() { if (!raf) raf = requestAnimationFrame(frame); }
      el.addEventListener('pointerenter', function (e) {
        if (e.pointerType !== 'mouse') return;
        rect = el.getBoundingClientRect();
        el.style.willChange = 'transform';
        tgt.l = LIFT; kick();
      });
      el.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        if (!rect) rect = el.getBoundingClientRect();
        var px = (e.clientX - rect.left) / rect.width - 0.5;
        var py = (e.clientY - rect.top) / rect.height - 0.5;
        tgt.y = Math.max(-MAX, Math.min(MAX, px * 2 * MAX));
        tgt.x = Math.max(-MAX, Math.min(MAX, -py * 2 * MAX));
        kick();
      });
      el.addEventListener('pointerleave', function () { rect = null; tgt.x = tgt.y = tgt.l = 0; kick(); });
      window.addEventListener('scroll', function () { rect = null; }, { passive: true });
    });
  }

  /* ---------- FAQ: details.f-faq__item smooth height ---------- */
  function initFaq() {
    var items = $all('details.f-faq__item');
    if (!items.length || !canAnimate) return;
    // emulate <details name> exclusivity ourselves so the others close smoothly too
    items.forEach(function (d) {
      var n = d.getAttribute('name');
      if (n) { d.setAttribute('data-faq-group', n); d.removeAttribute('name'); }
    });
    function closedHeight(d, sum) {
      var cs = getComputedStyle(d);
      var extra = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce(function (a, k) { return a + num(cs[k], 0); }, 0);
      var sm = getComputedStyle(sum);
      return sum.getBoundingClientRect().height + num(sm.marginTop, 0) + num(sm.marginBottom, 0) + extra;
    }
    function toggle(d, wantOpen) {
      var sum = d.querySelector('summary');
      if (!sum) return;
      var isOpen = d.open && !d.classList.contains('is-closing');
      if (wantOpen === isOpen) return;
      if (reduceMQ.matches) {
        d.classList.remove('is-closing', 'is-opening');
        d.open = wantOpen;
        return;
      }
      var startH = d.getBoundingClientRect().height;
      if (d.__vmAnim) { d.__vmAnim.onfinish = d.__vmAnim.oncancel = null; d.__vmAnim.cancel(); d.__vmAnim = null; }
      d.style.overflow = 'hidden';
      var endH;
      if (!wantOpen) {
        d.classList.remove('is-opening');
        d.classList.add('is-closing');
        endH = closedHeight(d, sum);
      } else {
        d.classList.remove('is-closing');
        d.classList.add('is-opening');
        d.open = true;
        endH = d.getBoundingClientRect().height;
        requestAnimationFrame(function () { d.classList.remove('is-opening'); });
      }
      var a = d.animate([{ height: startH + 'px' }, { height: endH + 'px' }], { duration: FAQ_MS, easing: EASE_INOUT });
      d.__vmAnim = a;
      a.onfinish = function () {
        d.__vmAnim = null;
        if (!wantOpen) { d.open = false; d.classList.remove('is-closing'); }
        d.style.overflow = '';
      };
      a.oncancel = function () { d.style.overflow = ''; };
    }
    items.forEach(function (d) {
      var sum = d.querySelector('summary');
      if (!sum) return;
      sum.addEventListener('click', function (e) {
        e.preventDefault();
        var opening = !(d.open && !d.classList.contains('is-closing'));
        var g = d.getAttribute('data-faq-group');
        if (opening && g) {
          items.forEach(function (o) { if (o !== d && o.getAttribute('data-faq-group') === g) toggle(o, false); });
        }
        toggle(d, opening);
      });
    });
  }

  /* ---------- header ---------- */
  function initHeader() {
    var hs = $all('.f-header');
    if (!hs.length) return;
    var on = null, ticking = false;
    function update() {
      ticking = false;
      var s = (window.pageYOffset || root.scrollTop) > 10;
      if (s === on) return;
      on = s;
      hs.forEach(function (h) { h.classList.toggle('is-scrolled', s); });
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  function init() {
    [initHeader, initReveals, initCounts, initLetter, initTilt, initFaq].forEach(function (fn) {
      try { fn(); } catch (e) {
        warn(e);
        if (fn === initReveals) root.classList.remove('motion-ready'); // show everything rather than leave it hidden
      }
    });
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
