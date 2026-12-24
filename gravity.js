// GRAVITY funnel. /gravity collects name, email and LinkedIn, then opens /gravity-system.
// /gravity-system sends the lead (email to kartik@vobetmedia.com via FormSubmit, plus the CRM)
// in the background, unlocks the GRAVITY files, and shows the service with the Cal.com calendar.
(() => {
  const $ = (id) => document.getElementById(id);
  const DETAILS = '/gravity-system';
  const MAIL_URL = 'https://formsubmit.co/ajax/kartik@vobetmedia.com';
  const CRM_URL = 'https://ejldizwnwlqobppycirk.supabase.co/functions/v1/lead-intake/website?key=pk_f8553d026a6acb6151db355f';
  const CAL_LINK = 'kartiksh/audit';
  const SAVED = 'vm_gravity';

  const read = (key) => {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  };

  // Runs in the background: keepalive lets it finish even if the visitor leaves the page.
  // FormSubmit can take 20+ seconds to answer, so the limit is long to avoid sending twice.
  const post = (url, body) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 90000);
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
      signal: ctrl.signal,
    })
      .then((r) => r.json().catch(() => ({})).then((data) => ({ ok: r.ok, data })))
      .catch(() => ({ ok: false, data: {} }))
      .finally(() => clearTimeout(timer));
  };

  const attribution = () => {
    try { return JSON.parse(sessionStorage.getItem('vm_attr') || '{}') || {}; } catch (e) { return {}; }
  };

  const sendMail = (lead) => post(MAIL_URL, Object.assign({}, lead, {
    _subject: 'New GRAVITY lead: ' + lead.name,
    _template: 'table',
    _captcha: 'false',
    _replyto: lead.email,
  })).then((r) => r.ok && String(r.data.success) === 'true');

  const sendCrm = (lead) => post(CRM_URL, Object.assign({}, lead, { form_name: 'GRAVITY page' })).then((r) => r.ok);

  // Each copy (email, CRM) is kept in this browser until it is accepted, and retried:
  // once while the page is open, then again on the next visit.
  const PENDING = 'vm_gravity_pending';
  const keep = (job) => {
    try {
      if (job.mail || job.crm) localStorage.setItem(PENDING, JSON.stringify(job));
      else localStorage.removeItem(PENDING);
    } catch (e) { /* storage blocked: the open-page retries still run */ }
  };
  const deliver = (job, retries) => {
    keep(job);
    const done = (key) => (ok) => { if (ok) { job[key] = false; keep(job); } };
    Promise.all([
      job.mail && sendMail(job.lead).then(done('mail')),
      job.crm && sendCrm(job.lead).then(done('crm')),
    ]).then(() => {
      if ((job.mail || job.crm) && retries > 0) setTimeout(() => deliver(job, retries - 1), 15000);
    });
  };

  // ── /gravity ──
  const form = $('gravityForm');
  if (form) {
    $('gravityOpen').addEventListener('click', (e) => {
      e.currentTarget.setAttribute('aria-expanded', 'true');
      $('gravityStart').hidden = true;
      $('gravityCard').hidden = false;
      $('gName').focus();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (form.elements._honey.value) return;
      const lead = {
        name: $('gName').value.trim(),
        email: $('gEmail').value.trim(),
        linkedin: $('gLinkedin').value.trim(),
      };
      const job = { lead: Object.assign({}, attribution(), lead, { page_url: location.href }), mail: true, crm: true };
      try {
        localStorage.setItem(SAVED, JSON.stringify(lead));
        localStorage.setItem(PENDING, JSON.stringify(job));
      } catch (err) {
        deliver(job, 0); // storage blocked: send from here instead of the next page
      }
      location.href = DETAILS + (read(SAVED) ? '' : '#files');
    });
    return;
  }

  // ── /gravity-system ──
  if (!$('gravityCal')) return;
  let calLoaded = false;
  const loadCalendar = (lead) => {
    if (calLoaded) return;
    calLoaded = true;
    (function (C, A, L) { let p = function (a, ar) { a.q.push(ar); }; let d = C.document; C.Cal = C.Cal || function () { let cal = C.Cal; let ar = arguments; if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; d.head.appendChild(d.createElement("script")).src = A; cal.loaded = true; } if (ar[0] === L) { const api = function () { p(api, arguments); }; const namespace = ar[1]; api.q = api.q || []; if (typeof namespace === "string") { cal.ns[namespace] = cal.ns[namespace] || api; p(cal.ns[namespace], ar); p(cal, ["initNamespace", namespace]); } else p(cal, ar); return; } p(cal, ar); }; })(window, "https://app.cal.com/embed/embed.js", "init");
    Cal('init', 'gravity', { origin: 'https://app.cal.com' });
    $('gravityCal').innerHTML = '';
    Cal.ns.gravity('inline', {
      elementOrSelector: '#gravityCal',
      calLink: CAL_LINK,
      config: Object.assign({ layout: 'month_view', theme: 'dark', 'metadata[source]': 'gravity' }, lead && { name: lead.name, email: lead.email, 'metadata[linkedin]': lead.linkedin }),
    });
    Cal.ns.gravity('ui', { theme: 'dark', layout: 'month_view', hideEventTypeDetails: false, cssVarsPerTheme: { dark: { 'cal-brand': '#ff4533', 'cal-brand-emphasis': '#ff220e', 'cal-brand-text': '#ffffff', 'cal-bg': '#0d0d0d', 'cal-bg-emphasis': '#171717', 'cal-bg-muted': '#0a0a0a', 'cal-bg-subtle': '#111111' } } });
  };

  const lead = read(SAVED);
  if (lead && lead.name) $('gsHello').textContent = 'Here it is, ' + lead.name.split(/\s+/)[0];
  const job = read(PENDING);
  if (job && job.lead) deliver(job, 1);

  // The files unlock once the form has been filled in. #files covers browsers that block storage.
  if ((lead && lead.email) || location.hash === '#files') {
    document.querySelectorAll('[data-file]').forEach((a) => {
      a.href = a.dataset.file;
      a.setAttribute('download', '');
    });
    $('gsLocked').hidden = true;
  }

  const el = $('gravityCal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((en) => {
      if (en.some((x) => x.isIntersecting)) { io.disconnect(); loadCalendar(lead); }
    }, { rootMargin: '900px 0px' });
    io.observe(el);
  } else loadCalendar(lead);
})();
