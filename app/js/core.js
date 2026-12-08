/* Families First Data Platform - core: indexes, dates, rules engine, demo state */
(function () {
  const D = window.FF_DATA;
  const FF = (window.FF = { D });
  const DAY = 86400000;

  // ---------------------------------------------------------------- dates
  const day = (s) => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; };
  FF.day = day;
  FF.today = day(D.meta.today);
  FF.iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  FF.ago = (s) => FF.today - day(s);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  FF.fmt = (s) => { if (!s) return '–'; const [y, m, d] = s.split('-').map(Number); return `${d} ${MON[m - 1]} ${y}`; };
  FF.fmtShort = (s) => { if (!s) return '–'; const [y, m, d] = s.split('-').map(Number); return `${d} ${MON[m - 1]}`; };
  FF.monthKey = (s) => s.slice(0, 7);
  FF.monthLabel = (k) => { const [y, m] = k.split('-').map(Number); return `${MON[m - 1]} ${String(y).slice(2)}`; };
  FF.relDays = (s) => {
    const n = FF.ago(s);
    if (n === 0) return 'today';
    if (n === 1) return 'yesterday';
    if (n < 0) return `in ${-n} days`;
    if (n < 14) return `${n} days ago`;
    if (n < 60) return `${Math.round(n / 7)} weeks ago`;
    return `${Math.round(n / 30.4)} months ago`;
  };
  FF.age = (dob) => { const [y, m, d] = dob.split('-').map(Number); const [ty, tm, td] = D.meta.today.split('-').map(Number); return ty - y - ((tm < m || (tm === m && td < d)) ? 1 : 0); };
  FF.months = (fromIso, toIso) => {
    const out = []; let [y, m] = fromIso.split('-').map(Number); const [ty, tm] = toIso.split('-').map(Number);
    while (y < ty || (y === ty && m <= tm)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
    return out;
  };

  // ---------------------------------------------------------------- helpers
  FF.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  FF.by = (arr, k) => Object.fromEntries(arr.map((x) => [x[k], x]));
  FF.group = (arr, fn) => { const m = {}; arr.forEach((x) => { const k = typeof fn === 'function' ? fn(x) : x[fn]; (m[k] = m[k] || []).push(x); }); return m; };
  FF.sum = (arr, fn = (x) => x) => arr.reduce((a, x) => a + fn(x), 0);
  FF.pct = (a, b) => (b ? (100 * a) / b : 0);
  FF.round = (v, n = 0) => { const p = 10 ** n; return Math.round(v * p) / p; };
  FF.initials = (name) => name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const AV_COL = ['#257de0', '#f47230', '#00a888', '#d28e05', '#e24d8b', '#008a17', '#6a4ce2', '#ec4647'];
  FF.avatarColor = (id) => AV_COL[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % AV_COL.length];
  FF.avatar = (id, name, size = 26) => `<span class="avatar" style="background:${FF.avatarColor(id)};width:${size}px;height:${size}px">${FF.esc(FF.initials(name))}</span>`;
  FF.toast = (msg) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); };

  // ---------------------------------------------------------------- indexes
  FF.fam = FF.by(D.families, 'id');
  FF.person = FF.by(D.people, 'id');
  FF.staff = FF.by(D.staff, 'id');
  FF.org = FF.by(D.orgs, 'id');
  FF.addr = FF.by(D.addresses, 'id');
  FF.ward = FF.by(D.wards, 'name');
  FF.eventsByFam = FF.group(D.events, 'family_id');
  FF.epsByFam = FF.group(D.episodes, 'family_id');
  FF.refsByFam = FF.group(D.referrals, 'family_id');
  FF.allocByFam = FF.group(D.allocations, 'family_id');
  FF.eventById = FF.by(D.events, 'id');
  FF.personName = (id) => { const p = FF.person[id]; return p ? `${p.first_name} ${p.last_name}` : id; };
  FF.membersOf = (fid) => FF.fam[fid].member_ids.map((id) => FF.person[id]);
  FF.childrenOf = (fid) => FF.membersOf(fid).filter((p) => p.role === 'Child' && p.family_ids[0] === fid);

  FF.LEVELS = ['Emerging (not open)', 'Universal Early Support', 'Family Help (Targeted)', 'Family Help (s17 CIN)',
    'Child Protection (MACPT)', 'Looked After', 'Closed - post-closure monitoring'];
  FF.LEVEL_SHORT = { 'Emerging (not open)': 'Emerging', 'Universal Early Support': 'Early Support', 'Family Help (Targeted)': 'Family Help',
    'Family Help (s17 CIN)': 'CIN (s17)', 'Child Protection (MACPT)': 'Child Protection', 'Looked After': 'Looked After',
    'Closed - post-closure monitoring': 'Closed (monitoring)' };
  FF.DOMAINS = ["Children's Services", 'Police', 'Housing', 'Welfare', 'Health', 'Education'];
  FF.DOMAIN_SHORT = { "Children's Services": 'Social care', Police: 'Police', Housing: 'Housing', Welfare: 'Welfare', Health: 'Health', Education: 'Education' };

  // ---------------------------------------------------------------- rules (Early Warning Indicator Matrix)
  // Transparent, editable rules. Not a predictive model: every point is traceable to a recorded event.
  FF.RULE_META = {
    POL_DA: ['Domestic abuse incident notified', 'Police', 'MET Police (CRIS / Operation Encompass)'],
    POL_ARREST: ['Arrest of household adult', 'Police', 'MET Police (CRIS)'],
    POL_EFH: ['Exploitation / extra-familial harm concern', 'Police', 'MET Police / Adolescent Safeguarding'],
    POL_MISSING: ['Child reported missing', 'Police', 'MET Police (Merlin)'],
    HSG_ARREARS: ['Rent arrears over 8 weeks', 'Housing', 'Tenancy & Revenue'],
    HSG_NOSP: ['Notice of Seeking Possession served', 'Housing', 'Tenancy & Revenue'],
    HSG_HOMELESS: ['Homelessness application', 'Housing', 'Housing Options'],
    HSG_TA: ['Placed in temporary accommodation', 'Housing', 'TA Management System'],
    HSG_TA_MOVE: ['TA move / out-of-borough placement', 'Housing', 'TA Management System'],
    WEL_JOBLOSS: ['Job loss / new Universal Credit claim', 'Welfare', 'DWP / Jobcentre Plus'],
    WEL_SANCTION: ['UC sanction or benefit cap applied', 'Welfare', 'DWP / Jobcentre Plus'],
    WEL_LIFT: ['LIFT: household income shortfall', 'Welfare', 'LIFT'],
    HLT_IMMS: ['Missed childhood immunisations', 'Health', 'GP / CHIS'],
    HLT_AMH: ['Adult mental health referral', 'Health', 'GP / Oxleas'],
    HLT_PERINATAL: ['Perinatal mental health referral', 'Health', 'Oxleas Perinatal'],
    HLT_AE: ['Child A&E attendance (injury)', 'Health', 'NHS A&E'],
    HLT_HV_MISSED: ['Missed health visitor review', 'Health', '0-19 Health Service'],
    HLT_CAMHS: ['CAMHS referral', 'Health', 'CAMHS'],
    HLT_SUBSTANCE: ['Adult substance misuse referral', 'Health', 'Drug & Alcohol Service'],
    EDU_ABSENCE: ['Persistent absence (<90%)', 'Education', 'School MIS'],
    EDU_SEVERE: ['Severe absence (<50%)', 'Education', 'School MIS'],
    EDU_LATE: ['Lateness pattern reported to MASH', 'Education', 'School DSL / MASH'],
    EDU_SUSP: ['Suspension', 'Education', 'Education Management System'],
    EDU_PEX: ['Permanent exclusion', 'Education', 'Education Management System'],
    EDU_CME: ['Child missing education', 'Education', 'Education Management System'],
    EDU_DSL: ['School DSL safeguarding concern', 'Education', 'School DSL / MASH'],
    SC_MASH: ['MASH contact - no further action', "Children's Services", 'Liquidlogic'],
    // composite rules (derived, not single events)
    REPEAT_DA: ['Repeat domestic abuse (2+ in 6 months)', 'Police', 'Derived'],
    REPEAT_AE: ['Repeat child A&E attendance (2+ in 6 months)', 'Health', 'Derived'],
    SC_REREF: ['Re-referral within 12 months', "Children's Services", 'Derived (Liquidlogic)'],
    SC_PRIOR_CP: ['Previous Child Protection plan (family history)', "Children's Services", 'Derived (Liquidlogic)'],
    MULTI_3: ['Signals across 3 agencies', 'Composite', 'Derived'],
    MULTI_4: ['Signals across 4+ agencies', 'Composite', 'Derived'],
    RISING: ['Rising trend (3+ signals in 45 days)', 'Composite', 'Derived'],
    LINKED_DA: ['Adult in household linked to DA in another family', 'Police', 'Derived (cross-family match)'],
  };
  FF.RULES_DEFAULT = {
    POL_DA: { rag: 'R', w: 30, win: 180 }, POL_ARREST: { rag: 'A', w: 15, win: 180 }, POL_EFH: { rag: 'R', w: 30, win: 180 },
    POL_MISSING: { rag: 'R', w: 25, win: 90 }, HSG_ARREARS: { rag: 'A', w: 12, win: 120 }, HSG_NOSP: { rag: 'R', w: 25, win: 180 },
    HSG_HOMELESS: { rag: 'A', w: 15, win: 180 }, HSG_TA: { rag: 'A', w: 10, win: 365 }, HSG_TA_MOVE: { rag: 'A', w: 10, win: 180 },
    WEL_JOBLOSS: { rag: 'A', w: 10, win: 120 }, WEL_SANCTION: { rag: 'A', w: 12, win: 120 }, WEL_LIFT: { rag: 'A', w: 8, win: 180 },
    HLT_IMMS: { rag: 'A', w: 6, win: 365 }, HLT_AMH: { rag: 'A', w: 15, win: 180 }, HLT_PERINATAL: { rag: 'R', w: 25, win: 180 },
    HLT_AE: { rag: 'A', w: 15, win: 180 }, HLT_HV_MISSED: { rag: 'A', w: 8, win: 180 }, HLT_CAMHS: { rag: 'A', w: 10, win: 180 },
    HLT_SUBSTANCE: { rag: 'A', w: 15, win: 180 }, EDU_ABSENCE: { rag: 'A', w: 10, win: 90 }, EDU_SEVERE: { rag: 'R', w: 25, win: 90 },
    EDU_LATE: { rag: 'A', w: 6, win: 90 }, EDU_SUSP: { rag: 'A', w: 10, win: 120 }, EDU_PEX: { rag: 'R', w: 25, win: 180 },
    EDU_CME: { rag: 'R', w: 30, win: 90 }, EDU_DSL: { rag: 'A', w: 10, win: 90 }, SC_MASH: { rag: 'A', w: 10, win: 180 },
    REPEAT_DA: { rag: 'R', w: 15, win: 180 }, REPEAT_AE: { rag: 'R', w: 15, win: 180 }, SC_REREF: { rag: 'R', w: 20, win: 365 },
    SC_PRIOR_CP: { rag: 'A', w: 8, win: 3650 }, MULTI_3: { rag: 'A', w: 15, win: 180 }, MULTI_4: { rag: 'R', w: 25, win: 180 },
    RISING: { rag: 'A', w: 10, win: 45 }, LINKED_DA: { rag: 'R', w: 25, win: 730 },
  };
  FF.BANDS = [['Critical', 100], ['High', 60], ['Medium', 30], ['Low', 0]];
  // Ceiling of expected risk for each level of support. Above it = "support gap" (need exceeds the current offer).
  FF.LEVEL_CEILING = { 'Emerging (not open)': 30, 'Closed - post-closure monitoring': 30, 'Universal Early Support': 60,
    'Family Help (Targeted)': 100, 'Family Help (s17 CIN)': 140, 'Child Protection (MACPT)': 1e9, 'Looked After': 1e9 };
  FF.decay = (age) => (age <= 30 ? 1 : age <= 90 ? 0.75 : 0.5);

  // ---------------------------------------------------------------- suggested action templates
  FF.ACTION_TPL = {
    POL_DA: ['Domestic Abuse', 'Contact victim, complete DASH risk assessment, consider MARAC referral.'],
    POL_ARREST: ['Police', 'Share arrest outcome with lead practitioner; review safety plan for children.'],
    POL_EFH: ['Adolescent Safeguarding', 'Contextual safeguarding assessment; disruption plan with police.'],
    POL_MISSING: ['Adolescent Safeguarding', 'Return home interview within 72 hours; update missing-from-home plan.'],
    HSG_ARREARS: ['Housing', 'Tenancy sustainment visit; agree affordable repayment plan and DHP check.'],
    HSG_NOSP: ['Housing', 'Pause possession action pending joint review; income maximisation referral.'],
    HSG_HOMELESS: ['Housing', 'Prevention duty assessment; explore in-borough options near school.'],
    HSG_TA: ['Housing', 'TA welfare check; confirm school travel and GP registration.'],
    HSG_TA_MOVE: ['Housing', 'Review suitability of out-of-borough placement; request move back in-borough.'],
    WEL_JOBLOSS: ['Welfare', 'Jobcentre work coach referral; check UC claim and childcare support.'],
    WEL_SANCTION: ['Welfare', 'Review sanction / cap with DWP; apply for hardship payment.'],
    WEL_LIFT: ['Welfare', 'Benefit maximisation check via LIFT; Household Support Fund application.'],
    HLT_IMMS: ['Health', 'Health visitor to arrange catch-up immunisations at GP practice.'],
    HLT_AMH: ['Adult Health', 'Liaise with GP / Oxleas re: parent mental health and impact on parenting.'],
    HLT_PERINATAL: ['Health', 'Joint visit with perinatal team; Family Hub infant feeding and bonding support.'],
    HLT_AE: ['Health', 'Review A&E attendance with health visitor / school nurse; check injury pattern.'],
    HLT_HV_MISSED: ['Health', 'Re-book developmental review; home visit if second no-access.'],
    HLT_CAMHS: ['Health', 'Track CAMHS waiting list; school-based wellbeing support in the interim.'],
    HLT_SUBSTANCE: ['Adult Health', 'Substance misuse worker to engage parent; safe storage advice.'],
    EDU_ABSENCE: ['Education', 'Attendance support meeting with school; agree attendance plan.'],
    EDU_SEVERE: ['Education', 'EWO home visit; multi-agency attendance panel.'],
    EDU_LATE: ['Education', 'School DSL to discuss morning routine and barriers with parent.'],
    EDU_SUSP: ['Education', 'Reintegration meeting; review SEMH needs and SEND support.'],
    EDU_PEX: ['Education', 'Secure alternative provision within 6 days; Virtual School advice.'],
    EDU_CME: ['Education', 'Children Missing Education checks; locate child and confirm school place.'],
    EDU_DSL: ['Family Help', 'Lead practitioner to follow up DSL concern with family.'],
    SC_MASH: ['Family Help', 'Offer early support conversation; signpost to Family Hub.'],
  };
  FF.SERVICES = ['Family Help', 'MACPT', 'Adolescent Safeguarding', 'FGDM', 'MASH', 'Police', 'Domestic Abuse', 'Housing',
    'Health', 'Adult Health', 'Education', 'Welfare'];
  FF.SERVICE_ICON = { 'Family Help': '⌂', MACPT: '⛨', 'Adolescent Safeguarding': '◆', FGDM: '❖', MASH: '⚑', Police: '⚖',
    'Domestic Abuse': '♀', Housing: '⌂', Health: '✚', 'Adult Health': '✚', Education: '✎', Welfare: '£' };

  // ---------------------------------------------------------------- demo state (localStorage overlay)
  const LS = 'ff_platform_demo_v1';
  let S;
  try { S = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { S = {}; }
  S.newActions = S.newActions || []; S.patches = S.patches || {}; S.dismissed = S.dismissed || {}; S.rules = S.rules || {};
  FF.state = S;
  FF.save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } FF.invalidate(); };
  FF.resetDemo = () => { localStorage.removeItem(LS); location.reload(); };

  FF.rules = () => {
    const r = {};
    for (const k in FF.RULES_DEFAULT) r[k] = Object.assign({}, FF.RULES_DEFAULT[k], S.rules[k] || {});
    return r;
  };

  let _actions = null;
  FF.actions = () => {
    if (_actions) return _actions;
    _actions = D.actions.concat(S.newActions).map((a) => {
      const p = S.patches[a.id];
      if (!p) return a;
      return Object.assign({}, a, p, { updates: (a.updates || []).concat(p.extraUpdates || []) });
    });
    return _actions;
  };
  FF.actionsByFam = () => FF.group(FF.actions(), 'family_id');
  FF.isOverdue = (a) => a.status !== 'Complete' && FF.day(a.due) < FF.today;
  FF.statusClass = (a) => (FF.isOverdue(a) ? 'st-Overdue' : 'st-' + a.status.split(' ')[0].replace(/[^A-Za-z]/g, ''));
  FF.statusText = (a) => (FF.isOverdue(a) ? `Overdue · ${a.status}` : a.status);
  FF.patchAction = (id, patch) => { S.patches[id] = Object.assign(S.patches[id] || {}, patch); FF.save(); };
  FF.addUpdate = (id, by, text) => {
    const p = (S.patches[id] = S.patches[id] || {});
    p.extraUpdates = (p.extraUpdates || []).concat([{ date: D.meta.today, by, text }]);
    FF.save();
  };
  FF.createAction = (a) => {
    const n = D.actions.length + S.newActions.length + 1;
    const act = Object.assign({ id: 'T' + String(n).padStart(4, '0'), status: 'Open', created: D.meta.today, updates: [], completed: null, outcome: null }, a);
    S.newActions.push(act); FF.save(); return act;
  };
  FF.dismiss = (key, reason) => { S.dismissed[key] = { reason, date: D.meta.today }; FF.save(); };

  // ---------------------------------------------------------------- assessment engine
  let _assess = null;
  FF.invalidate = () => { _actions = null; _assess = null; _workload = null; };

  function assessFamily(f, rules, actionedEvents) {
    const evs = FF.eventsByFam[f.id] || [];
    const flags = [];
    const add = (code, ev, ageDays, extra) => {
      const r = rules[code];
      if (!r || r.w <= 0) return;
      const pts = Math.round(r.w * (ev ? FF.decay(ageDays) : 1));
      flags.push(Object.assign({ code, rag: r.rag, pts, ev, age: ageDays, label: FF.RULE_META[code][0], domain: FF.RULE_META[code][1],
        actioned: ev ? actionedEvents.has(ev.id) : true, dismissed: ev ? !!S.dismissed[ev.id] : false }, extra || {}));
    };
    const counts = {};
    for (const e of evs) {
      const r = rules[e.type]; if (!r) continue;
      const age = FF.ago(e.date);
      if (age < 0 || age > r.win) continue;
      add(e.type, e, age);
      if (age <= 180) counts[e.type] = (counts[e.type] || 0) + 1;
    }
    if ((counts.POL_DA || 0) >= 2) add('REPEAT_DA', null, 0, { detail: `${counts.POL_DA} incidents in 6 months` });
    if ((counts.HLT_AE || 0) >= 2) add('REPEAT_AE', null, 0, { detail: `${counts.HLT_AE} attendances in 6 months` });
    const reref = (FF.refsByFam[f.id] || []).find((r) => r.re_referral && FF.ago(r.date) <= rules.SC_REREF.win);
    if (reref) add('SC_REREF', null, 0, { detail: `Re-referral on ${FF.fmt(reref.date)} (${reref.source})` });
    if (f.prior_cp) add('SC_PRIOR_CP', null, 0, { detail: 'Recorded in Liquidlogic' });
    // relationship insight: a current household adult has domestic-abuse history recorded against another family
    f.member_ids.map((id) => FF.person[id]).filter((p) => p.family_ids.length > 1 && !p.is_child && (p.household || p.role === 'Father')).forEach((p) => {
      const hit = p.family_ids.filter((x) => x !== f.id).flatMap((x) => FF.eventsByFam[x] || [])
        .find((e) => e.person_id === p.id && e.type === 'POL_DA' && FF.ago(e.date) <= rules.LINKED_DA.win);
      if (hit) add('LINKED_DA', null, 0, { detail: `${p.first_name} ${p.last_name}: incident ${FF.fmt(hit.date)} in ${FF.fam[hit.family_id].ref}`, personId: p.id });
    });
    const domains = new Set(flags.filter((x) => x.ev).map((x) => x.domain));
    if (domains.size >= 4) add('MULTI_4', null, 0, { detail: [...domains].join(', ') });
    else if (domains.size >= 3) add('MULTI_3', null, 0, { detail: [...domains].join(', ') });
    const last45 = evs.filter((e) => FF.ago(e.date) <= 45 && FF.ago(e.date) >= 0).length;
    const prev90 = evs.filter((e) => FF.ago(e.date) > 45 && FF.ago(e.date) <= 135).length;
    const rising = last45 >= 3 && last45 > prev90 / 2;
    if (rising) add('RISING', null, 0, { detail: `${last45} signals in last 45 days vs ${prev90} in the 90 days before` });

    const score = FF.sum(flags, (x) => x.pts);
    const band = FF.BANDS.find(([, t]) => score >= t)[0];
    const byDomain = {};
    FF.DOMAINS.forEach((d) => (byDomain[d] = { R: 0, A: 0, pts: 0 }));
    flags.forEach((x) => { if (byDomain[x.domain]) { byDomain[x.domain][x.rag]++; byDomain[x.domain].pts += x.pts; } });
    const unactioned = flags.filter((x) => x.ev && !x.actioned && !x.dismissed);
    const ceiling = FF.LEVEL_CEILING[f.level];
    return {
      fid: f.id, flags: flags.sort((a, b) => b.pts - a.pts), score, band, byDomain, domains: domains.size,
      red: flags.filter((x) => x.rag === 'R').length, amber: flags.filter((x) => x.rag === 'A').length,
      unactioned, rising, last45, gap: score >= ceiling,
      lastSignal: evs.length ? evs[evs.length - 1].date : null,
    };
  }

  FF.assessAll = () => {
    if (_assess) return _assess;
    const rules = FF.rules();
    const actionedEvents = new Set(FF.actions().filter((a) => a.trigger_event_id).map((a) => a.trigger_event_id));
    _assess = {};
    D.families.forEach((f) => (_assess[f.id] = assessFamily(f, rules, actionedEvents)));
    // rank
    Object.values(_assess).sort((a, b) => b.score - a.score).forEach((a, i) => (a.rank = i + 1));
    return _assess;
  };
  FF.assess = (fid) => FF.assessAll()[fid];
  FF.bandColor = (b) => ({ Critical: 'var(--critical)', High: 'var(--serious)', Medium: 'var(--warning)', Low: 'var(--neutral)' }[b]);

  // ---------------------------------------------------------------- workload
  let _workload = null;
  FF.workload = () => {
    if (_workload) return _workload;
    const w = {};
    D.staff.forEach((s) => (w[s.id] = { staff: s, open: 0, overdue: 0, lead: 0 }));
    FF.actions().forEach((a) => { if (a.status !== 'Complete' && w[a.assignee_id]) { w[a.assignee_id].open++; if (FF.isOverdue(a)) w[a.assignee_id].overdue++; } });
    D.families.forEach((f) => { if (f.lead_worker_id && w[f.lead_worker_id]) w[f.lead_worker_id].lead++; });
    Object.values(w).forEach((x) => { x.load = (x.open + x.lead * 2) / x.staff.capacity; });
    _workload = w;
    return w;
  };
  FF.suggestAssignee = (service, fam) => {
    if ((service === 'Family Help' || service === 'MACPT' || service === 'Adolescent Safeguarding') && fam && fam.lead_worker_id
      && FF.staff[fam.lead_worker_id].service === service) return FF.staff[fam.lead_worker_id];
    const wl = FF.workload();
    const pool = D.staff.filter((s) => s.service === service);
    if (!pool.length) return null;
    return pool.slice().sort((a, b) => wl[a.id].load - wl[b.id].load)[0];
  };

  // ---------------------------------------------------------------- recommendations (pre-emptive layer)
  FF.recommendations = () => {
    const A = FF.assessAll();
    const recs = [];
    for (const f of D.families) {
      const a = A[f.id];
      if (a.band === 'Low' && !a.unactioned.some((x) => x.rag === 'R')) continue;
      // family-level: emerging or closed families with a support gap need an owner first
      if (!f.lead_worker_id && a.gap && !S.dismissed['FAM:' + f.id] && !FF.actions().some((x) => x.family_id === f.id && x.source === 'Triage' )) {
        const closed = f.level.startsWith('Closed');
        recs.push({ key: 'FAM:' + f.id, fam: f, a, kind: 'family', rag: a.band === 'Critical' ? 'R' : 'A',
          service: 'MASH', pts: a.score,
          title: closed ? 'Re-emerging need after closure' : 'Family not known to Family Help - multi-agency signals',
          desc: closed ? 'Contact family (6-month post-closure check), review signals with partners, consider re-opening Family Help.'
            : 'MASH triage: seek consent to share, hold early support conversation and allocate a lead practitioner if need confirmed.',
          targets: FF.membersOf(f.id).filter((p) => p.household && !p.is_child).map((p) => p.id).slice(0, 2) });
      }
      for (const fl of a.unactioned) {
        const tpl = FF.ACTION_TPL[fl.code]; if (!tpl) continue;
        recs.push({ key: fl.ev.id, fam: f, a, kind: 'flag', flag: fl, rag: fl.rag, service: tpl[0], pts: fl.pts,
          title: `${fl.label} – ${FF.personName(fl.ev.person_id)}`, desc: tpl[1], targets: [fl.ev.person_id] });
      }
    }
    recs.forEach((r) => (r.priority = r.a.score + r.pts + (r.rag === 'R' ? 20 : 0) + (r.kind === 'family' ? 25 : 0)));
    // spread the queue across families: each further recommendation for the same family drops down the list
    const byFam = FF.group(recs, (r) => r.fam.id);
    Object.values(byFam).forEach((list) => list.sort((x, y) => y.priority - x.priority).forEach((r, i) => (r.priority -= i * 30)));
    return recs.sort((x, y) => y.priority - x.priority);
  };

  // ---------------------------------------------------------------- staff options html
  FF.staffOptions = (selectedId, service) => {
    const wl = FF.workload();
    const groups = FF.group(D.staff, 'service');
    return Object.keys(groups).map((svc) => `<optgroup label="${FF.esc(svc)}">` + groups[svc].map((s) =>
      `<option value="${s.id}" ${s.id === selectedId ? 'selected' : ''}>${FF.esc(s.name)} · ${Math.round(wl[s.id].load * 100)}% load</option>`).join('') + '</optgroup>').join('');
  };
})();
