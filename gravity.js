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

  const post = (url, body) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
      .then((r) => r.json().catch(() => ({})).then((data) => ({ ok: r.ok, data })))
      .catch(() => ({ ok: false, data: {} }))
      .finally(() => clearTimeout(timer));
  };

  const attribution = () => {
    try { return JSON.parse(sessionStorage.getItem('vm_attr') || '{}') || {}; } catch (e) { return {}; }
  };

  const send = (lead) => {
    const attr = attribution();
    const mail = post(MAIL_URL, Object.assign({}, attr, lead, {
      _subject: 'New GRAVITY lead: ' + lead.name,
      _template: 'table',
      _captcha: 'false',
      _replyto: lead.email,
      page: location.href,
    })).then((r) => r.ok && String(r.data.success) === 'true');
    const crm = post(CRM_URL, Object.assign({}, attr, lead, {
      form_name: 'GRAVITY page',
      page_url: location.href,
    })).then((r) => r.ok);
    // The lead is safe as soon as either copy lands.
    return Promise.all([mail, crm]).then((r) => r.some(Boolean));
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
    const btn = form.querySelector('button[type="submit"]');
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'One moment…';
    $('gravityError').hidden = true;
    send(lead).then((ok) => {
      btn.disabled = false;
      btn.textContent = label;
      if (!ok) { $('gravityError').hidden = false; return; }
      try { sessionStorage.setItem(SAVED, JSON.stringify(lead)); } catch (err) { /* best effort */ }
      unlock(lead, true);
    });
  });

  // Refreshing the page in the same tab keeps the details open.
  try {
    const saved = JSON.parse(sessionStorage.getItem(SAVED) || 'null');
    if (saved && saved.email) unlock(saved, false);
  } catch (e) { /* ignore */ }
})();
