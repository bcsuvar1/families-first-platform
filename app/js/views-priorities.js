/* Prioritisation & allocation: ranked family queue, explainable scores, recommended actions, team capacity */
(function () {
  const FF = window.FF, D = FF.D, C = FF.chart, esc = FF.esc;
  const V = (FF.views = FF.views || {});
  const st = { view: 'all', band: '', level: '', ward: '', q: '', open: {}, recService: '', recShow: 12, mine: false };

  // one chip per agency: worst RAG + count; tooltip lists the underlying signals
  FF.flagChips = (a) => FF.DOMAINS.filter((d) => a.byDomain[d].R + a.byDomain[d].A).map((d) => {
    const x = a.byDomain[d]; const rag = x.R ? 'R' : 'A'; const n = x.R + x.A;
    const tip = `<b>${esc(d)}</b> · ${x.pts} pts<br>` + a.flags.filter((y) => y.domain === d).map((y) => `${y.rag === 'R' ? '▲' : '●'} ${esc(y.label)}${y.ev ? ' · ' + FF.fmtShort(y.ev.date) : ''}`).join('<br>');
    return `<span class="flagchip ${rag}" data-tip="${esc(tip)}"><span class="glyph">${rag === 'R' ? '▲' : '●'}</span>${esc(FF.DOMAIN_SHORT[d])}${n > 1 ? ' ×' + n : ''}</span>`;
  }).join('');
  FF.bandBadge = (a) => `<span class="band ${a.band}">${a.band === 'Critical' ? '▲ ' : ''}${a.band}</span>`;
  FF.levelBadge = (lvl) => `<span class="badge b-level">${esc(FF.LEVEL_SHORT[lvl] || lvl)}</span>`;

  FF.whyTable = (a) => `<table><tbody>${a.flags.map((x) => `<tr>
      <td style="width:18px"><span class="dot ${x.rag}"></span></td>
      <td>${esc(x.label)}${x.ev ? ` <span class="muted">· ${esc(FF.personName(x.ev.person_id))}${x.ev.detail ? ' · ' + esc(x.ev.detail) : ''}</span>` : x.detail ? ` <span class="muted">· ${esc(x.detail)}</span>` : ''}</td>
      <td class="muted small" style="white-space:nowrap">${x.ev ? FF.fmt(x.ev.date) + (x.age > 30 ? ` · ×${FF.decay(x.age)}` : '') : 'derived'}</td>
      <td class="small" style="white-space:nowrap">${x.ev ? (x.actioned ? '<span class="badge b-good">✓ actioned</span>' : x.dismissed ? '<span class="badge b-neutral">dismissed</span>' : '<span class="badge b-critical">no action yet</span>') : ''}</td>
      <td class="num"><b>+${x.pts}</b></td></tr>`).join('')}
      <tr><td></td><td><b>Total priority score</b></td><td></td><td></td><td class="num"><b>${a.score}</b></td></tr></tbody></table>`;

  function myFamilies(sid) {
    const s = new Set(D.families.filter((f) => f.lead_worker_id === sid).map((f) => f.id));
    FF.actions().forEach((a) => { if (a.assignee_id === sid && a.status !== 'Complete') s.add(a.family_id); });
    return s;
  }

  V.priorities = function (main, params) {
    if (params.band) { st.band = params.band; st.view = 'all'; }
    if (params.view) st.view = params.view;
    const A = FF.assessAll();
    const all = D.families.map((f) => ({ f, a: A[f.id] }));
    const counts = {
      crit: all.filter((x) => x.a.band === 'Critical').length, high: all.filter((x) => x.a.band === 'High').length,
      emerging: all.filter((x) => x.f.level === 'Emerging (not open)' && x.a.band !== 'Low').length,
      gap: all.filter((x) => x.a.gap).length, rising: all.filter((x) => x.a.rising).length,
      unred: FF.sum(all, (x) => x.a.unactioned.filter((y) => y.rag === 'R').length),
    };
    const viewAs = FF.state.viewAs;
    const mine = viewAs ? myFamilies(viewAs) : null;

    let rows = all.filter(({ f, a }) => {
      if (st.view === 'emerging' && !(f.level === 'Emerging (not open)')) return false;
      if (st.view === 'gap' && !a.gap) return false;
      if (st.view === 'rising' && !a.rising) return false;
      if (st.view === 'unactioned' && !a.unactioned.length) return false;
      if (st.band && a.band !== st.band) return false;
      if (st.level && f.level !== st.level) return false;
      if (st.ward && f.ward !== st.ward) return false;
      if (st.mine && mine && !mine.has(f.id)) return false;
      if (st.q) { const q = st.q.toLowerCase(); if (!(f.name.toLowerCase().includes(q) || f.ref.toLowerCase().includes(q) || FF.membersOf(f.id).some((p) => (p.first_name + ' ' + p.last_name).toLowerCase().includes(q)))) return false; }
      return true;
    }).sort((x, y) => y.a.score - x.a.score);

    const seg = (k, l) => `<button class="${st.view === k ? 'on' : ''}" data-view="${k}">${l}</button>`;
    main.innerHTML = `
      <p class="intro">A pre-emptive worklist. Every family is scored by transparent Red/Amber rules applied to signals from Housing, DWP/LIFT, Police, Health, Education and Children's Services. Points are weighted by recency, with uplifts for repeat incidents, multi-agency patterns and rising trends. Open any row to see exactly why. Signals with no linked action become <b>recommended actions</b> that can be allocated in one click.</p>
      <div class="strip">
        <div class="stat clickable" data-goto="band:Critical"><div class="s-l"><span class="dot R"></span>Critical</div><div class="s-v">${counts.crit}</div></div>
        <div class="stat clickable" data-goto="band:High"><div class="s-l"><span class="dot" style="background:var(--serious)"></span>High</div><div class="s-v">${counts.high}</div></div>
        <div class="stat clickable" data-goto="view:emerging"><div class="s-l">Emerging, not yet open</div><div class="s-v">${counts.emerging}</div></div>
        <div class="stat clickable" data-goto="view:gap"><div class="s-l">Need exceeds current support</div><div class="s-v">${counts.gap}</div></div>
        <div class="stat clickable" data-goto="view:rising"><div class="s-l">↗ Rising signals (45 days)</div><div class="s-v">${counts.rising}</div></div>
        <div class="stat clickable" data-goto="view:unactioned"><div class="s-l"><span class="dot R"></span>Red flags without an action</div><div class="s-v">${counts.unred}</div></div>
      </div>
      <div class="grid g-3-2" style="grid-template-columns:minmax(0,5fr) minmax(380px,3fr)">
        <div class="card">
          <div class="card-h"><h3>Family priority queue</h3><span class="sub">${rows.length} families</span></div>
          <div class="filters">
            <div class="seg" id="seg">${seg('all', 'All')}${seg('emerging', 'Emerging')}${seg('gap', 'Support gap')}${seg('rising', 'Rising')}${seg('unactioned', 'Unactioned')}</div>
            <select id="p-band"><option value="">Any band</option>${['Critical', 'High', 'Medium', 'Low'].map((b) => `<option ${st.band === b ? 'selected' : ''}>${b}</option>`).join('')}</select>
            <select id="p-level"><option value="">Any level</option>${FF.LEVELS.map((l) => `<option value="${esc(l)}" ${st.level === l ? 'selected' : ''}>${esc(FF.LEVEL_SHORT[l])}</option>`).join('')}</select>
            <select id="p-ward"><option value="">Any ward</option>${[...new Set(D.families.map((f) => f.ward))].sort().map((w) => `<option ${st.ward === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select>
            <input type="search" id="p-q" placeholder="Search name / ref" value="${esc(st.q)}" style="width:150px">
            ${viewAs ? `<label><input type="checkbox" id="p-mine" ${st.mine ? 'checked' : ''}> Only my families</label>` : ''}
          </div>
          <div class="tbl-wrap scroll-y" style="max-height:900px"><table class="tbl" id="pq">
            <thead><tr><th class="num">#</th><th>Family</th><th>Level</th><th>Priority</th><th>Active flags</th><th class="num">No action</th><th>Lead</th></tr></thead>
            <tbody>${rows.map(({ f, a }) => {
              const lead = f.lead_worker_id ? FF.staff[f.lead_worker_id] : null;
              const open = st.open[f.id];
              return `<tr class="click ${open ? 'expanded' : ''}" data-fid="${f.id}">
                <td class="num muted">${a.rank}</td>
                <td><a href="#/family/${f.id}" onclick="event.stopPropagation()"><b>${esc(f.name)}</b></a><div class="sub">${f.ref} · ${esc(f.ward)}${f.tenure === 'Temporary accommodation' ? ' · TA' : ''}</div></td>
                <td>${FF.levelBadge(f.level)}${a.gap ? `<div style="margin-top:4px"><span class="badge b-serious" data-tip="Score ${a.score} is above the expected ceiling (${FF.LEVEL_CEILING[f.level]}) for this level of support">⚠ support gap</span></div>` : ''}</td>
                <td style="white-space:nowrap">${FF.bandBadge(a)} <span class="tnum" style="margin-left:4px">${a.score}</span>${a.rising ? ' <span class="badge b-warning" data-tip="' + esc(`${a.last45} signals in the last 45 days`) + '">↗ rising</span>' : ''}
                  <div class="scorebar" style="margin-top:6px;width:120px"><span style="width:${Math.min(100, a.score / 1.6)}%;background:${FF.bandColor(a.band)}"></span></div></td>
                <td style="max-width:280px">${FF.flagChips(a)}</td>
                <td class="num">${a.unactioned.length ? `<span class="badge ${a.unactioned.some((x) => x.rag === 'R') ? 'b-critical' : 'b-warning'}">${a.unactioned.length}</span>` : '<span class="muted">0</span>'}</td>
                <td>${lead ? `<span class="who">${FF.avatar(lead.id, lead.name, 22)}<span class="small">${esc(lead.name)}</span></span>` : '<span class="badge b-neutral">Unallocated</span>'}</td>
              </tr>${open ? `<tr class="expanded"><td></td><td colspan="6"><div class="why" style="margin-top:0">
                <div class="row" style="margin-bottom:6px"><b>Why this family is ranked #${a.rank}</b><span class="spacer"></span><a class="btn sm" href="#/family/${f.id}">Open case →</a><a class="btn sm" href="#/family/${f.id}/network">Network</a></div>
                ${FF.whyTable(a)}</div></td></tr>` : ''}`;
            }).join('')}</tbody></table>${rows.length ? '' : '<div class="empty">No families match these filters.</div>'}</div>
        </div>
        <div>
          <div class="card" id="recs"></div>
          <div class="card" style="margin-top:16px" id="cap"></div>
        </div>
      </div>`;

    main.querySelectorAll('[data-goto]').forEach((x) => (x.onclick = () => {
      const [k, v] = x.dataset.goto.split(':');
      if (k === 'band') { st.band = v; st.view = 'all'; } else { st.view = v; st.band = ''; }
      location.hash = '#/priorities'; V.priorities(main, {});
    }));
    main.querySelectorAll('#seg button').forEach((b) => (b.onclick = () => { st.view = b.dataset.view; V.priorities(main, {}); }));
    main.querySelector('#p-band').onchange = (e) => { st.band = e.target.value; V.priorities(main, {}); };
    main.querySelector('#p-level').onchange = (e) => { st.level = e.target.value; V.priorities(main, {}); };
    main.querySelector('#p-ward').onchange = (e) => { st.ward = e.target.value; V.priorities(main, {}); };
    const q = main.querySelector('#p-q');
    q.oninput = () => { st.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { V.priorities(main, {}); const n = main.querySelector('#p-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    const mineBox = main.querySelector('#p-mine'); if (mineBox) mineBox.onchange = (e) => { st.mine = e.target.checked; V.priorities(main, {}); };
    main.querySelectorAll('#pq tr[data-fid]').forEach((tr) => (tr.onclick = () => { st.open[tr.dataset.fid] = !st.open[tr.dataset.fid]; V.priorities(main, {}); }));

    renderRecs(main.querySelector('#recs'), () => V.priorities(main, {}));
    renderCapacity(main.querySelector('#cap'));
  };

  function renderRecs(host, rerender) {
    let recs = FF.recommendations();
    const services = [...new Set(recs.map((r) => r.service))].sort();
    if (st.recService) recs = recs.filter((r) => r.service === st.recService);
    const shown = recs.slice(0, st.recShow);
    host.innerHTML = `
      <div class="card-h"><h3>Recommended actions</h3><span class="sub">${recs.length} signals awaiting an owner</span></div>
      <div class="filters" style="margin-bottom:10px"><select id="r-svc"><option value="">All services</option>${services.map((s) => `<option ${st.recService === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <span class="muted small">Ranked by family score and flag severity</span></div>
      ${shown.map((r) => {
        const sug = FF.suggestAssignee(r.service, r.fam);
        return `<div class="rec" data-key="${esc(r.key)}">
          <div>
            <div class="r-meta" style="margin-bottom:3px"><span class="dot ${r.rag}"></span><a href="#/family/${r.fam.id}"><b>${esc(r.fam.name)}</b></a><span>${r.fam.ref}</span>${FF.bandBadge(r.a)}${r.kind === 'family' ? '<span class="badge b-info">triage</span>' : ''}</div>
            <div class="r-title">${esc(r.title)}</div>
            <div class="r-desc">${esc(r.desc)}</div>
            <div class="r-meta" style="margin-top:4px">${FF.SERVICE_ICON[r.service] || '•'} ${esc(r.service)}${r.flag ? ` · signal ${FF.relDays(r.flag.ev.date)} · ${esc(r.flag.ev.source)}` : ''}</div>
          </div>
          <div class="r-act">
            <select class="r-who" aria-label="Assign to">${FF.staffOptions(sug ? sug.id : '', r.service)}</select>
            <button class="btn primary sm r-accept">Allocate</button>
            <select class="r-dismiss" aria-label="Dismiss"><option value="">Dismiss…</option><option>Already in hand</option><option>Not relevant / data error</option><option>Duplicate of existing action</option></select>
          </div></div>`;
      }).join('') || '<div class="empty">Nothing waiting. All signals have an owner.</div>'}
      ${recs.length > st.recShow ? `<div style="text-align:center;margin-top:10px"><button class="btn sm" id="r-more">Show more (${recs.length - st.recShow})</button></div>` : ''}`;
    host.querySelector('#r-svc').onchange = (e) => { st.recService = e.target.value; rerender(); };
    const more = host.querySelector('#r-more'); if (more) more.onclick = () => { st.recShow += 12; rerender(); };
    const byKey = Object.fromEntries(recs.map((r) => [r.key, r]));
    host.querySelectorAll('.rec').forEach((card) => {
      const r = byKey[card.dataset.key];
      card.querySelector('.r-accept').onclick = () => {
        const who = card.querySelector('.r-who').value;
        FF.createAction({
          family_id: r.fam.id, target_ids: r.targets, service: r.service, assignee_id: who,
          priority: r.rag === 'R' ? 'High' : 'Medium', due: FF.iso(FF.today + (r.rag === 'R' ? 3 : 10)),
          description: r.desc, trigger_event_id: r.kind === 'flag' ? r.key : null, source: r.kind === 'family' ? 'Triage' : 'Flag',
          updates: [{ date: D.meta.today, by: FF.state.viewAs || who, text: 'Allocated from platform recommendation.' }],
        });
        if (r.kind === 'family') FF.dismiss(r.key, 'Allocated for triage');
        FF.toast(`Allocated to ${FF.staff[who].name}`);
        rerender(); FF.refreshNav();
      };
      card.querySelector('.r-dismiss').onchange = (e) => { if (!e.target.value) return; FF.dismiss(r.key, e.target.value); FF.toast('Dismissed: ' + e.target.value); rerender(); FF.refreshNav(); };
    });
  }

  function renderCapacity(host) {
    const wl = FF.workload();
    const groups = FF.group(Object.values(wl), (x) => x.staff.service);
    const order = ['Family Help', 'MACPT', 'Adolescent Safeguarding', 'FGDM', 'MASH', 'Housing', 'Health', 'Education', 'Welfare', 'Domestic Abuse', 'Adult Health', 'Police'];
    host.innerHTML = `<div class="card-h"><h3>Team capacity</h3><span class="sub">Open actions + 2 × lead families, against capacity</span></div>
      ${order.filter((s) => groups[s]).map((svc) => `<div class="small muted" style="margin:10px 0 4px;font-weight:600">${esc(svc)}</div><div class="load">
        ${groups[svc].map((x) => { const p = Math.round(x.load * 100); const col = p >= 90 ? 'var(--critical)' : p >= 70 ? 'var(--warning)' : 'var(--good)';
          return `<span class="who small">${FF.avatar(x.staff.id, x.staff.name, 20)}<a href="#/actions?who=${x.staff.id}">${esc(x.staff.name)}</a></span>
          <div class="bar" data-tip="${esc(`<b>${esc(x.staff.name)}</b><br>${esc(x.staff.role)}<br>${x.open} open actions (${x.overdue} overdue)<br>${x.lead} families as lead`)}"><span style="width:${Math.min(100, p)}%;background:${col}"></span></div>
          <span class="small tnum" style="text-align:right">${p}%</span>`; }).join('')}</div>`).join('')}`;
  }
})();
