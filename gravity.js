// /gravity: "Get more info" → name, email, LinkedIn → system details + Cal.com booking.
// Each lead is emailed to kartik@vobetmedia.com (FormSubmit) and copied to the CRM.
(() => {
  const form = document.getElementById('gravityForm');
  if (!form) return;
  const $ = (id) => document.getElementById(id);
  const MAIL_URL = 'https://formsubmit.co/ajax/kartik@vobetmedia.com';
  const CRM_URL = 'https://ejldizwnwlqobppycirk.supabase.co/functions/v1/lead-intake/website?key=pk_f8553d026a6acb6151db355f';
  const CAL_LINK = 'kartiksh/audit';
  const SAVED = 'vm_gravity';

  $('gravityOpen').addEventListener('click', (e) => {
    e.currentTarget.setAttribute('aria-expanded', 'true');
    $('gravityStart').hidden = true;
    $('gravityCard').hidden = false;
    $('gName').focus();
  });

  // Runs in the background: keepalive lets it finish even if the visitor leaves the page.
  const post = (url, body) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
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
  // twice while the page is open, then again on the next visit.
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
      config: { layout: 'month_view', theme: 'dark', name: lead.name, email: lead.email, 'metadata[source]': 'gravity', 'metadata[linkedin]': lead.linkedin },
    });
    Cal.ns.gravity('ui', { theme: 'dark', layout: 'month_view', hideEventTypeDetails: false, cssVarsPerTheme: { dark: { 'cal-brand': '#ff4533', 'cal-brand-emphasis': '#ff220e', 'cal-brand-text': '#ffffff', 'cal-bg': '#0d0d0d', 'cal-bg-emphasis': '#171717', 'cal-bg-muted': '#0a0a0a', 'cal-bg-subtle': '#111111' } } });
  };

  const unlock = (lead, move) => {
    $('gravityStart').hidden = false;
    $('gravityStart').innerHTML = '<a href="#book" class="btn btn--primary btn--lg">Book your call</a><a href="#system" class="btn btn--ghost btn--lg">See the system</a>';
    $('gravityCard').hidden = true;
    $('gravityDetails').hidden = false;
    loadCalendar(lead);
    if (move) {
      $('gravityTitle').focus({ preventScroll: true });
      $('system').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (form.elements._honey.value) return;
    const lead = {
      name: $('gName').value.trim(),
      email: $('gEmail').value.trim(),
      linkedin: $('gLinkedin').value.trim(),
    };
    try { sessionStorage.setItem(SAVED, JSON.stringify(lead)); } catch (err) { /* best effort */ }
    deliver({ lead: Object.assign({}, attribution(), lead, { page_url: location.href }), mail: true, crm: true }, 2);
    unlock(lead, true);
  });

  // Refreshing the page in the same tab keeps the details open.
  try {
    const saved = JSON.parse(sessionStorage.getItem(SAVED) || 'null');
    if (saved && saved.email) unlock(saved, false);
  } catch (e) { /* ignore */ }

  try {
    const job = JSON.parse(localStorage.getItem(PENDING) || 'null');
    if (job && job.lead) deliver(job, 0);
  } catch (e) { /* ignore */ }
})();
