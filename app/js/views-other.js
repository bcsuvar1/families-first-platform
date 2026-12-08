/* Family register, risk matrix & rules, borough map, data & governance */
(function () {
  const FF = window.FF, D = FF.D, C = FF.chart, esc = FF.esc;
  const V = (FF.views = FF.views || {});

  // ---------------------------------------------------------------- shared map factory
  FF.makeMap = (el) => {
    const m = L.map(el, { zoomControl: true, scrollWheelZoom: true }).setView([51.475, 0.06], 13);
    // Esri light-grey canvas: keyless, works when the app is opened straight from disk (file://)
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 16, attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
    }).addTo(m);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16 }).addTo(m);
    return m;
  };

  // ---------------------------------------------------------------- register
  const reg = { q: '', level: '', ward: '', sort: 'score' };
  V.families = function (main, params) {
    if (params.level) reg.level = params.level;
    if (params.ward != null) reg.ward = params.ward;
    const A = FF.assessAll();
    const acts = FF.actionsByFam();
    let rows = D.families.filter((f) => (!reg.level || f.level === reg.level) && (!reg.ward || f.ward === reg.ward) &&
      (!reg.q || (f.name + ' ' + f.ref + ' ' + FF.membersOf(f.id).map((p) => p.first_name + ' ' + p.last_name).join(' ')).toLowerCase().includes(reg.q.toLowerCase())));
    const sorters = { score: (a, b) => A[b.id].score - A[a.id].score, ref: (a, b) => a.ref.localeCompare(b.ref), name: (a, b) => a.name.localeCompare(b.name),
      signal: (a, b) => (A[b.id].lastSignal || '').localeCompare(A[a.id].lastSignal || '') };
    rows.sort(sorters[reg.sort]);
    main.innerHTML = `
      <p class="intro">Every family in the cohort, matched across source systems into a single household record. Search by family name, reference or any family member.</p>
      <div class="card">
        <div class="filters">
          <input type="search" id="r-q" placeholder="Search families or people" value="${esc(reg.q)}" style="width:240px">
          <select id="r-level"><option value="">All levels</option>${FF.LEVELS.map((l) => `<option value="${esc(l)}" ${reg.level === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
          <select id="r-ward"><option value="">All wards</option>${[...new Set(D.families.map((f) => f.ward))].sort().map((w) => `<option ${reg.ward === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select>
          <label>Sort <select id="r-sort">${[['score', 'Priority score'], ['signal', 'Latest signal'], ['ref', 'Reference'], ['name', 'Name']].map(([k, l]) => `<option value="${k}" ${reg.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <span class="spacer"></span><span class="muted small">${rows.length} families</span>
        </div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ref</th><th>Family</th><th>Ward</th><th>Level</th><th>Priority</th><th class="num">Children</th><th>Lead</th><th>Tenure</th><th>Latest signal</th><th class="num">Open actions</th></tr></thead><tbody>
        ${rows.map((f) => { const a = A[f.id]; const lead = f.lead_worker_id ? FF.staff[f.lead_worker_id] : null; const oa = (acts[f.id] || []).filter((x) => x.status !== 'Complete');
          return `<tr class="click" data-fid="${f.id}"><td class="tnum small">${f.ref}</td><td><b>${esc(f.name)}</b><div class="sub">${esc(f.ethnicity)} · ${esc(f.language)}</div></td><td class="small">${esc(f.ward)}</td>
          <td>${FF.levelBadge(f.level)}</td><td style="white-space:nowrap">${FF.bandBadge(a)} <span class="tnum small">${a.score}</span></td><td class="num">${FF.childrenOf(f.id).length}</td>
          <td class="small">${lead ? esc(lead.name) : '<span class="muted">–</span>'}</td><td class="small">${esc(f.tenure)}</td>
          <td class="small">${a.lastSignal ? FF.relDays(a.lastSignal) : '–'}</td><td class="num">${oa.length}${oa.some(FF.isOverdue) ? ' <span class="dot R"></span>' : ''}</td></tr>`; }).join('')}
        </tbody></table></div>
      </div>`;
    const q = main.querySelector('#r-q');
    q.oninput = () => { reg.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { V.families(main, {}); const n = main.querySelector('#r-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    main.querySelector('#r-level').onchange = (e) => { reg.level = e.target.value; V.families(main, {}); };
    main.querySelector('#r-ward').onchange = (e) => { reg.ward = e.target.value; V.families(main, {}); };
    main.querySelector('#r-sort').onchange = (e) => { reg.sort = e.target.value; V.families(main, {}); };
    main.querySelectorAll('tr[data-fid]').forEach((tr) => (tr.onclick = () => (location.hash = `#/family/${tr.dataset.fid}`)));
  };

  // ---------------------------------------------------------------- risk matrix & rules
  const mx = { n: 40, level: '' };
  V.matrix = function (main) {
    const A = FF.assessAll();
    const rules = FF.rules();
    let fams = D.families.filter((f) => !mx.level || f.level === mx.level).sort((a, b) => A[b.id].score - A[a.id].score);
    const total = fams.length; fams = fams.slice(0, mx.n);
    const ruleRows = Object.keys(FF.RULES_DEFAULT);
    const used = FF.group(D.events, 'type');
    main.innerHTML = `
      <p class="intro">The Early Warning Indicator Matrix: a standardised Red/Amber threshold model applied to every family. It is deliberately rule-based rather than a predictive model, in line with the Phase 1 advice to avoid opaque risk algorithms trained on noisy administrative data. Thresholds, weights and look-back windows can be tuned with practitioners below. Every view recalculates immediately.</p>
      <div class="card">
        <div class="card-h"><h3>Prevention risk matrix</h3><span class="sub">Top ${fams.length} of ${total} families by score · cell shows active flags per agency</span></div>
        <div class="filters"><select id="m-level"><option value="">All levels</option>${FF.LEVELS.map((l) => `<option value="${esc(l)}" ${mx.level === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
          <select id="m-n">${[20, 40, 100].map((n) => `<option value="${n}" ${mx.n === n ? 'selected' : ''}>Show ${n}</option>`).join('')}</select>
          <span class="legend" style="margin:0"><span><span class="mcell R" style="min-width:22px;height:16px">1</span>Red present</span><span><span class="mcell A" style="min-width:22px;height:16px">1</span>Amber only</span></span></div>
        <div class="tbl-wrap scroll-y"><table class="tbl matrix"><thead><tr><th>Family</th><th>Level</th><th>Score</th>${FF.DOMAINS.map((d) => `<th class="num" style="text-align:center">${esc(FF.DOMAIN_SHORT[d])}</th>`).join('')}<th>Patterns</th></tr></thead><tbody>
        ${fams.map((f) => { const a = A[f.id];
          return `<tr class="click" data-fid="${f.id}"><td><b>${esc(f.name)}</b><div class="sub">${f.ref}</div></td><td>${FF.levelBadge(f.level)}</td><td style="white-space:nowrap">${FF.bandBadge(a)} <span class="tnum small">${a.score}</span></td>
          ${FF.DOMAINS.map((d) => { const x = a.byDomain[d]; const n = x.R + x.A; const rag = x.R ? 'R' : x.A ? 'A' : 'N';
            const tip = a.flags.filter((y) => y.domain === d).map((y) => `${y.rag === 'R' ? '▲' : '●'} ${esc(y.label)}${y.ev ? ' (' + FF.fmtShort(y.ev.date) + ')' : ''}`).join('<br>');
            return `<td class="cell"><span class="mcell ${rag}" ${n ? `data-tip="${esc(`<b>${esc(d)}</b><br>${tip}`)}"` : ''}>${n ? (x.R ? '▲' : '') + n : '·'}</span></td>`; }).join('')}
          <td>${a.flags.filter((y) => ['MULTI_3', 'MULTI_4', 'RISING', 'REPEAT_DA', 'REPEAT_AE', 'SC_REREF'].includes(y.code)).map((y) => `<span class="flagchip ${y.rag}" data-tip="${esc(y.detail || '')}">${esc(FF.RULE_META[y.code][0].split(' (')[0])}</span>`).join('')}</td></tr>`; }).join('')}
        </tbody></table></div>
      </div>
      <div class="card" style="margin-top:16px">
        <div class="card-h"><h3>Indicator rules</h3><div class="row"><span class="sub">Bands: Critical ≥ ${FF.BANDS[0][1]} · High ≥ ${FF.BANDS[1][1]} · Medium ≥ ${FF.BANDS[2][1]}. Points decay to 75% after 30 days and 50% after 90 days.</span><button class="btn sm" id="rules-reset">Reset defaults</button></div></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Indicator</th><th>Agency</th><th>Source system</th><th>Threshold</th><th class="num">Weight</th><th class="num">Look-back (days)</th><th class="num">Signals in data</th></tr></thead><tbody>
        ${ruleRows.map((k) => { const r = rules[k]; const m = FF.RULE_META[k];
          return `<tr><td><b>${esc(m[0])}</b><div class="sub">${k}</div></td><td>${esc(m[1])}</td><td class="small">${esc(m[2])}</td>
          <td><select data-rule="${k}" data-f="rag"><option value="R" ${r.rag === 'R' ? 'selected' : ''}>▲ Red</option><option value="A" ${r.rag === 'A' ? 'selected' : ''}>● Amber</option></select></td>
          <td class="num"><input type="number" min="0" max="60" data-rule="${k}" data-f="w" value="${r.w}"></td>
          <td class="num"><input type="number" min="7" max="3650" data-rule="${k}" data-f="win" value="${r.win}" ${['MULTI_3', 'MULTI_4', 'SC_PRIOR_CP'].includes(k) ? 'disabled' : ''}></td>
          <td class="num">${(used[k] || []).length || '<span class="muted">derived</span>'}</td></tr>`; }).join('')}
        </tbody></table></div>
      </div>`;
    main.querySelector('#m-level').onchange = (e) => { mx.level = e.target.value; V.matrix(main); };
    main.querySelector('#m-n').onchange = (e) => { mx.n = +e.target.value; V.matrix(main); };
    main.querySelectorAll('tr[data-fid]').forEach((tr) => (tr.onclick = () => (location.hash = `#/family/${tr.dataset.fid}`)));
    main.querySelectorAll('[data-rule]').forEach((inp) => (inp.onchange = () => {
      const k = inp.dataset.rule, fld = inp.dataset.f;
      FF.state.rules[k] = Object.assign(FF.state.rules[k] || {}, { [fld]: fld === 'rag' ? inp.value : +inp.value });
      FF.save(); FF.refreshNav(); FF.toast('Rule updated: scores recalculated'); const y = window.scrollY; V.matrix(main); window.scrollTo(0, y);
    }));
    main.querySelector('#rules-reset').onclick = () => { FF.state.rules = {}; FF.save(); FF.refreshNav(); V.matrix(main); };
  };

  // ---------------------------------------------------------------- borough map
  const mp = { colour: 'band', band: '', layers: { ta: true, hubs: true, schools: false } };
  let bmap = null;
  V.map = function (main) {
    const A = FF.assessAll();
    main.innerHTML = `
      <div class="filters">
        <label>Colour by <span class="seg" id="mp-col"><button data-c="band" class="${mp.colour === 'band' ? 'on' : ''}">Priority band</button><button data-c="level" class="${mp.colour === 'level' ? 'on' : ''}">Level of need</button></span></label>
        <select id="mp-band"><option value="">All bands</option>${['Critical', 'High', 'Medium', 'Low'].map((b) => `<option ${mp.band === b ? 'selected' : ''}>${b}</option>`).join('')}</select>
        <label><input type="checkbox" data-l="ta" ${mp.layers.ta ? 'checked' : ''}> Temporary accommodation</label>
        <label><input type="checkbox" data-l="hubs" ${mp.layers.hubs ? 'checked' : ''}> Family Hubs</label>
        <label><input type="checkbox" data-l="schools" ${mp.layers.schools ? 'checked' : ''}> Schools</label>
        <span class="spacer"></span><span class="muted small">Synthetic locations near ward centroids. Circle size = priority score.</span>
      </div>
      <div class="grid g-3-2" style="grid-template-columns:minmax(0,3fr) minmax(0,1fr)"><div id="bmap" class="map tall"></div><div class="card" id="mp-legend"></div></div>`;
    if (bmap) { bmap.remove(); bmap = null; }
    if (!window.L) { main.querySelector('#bmap').innerHTML = '<div class="empty">Map library unavailable.</div>'; return; }
    const m = (bmap = FF.makeMap(main.querySelector('#bmap')));
    const levelCol = { 'Emerging (not open)': '#6a4ce2', 'Universal Early Support': '#84b9f3', 'Family Help (Targeted)': '#338ced', 'Family Help (s17 CIN)': '#1b64be',
      'Child Protection (MACPT)': '#0e3d7e', 'Looked After': '#00a888', 'Closed - post-closure monitoring': '#9aa3ae' };
    const bandCol = { Critical: '#dc3c3d', High: '#f18a59', Medium: '#fbb315', Low: '#9aa3ae' };
    D.families.filter((f) => !mp.band || A[f.id].band === mp.band).sort((a, b) => A[a.id].score - A[b.id].score).forEach((f) => {
      const a = A[f.id];
      const col = mp.colour === 'band' ? bandCol[a.band] : levelCol[f.level];
      L.circleMarker([f.lat, f.lng], { radius: 5 + Math.sqrt(a.score) * 0.9, color: '#fff', weight: 1.5, fillColor: col, fillOpacity: 0.85 })
        .addTo(m).bindTooltip(`<b>${esc(f.name)}</b> (${f.ref})<br>${esc(f.level)}<br>${a.band} · score ${a.score}${f.tenure === 'Temporary accommodation' ? '<br>In temporary accommodation' : ''}`)
        .on('click', () => (location.hash = `#/family/${f.id}`));
    });
    const sq = (o, color, glyph) => L.marker([o.lat, o.lng], { icon: L.divIcon({ className: '', html: `<div class="map-sq" style="background:${color};width:22px;height:22px;font-size:11px">${glyph}</div>`, iconSize: [22, 22], iconAnchor: [11, 11] }) })
      .addTo(m).bindTooltip(`<b>${esc(o.name)}</b><br>${esc(o.type)}${o.type === 'TA provider' ? `<br>${D.families.filter((f) => FF.addr[f.address_id].org_id === o.id).length} cohort families` : ''}`);
    if (mp.layers.ta) D.orgs.filter((o) => o.type === 'TA provider').forEach((o) => sq(o, '#f47230', '⌂'));
    if (mp.layers.hubs) D.orgs.filter((o) => o.type === 'Family Hub').forEach((o) => sq(o, '#00a888', '♥'));
    if (mp.layers.schools) D.orgs.filter((o) => /school|Nursery/.test(o.type)).forEach((o) => sq(o, '#6a4ce2', '✎'));
    const outTA = D.families.filter((f) => FF.addr[f.address_id].ward.includes('out of borough'));
    const cats = mp.colour === 'band' ? Object.entries(bandCol) : Object.entries(levelCol);
    const cnt = (k) => D.families.filter((f) => (mp.colour === 'band' ? A[f.id].band === k : f.level === k)).length;
    main.querySelector('#mp-legend').innerHTML = `<div class="card-h"><h3>${mp.colour === 'band' ? 'Priority band' : 'Level of need'}</h3></div>
      ${cats.map(([k, c]) => `<div class="row" style="justify-content:space-between;padding:3px 0"><span class="row" style="gap:8px"><span class="dot" style="background:${c};width:12px;height:12px"></span>${esc(FF.LEVEL_SHORT[k] || k)}</span><span class="tnum">${cnt(k)}</span></div>`).join('')}
      <div class="section-title">Layers</div>
      <div class="small"><span class="map-sq" style="background:#f47230;width:18px;height:18px;display:inline-grid;font-size:10px">⌂</span> TA provider · <span class="map-sq" style="background:#00a888;width:18px;height:18px;display:inline-grid;font-size:10px">♥</span> Family Hub</div>
      <div class="note warn" style="margin-top:14px"><b>${outTA.length} families</b> are in out-of-borough temporary accommodation (Bexley, Dartford, Lewisham, Barking). Their children often keep Greenwich school places, so watch attendance and lateness closely.</div>`;
    main.querySelectorAll('#mp-col button').forEach((b) => (b.onclick = () => { mp.colour = b.dataset.c; V.map(main); }));
    main.querySelector('#mp-band').onchange = (e) => { mp.band = e.target.value; V.map(main); };
    main.querySelectorAll('[data-l]').forEach((c) => (c.onchange = () => { mp.layers[c.dataset.l] = c.checked; V.map(main); }));
  };

  // ---------------------------------------------------------------- data & governance
  V.data = function (main) {
    const src = D.data_sources;
    const dsaCls = { 'In place': 'b-good', Draft: 'b-warning', 'Not started': 'b-critical' };
    const tables = ['families', 'people', 'relationships', 'addresses', 'events', 'episodes', 'referrals', 'actions', 'allocations', 'staff', 'orgs', 'wards', 'feedback', 'cross_family_links', 'data_sources'];
    main.innerHTML = `
      <p class="intro">The data ecosystem behind the platform. It shows which source systems feed the single family view, how fresh each feed is, how well records match to a family, and where data-sharing agreements stand. Phase 1 sources are routinely collected council and education data. Phase 2 adds partner data from health, police and DWP once the agreements are in place.</p>
      <div class="strip" style="grid-template-columns:repeat(5,minmax(0,1fr))">
        <div class="stat"><div class="s-l">Source systems</div><div class="s-v">${src.length}</div></div>
        <div class="stat"><div class="s-l"><span class="dot G"></span>Agreements in place</div><div class="s-v">${src.filter((s) => s.dsa_status === 'In place').length}</div></div>
        <div class="stat"><div class="s-l"><span class="dot A"></span>Draft agreements</div><div class="s-v">${src.filter((s) => s.dsa_status === 'Draft').length}</div></div>
        <div class="stat"><div class="s-l">Average match rate</div><div class="s-v">${FF.round(FF.sum(src, (s) => s.match_rate) / src.length, 1)}%</div></div>
        <div class="stat"><div class="s-l">Linked records</div><div class="s-v">${(D.people.length + D.events.length + D.episodes.length + D.referrals.length).toLocaleString()}</div></div>
      </div>
      <div class="card"><div class="card-h"><h3>Source systems</h3><span class="sub">Match rate = share of records linked to a person with high confidence</span></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Source</th><th>Agency</th><th>Owner</th><th>Phase</th><th>Data-sharing agreement</th><th>Refresh</th><th>Last loaded</th><th>Match rate</th><th class="num">Signals</th></tr></thead><tbody>
        ${src.map((s) => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.domain)}</td><td class="small">${esc(s.owner)}</td><td><span class="badge ${s.phase === 1 ? 'b-info' : 'b-neutral'}">Phase ${s.phase}</span></td>
          <td><span class="badge ${dsaCls[s.dsa_status]}">${s.dsa_status === 'In place' ? '✓' : s.dsa_status === 'Draft' ? '!' : '✕'} ${esc(s.dsa_status)}</span></td><td class="small">${esc(s.refresh)}</td><td class="small">${FF.relDays(s.last_refresh)}</td>
          <td><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="scorebar"><span style="width:${s.match_rate}%;background:var(--s1)"></span></div><span class="small tnum">${s.match_rate}%</span></div></td><td class="num">${s.signals || '–'}</td></tr>`).join('')}
        </tbody></table></div></div>
      <div class="grid g3" style="margin-top:16px">
        <div class="card"><div class="card-h"><h3>Whole-family data model</h3></div>
          <ul class="callout-list small">
            <li><b>Family</b>: the household entity, with level of need, lead worker and consent basis</li>
            <li><b>Person</b>: linked by NHS number, UPN and DOB, and can belong to more than one family</li>
            <li><b>Relationship</b>: parent, step-parent, ex-partner, sibling, grandparent, kinship carer</li>
            <li><b>Place</b>: home, temporary accommodation, other homes and placements, all time-bound</li>
            <li><b>Signal</b>: an event from a source system, mapped to an indicator rule</li>
            <li><b>Episode / referral</b>: aligned to the CIN census and SSDA903 definitions</li>
            <li><b>Action</b>: a multi-agency task with an owner, due date, status and updates</li>
          </ul></div>
        <div class="card"><div class="card-h"><h3>Governance (Five Safes)</h3></div>
          <ul class="callout-list small">
            <li><b>Safe people</b>: role-based access, so partners see actions rather than case notes</li>
            <li><b>Safe projects</b>: lawful basis under UK GDPR Art. 6(1)(e) and the Children Act 1989/2004</li>
            <li><b>Safe settings</b>: the operational layer is separate from the research environment</li>
            <li><b>Safe data</b>: identifiers masked by default and minimum necessary fields</li>
            <li><b>Safe outputs</b>: small-number suppression in strategic reporting</li>
          </ul>
          <div class="note" style="margin-top:10px">Scoring is <b>rule-based and explainable</b>. There is no predictive model. Practitioners own decisions, and the platform only surfaces signals.</div></div>
        <div class="card"><div class="card-h"><h3>Synthetic dataset</h3><span class="sub">CSV extracts</span></div>
          <div class="small" style="columns:2">${tables.map((t) => `<div><a href="data/csv/${t}.csv" download>${t}.csv</a> <span class="muted">(${(D[t] || []).length})</span></div>`).join('')}</div>
          <p class="muted small" style="margin-top:10px">Regenerate with <code>python generator/generate_data.py --seed N</code>. Every name, address and event is fictional. Ward names and centroids are real so that the maps make sense.</p></div>
      </div>`;
  };
})();
