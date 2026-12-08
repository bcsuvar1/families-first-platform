/* KPI overview: grouped scorecard (left) + drill-down panel (right) showing trend, breakdown and the
   underlying records for the selected KPI, each linking to the family or action. */
(function () {
  const FF = window.FF, D = FF.D, C = FF.chart, esc = FF.esc;
  const V = (FF.views = FF.views || {});
  const filt = { ward: '', eth: '', kpi: null };

  const subset = () => D.families.filter((f) => (!filt.ward || f.ward === filt.ward) && (!filt.eth || f.ethnicity === filt.eth));
  const median = (a) => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
  const avg = (a) => (a.length ? FF.sum(a) / a.length : null);
  const famLink = (fid, tab = '') => `<a href="#/family/${fid}${tab ? '/' + tab : ''}">${esc(FF.fam[fid].name)}</a><div class="sub">${FF.fam[fid].ref} · ${esc(FF.fam[fid].ward)}</div>`;
  const childCell = (c) => `<b>${esc(c.first_name)} ${esc(c.last_name)}</b><div class="sub">age ${FF.age(c.dob)}</div>`;

  // ---------------------------------------------------------------- KPI definitions
  FF.computeKpis = function (fams) {
    const fids = new Set(fams.map((f) => f.id));
    const inF = (x) => fids.has(x.family_id);
    const yr = (s) => s && FF.ago(s) <= 365 && FF.ago(s) >= 0;
    const months = FF.months(D.meta.programme_start, D.meta.today);
    const mIdx = Object.fromEntries(months.map((m, i) => [m, i]));
    const zeros = () => months.map(() => 0);
    const bump = (arr, d) => { const i = mIdx[FF.monthKey(d)]; if (i != null) arr[i]++; };
    const roll = (num, den, w = 3) => num.map((_, i) => { const a = Math.max(0, i - w + 1); const d = FF.sum(den.slice(a, i + 1)); return d ? FF.round(FF.pct(FF.sum(num.slice(a, i + 1)), d), 1) : null; });
    const A = FF.assessAll();

    // front door
    const refs = D.referrals.filter(inF);
    const refs12 = refs.filter((r) => yr(r.date));
    const refM = zeros(), nfaM = zeros(), rerefM = zeros();
    refs.forEach((r) => { bump(refM, r.date); if (r.outcome === 'No further action') bump(nfaM, r.date); if (r.re_referral) bump(rerefM, r.date); });
    const refRows = (list, hl) => list.slice().sort((a, b) => b.date.localeCompare(a.date)).map((r) => ({ fid: r.family_id, hl: hl(r),
      cells: [FF.fmt(r.date), famLink(r.family_id, 'history'), esc(r.source), esc(r.outcome) + (r.re_referral ? ' <span class="badge b-warning">re-referral</span>' : '')] }));
    const refCols = ['Date', 'Family', 'Source', 'Outcome'];
    const eps = D.episodes.filter(inF);
    const assessed = eps.filter((e) => e.assessment_days != null && FF.ago(e.start) <= 540);

    // pathways
    const ehTypes = ['Universal Early Support', 'Family Help (Targeted)'];
    const ehEps = eps.filter((e) => ehTypes.includes(e.type) && (!e.end || yr(e.end) || FF.ago(e.start) <= 365));
    const stepUps = ehEps.filter((e) => e.end_reason === 'Stepped up');
    const stepDowns = eps.filter((e) => e.start_reason === 'Step-down' && yr(e.start));
    const upM = zeros(), downM = zeros(), openM = zeros(), closeM = zeros();
    eps.forEach((e) => {
      if (e.start_reason === 'Step-up') bump(upM, e.start);
      if (e.start_reason === 'Step-down') bump(downM, e.start);
      if (e.start_reason === 'Referral') bump(openM, e.start);
      if (e.end && e.end_reason && e.end_reason.startsWith('Closed')) bump(closeM, e.end);
    });
    const dur = (e) => (e.end ? FF.day(e.end) : FF.today) - FF.day(e.start);
    const fg = fams.filter((f) => f.fgdm && f.fgdm.offered);
    const fgHeld = fg.filter((f) => f.fgdm.held);

    // safeguarding
    const kidsF = fams.flatMap((f) => FF.childrenOf(f.id).map((c) => ({ c, f })));
    const cin = kidsF.filter((x) => x.c.legal_status === 'Child in Need');
    const cp = kidsF.filter((x) => x.c.legal_status === 'Child Protection Plan');
    const cla = kidsF.filter((x) => x.c.placement);
    const kin = cla.filter((x) => x.c.placement === 'Kinship care');
    const closed = fams.filter((f) => f.closed);
    const stableWhy = (f) => {
      const rr = (FF.refsByFam[f.id] || []).find((r) => r.date > f.closed);
      if (rr) return `Re-referral ${FF.fmt(rr.date)}`;
      const red = A[f.id].flags.find((x) => x.rag === 'R' && x.ev && x.ev.date > f.closed);
      if (red) return `Red flag: ${red.label} (${FF.fmtShort(red.ev.date)})`;
      return null;
    };
    const stable = closed.filter((f) => !stableWhy(f));

    // education, workforce, prevention
    const openLevels = ['Universal Early Support', 'Family Help (Targeted)', 'Family Help (s17 CIN)', 'Child Protection (MACPT)', 'Looked After'];
    const openFams = fams.filter((f) => openLevels.includes(f.level));
    const swKids = openFams.flatMap((f) => FF.childrenOf(f.id).map((c) => ({ c, f }))).filter((x) => x.c.attendance_pct != null);
    const pa = swKids.filter((x) => x.c.attendance_pct < 90);
    const acts = FF.actions().filter(inF);
    const openActs = acts.filter((a) => a.status !== 'Complete');
    const overdue = openActs.filter(FF.isOverdue);
    const lagActs = acts.filter((a) => a.trigger_event_id && FF.eventById[a.trigger_event_id]).map((a) => ({ a, ev: FF.eventById[a.trigger_event_id], lag: FF.day(a.created) - FF.day(FF.eventById[a.trigger_event_id].date) }));
    const lagM = months.map((m) => median(lagActs.filter((x) => FF.monthKey(x.a.created) === m).map((x) => x.lag)));
    const unactRed = fams.flatMap((f) => A[f.id].unactioned.filter((x) => x.rag === 'R').map((x) => ({ f, x })));
    const actRow = (a) => ({ fid: a.family_id, hl: FF.isOverdue(a),
      cells: [`<a href="javascript:void 0" data-aid="${a.id}">${esc(a.description)}</a><div class="sub">${esc(a.service)} · ${esc(FF.staff[a.assignee_id].name)}</div>`, famLink(a.family_id, 'actions'), `${FF.fmt(a.due)}<div class="sub">${FF.relDays(a.due)}</div>`, `<span class="status ${FF.statusClass(a)}">${esc(FF.statusText(a))}</span>`] });

    const K = (o) => o;
    const groups = [
      { title: 'Front door & demand', kpis: [
        K({ id: 'refs', label: 'Referrals in the last 12 months', value: refs12.length, src: 'Liquidlogic / MASH',
          what: 'Contacts that progressed to a referral to Children\'s Services. Read alongside the NFA and re-referral rates: volume alone says little.',
          trend: { values: refM, name: 'Referrals per month' }, rows: refRows(refs12, () => false), cols: refCols, more: ['#/families', 'Family register'] }),
        K({ id: 'nfa', label: 'Referrals resulting in no further action', value: FF.pct(refs12.filter((r) => r.outcome === 'No further action').length, refs12.length), unit: '%', target: 30, better: 'low', src: 'Liquidlogic',
          what: 'Share of referrals closed with no further action. A high rate suggests system churn: families referred in without a clear need, or support offered at the door not being recorded.',
          trend: { values: roll(nfaM, refM), name: 'NFA rate (3-month rolling)', pct: 1 }, rows: refRows(refs12, (r) => r.outcome === 'No further action'), cols: refCols, hlLabel: 'NFA' }),
        K({ id: 'reref', label: 'Re-referrals within 12 months', value: FF.pct(refs12.filter((r) => r.re_referral).length, refs12.length), unit: '%', target: 18, better: 'low', src: 'Liquidlogic',
          what: 'Referrals for a family referred in the previous 12 months. The national average is around 21%. High re-referral means earlier support did not resolve the underlying need.',
          trend: { values: roll(rerefM, refM), name: 'Re-referral rate (3-month rolling)', pct: 1 }, rows: refRows(refs12.filter((r) => r.re_referral), () => true), cols: refCols }),
        K({ id: 'assess', label: 'Assessments completed within 45 days', value: FF.pct(assessed.filter((e) => e.assessment_days <= 45).length, assessed.length), unit: '%', target: 85, better: 'high', src: 'Liquidlogic / CIN census',
          what: 'Statutory assessments completed within the 45 working-day standard.',
          rows: assessed.slice().sort((a, b) => b.assessment_days - a.assessment_days).map((e) => ({ fid: e.family_id, hl: e.assessment_days > 45, cells: [famLink(e.family_id, 'history'), esc(FF.LEVEL_SHORT[e.type]), FF.fmt(e.start), `<b>${e.assessment_days}</b> days`] })),
          cols: ['Family', 'Assessment for', 'Started', 'Time taken'], hlLabel: 'over 45 days' }),
      ] },
      { title: 'Family Help & pathways', kpis: [
        K({ id: 'stepup', label: 'Step-up rate from Early Support / Family Help', value: FF.pct(stepUps.length, ehEps.length), unit: '%', target: 15, better: 'low', src: 'EHM / Liquidlogic',
          what: 'Share of early support and targeted Family Help episodes that escalated to statutory support (CIN or CP). The key test of whether early help is diverting families from statutory services.',
          trend: { values: upM, name: 'Step-ups per month' }, rows: stepUps.map((e) => ({ fid: e.family_id, hl: true, cells: [famLink(e.family_id, 'history'), esc(FF.LEVEL_SHORT[e.type]), FF.fmt(e.start), FF.fmt(e.end)] })),
          cols: ['Family', 'Stepped up from', 'Episode start', 'Stepped up on'] }),
        K({ id: 'stepdown', label: 'Step-downs to lower support (12 months)', value: stepDowns.length, src: 'Liquidlogic',
          what: 'Families safely stepped down from Child Protection or CIN to a lower level of support.',
          trend: { values: downM, name: 'Step-downs per month' }, rows: stepDowns.map((e) => ({ fid: e.family_id, cells: [famLink(e.family_id, 'history'), esc(FF.LEVEL_SHORT[e.type]), FF.fmt(e.start)] })), cols: ['Family', 'Now at', 'Since'] }),
        K({ id: 'ehdur', label: 'Average Early Support / Family Help duration', value: avg(ehEps.map(dur)) / 30.4, unit: ' months', dp: 1, target: 9, better: 'low', src: 'EHM',
          what: 'Average length of early support and targeted Family Help episodes, open and closed. Long episodes can signal drift.',
          rows: ehEps.slice().sort((a, b) => dur(b) - dur(a)).map((e) => ({ fid: e.family_id, hl: dur(e) / 30.4 > 9, cells: [famLink(e.family_id, 'history'), esc(FF.LEVEL_SHORT[e.type]), FF.fmt(e.start), `${FF.round(dur(e) / 30.4, 1)} months${e.end ? '' : ' <span class="muted">(open)</span>'}`] })),
          cols: ['Family', 'Episode', 'Started', 'Duration'], hlLabel: 'over 9 months' }),
        K({ id: 'fgdm', label: 'Family Group Decision Making uptake', value: FF.pct(fgHeld.length, fg.length), unit: '%', target: 60, better: 'high', src: 'FGDM service log',
          what: 'Share of families offered a Family Group Conference where one was held. Family-led plans raise the chance of safe kinship care.',
          rows: fg.map((f) => ({ fid: f.id, hl: !f.fgdm.held, cells: [famLink(f.id), FF.levelBadge(f.level), FF.fmt(f.fgdm.offered), f.fgdm.held ? '✓ ' + FF.fmt(f.fgdm.held) : '<span class="badge b-warning">not yet held</span>'] })),
          cols: ['Family', 'Level', 'Offered', 'Conference'], hlLabel: 'not yet held' }),
      ] },
      { title: 'Safeguarding & care', kpis: [
        K({ id: 'cin', label: 'Children in Need (s17)', value: cin.length, src: 'Liquidlogic',
          what: 'Children currently supported under section 17.',
          rows: cin.map(({ c, f }) => ({ fid: f.id, cells: [childCell(c), famLink(f.id), FF.fmt(f.level_since), esc(f.lead_worker_id ? FF.staff[f.lead_worker_id].name : '–')] })), cols: ['Child', 'Family', 'Since', 'Lead'] }),
        K({ id: 'cp', label: 'Children on Child Protection plans', value: cp.length, src: 'Liquidlogic (MACPT)',
          what: 'Children subject to a Child Protection plan, with the plan category.',
          rows: cp.map(({ c, f }) => ({ fid: f.id, cells: [childCell(c), famLink(f.id), esc(c.cp_category || ''), FF.fmt(f.level_since)] })), cols: ['Child', 'Family', 'Category', 'Plan since'] }),
        K({ id: 'kin', label: 'Looked-after children in kinship care', value: FF.pct(kin.length, cla.length), unit: '%', target: 35, better: 'high', src: 'SSDA903',
          what: 'Share of looked-after children placed with family or friends. This is the core Families First aim of keeping children within their network.',
          rows: cla.map(({ c, f }) => ({ fid: f.id, hl: c.placement !== 'Kinship care', cells: [childCell(c), famLink(f.id, 'network'), esc(c.placement), FF.fmt(f.level_since)] })), cols: ['Child', 'Family', 'Placement', 'Looked after since'], hlLabel: 'not in kinship care' }),
        K({ id: 'stable', label: 'Stable 6 months after closure', value: FF.pct(stable.length, closed.length), unit: '%', target: 80, better: 'high', src: 'Derived',
          what: 'Closed families with no re-referral and no new red flag since closure. Families told us they fear losing support when intervention ends.',
          rows: closed.map((f) => ({ fid: f.id, hl: !!stableWhy(f), cells: [famLink(f.id, 'timeline'), FF.fmt(f.closed), stableWhy(f) ? esc(stableWhy(f)) : '<span class="badge b-good">✓ stable</span>'] })), cols: ['Family', 'Closed', 'Since closure'], hlLabel: 'not stable' }),
      ] },
      { title: 'Education, workforce & prevention', kpis: [
        K({ id: 'pa', label: 'Persistent absence: children open to Family Help', value: FF.pct(pa.length, swKids.length), unit: '%', target: 30, better: 'low', src: 'School MIS',
          what: 'School-age children in open families who attend less than 90% of sessions. Attendance is one of the earliest signs of household stress.',
          rows: swKids.slice().sort((a, b) => a.c.attendance_pct - b.c.attendance_pct).map(({ c, f }) => ({ fid: f.id, hl: c.attendance_pct < 90, cells: [childCell(c), famLink(f.id), esc(FF.org[c.school_id].name), `<b>${c.attendance_pct}%</b>`] })),
          cols: ['Child', 'Family', 'School', 'Attendance'], hlLabel: 'below 90%' }),
        K({ id: 'handover', label: 'Handovers per open family ("tell it once")', value: avg(openFams.map((f) => f.handovers)), dp: 1, target: 1, better: 'low', src: 'Liquidlogic allocations',
          what: 'Worker or team changes per open family. Families said retelling their story at every handover was their biggest frustration.',
          rows: openFams.slice().sort((a, b) => b.handovers - a.handovers).map((f) => ({ fid: f.id, hl: f.handovers > 1, cells: [famLink(f.id, 'history'), FF.levelBadge(f.level), `<b>${f.handovers}</b>`, esc(f.lead_worker_id ? FF.staff[f.lead_worker_id].name : '–')] })),
          cols: ['Family', 'Level', 'Handovers', 'Current lead'], hlLabel: 'more than 1' }),
        K({ id: 'lag', label: 'Median days from signal to action', value: median(lagActs.map((x) => x.lag)), unit: ' days', target: 7, better: 'low', src: 'Platform',
          what: `How quickly a flagged signal gets an owner. ${unactRed.length} red flags currently have no action and are listed first.`,
          trend: { values: lagM, name: 'Median days (by month action created)' },
          rows: unactRed.sort((a, b) => b.x.pts - a.x.pts).map(({ f, x }) => ({ fid: f.id, hl: true, cells: [esc(x.label) + `<div class="sub">${esc(FF.personName(x.ev.person_id))}</div>`, famLink(f.id), FF.fmt(x.ev.date), '<span class="badge b-critical">no action yet</span>'] }))
            .concat(lagActs.sort((a, b) => b.lag - a.lag).slice(0, 60).map(({ a, ev, lag }) => ({ fid: a.family_id, cells: [esc(ev.label) + `<div class="sub">${esc(FF.personName(ev.person_id))}</div>`, famLink(a.family_id), FF.fmt(ev.date), `${lag} days`] }))),
          cols: ['Signal', 'Family', 'Signal date', 'Time to action'], hlLabel: 'red flags without an action', more: ['#/priorities?view=unactioned', 'Allocate in Prioritisation'] }),
        K({ id: 'overdue', label: 'Multi-agency actions overdue', value: FF.pct(overdue.length, openActs.length), unit: '%', target: 10, better: 'low', src: 'Platform',
          what: 'Open support actions past their due date, across all services.',
          rows: FF.sortActions(openActs).map(actRow), cols: ['Action', 'Family', 'Due', 'Status'], hlLabel: 'overdue', more: ['#/actions?f=overdue', 'Open Support actions'] }),
      ] },
    ];
    groups.forEach((g) => g.kpis.forEach((k) => (k.group = g.title)));
    return { months, groups, series: { openM, closeM, upM, downM }, refs12, openFams, unactRed,
      headline: { cohort: fams.length, open: openFams.length, emerging: fams.filter((f) => f.level === 'Emerging (not open)' && A[f.id].band !== 'Low').length,
        critical: fams.filter((f) => A[f.id].band === 'Critical').length, gap: fams.filter((f) => A[f.id].gap).length } };
  };

  const status = (k) => {
    if (k.target == null || k.value == null) return null;
    const ok = k.better === 'low' ? k.value <= k.target : k.value >= k.target;
    const near = k.better === 'low' ? k.value <= k.target * 1.15 : k.value >= k.target * 0.85;
    return ok ? ['good', '✓ On target', 0] : near ? ['warning', '! Near target', 1] : ['critical', '✕ Off target', 2];
  };
  const fmtV = (k) => (k.value == null ? '–' : FF.round(k.value, k.dp != null ? k.dp : 0) + (k.unit === '%' ? '%' : ''));
  const tgtTxt = (k) => (k.target != null ? `${k.better === 'low' ? '≤' : '≥'} ${k.target}${k.unit === '%' ? '%' : k.unit || ''}` : '–');

  // ---------------------------------------------------------------- page
  V.overview = function (main, params) {
    if (params && params.kpi) filt.kpi = params.kpi;
    const fams = subset();
    const K = FF.computeKpis(fams);
    const all = K.groups.flatMap((g) => g.kpis);
    if (!filt.kpi || !all.find((k) => k.id === filt.kpi)) filt.kpi = (all.find((k) => (status(k) || [])[2] === 2) || all[0]).id;
    const h = K.headline;
    const wardOpts = [...new Set(D.families.map((f) => f.ward))].sort();
    const ethOpts = [...new Set(D.families.map((f) => f.ethnicity))].sort();
    const offCount = all.filter((k) => (status(k) || [])[2] === 2).length;
    const scope = [filt.ward, filt.eth].filter(Boolean).join(' · ') || 'Whole cohort';

    main.innerHTML = `
      <div class="filters">
        <label>Ward <select id="f-ward"><option value="">All wards</option>${wardOpts.map((w) => `<option ${w === filt.ward ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></label>
        <label>Ethnicity <select id="f-eth"><option value="">All ethnicities</option>${ethOpts.map((w) => `<option ${w === filt.eth ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></label>
        ${filt.ward || filt.eth ? '<button class="btn sm" id="f-clear">Clear filters</button>' : ''}
        <span class="spacer"></span><span class="muted small">Live from linked records · ${FF.fmt(D.meta.today)}</span>
      </div>
      <div class="strip" style="grid-template-columns:repeat(5,minmax(0,1fr))">
        <a class="stat clickable" href="#/families" style="color:inherit;text-decoration:none"><div class="s-l">Families in scope</div><div class="s-v">${h.cohort}</div><div class="small muted">${h.open} open to Families First →</div></a>
        <a class="stat clickable" href="#/priorities?band=Critical" style="color:inherit;text-decoration:none"><div class="s-l"><span class="dot R"></span>Critical priority</div><div class="s-v">${h.critical}</div><div class="small muted">See priority queue →</div></a>
        <a class="stat clickable" href="#/priorities?view=emerging" style="color:inherit;text-decoration:none"><div class="s-l">Emerging, not yet known</div><div class="s-v">${h.emerging}</div><div class="small muted">Multi-agency signals only →</div></a>
        <a class="stat clickable" href="#/priorities?view=gap" style="color:inherit;text-decoration:none"><div class="s-l">Need exceeds support</div><div class="s-v">${h.gap}</div><div class="small muted">Review level of support →</div></a>
        <div class="stat"><div class="s-l"><span class="dot R"></span>KPIs off target</div><div class="s-v">${offCount} <span class="muted" style="font-size:14px">of ${all.length}</span></div><div class="small muted">Select one below to investigate</div></div>
      </div>

      <div class="kpi-layout">
        <div class="card" style="padding:0">
          <div class="card-h" style="padding:14px 16px 0"><h3>KPI scorecard</h3><span class="sub">${esc(scope)} · click a measure</span></div>
          <table class="tbl scorecard"><thead><tr><th>Measure</th><th class="num">Now</th><th class="num">Target</th><th>Status</th><th>Trend</th></tr></thead><tbody>
          ${K.groups.map((g) => `<tr class="sc-group"><td colspan="5">${esc(g.title)}</td></tr>` + g.kpis.map((k) => { const st = status(k);
            return `<tr class="click sc-row ${k.id === filt.kpi ? 'on' : ''}" data-kpi="${k.id}" tabindex="0">
              <td>${esc(k.label)}</td><td class="num"><b>${fmtV(k)}</b>${k.unit && k.unit !== '%' ? `<span class="muted small">${esc(k.unit)}</span>` : ''}</td>
              <td class="num muted">${tgtTxt(k)}</td><td>${st ? `<span class="badge b-${st[0]}">${st[1]}</span>` : '<span class="muted small">monitor</span>'}</td>
              <td>${k.trend ? C.spark(k.trend.values.slice(-12), 'var(--s1)', 72, 22) : ''}</td></tr>`; }).join('')).join('')}
          </tbody></table>
        </div>
        <div class="card kpi-detail" id="kpi-detail"></div>
      </div>

      <div class="section-title">How families move through the system</div>
      <div class="grid g-3-2">
        <div class="card"><div class="card-h"><h3>Families opened and closed each month</h3><a class="sub" href="#/families">Family register →</a></div>
          ${C.legend([{ name: 'Opened from referral', color: 'var(--s1)' }, { name: 'Closed', color: 'var(--s2)' }])}<div id="ch-flow"></div></div>
        <div class="card"><div class="card-h"><h3>Current level of need</h3><span class="sub">Click a level to list families</span></div><div id="ch-level"></div>
          <div class="note" style="margin-top:12px">Last 12 months: <a href="javascript:void 0" data-kpi-go="stepup"><b>${FF.sum(K.series.upM.slice(-12))}</b> step-ups</a> and <a href="javascript:void 0" data-kpi-go="stepdown"><b>${FF.sum(K.series.downM.slice(-12))}</b> step-downs</a>.</div></div>
      </div>
      <div class="section-title">Equity and place</div>
      <div class="grid g2">
        <div class="card"><div class="card-h"><h3>Disproportionality by ethnicity</h3><span class="sub">Click a row to filter the page</span></div><div id="eq"></div></div>
        <div class="card"><div class="card-h"><h3>Wards</h3><span class="sub">Click a ward to filter the page</span></div><div id="wards" class="scroll-y" style="max-height:440px"></div></div>
      </div>`;

    const rer = () => { const y = window.scrollY; V.overview(main, {}); window.scrollTo(0, y); };
    main.querySelector('#f-ward').onchange = (e) => { filt.ward = e.target.value; rer(); };
    main.querySelector('#f-eth').onchange = (e) => { filt.eth = e.target.value; rer(); };
    const clr = main.querySelector('#f-clear'); if (clr) clr.onclick = () => { filt.ward = filt.eth = ''; rer(); };
    const select = (id) => { filt.kpi = id; main.querySelectorAll('.sc-row').forEach((r) => r.classList.toggle('on', r.dataset.kpi === id)); detail(all.find((k) => k.id === id)); };
    main.querySelectorAll('.sc-row').forEach((tr) => { tr.onclick = () => select(tr.dataset.kpi); tr.onkeydown = (e) => { if (e.key === 'Enter') select(tr.dataset.kpi); }; });
    main.querySelectorAll('[data-kpi-go]').forEach((a) => (a.onclick = () => { select(a.dataset.kpiGo); main.querySelector('.kpi-layout').scrollIntoView({ behavior: 'smooth' }); }));

    // ---------------------------------------------------------- drill-down panel
    function detail(k) {
      const host = main.querySelector('#kpi-detail');
      const st = status(k);
      const hlN = k.rows.filter((r) => r.hl).length;
      const byWard = FF.group(k.rows.filter((r) => k.hlLabel || k.id === 'reref' || k.id === 'stepup' ? r.hl : true), (r) => FF.fam[r.fid].ward);
      const wardRows = Object.keys(byWard).map((w) => ({ label: w, value: new Set(byWard[w].map((r) => r.fid)).size })).sort((a, b) => b.value - a.value).slice(0, 6);
      host.innerHTML = `
        <div class="muted small" style="text-transform:uppercase;letter-spacing:.06em;font-weight:600">${esc(k.group)}</div>
        <h2 style="font-size:18px;margin:4px 0 10px">${esc(k.label)}</h2>
        <div class="row" style="gap:18px;align-items:flex-end">
          <div><div class="muted small">Now</div><div style="font-size:30px;font-weight:600" class="tnum">${fmtV(k)}${k.unit && k.unit !== '%' ? `<span class="muted" style="font-size:14px">${esc(k.unit)}</span>` : ''}</div></div>
          <div><div class="muted small">Target</div><div style="font-size:18px" class="tnum">${tgtTxt(k)}</div></div>
          ${st ? `<span class="badge b-${st[0]}" style="margin-bottom:6px">${st[1]}</span>` : ''}
        </div>
        <p class="small" style="margin:10px 0 0;line-height:1.5;color:var(--text-2)">${esc(k.what)} <span class="muted">Source: ${esc(k.src)}.</span></p>
        ${k.trend ? `<div class="section-title" style="margin-top:16px">Trend since programme launch</div><div id="kd-trend"></div>` : ''}
        ${wardRows.length > 1 ? `<div class="section-title" style="margin-top:16px">Where${k.hlLabel ? ` (${esc(k.hlLabel)})` : ''}: families by ward</div>${C.hbars(wardRows.map((r) => ({ ...r, color: 'var(--s1)', tip: `<b>${esc(r.label)}</b><br>${r.value} families · click to filter` })), { fmt: (v) => v })}` : ''}
        <div class="section-title row" style="margin-top:16px;justify-content:space-between"><span>Underlying records (${k.rows.length})${hlN && k.hlLabel ? ` · <span style="color:#a32021">${hlN} ${esc(k.hlLabel)}</span>` : ''}</span>
          ${k.more ? `<a class="btn sm" href="${k.more[0]}">${esc(k.more[1])} →</a>` : ''}</div>
        ${hlN && k.hlLabel ? `<label class="small muted" style="display:block;margin-bottom:6px"><input type="checkbox" id="kd-only"> Show only ${esc(k.hlLabel)}</label>` : ''}
        <div class="tbl-wrap" style="max-height:420px;overflow-y:auto"><table class="tbl"><thead><tr>${k.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
          <tbody id="kd-rows"></tbody></table>${k.rows.length ? '' : '<div class="empty">No records in this scope.</div>'}</div>`;
      const body = host.querySelector('#kd-rows');
      const draw = (only) => {
        const rows = k.rows.filter((r) => !only || r.hl).sort((a, b) => (b.hl ? 1 : 0) - (a.hl ? 1 : 0));
        body.innerHTML = rows.slice(0, 200).map((r) => `<tr class="${r.hl ? 'kd-hl' : ''}">${r.cells.map((c) => `<td class="small">${c}</td>`).join('')}</tr>`).join('');
        body.querySelectorAll('[data-aid]').forEach((a) => (a.onclick = () => FF.openAction(a.dataset.aid, rer)));
      };
      draw(false);
      const only = host.querySelector('#kd-only'); if (only) only.onchange = () => draw(only.checked);
      host.querySelectorAll('.hbar .lbl').forEach((el) => { el.style.cursor = 'pointer'; el.onclick = () => { filt.ward = el.textContent.trim(); rer(); }; });
      if (k.trend) {
        const cats = K.months.map(FF.monthLabel);
        C.lines(host.querySelector('#kd-trend'), cats, [{ name: k.trend.name, color: 'var(--s1)', values: k.trend.values, area: true }], {
          height: 170, target: k.target != null && (k.trend.pct || k.id === 'lag') ? k.target : null, targetLabel: `Target ${tgtTxt(k)}`,
          fmt: (v) => (k.trend.pct ? v + '%' : v), yFmt: (v) => (k.trend.pct ? v + '%' : v), marker: K.months.indexOf('2026-04'), markerLabel: 'Full rollout' });
      }
    }
    detail(all.find((k) => k.id === filt.kpi));

    // ---------------------------------------------------------- flow
    C.columns(main.querySelector('#ch-flow'), K.months.map(FF.monthLabel), [
      { name: 'Opened from referral', color: 'var(--s1)', values: K.series.openM },
      { name: 'Closed', color: 'var(--s2)', values: K.series.closeM }], { height: 220 });
    const lv = FF.group(fams, 'level');
    main.querySelector('#ch-level').innerHTML = C.hbars(FF.LEVELS.map((l) => ({ label: FF.LEVEL_SHORT[l], value: (lv[l] || []).length, href: `#/families?level=${encodeURIComponent(l)}${filt.ward ? '&ward=' + encodeURIComponent(filt.ward) : ''}`, color: 'var(--s1)' })));

    // ---------------------------------------------------------- equity
    const allKids = fams.flatMap((f) => FF.childrenOf(f.id).map((c) => ({ c, f })));
    const statKids = allKids.filter(({ c }) => c.legal_status === 'Child Protection Plan' || c.placement);
    const byEth = FF.group(allKids, (x) => x.f.ethnicity);
    const rows = Object.keys(byEth).sort((a, b) => byEth[b].length - byEth[a].length).map((e) => {
      const cohort = FF.pct(byEth[e].length, allKids.length), stat = FF.pct(statKids.filter((x) => x.f.ethnicity === e).length, statKids.length);
      const ef = fams.filter((f) => f.ethnicity === e && f.fgdm && f.fgdm.offered);
      return { e, cohort, stat, ratio: cohort ? stat / cohort : 0, n: byEth[e].length, fg: ef.length ? FF.pct(ef.filter((f) => f.fgdm.held).length, ef.length) : null };
    });
    main.querySelector('#eq').innerHTML = `${C.legend([{ name: 'Share of children in cohort', color: 'var(--s1)' }, { name: 'Share on CP plan / looked after', color: 'var(--s2)' }])}
      <table class="tbl"><thead><tr><th>Ethnicity</th><th>Share</th><th class="num">Ratio</th><th class="num">FGDM uptake</th></tr></thead><tbody>
      ${rows.map((r) => `<tr class="click" data-eth="${esc(r.e)}"><td>${esc(r.e)}<div class="sub">${r.n} children</div></td>
        <td style="min-width:170px"><div data-tip="${esc(`<b>${esc(r.e)}</b><br>Cohort ${FF.round(r.cohort, 1)}%<br>CP / looked after ${FF.round(r.stat, 1)}%`)}">
          <div style="height:9px;margin:2px 0 3px;background:var(--s1);border-radius:0 4px 4px 0;width:${Math.min(100, r.cohort * 2.2)}%"></div>
          <div style="height:9px;background:var(--s2);border-radius:0 4px 4px 0;width:${Math.min(100, r.stat * 2.2)}%"></div></div></td>
        <td class="num">${r.stat ? `<span class="badge ${r.ratio >= 1.5 ? 'b-critical' : r.ratio >= 1.2 ? 'b-warning' : 'b-neutral'}">${FF.round(r.ratio, 2)}×</span>` : '<span class="muted">–</span>'}</td>
        <td class="num">${r.fg == null ? '<span class="muted">–</span>' : Math.round(r.fg) + '%'}</td></tr>`).join('')}</tbody></table>
      <p class="muted small" style="margin:8px 0 0">Ratio = share of statutory cases ÷ share of all children. Small numbers: a prompt for discussion, not a finding.</p>`;
    main.querySelectorAll('#eq tr[data-eth]').forEach((tr) => (tr.onclick = () => { filt.eth = tr.dataset.eth; V.overview(main, {}); window.scrollTo(0, 0); }));

    // ---------------------------------------------------------- wards
    const A = FF.assessAll();
    const byWard = FF.group(fams, 'ward');
    const wr = Object.keys(byWard).map((w) => ({ w, n: byWard[w].length, avg: FF.sum(byWard[w], (f) => A[f.id].score) / byWard[w].length, crit: byWard[w].filter((f) => A[f.id].band === 'Critical').length, ta: byWard[w].filter((f) => f.tenure === 'Temporary accommodation').length }))
      .sort((a, b) => b.crit - a.crit || b.avg - a.avg);
    const mx = Math.max(...wr.map((r) => r.avg), 1);
    main.querySelector('#wards').innerHTML = `<table class="tbl"><thead><tr><th>Ward</th><th class="num">Families</th><th>Avg score</th><th class="num">Critical</th><th class="num">In TA</th></tr></thead><tbody>
      ${wr.map((r) => `<tr class="click" data-ward="${esc(r.w)}"><td>${esc(r.w)}</td><td class="num">${r.n}</td>
        <td><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="scorebar" style="width:100px"><span style="width:${(100 * r.avg) / mx}%;background:var(--s1)"></span></div><span class="tnum small">${Math.round(r.avg)}</span></div></td>
        <td class="num">${r.crit ? `<span class="badge b-critical">${r.crit}</span>` : '<span class="muted">0</span>'}</td><td class="num">${r.ta}</td></tr>`).join('')}</tbody></table>`;
    main.querySelectorAll('#wards tr[data-ward]').forEach((tr) => (tr.onclick = () => { filt.ward = tr.dataset.ward; V.overview(main, {}); window.scrollTo(0, 0); }));
  };
})();
