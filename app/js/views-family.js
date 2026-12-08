/* Single family view: summary, network, map, multi-agency timeline, actions, history */
(function () {
  const FF = window.FF, D = FF.D, C = FF.chart, esc = FF.esc;
  const V = (FF.views = FF.views || {});
  const netLayers = { org: true, pro: true, place: false, cross: true, labels: true };
  let selected = null;
  let leafletMap = null;

  const TABS = [['summary', 'Summary'], ['network', 'Network'], ['map', 'Places'], ['timeline', 'Timeline'], ['actions', 'Actions'], ['history', 'History']];

  V.family = function (main, params, parts) {
    const fid = parts[1];
    const f = FF.fam[fid];
    if (!f) { main.innerHTML = `<div class="empty">Family not found. <a href="#/families">Back to register</a></div>`; return; }
    const tab = parts[2] || 'summary';
    if (FF._lastFam !== fid) { selected = null; FF._lastFam = fid; }
    document.getElementById('nav-family').classList.remove('hidden');
    document.getElementById('nav-family').setAttribute('href', `#/family/${fid}`);
    document.getElementById('nav-family-label').textContent = f.name.replace(' family', '');
    document.getElementById('page-title').textContent = `${f.name} · ${f.ref}`;
    const a = FF.assess(fid);
    const lead = f.lead_worker_id ? FF.staff[f.lead_worker_id] : null;
    const kids = FF.childrenOf(fid);
    main.innerHTML = `
      <div class="fam-head">
        <div style="flex:1;min-width:320px">
          <div class="row"><h1>${esc(f.name)}</h1>${FF.levelBadge(f.level)}${FF.bandBadge(a)}<span class="tnum muted">score ${a.score} · rank #${a.rank} of 100</span>
            ${a.gap ? '<span class="badge b-serious">⚠ need exceeds current support</span>' : ''}${a.rising ? '<span class="badge b-warning">↗ rising signals</span>' : ''}</div>
          <div class="fam-meta">
            <span>Ref <b>${f.ref}</b></span><span>Ward <b>${esc(f.ward)}</b></span><span>Tenure <b>${esc(f.tenure)}</b></span>
            <span>${kids.length} child${kids.length === 1 ? '' : 'ren'}</span><span>Language <b>${esc(f.language)}</b>${f.interpreter ? ' (interpreter)' : ''}</span>
            <span>Lead <b>${lead ? esc(lead.name) + ' · ' + esc(lead.team) : 'Unallocated'}</b></span>
            ${f.level_since ? `<span>${f.closed ? 'Closed' : 'Current level since'} <b>${FF.fmt(f.level_since)}</b></span>` : ''}
            <span>Information sharing <b>${esc(f.consent)}</b></span>
          </div>
        </div>
        <div class="row"><a class="btn" href="#/actions?fid=${fid}">All actions</a><a class="btn" href="#/priorities">← Priority queue</a></div>
      </div>
      <nav class="tabs">${TABS.map(([k, l]) => `<a href="#/family/${fid}/${k}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</nav>
      <div id="tab"></div>`;
    const host = main.querySelector('#tab');
    ({ summary, network, map: places, timeline, actions, history })[tab](host, f, a);
  };

  // ---------------------------------------------------------------- summary
  function summary(host, f, a) {
    const members = FF.membersOf(f.id);
    const recs = FF.recommendations().filter((r) => r.fam.id === f.id);
    const acts = FF.sortActions((FF.actionsByFam()[f.id] || []).filter((x) => x.status !== 'Complete'));
    host.innerHTML = `
      <div class="grid g-3-2">
        <div>
          <div class="card"><div class="card-h"><h3>Why this family is prioritised</h3><span class="sub">Every point traces to a recorded signal</span></div>
            <div class="why" style="margin-top:0">${a.flags.length ? FF.whyTable(a) : '<span class="muted">No active flags.</span>'}</div></div>
          <div class="card" style="margin-top:16px"><div class="card-h"><h3>Signals by agency</h3><span class="sub">Active flags inside each rule's look-back window</span></div>
            <div class="grid" style="grid-template-columns:repeat(6,minmax(0,1fr));gap:8px">${FF.DOMAINS.map((d) => { const x = a.byDomain[d]; const rag = x.R ? 'R' : x.A ? 'A' : 'N';
              return `<div style="text-align:center"><div class="mcell ${rag}" style="width:100%;height:40px;font-size:15px">${x.R + x.A || '–'}</div><div class="small muted" style="margin-top:4px">${esc(FF.DOMAIN_SHORT[d])}</div></div>`; }).join('')}</div></div>
          <div class="card" style="margin-top:16px"><div class="card-h"><h3>Open actions</h3><a href="#/family/${f.id}/actions" class="sub">Manage →</a></div>
            ${acts.length ? `<table class="tbl"><tbody>${acts.slice(0, 6).map((x) => `<tr class="click" data-aid="${x.id}"><td style="width:150px"><span class="status ${FF.statusClass(x)}">${esc(FF.statusText(x))}</span></td>
              <td>${esc(x.description)}<div class="sub">${esc(x.service)} · ${esc(FF.staff[x.assignee_id].name)} · for ${x.target_ids.map((t) => esc(FF.person[t].first_name)).join(' & ')}</div></td>
              <td class="small" style="white-space:nowrap">due ${FF.fmtShort(x.due)}</td></tr>`).join('')}</tbody></table>` : '<div class="muted">No open actions.</div>'}</div>
        </div>
        <div>
          <div class="card"><div class="card-h"><h3>Recommended next steps</h3><span class="sub">${recs.length} awaiting an owner</span></div>
            ${recs.slice(0, 5).map((r) => `<div class="rec"><div><div class="r-meta"><span class="dot ${r.rag}"></span>${esc(r.service)}</div><div class="r-title">${esc(r.title)}</div><div class="r-desc">${esc(r.desc)}</div></div>
              <div class="r-act"><button class="btn primary sm" data-rec="${esc(r.key)}">Allocate</button></div></div>`).join('') || '<div class="muted">No unallocated signals at this priority level. Lower-priority amber flags are shown in the score breakdown.</div>'}</div>
          <div class="card" style="margin-top:16px"><div class="card-h"><h3>Family at a glance</h3></div>
            <dl class="kv">
              <dt>Home</dt><dd>${esc(FF.addr[f.address_id].label)}<div class="muted small">${esc(FF.addr[f.address_id].ward)}</div></dd>
              <dt>Ethnicity</dt><dd>${esc(f.ethnicity)}</dd>
              <dt>Themes</dt><dd>${f.themes.map((t) => `<span class="badge b-neutral">${esc(t.replace('_', ' '))}</span>`).join(' ')}</dd>
              <dt>Harm context</dt><dd>${esc(f.harm_type)}</dd>
              <dt>FGDM</dt><dd>${f.fgdm ? (f.fgdm.held ? `Conference held ${FF.fmt(f.fgdm.held)}` : `Offered ${FF.fmt(f.fgdm.offered)}, not yet held`) : 'Not offered'}</dd>
              <dt>Previous CP plan</dt><dd>${f.prior_cp ? 'Yes' : 'No'}</dd>
              <dt>Handovers</dt><dd>${f.handovers} <span class="muted small">(worker or team changes)</span></dd>
              <dt>Family Hub</dt><dd>${esc(FF.org[f.family_hub_id].name)}</dd>
              <dt>GP</dt><dd>${esc(FF.org[f.gp_id].name)}</dd>
            </dl></div>
        </div>
      </div>
      <div class="card" style="margin-top:16px"><div class="card-h"><h3>Family members</h3><a class="sub" href="#/family/${f.id}/network">See network →</a></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Role</th><th class="num">Age</th><th>Lives</th><th>School / attendance</th><th>Needs</th><th>Status</th><th>Flags</th></tr></thead><tbody>
        ${members.map((p) => { const fl = a.flags.filter((x) => (x.ev ? x.ev.person_id : x.personId) === p.id); const sch = p.school_id ? FF.org[p.school_id] : null;
          return `<tr><td><span class="who">${FF.avatar(p.id, p.first_name + ' ' + p.last_name)}<b>${esc(p.first_name)} ${esc(p.last_name)}</b></span>${p.family_ids.length > 1 ? ` <span class="badge" style="background:#f0ecfd;color:#4b2fb8" data-tip="Also linked to ${p.family_ids.filter((x) => x !== f.id).map((x) => FF.fam[x].ref).join(', ')}">linked family</span>` : ''}</td>
          <td>${esc(p.role)}</td><td class="num">${FF.age(p.dob)}</td><td>${p.household ? 'In household' : esc(p.address_id ? FF.addr[p.address_id].type : 'Unknown')}</td>
          <td>${sch ? esc(sch.name) + (p.attendance_pct != null ? ` · <span class="${p.attendance_pct < 90 ? '' : 'muted'}">${p.attendance_pct < 90 ? '<span class="dot ' + (p.attendance_pct < 50 ? 'R' : 'A') + '"></span> ' : ''}${p.attendance_pct}%</span>` : '') : '<span class="muted">–</span>'}</td>
          <td class="small">${[p.send, ...(p.conditions || [])].filter(Boolean).map(esc).join(', ') || '<span class="muted">–</span>'}</td>
          <td class="small">${esc(p.legal_status || '')}${p.placement ? ' · ' + esc(p.placement) : ''}${p.cp_category ? '<div class="sub">' + esc(p.cp_category) + '</div>' : ''}</td>
          <td>${fl.map((x) => `<span class="flagchip ${x.rag}" data-tip="${esc(x.label + ' · ' + (x.ev ? FF.fmt(x.ev.date) : x.detail || ''))}">${x.rag === 'R' ? '▲' : '●'} ${esc(FF.DOMAIN_SHORT[x.domain])}</span>`).join('')}</td></tr>`; }).join('')}
        </tbody></table></div></div>`;
    host.querySelectorAll('[data-rec]').forEach((b) => (b.onclick = () => {
      const r = recs.find((x) => x.key === b.dataset.rec);
      const who = FF.suggestAssignee(r.service, r.fam) || D.staff[0];
      FF.createAction({ family_id: f.id, target_ids: r.targets, service: r.service, assignee_id: who.id, priority: r.rag === 'R' ? 'High' : 'Medium',
        due: FF.iso(FF.today + (r.rag === 'R' ? 3 : 10)), description: r.desc, trigger_event_id: r.kind === 'flag' ? r.key : null, source: r.kind === 'family' ? 'Triage' : 'Flag',
        updates: [{ date: D.meta.today, by: FF.state.viewAs || who.id, text: 'Allocated from platform recommendation.' }] });
      if (r.kind === 'family') FF.dismiss(r.key, 'Allocated for triage');
      FF.toast(`Allocated to ${who.name}`); FF.refreshNav(); summary(host, f, FF.assess(f.id));
    }));
    FF.bindActionRows(host, () => summary(host, f, FF.assess(f.id)));
  }

  // ---------------------------------------------------------------- network
  function network(host, f) {
    const chk = (k, l) => `<label><input type="checkbox" data-layer="${k}" ${netLayers[k] ? 'checked' : ''}> ${l}</label>`;
    host.innerHTML = `
      <div class="net-wrap">
        <div class="net-canvas" id="net">
          <div class="net-toolbar"><label style="cursor:default"><b>Show</b></label>${chk('org', 'Schools, GP, Hub')}${chk('pro', 'Professionals')}${chk('place', 'Addresses')}${chk('cross', 'Linked families')}${chk('labels', 'Labels')}</div>
        </div>
        <div class="card detail-panel" id="net-detail"></div>
      </div>
      <div class="net-legend" style="position:static;margin-top:8px;max-width:none">${Object.values(FF.NET_GROUPS).map((g) => `<span><span class="dot" style="background:${g.fill};border:2px solid ${g.color};width:12px;height:12px"></span>${g.label}</span>`).join('')}
        <span><span class="dot R"></span><span class="dot A"></span> flag count</span><span>Dashed line = ex-partner / cross-family link</span><span>Dashed ring = person also in another family</span></div>
      <p class="muted small" style="margin-top:8px">Drag to rearrange · scroll to zoom · drag the background to pan · click a node for details. Cross-family links come from record matching (NHS number, DOB and address) across source systems.</p>`;
    const draw = () => {
      const g = FF.buildNetwork(f.id, netLayers);
      const api = FF.renderNetwork(host.querySelector('#net'), g, { labels: netLayers.labels, onSelect: (n) => { selected = n.id; detail(n); }, selected: () => selected });
      const sel = g.nodes.find((n) => n.id === selected);
      if (sel) { detail(sel); api.highlight(sel.id); } else detail(null, g);
    };
    host.querySelectorAll('[data-layer]').forEach((c) => (c.onchange = () => { netLayers[c.dataset.layer] = c.checked; draw(); }));
    const panel = host.querySelector('#net-detail');
    const detail = (n, g) => {
      if (!n) {
        const a = FF.assess(f.id);
        const cross = FF.membersOf(f.id).filter((p) => p.family_ids.length > 1);
        panel.innerHTML = `<div class="card-h"><h3>Network summary</h3></div>
          <dl class="kv"><dt>People</dt><dd>${FF.membersOf(f.id).length}</dd><dt>Professionals</dt><dd>${g ? g.nodes.filter((x) => x.group === 'pro').length : '–'}</dd>
          <dt>Flagged people</dt><dd>${new Set(a.flags.filter((x) => x.ev).map((x) => x.ev.person_id)).size}</dd></dl>
          ${cross.length ? `<div class="note warn" style="margin-top:12px"><b>Cross-family links found</b><ul class="callout-list">${cross.map((p) => `<li>${esc(p.first_name + ' ' + p.last_name)} (${esc(p.role)}) also appears in ${p.family_ids.filter((x) => x !== f.id).map((x) => `<a href="#/family/${x}/network">${FF.fam[x].ref}</a>`).join(', ')}</li>`).join('')}</ul></div>` : ''}
          <p class="muted small" style="margin-top:12px">Click any person, organisation or professional to see what is known about them and how they connect to the children.</p>`;
        return;
      }
      if (n.type === 'person') {
        const p = n.p; const a = FF.assess(f.id);
        const fl = a.flags.filter((x) => (x.ev ? x.ev.person_id : x.personId) === p.id);
        const acts = FF.actions().filter((x) => x.target_ids.includes(p.id) && x.status !== 'Complete');
        const rels = D.relationships.filter((r) => r.from === p.id || r.to === p.id);
        const sch = p.school_id ? FF.org[p.school_id] : null;
        panel.innerHTML = `<div class="row">${FF.avatar(p.id, p.first_name + ' ' + p.last_name, 40)}<div><h3>${esc(p.first_name)} ${esc(p.last_name)}</h3><div class="muted small">${esc(p.role)} · ${FF.age(p.dob)} yrs · ${p.sex}</div></div></div>
          <dl class="kv" style="margin-top:12px"><dt>Date of birth</dt><dd>${FF.fmt(p.dob)}</dd><dt>Ethnicity</dt><dd>${esc(p.ethnicity)}</dd><dt>Language</dt><dd>${esc(p.language)}</dd>
          <dt>Lives</dt><dd>${p.address_id ? esc(FF.addr[p.address_id].label) : 'Unknown'}</dd>
          ${sch ? `<dt>School</dt><dd>${esc(sch.name)}${p.attendance_pct != null ? ` · ${p.attendance_pct}%` : ''}</dd>` : ''}
          ${p.send ? `<dt>SEND</dt><dd>${esc(p.send)}</dd>` : ''}${p.conditions && p.conditions.length ? `<dt>Health</dt><dd>${p.conditions.map(esc).join(', ')}</dd>` : ''}
          ${p.legal_status ? `<dt>Status</dt><dd>${esc(p.legal_status)}${p.placement ? ' · ' + esc(p.placement) : ''}</dd>` : ''}
          <dt>NHS no.</dt><dd class="muted">${esc(p.nhs_no)} (masked)</dd></dl>
          ${p.family_ids.length > 1 ? `<div class="note warn" style="margin-top:10px">Also linked to ${p.family_ids.filter((x) => x !== f.id).map((x) => `<a href="#/family/${x}/network">${esc(FF.fam[x].name)} (${FF.fam[x].ref})</a>`).join(', ')}</div>` : ''}
          <div class="section-title">Active flags (${fl.length})</div>
          ${fl.map((x) => `<div class="small" style="padding:4px 0;border-bottom:1px solid var(--border)"><span class="dot ${x.rag}"></span> <b>${esc(x.label)}</b>${x.ev ? (x.ev.detail ? ' – ' + esc(x.ev.detail) : '') + `<div class="muted">${esc(x.ev.source)} · ${FF.fmt(x.ev.date)}</div>` : `<div class="muted">${esc(x.detail || '')}</div>`}</div>`).join('') || '<div class="muted small">None</div>'}
          <div class="section-title">Open actions (${acts.length})</div>
          ${acts.map((x) => `<div class="small" style="padding:4px 0;border-bottom:1px solid var(--border)"><span class="status ${FF.statusClass(x)}">${esc(FF.statusText(x))}</span> ${esc(x.description)}<div class="muted">${esc(x.service)} · ${esc(FF.staff[x.assignee_id].name)}</div></div>`).join('') || '<div class="muted small">None</div>'}
          <div class="section-title">Relationships</div>
          ${rels.map((r) => { const o = r.from === p.id ? r.to : r.from; return `<div class="small" style="padding:2px 0">${esc(r.type)} ${r.from === p.id ? '→' : '←'} <b>${esc(FF.personName(o))}</b>${r.note ? `<div class="muted">${esc(r.note)}</div>` : ''}</div>`; }).join('')}`;
      } else if (n.type === 'org') {
        const o = n.o;
        const kids = D.people.filter((p) => p.school_id === o.id && p.family_ids.includes(f.id));
        const others = D.people.filter((p) => p.school_id === o.id && !p.family_ids.includes(f.id));
        const taFams = D.families.filter((x) => FF.addr[x.address_id].org_id === o.id && x.id !== f.id);
        panel.innerHTML = `<h3>${esc(o.name)}</h3><div class="muted small">${esc(o.type)} · ${esc(o.ward)}</div>
          ${kids.length ? `<div class="section-title">Children from this family</div>${kids.map((k) => `<div class="small">${esc(k.first_name)} · ${k.attendance_pct != null ? k.attendance_pct + '% attendance' : ''}</div>`).join('')}` : ''}
          ${o.type.includes('school') || o.type === 'Nursery' ? `<div class="section-title">Cohort context</div><div class="small">${others.length} other children in the Families First cohort attend this setting.</div>` : ''}
          ${taFams.length ? `<div class="section-title">Other cohort families in this TA</div>${taFams.map((x) => `<div class="small"><a href="#/family/${x.id}">${esc(x.name)}</a> · ${FF.bandBadge(FF.assess(x.id))}</div>`).join('')}` : ''}`;
      } else if (n.type === 'staff') {
        const s = n.s; const wl = FF.workload()[s.id];
        const acts = FF.actions().filter((x) => x.assignee_id === s.id && x.family_id === f.id && x.status !== 'Complete');
        panel.innerHTML = `<div class="row">${FF.avatar(s.id, s.name, 40)}<div><h3>${esc(s.name)}</h3><div class="muted small">${esc(s.role)}<br>${esc(s.team)}</div></div></div>
          <dl class="kv" style="margin-top:12px"><dt>Service</dt><dd>${esc(s.service)}</dd><dt>Workload</dt><dd>${Math.round(wl.load * 100)}% · ${wl.open} open actions</dd>${f.lead_worker_id === s.id ? '<dt>Role here</dt><dd><b>Lead practitioner</b></dd>' : ''}</dl>
          <div class="section-title">Actions with this family</div>${acts.map((x) => `<div class="small" style="padding:3px 0">${esc(x.description)} <span class="muted">· due ${FF.fmtShort(x.due)}</span></div>`).join('') || '<div class="muted small">None open</div>'}`;
      } else if (n.type === 'place') {
        const ad = n.ad; const res = D.people.filter((p) => p.address_id === ad.id);
        panel.innerHTML = `<h3>${esc(ad.type)}</h3><div class="muted small">${esc(ad.label)} · ${esc(ad.ward)}</div>
          <dl class="kv" style="margin-top:12px">${ad.from ? `<dt>From</dt><dd>${FF.fmt(ad.from)}</dd>` : ''}${ad.to ? `<dt>To</dt><dd>${FF.fmt(ad.to)}</dd>` : ''}</dl>
          <div class="section-title">Residents</div>${res.map((p) => `<div class="small">${esc(p.first_name + ' ' + p.last_name)} · ${esc(p.role)}</div>`).join('') || '<div class="muted small">Previous address</div>'}`;
      } else if (n.type === 'family') {
        const of = n.fam; const oa = FF.assess(of.id);
        panel.innerHTML = `<h3>${esc(of.name)}</h3><div class="row" style="margin:6px 0">${FF.levelBadge(of.level)}${FF.bandBadge(oa)}</div>
          <p class="small">${esc(of.ref)} · ${esc(of.ward)} · score ${oa.score}</p><a class="btn primary sm" href="#/family/${of.id}/network">Open linked family →</a>`;
      }
    };
    requestAnimationFrame(draw);
  }

  // ---------------------------------------------------------------- places (map)
  function places(host, f) {
    host.innerHTML = `<div class="grid g-3-2"><div id="fmap" class="map"></div><div class="card" id="plist"></div></div>`;
    if (leafletMap) { leafletMap.remove(); leafletMap = null; }
    if (!window.L) { host.querySelector('#fmap').innerHTML = '<div class="empty">Map library unavailable.</div>'; return; }
    const m = (leafletMap = FF.makeMap(host.querySelector('#fmap')));
    const pts = [];
    const home = FF.addr[f.address_id];
    const pin = (lat, lng, color, glyph, tip, sq) => {
      const icon = L.divIcon({ className: '', html: `<div class="${sq ? 'map-sq' : 'map-pin'}" style="background:${color};width:${sq ? 26 : 30}px;height:${sq ? 26 : 30}px">${glyph}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
      L.marker([lat, lng], { icon }).addTo(m).bindTooltip(tip);
      pts.push([lat, lng]);
    };
    const link = (a, b, dash, color = '#5b6573') => L.polyline([a, b], { color, weight: 2, opacity: 0.7, dashArray: dash ? '6 6' : null }).addTo(m);
    const rows = [];
    pin(home.lat, home.lng, home.type === 'Temporary accommodation' ? '#f47230' : '#257de0', '⌂', `<b>${esc(home.type)}</b><br>${esc(home.label)}`);
    rows.push(['⌂', home.type, home.label, home.ward]);
    if (f.previous_address_id) { const p = FF.addr[f.previous_address_id]; pin(p.lat, p.lng, '#8a93a0', '◇', `<b>Previous address</b><br>${esc(p.label)}`); link([p.lat, p.lng], [home.lat, home.lng], true, '#f47230'); rows.push(['◇', 'Previous address', p.label, p.ward]); }
    const seen = new Set([home.id, f.previous_address_id]);
    FF.membersOf(f.id).forEach((p) => {
      if (p.address_id && !seen.has(p.address_id)) {
        seen.add(p.address_id); const ad = FF.addr[p.address_id];
        pin(ad.lat, ad.lng, '#f47230', FF.esc(FF.initials(p.first_name + ' ' + p.last_name)), `<b>${esc(ad.type)}</b><br>${esc(p.first_name)} (${esc(p.role)})<br>${esc(ad.label)}`);
        link([ad.lat, ad.lng], [home.lat, home.lng], true); rows.push(['●', `${ad.type} – ${p.first_name}`, ad.label, ad.ward]);
      }
    });
    const orgs = new Set([f.gp_id, f.family_hub_id]);
    FF.membersOf(f.id).forEach((p) => { if (p.school_id) orgs.add(p.school_id); });
    orgs.forEach((id) => {
      const o = FF.org[id];
      pin(o.lat, o.lng, '#00a888', o.type === 'GP practice' ? '✚' : o.type === 'Family Hub' ? '⌂' : '✎', `<b>${esc(o.name)}</b><br>${esc(o.type)}`, true);
      link([o.lat, o.lng], [home.lat, home.lng], false, '#00a888');
      const dist = FF.km(home, o);
      rows.push([o.type === 'GP practice' ? '✚' : o.type === 'Family Hub' ? '⌂' : '✎', o.type, o.name + ` · ${dist.toFixed(1)} km from home`, o.ward]);
    });
    m.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
    const far = [...orgs].map((id) => FF.org[id]).filter((o) => o.type.includes('school') && FF.km(home, o) > 5);
    host.querySelector('#plist').innerHTML = `<div class="card-h"><h3>Places in this family's life</h3></div>
      ${far.length ? `<div class="note warn" style="margin-bottom:10px">School journey over 5 km from current home (${far.map((o) => esc(o.name)).join(', ')}). This is common after an out-of-borough TA placement and a known driver of lateness and absence.</div>` : ''}
      <table class="tbl"><tbody>${rows.map((r) => `<tr><td style="width:20px">${r[0]}</td><td><b>${esc(r[1])}</b><div class="sub">${esc(r[2])}</div></td><td class="small muted">${esc(r[3])}</td></tr>`).join('')}</tbody></table>
      <p class="muted small" style="margin-top:10px">Locations are synthetic and placed near ward centroids. Real addresses would be shown only to users with a role-based need.</p>`;
  }
  FF.km = (a, b) => { const R = 6371, dLat = ((b.lat - a.lat) * Math.PI) / 180, dLng = ((b.lng - a.lng) * Math.PI) / 180; const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

  // ---------------------------------------------------------------- timeline
  function timeline(host, f) {
    const evs = FF.eventsByFam[f.id] || [];
    const eps = FF.epsByFam[f.id] || [];
    const refs = FF.refsByFam[f.id] || [];
    const acts = FF.actionsByFam()[f.id] || [];
    const rules = FF.rules();
    const start = Math.min(FF.day(D.meta.programme_start) - 120, ...evs.map((e) => FF.day(e.date)), ...eps.map((e) => FF.day(e.start)), ...refs.map((r) => FF.day(r.date)));
    const end = FF.today + 10;
    const lanes = ['Support', ...FF.DOMAINS, 'Actions'];
    host.innerHTML = `
      <div class="card"><div class="card-h"><h3>Multi-agency timeline</h3><span class="sub">One chronology across all source systems. Hover a mark for detail.</span></div>
        <div class="legend"><span><i style="background:var(--critical)"></i>Red flag</span><span><i style="background:var(--warning)"></i>Amber flag</span><span><i style="background:var(--s1)"></i>Support episode</span><span><i style="background:var(--good)"></i>Action complete</span><span><i style="background:#8a93a0"></i>Action open</span></div>
        <div class="tl-wrap"><div id="tl"></div></div></div>
      <div class="card" style="margin-top:16px"><div class="card-h"><h3>Chronology</h3><div class="seg" id="tl-f"><button class="on" data-k="all">All</button><button data-k="sig">Signals</button><button data-k="sc">Social care</button><button data-k="act">Actions</button></div></div><ul class="feed" id="feed"></ul></div>`;
    const hostEl = host.querySelector('#tl');
    const W = Math.max(900, hostEl.clientWidth || 900), laneH = 34, left = 130, top = 24, H = top + lanes.length * laneH + 10;
    const X = (d) => left + ((W - left - 20) * (d - start)) / (end - start);
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block">`;
    // month grid
    FF.months(FF.iso(start), D.meta.today).forEach((mk, i) => {
      const d = FF.day(mk + '-01'); if (d < start) return; const x = X(d);
      s += `<line x1="${x}" x2="${x}" y1="${top - 6}" y2="${H - 10}" stroke="#eef1f5"/>`;
      if (mk.endsWith('-01') || mk.endsWith('-04') || mk.endsWith('-07') || mk.endsWith('-10')) s += `<text x="${x + 3}" y="${top - 10}" class="axis-label" font-size="11" fill="#5b6573">${FF.monthLabel(mk)}</text>`;
    });
    lanes.forEach((l, i) => {
      const y = top + i * laneH;
      s += `<rect x="0" y="${y}" width="${W}" height="${laneH}" fill="${i % 2 ? '#fafbfc' : '#fff'}"/><text x="8" y="${y + laneH / 2 + 4}" class="tl-lane-label">${esc(FF.DOMAIN_SHORT[l] || l)}</text>`;
    });
    const tx = X(FF.today);
    s += `<line x1="${tx}" x2="${tx}" y1="${top - 6}" y2="${H - 10}" stroke="#191919" stroke-dasharray="3 3" opacity=".5"/><text x="${tx - 4}" y="${top - 10}" text-anchor="end" font-size="11" fill="#191919">Today</text>`;
    // episodes
    eps.forEach((e) => {
      const x1 = X(FF.day(e.start)), x2 = X(e.end ? FF.day(e.end) : FF.today); const y = top + 8;
      const tip = esc(`<b>${esc(e.type)}</b><br>${FF.fmt(e.start)} – ${e.end ? FF.fmt(e.end) : 'ongoing'}<br>${esc(e.start_reason)}${e.end_reason ? ' → ' + esc(e.end_reason) : ''}${e.referral_source ? '<br>Source: ' + esc(e.referral_source) : ''}`);
      s += `<rect x="${x1}" y="${y}" width="${Math.max(3, x2 - x1 - 2)}" height="${laneH - 16}" rx="4" fill="var(--s1)" opacity="${e.end ? 0.45 : 0.9}" data-tip="${tip}"/>`;
      if (x2 - x1 > 70) s += `<text x="${x1 + 6}" y="${y + 13}" font-size="10.5" fill="#fff" pointer-events="none">${esc(FF.LEVEL_SHORT[e.type] || e.type)}</text>`;
    });
    refs.forEach((r) => { const x = X(FF.day(r.date)); s += `<path d="M${x},${top + 4} l5,8 l-10,0z" fill="#0e3d7e" data-tip="${esc(`<b>Referral</b> (${esc(r.source)})<br>${FF.fmt(r.date)}<br>Outcome: ${esc(r.outcome)}${r.re_referral ? '<br>Re-referral within 12 months' : ''}`)}"/>`; });
    evs.forEach((e) => {
      const li = lanes.indexOf(e.domain); if (li < 0) return;
      const r = rules[e.type]; const col = r && r.rag === 'R' ? 'var(--critical)' : 'var(--warning)';
      const x = X(FF.day(e.date)), y = top + li * laneH + laneH / 2;
      s += `<circle cx="${x}" cy="${y}" r="6" fill="${col}" stroke="#fff" stroke-width="2" data-tip="${esc(`<b>${esc(e.label)}</b><br>${esc(FF.personName(e.person_id))}${e.detail ? '<br>' + esc(e.detail) : ''}<br>${esc(e.source)} · ${FF.fmt(e.date)}`)}"/>`;
    });
    acts.forEach((a) => {
      const x = X(FF.day(a.created)), y = top + (lanes.length - 1) * laneH + laneH / 2;
      s += `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" rx="2" fill="${a.status === 'Complete' ? 'var(--good)' : FF.isOverdue(a) ? 'var(--critical)' : '#8a93a0'}" stroke="#fff" stroke-width="1.5" data-tip="${esc(`<b>${esc(a.service)}</b>: ${esc(a.description)}<br>${esc(FF.statusText(a))} · ${esc(FF.staff[a.assignee_id].name)}<br>Created ${FF.fmt(a.created)}`)}"/>`;
    });
    s += '</svg>';
    hostEl.innerHTML = s;

    const items = [];
    evs.forEach((e) => items.push({ d: e.date, k: 'sig', dot: rules[e.type] ? rules[e.type].rag : 'A', t: `<b>${esc(e.label)}</b> – ${esc(FF.personName(e.person_id))}${e.detail ? ' · ' + esc(e.detail) : ''}`, src: e.source }));
    refs.forEach((r) => items.push({ d: r.date, k: 'sc', dot: 'N', t: `<b>Referral received</b> from ${esc(r.source)} → ${esc(r.outcome)}${r.re_referral ? ' <span class="badge b-warning">re-referral</span>' : ''}`, src: 'Liquidlogic' }));
    eps.forEach((e) => {
      items.push({ d: e.start, k: 'sc', dot: 'N', t: `<b>${esc(e.type)}</b> started (${esc(e.start_reason)})${e.worker_id ? ' · ' + esc(FF.staff[e.worker_id].name) : ''}${e.assessment_days ? ` · assessment ${e.assessment_days} days` : ''}`, src: 'Liquidlogic / EHM' });
      if (e.end) items.push({ d: e.end, k: 'sc', dot: 'N', t: `<b>${esc(e.type)}</b> ended – ${esc(e.end_reason)}`, src: 'Liquidlogic / EHM' });
    });
    acts.forEach((a) => {
      items.push({ d: a.created, k: 'act', dot: 'N', t: `Action created: ${esc(a.description)} <span class="muted">(${esc(a.service)} · ${esc(FF.staff[a.assignee_id].name)})</span>`, src: 'Platform' });
      (a.updates || []).forEach((u) => items.push({ d: u.date, k: 'act', dot: 'N', t: `Update: ${esc(u.text)} <span class="muted">– ${esc(FF.staff[u.by] ? FF.staff[u.by].name : '')}</span>`, src: 'Platform' }));
      if (a.completed) items.push({ d: a.completed, k: 'act', dot: 'G', t: `Action completed: ${esc(a.description)}${a.outcome ? ' – ' + esc(a.outcome) : ''}`, src: 'Platform' });
    });
    items.sort((a, b) => b.d.localeCompare(a.d));
    const feed = host.querySelector('#feed');
    const renderFeed = (k) => { feed.innerHTML = items.filter((i) => k === 'all' || i.k === k).map((i) => `<li><span class="f-date">${FF.fmt(i.d)}</span><span><span class="dot ${i.dot}"></span></span><span>${i.t}<div class="f-src">${esc(i.src)}</div></span></li>`).join(''); };
    renderFeed('all');
    host.querySelectorAll('#tl-f button').forEach((b) => (b.onclick = () => { host.querySelectorAll('#tl-f button').forEach((x) => x.classList.toggle('on', x === b)); renderFeed(b.dataset.k); }));
  }

  // ---------------------------------------------------------------- actions
  function actions(host, f) {
    const list = FF.sortActions(FF.actionsByFam()[f.id] || []);
    const members = FF.membersOf(f.id);
    host.innerHTML = `
      <div class="grid g-3-2">
        <div class="card"><div class="card-h"><h3>Support actions</h3><span class="sub">${list.filter((a) => a.status !== 'Complete').length} open · ${list.filter((a) => a.status === 'Complete').length} complete</span></div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Priority</th><th>ID</th><th>Status</th><th>Target</th><th>Service</th><th>Action</th><th>Assigned to</th><th>Due</th><th>Reports back</th></tr></thead>
          <tbody>${list.map((a, i) => FF.actionRow(a, i, false)).join('')}</tbody></table>${list.length ? '' : '<div class="empty">No actions yet.</div>'}</div></div>
        <div class="card"><div class="card-h"><h3>New action</h3></div>
          <label class="small muted">For<br><select id="n-target" multiple size="5" style="width:100%">${members.map((p) => `<option value="${p.id}">${esc(p.first_name + ' ' + p.last_name)} (${esc(p.role)})</option>`).join('')}</select></label>
          <div class="grid g2" style="gap:10px;margin-top:8px">
            <label class="small muted">Service<br><select id="n-svc" style="width:100%">${FF.SERVICES.map((s) => `<option>${s}</option>`).join('')}</select></label>
            <label class="small muted">Priority<br><select id="n-pri" style="width:100%"><option>High</option><option selected>Medium</option><option>Low</option></select></label>
          </div>
          <label class="small muted" style="display:block;margin-top:8px">Assign to<br><select id="n-who" style="width:100%">${FF.staffOptions(f.lead_worker_id || '')}</select></label>
          <label class="small muted" style="display:block;margin-top:8px">Due<br><input type="text" id="n-due" value="${FF.iso(FF.today + 14)}" style="width:100%"></label>
          <label class="small muted" style="display:block;margin-top:8px">Action<br><textarea id="n-desc" rows="3" style="width:100%" placeholder="What needs to happen, and why"></textarea></label>
          <button class="btn primary" id="n-save" style="margin-top:10px">Create action</button>
        </div>
      </div>`;
    const svc = host.querySelector('#n-svc');
    svc.onchange = () => { const s = FF.suggestAssignee(svc.value, f); if (s) host.querySelector('#n-who').value = s.id; };
    host.querySelector('#n-save').onclick = () => {
      const targets = [...host.querySelector('#n-target').selectedOptions].map((o) => o.value);
      const desc = host.querySelector('#n-desc').value.trim();
      if (!targets.length || !desc) { FF.toast('Choose who the action is for and describe it'); return; }
      FF.createAction({ family_id: f.id, target_ids: targets, service: svc.value, assignee_id: host.querySelector('#n-who').value, priority: host.querySelector('#n-pri').value,
        due: host.querySelector('#n-due').value, description: desc, trigger_event_id: null, source: 'Plan', updates: [] });
      FF.toast('Action created'); FF.refreshNav(); actions(host, f);
    };
    FF.bindActionRows(host, () => actions(host, f));
  }

  // ---------------------------------------------------------------- history
  function history(host, f) {
    const eps = (FF.epsByFam[f.id] || []).slice().sort((a, b) => a.start.localeCompare(b.start));
    const refs = FF.refsByFam[f.id] || [];
    const alloc = FF.allocByFam[f.id] || [];
    const fb = D.feedback.filter((x) => x.family_id === f.id);
    host.innerHTML = `
      <div class="grid g2">
        <div class="card"><div class="card-h"><h3>Episodes of support</h3><span class="sub">Step-up / step-down pathway</span></div>
          <table class="tbl"><thead><tr><th>Level</th><th>From</th><th>To</th><th>Start</th><th>End</th></tr></thead><tbody>
          ${eps.map((e) => `<tr><td>${FF.levelBadge(e.type)}</td><td class="small">${esc(e.start_reason)}${e.referral_source && e.start_reason === 'Referral' ? ' · ' + esc(e.referral_source) : ''}</td><td class="small">${esc(e.end_reason || 'Ongoing')}</td><td class="small">${FF.fmt(e.start)}</td><td class="small">${FF.fmt(e.end)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No episodes – family not yet open to Families First.</td></tr>'}</tbody></table></div>
        <div class="card"><div class="card-h"><h3>Referrals &amp; contacts</h3></div>
          <table class="tbl"><thead><tr><th>Date</th><th>Source</th><th>Outcome</th></tr></thead><tbody>
          ${refs.map((r) => `<tr><td class="small">${FF.fmt(r.date)}</td><td>${esc(r.source)}</td><td>${esc(r.outcome)}${r.re_referral ? ' <span class="badge b-warning">re-referral</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">None</td></tr>'}</tbody></table></div>
        <div class="card"><div class="card-h"><h3>Worker continuity</h3><span class="sub">${Math.max(0, alloc.length - 1)} worker change(s)</span></div>
          <table class="tbl"><tbody>${alloc.map((x) => `<tr><td><span class="who">${FF.avatar(x.staff_id, FF.staff[x.staff_id].name, 22)}${esc(FF.staff[x.staff_id].name)}</span><div class="sub">${esc(FF.staff[x.staff_id].role)}</div></td><td class="small">${FF.fmt(x.from)} – ${x.to ? FF.fmt(x.to) : 'now'}</td></tr>`).join('') || '<tr><td class="muted">No allocations</td></tr>'}</tbody></table></div>
        <div class="card"><div class="card-h"><h3>Family voice</h3><span class="sub">Short-form feedback (1–5)</span></div>
          ${fb.length ? `<table class="tbl"><tbody>${fb.map((x) => `<tr><td>${esc(x.stage)}</td><td class="small">${FF.fmt(x.date)}</td><td class="num"><b>${x.score}</b> / 5</td></tr>`).join('')}</tbody></table>` : '<div class="muted">No feedback collected yet.</div>'}</div>
      </div>`;
  }
})();
