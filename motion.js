/* Vobet Media motion layer (vanilla JS, no dependencies).
 * Hooks: [data-words], [data-reveal], [data-count], .lb-marquee, .lb-svc,
 * .lb-steps, .lb-cases, details.lb-faq__item. Styles live in motion.css.
 * Content stays visible if this file never runs: hidden states are scoped
 * under html.motion-ready, which is only added here. */
(function () {
  'use strict';
  if (window.__vmMotion) return;
  window.__vmMotion = true;

  var doc = document;
  var root = doc.documentElement;
  var reduceMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var reduce = reduceMQ.matches;
  var hasIO = 'IntersectionObserver' in window;
  var animate = hasIO && !reduce;

  var WORD_STAGGER = 50;      // ms between words (headings), measured on reference
  var WORD_STAGGER_TEXT = 22; // ms between words in body copy (p, etc.)
  var REVEAL_MS = 800;        // block rise
  var FADE_MS = 850;          // text fade
  var COUNT_MS = 1200;        // count-up
  var CHILD_DELAY = 220;      // extra delay for hooks inside a block revealing at the same time

  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function num(v, d) { v = parseFloat(v); return isNaN(v) ? d : v; }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  /* ---------- 1. Word splitting ---------- */
  function splitWords(el) {
    if (el.hasAttribute('data-words-ready')) return el.__vmWords || 0;
    var i = 0;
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
            s.style.setProperty('--i', i++);
            frag.appendChild(s);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1 && child.tagName !== 'BR' && !child.classList.contains('mw') &&
                   !/^(SVG|IMG|SCRIPT|STYLE|svg)$/.test(child.tagName)) {
          walk(child);
        }
      });
    })(el);
    el.__vmWords = i;
    el.setAttribute('data-words-ready', '');
    return i;
  }

  /* ---------- 3. Counters ---------- */
  function parseCount(el) {
    var text = el.textContent.trim();
    var m = text.match(/^([^\d\-]*)(-?[\d,]*\.?\d+)(.*)$/);
    var attr = el.getAttribute('data-count');
    var target = num(attr !== '' && attr != null ? attr.replace(/,/g, '') : (m ? m[2].replace(/,/g, '') : NaN), NaN);
    if (isNaN(target)) return null;
    var numStr = m ? m[2] : String(attr);
    var dec = (numStr.split('.')[1] || '').length;
    if (attr && attr.indexOf('.') > -1) dec = Math.max(dec, attr.split('.')[1].length);
    return {
      text: el.textContent,
      target: target,
      dec: dec,
      comma: /,/.test(numStr) || (Math.abs(target) >= 10000 && !m),
      prefix: m ? m[1] : (el.getAttribute('data-prefix') || ''),
      suffix: m ? m[3] : (el.getAttribute('data-suffix') || '')
    };
  }
  function fmt(c, v) {
    var s = v.toFixed(c.dec);
    if (c.comma) { var p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); s = p.join('.'); }
    return c.prefix + s + c.suffix;
  }
  function runCount(el, delay) {
    var c = el.__vmCount || (el.__vmCount = parseCount(el));
    if (!c || el.__vmCounted) return;
    el.__vmCounted = true;
    // lock the width at the final value so neighbours never shift while counting
    var w = el.getBoundingClientRect().width;
    el.classList.add('is-counting');
    el.style.minWidth = Math.ceil(w) + 'px';
    el.textContent = fmt(c, 0);
    setTimeout(function () {
      var t0 = now();
      (function tick() {
        var t = Math.min(1, (now() - t0) / COUNT_MS);
        var e = 1 - Math.pow(1 - t, 4); // easeOutQuart (fits the reference count curve)
        if (t < 1) { el.textContent = fmt(c, c.target * e); requestAnimationFrame(tick); }
        else { el.textContent = c.text; el.classList.remove('is-counting'); el.style.minWidth = ''; }
      })();
    }, delay || 0);
  }

  /* ---------- reveal orchestration (one shared IntersectionObserver) ---------- */
  var firstBatch = true;
  function parentRevealDelay(el) {
    var p = el.parentElement && el.parentElement.closest('[data-reveal]');
    if (!p) return 0;
    if (!p.__vmRevealedAt) return CHILD_DELAY; // parent will reveal in this same batch
    var since = now() - p.__vmRevealedAt;
    return since < 400 ? Math.max(0, CHILD_DELAY - since) : 0;
  }

  function reveal(el, batchOffset) {
    if (el.__vmDone) return 0;
    el.__vmDone = true;
    var base = batchOffset + parentRevealDelay(el);
    if (el.hasAttribute('data-reveal')) {
      var d = base + num(el.getAttribute('data-reveal-delay'), 0);
      el.style.setProperty('--rd', d + 'ms');
      el.__vmRevealedAt = now() + d;
      el.classList.add('is-in');
      var dur = el.matches('p[data-reveal], [data-reveal="fade"]') ? FADE_MS : REVEAL_MS;
      setTimeout(function () { el.classList.add('is-done'); el.style.removeProperty('--rd'); }, d + dur + 60);
      base = d;
    }
    if (el.hasAttribute('data-words')) {
      var n = el.__vmWords || 0;
      var stagger = /^H[1-6]$/.test(el.tagName) ? WORD_STAGGER : WORD_STAGGER_TEXT;
      var d0 = base + num(el.getAttribute('data-words-delay'), 0);
      el.style.setProperty('--d0', d0 + 'ms');
      el.style.setProperty('--stagger', stagger + 'ms');
      el.classList.add('is-in', 'is-words-in');
      setTimeout(function () { el.classList.add('is-done'); }, d0 + n * stagger + 700);
      // the next [data-words] in the same batch waits until this one is under way
      return Math.round(n * stagger * 0.6);
    }
    if (el.hasAttribute('data-count')) {
      runCount(el, base + 100);
    }
    return 0;
  }

  function initReveals() {
    var words = $all('[data-words]');
    var reveals = $all('[data-reveal]');
    var counts = $all('[data-count]').filter(function (el) { return !el.closest('.viz'); });

    if (!animate) {
      // reduced motion / no IO: final state, no splitting needed
      return;
    }

    words.forEach(splitWords);
    root.classList.add('motion-ready');

    var vh = function () { return window.innerHeight || root.clientHeight; };
    var io = new IntersectionObserver(function (entries) {
      var ready = entries.filter(function (e) {
        if (!e.isIntersecting) return false;
        if (e.target.hasAttribute('data-count')) return e.intersectionRatio >= 0.5 || e.intersectionRect.height > 30;
        return e.intersectionRatio >= 0.2 || e.intersectionRect.height >= vh() * 0.2;
      }).map(function (e) { return e.target; });
      if (!ready.length) { firstBatch = false; return; }
      // document order, so headings lead their paragraphs
      ready.sort(function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; });
      var offset = firstBatch ? 120 : 0;
      firstBatch = false;
      // parents first so children can read their reveal time
      ready.filter(function (el) { return el.hasAttribute('data-reveal'); }).forEach(function (el) { reveal(el, 0); });
      ready.forEach(function (el) {
        if (el.hasAttribute('data-reveal')) return;
        var add = reveal(el, offset);
        if (el.hasAttribute('data-words')) offset += add;
      });
      ready.forEach(function (el) { io.unobserve(el); });
    }, { threshold: [0, 0.2, 0.5], rootMargin: '0px 0px -6% 0px' });

    words.concat(reveals, counts).forEach(function (el) { io.observe(el); });
  }

  /* ---------- 4. Marquee: measure exact loop distance (handles any gap) ---------- */
  function initMarquee() {
    $all('.lb-marquee__track').forEach(function (track) {
      function measure() {
        var groups = track.children;
        if (groups.length < 2) return;
        var d = groups[1].offsetLeft - groups[0].offsetLeft;
        if (d > 0) track.style.setProperty('--mq-shift', (-d) + 'px');
      }
      measure();
      window.addEventListener('resize', measure);
      if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(measure);
      window.addEventListener('load', measure);
    });
  }

  /* ---------- 6. Services nav tracking ---------- */
  function initServices() {
    $all('.lb-svc').forEach(function (svc) {
      var links = $all('.lb-svc__nav a[data-target]', svc);
      if (!links.length) return;
      var cards = links.map(function (a) {
        var sel = a.getAttribute('data-target');
        try { return svc.querySelector(sel) || doc.querySelector(sel); } catch (e) { return null; }
      });
      function setActive(card) {
        links.forEach(function (a, i) {
          var on = cards[i] === card;
          a.classList.toggle('is-active', on);
          if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
      }
      links.forEach(function (a, i) {
        a.addEventListener('click', function (ev) {
          var card = cards[i];
          if (!card) return;
          ev.preventDefault();
          var headerH = 0, hdr = doc.querySelector('.lb-header');
          if (hdr) headerH = hdr.getBoundingClientRect().bottom;
          var y = card.getBoundingClientRect().top + window.pageYOffset - headerH - 24;
          window.scrollTo({ top: Math.max(0, y), behavior: reduceMQ.matches ? 'auto' : 'smooth' });
          setActive(card);
          lockUntil = now() + 900;
          if (history.replaceState) history.replaceState(null, '', a.getAttribute('href'));
        });
      });
      var vis = new Map();
      var lockUntil = 0;
      if (!hasIO) return;
      var th = []; for (var t = 0; t <= 20; t++) th.push(t / 20);
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { vis.set(e.target, e.isIntersecting ? e.intersectionRect.height : 0); });
        if (now() < lockUntil) return;
        var best = null, bh = 0;
        cards.forEach(function (c) { var h = vis.get(c) || 0; if (h > bh + 0.5) { bh = h; best = c; } });
        if (best) setActive(best);
      }, { threshold: th, rootMargin: '-72px 0px -25% 0px' });
      cards.forEach(function (c) { if (c) io.observe(c); });
    });
  }

  /* ---------- 7. Approach steps accordion ---------- */
  function initSteps() {
    var canHover = window.matchMedia ? window.matchMedia('(hover: hover) and (min-width: 900px)') : { matches: false };
    $all('.lb-steps').forEach(function (wrap) {
      var steps = $all(':scope > .lb-step', wrap);
      if (!steps.length) return;
      if (!steps.some(function (s) { return s.classList.contains('is-open'); })) steps[0].classList.add('is-open');
      function open(step) {
        steps.forEach(function (s) {
          var on = s === step;
          s.classList.toggle('is-open', on);
          s.setAttribute('aria-expanded', on ? 'true' : 'false');
        });
      }
      steps.forEach(function (s, i) {
        if (!s.hasAttribute('tabindex')) s.setAttribute('tabindex', '0');
        s.setAttribute('aria-expanded', s.classList.contains('is-open') ? 'true' : 'false');
        s.addEventListener('click', function () { open(s); });
        s.addEventListener('focusin', function () { open(s); });
        s.addEventListener('mouseenter', function () { if (canHover.matches) open(s); });
        s.addEventListener('keydown', function (e) {
          var k = e.key, j = -1;
          if (k === 'Enter' || k === ' ') { if (e.target === s) { e.preventDefault(); open(s); } return; }
          if (k === 'ArrowRight' || k === 'ArrowDown') j = Math.min(steps.length - 1, i + 1);
          else if (k === 'ArrowLeft' || k === 'ArrowUp') j = Math.max(0, i - 1);
          else if (k === 'Home') j = 0;
          else if (k === 'End') j = steps.length - 1;
          if (j > -1 && e.target === s) { e.preventDefault(); steps[j].focus(); }
        });
      });
    });
  }

  /* ---------- 8. Case-study carousel ---------- */
  function initCases() {
    $all('.lb-cases').forEach(function (box) {
      var track = box.querySelector('.lb-cases__track');
      if (!track) return;
      var viewport = box.querySelector('.lb-cases__viewport') || track.parentElement;
      var slides = $all(':scope > .lb-case', track);
      var prev = box.querySelector('[data-cases-prev]');
      var next = box.querySelector('[data-cases-next]');
      if (!slides.length) return;
      var idx = 0, offsets = [], maxIdx = 0;

      function layout() {
        var maxOff = Math.max(0, track.scrollWidth - viewport.clientWidth);
        var first = slides[0].offsetLeft;
        offsets = slides.map(function (s) { return Math.min(maxOff, Math.max(0, s.offsetLeft - first)); });
        maxIdx = 0;
        for (var i = 0; i < offsets.length; i++) { maxIdx = i; if (offsets[i] >= maxOff - 1) break; }
      }
      function setX(x, instant) {
        track.classList.toggle('is-dragging', !!instant);
        track.style.transform = 'translate3d(' + (-x) + 'px,0,0)';
      }
      function go(i, instant) {
        idx = Math.max(0, Math.min(maxIdx, i));
        setX(offsets[idx] || 0, instant);
        if (prev) prev.disabled = idx <= 0;
        if (next) next.disabled = idx >= maxIdx;
        slides.forEach(function (s, k) {
          var visible = (offsets[k] || 0) >= offsets[idx] - 1 && (offsets[k] || 0) < offsets[idx] + viewport.clientWidth - 1;
          s.classList.toggle('is-current', k === idx);
          s.setAttribute('aria-hidden', visible ? 'false' : 'true');
        });
      }
      layout(); go(0, true);
      track.getBoundingClientRect(); // flush so the first real move animates
      track.classList.remove('is-dragging');

      if (prev) prev.addEventListener('click', function () { go(idx - 1); });
      if (next) next.addEventListener('click', function () { go(idx + 1); });
      box.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); }
      });
      // a link inside an off-screen slide got keyboard focus: bring that slide in
      track.addEventListener('focusin', function (e) {
        viewport.scrollLeft = 0;
        var s = e.target.closest('.lb-case');
        var k = slides.indexOf(s);
        if (k > -1 && (k < idx || offsets[k] >= offsets[idx] + viewport.clientWidth - 1)) go(k);
      });
      viewport.addEventListener('scroll', function () { if (viewport.scrollLeft) viewport.scrollLeft = 0; });
      var rt;
      window.addEventListener('resize', function () {
        clearTimeout(rt);
        rt = setTimeout(function () { layout(); go(idx, true); requestAnimationFrame(function () { track.classList.remove('is-dragging'); }); }, 80);
      });

      // touch / pen swipe
      var sx = 0, sy = 0, dx = 0, st = 0, dragging = false, decided = false, pid = null;
      viewport.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse') return;
        sx = e.clientX; sy = e.clientY; dx = 0; st = now(); dragging = true; decided = false; pid = e.pointerId;
      });
      viewport.addEventListener('pointermove', function (e) {
        if (!dragging || e.pointerId !== pid) return;
        var mx = e.clientX - sx, my = e.clientY - sy;
        if (!decided) {
          if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
          decided = true;
          if (Math.abs(my) > Math.abs(mx)) { dragging = false; return; }
          try { viewport.setPointerCapture(pid); } catch (err) {}
        }
        dx = mx;
        var base = offsets[idx] || 0, maxX = offsets[maxIdx] || 0;
        var x = base - dx;
        if (x < 0) x = x / 3; else if (x > maxX) x = maxX + (x - maxX) / 3;
        setX(x, true);
      });
      function end() {
        if (!dragging) return;
        dragging = false;
        if (!decided) return;
        var v = Math.abs(dx) / Math.max(1, now() - st);
        var th = Math.min(80, viewport.clientWidth * 0.15);
        track.classList.remove('is-dragging');
        if (dx < -th || (dx < -20 && v > 0.4)) go(idx + 1);
        else if (dx > th || (dx > 20 && v > 0.4)) go(idx - 1);
        else go(idx);
        if (Math.abs(dx) > 8) {
          var block = function (ev) { ev.preventDefault(); ev.stopPropagation(); };
          track.addEventListener('click', block, true);
          setTimeout(function () { track.removeEventListener('click', block, true); }, 50);
        }
      }
      viewport.addEventListener('pointerup', end);
      viewport.addEventListener('pointercancel', end);
    });
  }

  /* ---------- 9. FAQ smooth height ---------- */
  function initFaq() {
    $all('details.lb-faq__item').forEach(function (d) {
      var sum = d.querySelector('summary');
      if (!sum || !d.animate) return;
      var anim = null;
      sum.addEventListener('click', function (e) {
        if (reduceMQ.matches) return; // native toggle, no animation
        e.preventDefault();
        var startH = d.getBoundingClientRect().height;
        var closing = d.open && !d.classList.contains('is-closing');
        if (anim) { anim.cancel(); anim = null; }
        d.style.overflow = 'hidden';
        var endH;
        if (closing) {
          d.classList.add('is-closing');
          endH = sumBoxHeight(d, sum);
        } else {
          d.classList.remove('is-closing');
          d.open = true;
          endH = d.getBoundingClientRect().height;
        }
        anim = d.animate([{ height: startH + 'px' }, { height: endH + 'px' }], { duration: 420, easing: 'cubic-bezier(.25,0,.2,1)' });
        anim.onfinish = function () {
          anim = null;
          if (closing) { d.open = false; d.classList.remove('is-closing'); }
          d.style.overflow = '';
        };
        anim.oncancel = function () { d.style.overflow = ''; };
      });
    });
  }
  function sumBoxHeight(d, sum) {
    // height the <details> will have when closed: summary + details padding/border
    var cs = getComputedStyle(d);
    var extra = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce(function (a, k) { return a + num(cs[k], 0); }, 0);
    var sm = getComputedStyle(sum);
    return sum.getBoundingClientRect().height + num(sm.marginTop, 0) + num(sm.marginBottom, 0) + extra;
  }

  function init() {
    try { initReveals(); } catch (e) { root.classList.remove('motion-ready'); }
    [initMarquee, initServices, initSteps, initCases, initFaq].forEach(function (fn) {
      try { fn(); } catch (e) { if (window.console) console.warn('[motion]', e); }
    });
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
