/* Executive KPI overview: Phase 1 indicators, inflow/outflow, need mix, equity, wards */
(function () {
  const FF = window.FF, D = FF.D, C = FF.chart, esc = FF.esc;
  const V = (FF.views = FF.views || {});
  const filt = { ward: '', eth: '' };

  function subset() {
    return D.families.filter((f) => (!filt.ward || f.ward === filt.ward) && (!filt.eth || f.ethnicity === filt.eth));
  }

  // ---------------------------------------------------------------- KPI computation
  FF.computeKpis = function (fams) {
    const fids = new Set(fams.map((f) => f.id));
    const inF = (x) => fids.has(x.family_id);
    const yr = (s) => s && FF.ago(s) <= 365 && FF.ago(s) >= 0;
    const months = FF.months(D.meta.programme_start, D.meta.today);
    const mIdx = Object.fromEntries(months.map((m, i) => [m, i]));
    const zeros = () => months.map(() => 0);

    const refs = D.referrals.filter(inF);
    const refs12 = refs.filter((r) => yr(r.date));
    const refM = zeros(), nfaM = zeros(), rerefM = zeros();
    refs.forEach((r) => { const i = mIdx[FF.monthKey(r.date)]; if (i == null) return; refM[i]++; if (r.outcome === 'No further action') nfaM[i]++; if (r.re_referral) rerefM[i]++; });
    const roll = (num, den, w = 3) => num.map((_, i) => { const a = Math.max(0, i - w + 1); const n = FF.sum(num.slice(a, i + 1)), d = FF.sum(den.slice(a, i + 1)); return d ? FF.round(FF.pct(n, d), 1) : null; });

    const eps = D.episodes.filter(inF);
    const assessed = eps.filter((e) => e.assessment_days != null && FF.ago(e.start) <= 540);
    const ehTypes = ['Universal Early Support', 'Family Help (Targeted)'];
    const ehEps = eps.filter((e) => ehTypes.includes(e.type) && (!e.end || yr(e.end) || FF.ago(e.start) <= 365));
    const stepUps = ehEps.filter((e) => e.end_reason === 'Stepped up');
    const stepDowns = eps.filter((e) => e.start_reason === 'Step-down' && yr(e.start));
    const ehDur = ehEps.map((e) => (e.end ? FF.day(e.end) : FF.today) - FF.day(e.start));
    const openM = zeros(), closeM = zeros(), upM = zeros(), downM = zeros();
    eps.forEach((e) => {
      const i = mIdx[FF.monthKey(e.start)];
      if (i != null) { if (e.start_reason === 'Referral') openM[i]++; if (e.start_reason === 'Step-up') upM[i]++; if (e.start_reason === 'Step-down') downM[i]++; }
      if (e.end && e.end_reason && e.end_reason.startsWith('Closed')) { const j = mIdx[FF.monthKey(e.end)]; if (j != null) closeM[j]++; }
    });

    const fg = fams.filter((f) => f.fgdm && f.fgdm.offered);
    const fgHeld = fg.filter((f) => f.fgdm.held);
    const kids = fams.flatMap((f) => FF.childrenOf(f.id));
    const cla = kids.filter((c) => c.placement);
    const kin = cla.filter((c) => c.placement === 'Kinship care');
    const cp = kids.filter((c) => c.legal_status === 'Child Protection Plan');
    const cin = kids.filter((c) => c.legal_status === 'Child in Need');
    const openLevels = ['Universal Early Support', 'Family Help (Targeted)', 'Family Help (s17 CIN)', 'Child Protection (MACPT)', 'Looked After'];
    const openFams = fams.filter((f) => openLevels.includes(f.level));
    const swKids = openFams.flatMap((f) => FF.childrenOf(f.id)).filter((c) => c.attendance_pct != null);
    const pa = swKids.filter((c) => c.attendance_pct < 90);
    const workerChanges = openFams.map((f) => Math.max(0, (FF.allocByFam[f.id] || []).length - 1));
    const handovers = openFams.map((f) => f.handovers);

    const acts = FF.actions().filter(inF);
    const openActs = acts.filter((a) => a.status !== 'Complete');
    const overdue = openActs.filter(FF.isOverdue);
    const lag = acts.filter((a) => a.trigger_event_id && FF.eventById[a.trigger_event_id]).map((a) => FF.day(a.created) - FF.day(FF.eventById[a.trigger_event_id].date)).sort((a, b) => a - b);
    const A = FF.assessAll();
    const unactRed = FF.sum(fams, (f) => A[f.id].unactioned.filter((x) => x.rag === 'R').length);
    const emerging = fams.filter((f) => f.level === 'Emerging (not open)' && A[f.id].band !== 'Low');
    const closed = fams.filter((f) => f.closed);
    const stable = closed.filter((f) => !(FF.refsByFam[f.id] || []).some((r) => r.date > f.closed) && !A[f.id].flags.some((x) => x.rag === 'R' && x.ev && x.ev.date > f.closed));
    const fb = D.feedback.filter(inF).filter((x) => x.stage !== 'Entry');
    const median = (a) => (a.length ? a[Math.floor(a.length / 2)] : null);
    const avg = (a) => (a.length ? FF.sum(a) / a.length : null);

    const k = (o) => o;
    return {
      months,
      series: { refM, nfaM, openM, closeM, upM, downM, nfaRate: roll(nfaM, refM), rerefRate: roll(rerefM, refM) },
      groups: [
        { title: 'Front door & demand', kpis: [
          k({ id: 'refs', label: 'Referrals (last 12 months)', value: refs12.length, fmt: (v) => v, spark: refM.slice(-12), src: 'Liquidlogic / MASH', note: 'Contacts progressing to referral' }),
          k({ id: 'nfa', label: 'Referrals resulting in NFA', value: FF.pct(refs12.filter((r) => r.outcome === 'No further action').length, refs12.length), unit: '%', target: 30, better: 'low', spark: roll(nfaM, refM).slice(-12), src: 'Liquidlogic', note: 'High NFA signals system churn' }),
          k({ id: 'reref', label: 'Re-referrals within 12 months', value: FF.pct(refs12.filter((r) => r.re_referral).length, refs12.length), unit: '%', target: 18, better: 'low', spark: roll(rerefM, refM).slice(-12), src: 'Liquidlogic', note: 'England average c.21%' }),
          k({ id: 'assess', label: 'Assessments completed within 45 days', value: FF.pct(assessed.filter((e) => e.assessment_days <= 45).length, assessed.length), unit: '%', target: 85, better: 'high', src: 'Liquidlogic / CIN census', note: `${assessed.length} assessments` }),
        ] },
        { title: 'Family Help & pathways', kpis: [
          k({ id: 'stepup', label: 'Step-up rate from Early Support / Family Help', value: FF.pct(stepUps.length, ehEps.length), unit: '%', target: 15, better: 'low', spark: upM.slice(-12), src: 'EHM / Liquidlogic', note: `${stepUps.length} of ${ehEps.length} episodes` }),
          k({ id: 'stepdown', label: 'Step-downs to Family Help (12 months)', value: stepDowns.length, target: null, spark: downM.slice(-12), src: 'Liquidlogic', note: 'From CP / CIN to lower level of support' }),
          k({ id: 'ehdur', label: 'Average Early Support / Family Help duration', value: avg(ehDur) / 30.4, unit: ' months', dp: 1, target: 9, better: 'low', src: 'EHM', note: 'Open and closed episodes' }),
          k({ id: 'fgdm', label: 'Family Group Decision Making uptake', value: FF.pct(fgHeld.length, fg.length), unit: '%', target: 60, better: 'high', src: 'FGDM service log', note: `${fgHeld.length} conferences held of ${fg.length} offered` }),
        ] },
        { title: 'Safeguarding & care mix', kpis: [
          k({ id: 'cin', label: 'Children in Need (s17)', value: cin.length, src: 'Liquidlogic', note: `${fams.filter((f) => f.level === 'Family Help (s17 CIN)').length} families` }),
          k({ id: 'cp', label: 'Children on Child Protection plans', value: cp.length, src: 'Liquidlogic (MACPT)', note: `${fams.filter((f) => f.level === 'Child Protection (MACPT)').length} families` }),
          k({ id: 'kin', label: 'Looked-after children in kinship care', value: FF.pct(kin.length, cla.length), unit: '%', target: 35, better: 'high', src: 'SSDA903', note: `${kin.length} of ${cla.length} looked-after children` }),
          k({ id: 'stable', label: 'Stable 6 months after closure', value: FF.pct(stable.length, closed.length), unit: '%', target: 80, better: 'high', src: 'Derived', note: 'No re-referral or red flag since closure' }),
        ] },
        { title: 'Education, workforce & prevention', kpis: [
          k({ id: 'pa', label: 'Persistent absence, children open to Family Help', value: FF.pct(pa.length, swKids.length), unit: '%', target: 30, better: 'low', src: 'School MIS', note: `${pa.length} of ${swKids.length} school-age children` }),
          k({ id: 'handover', label: 'Handovers per open family ("tell it once")', value: avg(handovers), dp: 1, target: 1, better: 'low', src: 'Liquidlogic allocations', note: `Worker changes per family: ${FF.round(avg(workerChanges) || 0, 1)}` }),
          k({ id: 'lag', label: 'Median days from signal to action', value: median(lag), unit: ' days', target: 7, better: 'low', src: 'Platform', note: `${unactRed} red flags not yet actioned`, href: '#/priorities' }),
          k({ id: 'overdue', label: 'Multi-agency actions overdue', value: FF.pct(overdue.length, openActs.length), unit: '%', target: 10, better: 'low', src: 'Platform', note: `${overdue.length} of ${openActs.length} open actions`, href: '#/actions?f=overdue' }),
        ] },
      ],
      headline: {
        cohort: fams.length, open: openFams.length, emerging: emerging.length,
        critical: fams.filter((f) => A[f.id].band === 'Critical').length, gap: fams.filter((f) => A[f.id].gap).length,
        feedback: avg(fb.map((x) => x.score)),
      },
      eps, refs12,
    };
  };

  function status(k) {
    if (k.target == null || k.value == null) return null;
    const ok = k.better === 'low' ? k.value <= k.target : k.value >= k.target;
    const near = k.better === 'low' ? k.value <= k.target * 1.15 : k.value >= k.target * 0.85;
    return ok ? ['good', '✓ On target'] : near ? ['warning', '! Near target'] : ['critical', '✕ Off target'];
  }
  const fmtV = (k) => (k.value == null ? '–' : FF.round(k.value, k.dp != null ? k.dp : 0));

  function tile(k) {
    const st = status(k);
    const unit = k.unit ? `<small>${esc(k.unit.trim())}</small>` : '';
    const tgt = k.target != null ? `Target ${k.better === 'low' ? '≤' : '≥'} ${k.target}${k.unit === '%' ? '%' : k.unit || ''}` : '&nbsp;';
    const inner = `
      <div class="k-label"><span>${esc(k.label)}</span>${st ? `<span class="badge b-${st[0]}">${st[1]}</span>` : ''}</div>
      <div class="row" style="justify-content:space-between;align-items:flex-end"><div class="k-value">${fmtV(k)}${unit}</div>${k.spark ? C.spark(k.spark, 'var(--s1)') : ''}</div>
      <div class="k-foot"><span>${tgt}</span><span>${esc(k.note || '')}</span></div>
      <div class="k-src">Source: ${esc(k.src)}${k.spark ? ' · sparkline: last 12 months' : ''}</div>`;
    return k.href ? `<a class="card kpi" href="${k.href}" style="color:inherit;text-decoration:none">${inner}</a>` : `<div class="card kpi">${inner}</div>`;
  }

  V.overview = function (main) {
    const fams = subset();
    const K = FF.computeKpis(fams);
    const A = FF.assessAll();
    const h = K.headline;
    const wardOpts = [...new Set(D.families.map((f) => f.ward))].sort();
    const ethOpts = [...new Set(D.families.map((f) => f.ethnicity))].sort();

    main.innerHTML = `
      <p class="intro">Strategic view of the Families First cohort against the Phase 1 indicator set (front door, Family Help pathways, safeguarding mix, education and workforce), with every measure disaggregated by ward and ethnicity. Figures are computed live from the linked synthetic records, as at ${FF.fmt(D.meta.today)}.</p>
      <div class="filters">
        <label>Ward <select id="f-ward"><option value="">All wards</option>${wardOpts.map((w) => `<option ${w === filt.ward ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></label>
        <label>Ethnicity <select id="f-eth"><option value="">All ethnicities</option>${ethOpts.map((w) => `<option ${w === filt.eth ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></label>
        ${filt.ward || filt.eth ? '<button class="btn sm" id="f-clear">Clear filters</button>' : ''}
        <span class="spacer"></span><span class="muted small">Programme launched Apr 2025 · full rollout 1 Apr 2026</span>
      </div>
      <div class="strip">
        <div class="stat"><div class="s-l">Families in cohort</div><div class="s-v">${h.cohort}</div></div>
        <div class="stat"><div class="s-l">Open to Families First</div><div class="s-v">${h.open}</div></div>
        <a class="stat clickable" href="#/priorities?band=Critical" style="color:inherit;text-decoration:none"><div class="s-l"><span class="dot R"></span>Critical priority</div><div class="s-v">${h.critical}</div></a>
        <a class="stat clickable" href="#/priorities?view=emerging" style="color:inherit;text-decoration:none"><div class="s-l">Emerging, not yet known</div><div class="s-v">${h.emerging}</div></a>
        <a class="stat clickable" href="#/priorities?view=gap" style="color:inherit;text-decoration:none"><div class="s-l">Need exceeds current support</div><div class="s-v">${h.gap}</div></a>
        <div class="stat"><div class="s-l">Family feedback (1–5)</div><div class="s-v">${h.feedback ? FF.round(h.feedback, 1) : '–'}</div></div>
      </div>
      ${K.groups.map((g) => `<div class="section-title">${esc(g.title)}</div><div class="grid g4">${g.kpis.map(tile).join('')}</div>`).join('')}

      <div class="section-title">Flow through the system</div>
      <div class="grid g-3-2">
        <div class="card"><div class="card-h"><h3>Inflow and outflow by month</h3><span class="sub">New episodes from referral vs closures</span></div>
          ${C.legend([{ name: 'Opened (referral)', color: 'var(--s1)' }, { name: 'Closed', color: 'var(--s2)' }])}
          <div id="ch-flow"></div></div>
        <div class="card"><div class="card-h"><h3>Current level of need</h3><span class="sub">Families</span></div><div id="ch-level"></div>
          <div class="note" style="margin-top:12px">Step-ups and step-downs in the last 12 months: <b>${FF.sum(K.series.upM.slice(-12))}</b> up, <b>${FF.sum(K.series.downM.slice(-12))}</b> down.</div></div>
      </div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><div class="card-h"><h3>Referral rates</h3><span class="sub">3-month rolling %</span></div>
          ${C.legend([{ name: 'NFA rate', color: 'var(--s1)', line: 1 }, { name: 'Re-referral rate', color: 'var(--s2)', line: 1 }])}
          <div id="ch-rates"></div></div>
        <div class="card"><div class="card-h"><h3>Referrals by source</h3><span class="sub">Last 12 months</span></div><div id="ch-source"></div></div>
      </div>

      <div class="section-title">Equity & place</div>
      <div class="grid g2">
        <div class="card"><div class="card-h"><h3>Disproportionality by ethnicity</h3><span class="sub">Share of cohort vs share of children on CP plans / looked after</span></div><div id="eq"></div></div>
        <div class="card"><div class="card-h"><h3>Wards</h3><span class="sub">Families, average priority score and critical families</span></div><div id="wards" class="scroll-y" style="max-height:420px"></div></div>
      </div>
    `;
    main.querySelector('#f-ward').onchange = (e) => { filt.ward = e.target.value; V.overview(main); };
    main.querySelector('#f-eth').onchange = (e) => { filt.eth = e.target.value; V.overview(main); };
    const clr = main.querySelector('#f-clear'); if (clr) clr.onclick = () => { filt.ward = filt.eth = ''; V.overview(main); };

    const cats = K.months.map(FF.monthLabel);
    C.columns(main.querySelector('#ch-flow'), cats, [
      { name: 'Opened (referral)', color: 'var(--s1)', values: K.series.openM },
      { name: 'Closed', color: 'var(--s2)', values: K.series.closeM }], { height: 230 });
    C.lines(main.querySelector('#ch-rates'), cats, [
      { name: 'NFA rate', color: 'var(--s1)', values: K.series.nfaRate },
      { name: 'Re-referral rate', color: 'var(--s2)', values: K.series.rerefRate }], { height: 220, fmt: (v) => v + '%', yFmt: (v) => v + '%', marker: K.months.indexOf('2026-04'), markerLabel: 'Full rollout' });

    const lv = FF.group(fams, 'level');
    main.querySelector('#ch-level').innerHTML = C.hbars(FF.LEVELS.map((l) => ({ label: FF.LEVEL_SHORT[l], value: (lv[l] || []).length, href: `#/families?level=${encodeURIComponent(l)}`, color: 'var(--s1)' })));
    const src = FF.group(K.refs12, 'source');
    main.querySelector('#ch-source').innerHTML = C.hbars(Object.keys(src).sort((a, b) => src[b].length - src[a].length).map((s) => ({
      label: s, value: src[s].length, color: 'var(--s1)',
      tip: `<b>${esc(s)}</b><br>${src[s].length} referrals<br>${Math.round(FF.pct(src[s].filter((r) => r.outcome === 'No further action').length, src[s].length))}% NFA`,
      sub: `${Math.round(FF.pct(src[s].filter((r) => r.outcome === 'No further action').length, src[s].length))}% NFA` })));

    // equity
    const allKids = fams.flatMap((f) => FF.childrenOf(f.id).map((c) => ({ c, f })));
    const statKids = allKids.filter(({ c }) => c.legal_status === 'Child Protection Plan' || c.placement);
    const byEth = FF.group(allKids, (x) => x.f.ethnicity);
    const rows = Object.keys(byEth).sort((a, b) => byEth[b].length - byEth[a].length).map((e) => {
      const cohort = FF.pct(byEth[e].length, allKids.length);
      const stat = FF.pct(statKids.filter((x) => x.f.ethnicity === e).length, statKids.length);
      const ef = fams.filter((f) => f.ethnicity === e && f.fgdm && f.fgdm.offered);
      const ratio = cohort ? stat / cohort : 0;
      return { e, cohort, stat, ratio, n: byEth[e].length, fg: ef.length ? FF.pct(ef.filter((f) => f.fgdm.held).length, ef.length) : null };
    });
    main.querySelector('#eq').innerHTML = `${C.legend([{ name: 'Share of children in cohort', color: 'var(--s1)' }, { name: 'Share of children on CP plan / looked after', color: 'var(--s2)' }])}
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ethnicity</th><th>Share</th><th class="num">Ratio</th><th class="num">FGDM uptake</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${esc(r.e)}<div class="sub">${r.n} children</div></td>
        <td style="min-width:180px"><div data-tip="${esc(`<b>${esc(r.e)}</b><br>Cohort ${FF.round(r.cohort, 1)}%<br>CP / looked after ${FF.round(r.stat, 1)}%`)}">
          <div style="height:9px;margin:2px 0 3px;background:var(--s1);border-radius:0 4px 4px 0;width:${Math.min(100, r.cohort * 2.2)}%"></div>
          <div style="height:9px;background:var(--s2);border-radius:0 4px 4px 0;width:${Math.min(100, r.stat * 2.2)}%;min-width:${r.stat ? 2 : 0}px"></div></div></td>
        <td class="num">${r.stat ? `<span class="badge ${r.ratio >= 1.5 ? 'b-critical' : r.ratio >= 1.2 ? 'b-warning' : 'b-neutral'}">${FF.round(r.ratio, 2)}×</span>` : '<span class="muted">–</span>'}</td>
        <td class="num">${r.fg == null ? '<span class="muted">–</span>' : Math.round(r.fg) + '%'}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="muted small" style="margin:8px 0 0">Ratio = share of statutory cohort ÷ share of all children. 1.2× or more is highlighted for review. Small numbers: treat as a prompt for discussion, not a finding.</p>`;

    // wards
    const byWard = FF.group(fams, 'ward');
    const wr = Object.keys(byWard).map((w) => ({ w, n: byWard[w].length, avg: FF.sum(byWard[w], (f) => A[f.id].score) / byWard[w].length, crit: byWard[w].filter((f) => A[f.id].band === 'Critical').length, ta: byWard[w].filter((f) => f.tenure === 'Temporary accommodation').length }))
      .sort((a, b) => b.crit - a.crit || b.avg - a.avg);
    const mx = Math.max(...wr.map((r) => r.avg));
    main.querySelector('#wards').innerHTML = `<table class="tbl"><thead><tr><th>Ward</th><th class="num">Families</th><th>Avg score</th><th class="num">Critical</th><th class="num">In TA</th></tr></thead><tbody>
      ${wr.map((r) => `<tr class="click" data-ward="${esc(r.w)}"><td>${esc(r.w)}</td><td class="num">${r.n}</td>
        <td><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="scorebar" style="width:110px"><span style="width:${(100 * r.avg) / mx}%;background:var(--s1)"></span></div><span class="tnum small">${Math.round(r.avg)}</span></div></td>
        <td class="num">${r.crit ? `<span class="badge b-critical">${r.crit}</span>` : '<span class="muted">0</span>'}</td><td class="num">${r.ta}</td></tr>`).join('')}</tbody></table>`;
    main.querySelectorAll('#wards tr[data-ward]').forEach((tr) => (tr.onclick = () => { filt.ward = tr.dataset.ward; V.overview(main); window.scrollTo(0, 0); }));
  };
})();
