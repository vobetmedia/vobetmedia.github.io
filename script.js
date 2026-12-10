// Home page: always land at the very top on load (no restored/anchored scroll offset on mobile)
if (document.querySelector('.hero') && !location.hash) {
  try { history.scrollRestoration = 'manual'; } catch (e) { /* ignore */ }
  const toTop = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  toTop();
  window.addEventListener('load', toTop);
  window.addEventListener('pageshow', (e) => { if (e.persisted) toTop(); });
}

// Ad attribution: remember where the visitor came from (first touch, this tab)
// so book.html can pass it to the CRM even after a training.html → book.html hop.
try {
  const params = new URLSearchParams(location.search);
  const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'];
  if (keys.some((k) => params.get(k)) && !sessionStorage.getItem('vm_attr')) {
    const attr = { landing_page: location.pathname };
    keys.forEach((k) => { if (params.get(k)) attr[k] = params.get(k).slice(0, 200); });
    sessionStorage.setItem('vm_attr', JSON.stringify(attr));
  }
} catch (e) { /* storage blocked — attribution is best effort */ }

// Mobile nav
const burger = document.getElementById('navBurger');
const navLinks = document.getElementById('navLinks');
if (burger && navLinks) {
  burger.addEventListener('click', () => navLinks.classList.toggle('open'));
  navLinks.querySelectorAll('a').forEach((a) =>
    a.addEventListener('click', () => navLinks.classList.remove('open'))
  );
}

// URL fields: accept "aimax.work" without forcing the user to type "https://"
const urlInputs = [...document.querySelectorAll('input[type="url"]')];
if (urlInputs.length) {
  const hasScheme = (value) => /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  const normalize = (input) => {
    const value = input.value.trim();
    if (value && !hasScheme(value)) input.value = 'https://' + value;
  };
  urlInputs.forEach((input) => {
    input.addEventListener('blur', () => normalize(input));
    // fix up on paste too, once the pasted text has landed
    input.addEventListener('paste', () => setTimeout(() => normalize(input), 0));
  });
  // Safety net: browsers validate on the submit button's default action, which
  // fires after "click" — normalizing on pointerdown (before that) means a field
  // that was never blurred still passes native validation.
  urlInputs.forEach((input) => {
    const form = input.closest('form');
    if (!form) return;
    form.querySelectorAll('button[type="submit"], input[type="submit"]').forEach((btn) => {
      btn.addEventListener('pointerdown', () => urlInputs.forEach(normalize));
    });
  });
}

// Page-load fade/blur animation removed: content shows immediately.

// Home page intake card: remember the ticked services, then hand off to the booking flow
// (book.html), which sends them to the CRM with the rest of the lead.
const intakeForm = document.getElementById('intakeForm');
if (intakeForm) {
  intakeForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const services = [...intakeForm.querySelectorAll('input[name="services"]:checked')].map((i) => i.value);
    try { sessionStorage.setItem('vm_services', JSON.stringify(services)); } catch (e) { /* best effort */ }
    location.href = 'book.html';
  });
}

// Header: transparent over the hero, solid once the page scrolls (npdigital.com style)
const navWrap = document.querySelector('.nav-wrap');
if (navWrap) {
  const onScroll = () => navWrap.classList.toggle('is-scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

// Article visuals: animate once when scrolled into view; count-up numbers; calculator.
(() => {
  const vizzes = document.querySelectorAll('.viz');
  if (!vizzes.length) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const countUp = (el) => {
    const target = parseFloat(el.dataset.count);
    const dec = (el.dataset.count.split('.')[1] || '').length;
    const pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
    const fmt = (v) => pre + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf;
    if (reduce) { el.textContent = fmt(target); return; }
    const t0 = performance.now(), dur = 1200;
    const step = (t) => {
      const p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(target * e);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const show = (v) => { v.classList.add('is-in'); v.querySelectorAll('[data-count]').forEach(countUp); };
  if (reduce || !('IntersectionObserver' in window)) { vizzes.forEach(show); }
  else {
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { show(en.target); io.unobserve(en.target); }
    }), { threshold: 0.3 });
    vizzes.forEach((v) => io.observe(v));
  }
  // 3D cards tilt toward the pointer
  document.querySelectorAll('.viz-card').forEach((c) => {
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      c.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 12}deg) translateZ(12px)`;
    });
    c.addEventListener('pointerleave', () => { c.style.transform = ''; });
  });
  // cost per appointment calculator
  document.querySelectorAll('.viz-calc').forEach((calc) => {
    const cpl = calc.querySelector('[name=cpl]'), rate = calc.querySelector('[name=rate]');
    const out = calc.querySelector('[data-out]'), rateOut = calc.querySelector('[data-rate]');
    const run = () => {
      const c = parseFloat(cpl.value) || 0, r = parseFloat(rate.value) || 0;
      rateOut.textContent = r + '%';
      out.textContent = r > 0 ? '$' + (c / (r / 100)).toFixed(2) : '—';
    };
    cpl.addEventListener('input', run); rate.addEventListener('input', run); run();
  });
})();

// The Agency Backend (/tab): inline Cal.com booking (cal.com/kartiksh/audit), loaded when the
// section comes near the viewport, themed to the Vobet Media palette.
(() => {
  const el = document.getElementById('partnerCal');
  if (!el) return;
  const load = () => {
    (function (C, A, L) { let p = function (a, ar) { a.q.push(ar); }; let d = C.document; C.Cal = C.Cal || function () { let cal = C.Cal; let ar = arguments; if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; d.head.appendChild(d.createElement("script")).src = A; cal.loaded = true; } if (ar[0] === L) { const api = function () { p(api, arguments); }; const namespace = ar[1]; api.q = api.q || []; if (typeof namespace === "string") { cal.ns[namespace] = cal.ns[namespace] || api; p(cal.ns[namespace], ar); p(cal, ["initNamespace", namespace]); } else p(cal, ar); return; } p(cal, ar); }; })(window, "https://app.cal.com/embed/embed.js", "init");
    Cal("init", "audit", { origin: "https://app.cal.com" });
    el.innerHTML = '';
    Cal.ns.audit("inline", { elementOrSelector: "#partnerCal", calLink: el.dataset.calLink, config: { layout: 'month_view', theme: 'dark', 'metadata[source]': 'agency_backend' } });
    Cal.ns.audit("ui", { theme: 'dark', layout: 'month_view', hideEventTypeDetails: false, cssVarsPerTheme: { dark: { 'cal-brand': '#ff4533', 'cal-brand-emphasis': '#ff220e', 'cal-brand-text': '#ffffff', 'cal-bg': '#0d0d0d', 'cal-bg-emphasis': '#171717', 'cal-bg-muted': '#0a0a0a', 'cal-bg-subtle': '#111111', 'cal-border': 'rgba(255,255,255,0.1)', 'cal-border-subtle': 'rgba(255,255,255,0.08)', 'cal-text': '#ffffff', 'cal-text-emphasis': '#ffffff', 'cal-text-muted': 'rgba(255,255,255,0.56)', 'cal-text-subtle': 'rgba(255,255,255,0.56)' } } });
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '600px 0px' });
    io.observe(el);
  } else load();
})();
