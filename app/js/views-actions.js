/* Multi-agency support actions portal: priority-ranked task list, status tracking, partner updates */
(function () {
  const FF = window.FF, D = FF.D, C = FF.chart, esc = FF.esc;
  const V = (FF.views = FF.views || {});
  const st = { status: 'active', service: '', who: '', q: '', fid: '' };
  const PRI = { High: 0, Medium: 1, Low: 2 };

  FF.sortActions = (list) => list.slice().sort((a, b) =>
    (a.status === 'Complete') - (b.status === 'Complete') || FF.isOverdue(b) - FF.isOverdue(a) || PRI[a.priority] - PRI[b.priority] || FF.day(a.due) - FF.day(b.due));

  FF.targetsHtml = (ids) => `<span class="who">${ids.slice(0, 3).map((id) => FF.avatar(id, FF.personName(id), 22)).join('')}<span class="small">${ids.map((id) => esc(FF.person[id] ? FF.person[id].first_name : id)).join(' & ')}</span></span>`;

  FF.actionRow = (a, i, showFamily = true) => {
    const s = FF.staff[a.assignee_id];
    const last = a.updates && a.updates.length ? a.updates[a.updates.length - 1] : null;
    return `<tr class="click" data-aid="${a.id}">
      <td><div class="prio-num ${a.status === 'Complete' ? 'Low' : a.priority}" data-tip="${esc(a.priority)} priority">${i + 1}</div></td>
      <td class="tnum small">${a.id.replace('T', 'A-')}</td>
      <td><span class="status ${FF.statusClass(a)}">${esc(FF.statusText(a))}</span></td>
      <td>${FF.targetsHtml(a.target_ids)}</td>
      ${showFamily ? `<td><a href="#/family/${a.family_id}" onclick="event.stopPropagation()">${esc(FF.fam[a.family_id].name)}</a><div class="sub">${FF.fam[a.family_id].ref}</div></td>` : ''}
      <td style="white-space:nowrap">${FF.SERVICE_ICON[a.service] || '•'} ${esc(a.service)}</td>
      <td style="max-width:340px">${esc(a.description)}${a.trigger_event_id && FF.eventById[a.trigger_event_id] ? `<div class="sub">Trigger: ${esc(FF.eventById[a.trigger_event_id].label)} (${FF.fmtShort(FF.eventById[a.trigger_event_id].date)})</div>` : a.source === 'Plan' ? '<div class="sub">Family plan action</div>' : ''}</td>
      <td>${s ? `<span class="who">${FF.avatar(s.id, s.name, 22)}<span class="small">${esc(s.name)}</span></span>` : ''}</td>
      <td class="small" style="white-space:nowrap">${FF.fmt(a.due)}<div class="sub">${a.status === 'Complete' ? 'done ' + FF.fmtShort(a.completed) : FF.relDays(a.due)}</div></td>
      <td class="small" style="max-width:220px">${last ? `${esc(last.text)}<div class="sub">${FF.relDays(last.date)}</div>` : '<span class="muted">No updates</span>'}</td>
    </tr>`;
  };

  V.actions = function (main, params) {
    if (params.f === 'overdue') st.status = 'overdue';
    if (params.who) st.who = params.who;
    if (params.fid) st.fid = params.fid;
    // follow the "Viewing as" persona: a practitioner lands on their own tasks
    if (!params.who && st._persona !== (FF.state.viewAs || '')) { st._persona = FF.state.viewAs || ''; st.who = st._persona; }
    const all = FF.actions();
    let list = all.filter((a) => {
      if (st.status === 'active' && a.status === 'Complete') return false;
      if (st.status === 'overdue' && !FF.isOverdue(a)) return false;
      if (!['active', 'overdue', 'all'].includes(st.status) && a.status !== st.status) return false;
      if (st.service && a.service !== st.service) return false;
      if (st.who && a.assignee_id !== st.who) return false;
      if (st.fid && a.family_id !== st.fid) return false;
      if (st.q) { const q = st.q.toLowerCase(); const f = FF.fam[a.family_id]; if (!(a.description.toLowerCase().includes(q) || f.name.toLowerCase().includes(q) || f.ref.toLowerCase().includes(q) || a.target_ids.some((id) => FF.personName(id).toLowerCase().includes(q)))) return false; }
      return true;
    });
    list = FF.sortActions(list);
    const active = all.filter((a) => a.status !== 'Complete');
    const byStatus = FF.group(active, (a) => (FF.isOverdue(a) ? 'Overdue' : a.status));
    const svcGroups = FF.group(active, 'service');
    const opts = (arr, cur) => arr.map((x) => `<option value="${esc(x[0])}" ${cur === x[0] ? 'selected' : ''}>${esc(x[1])}</option>`).join('');

    main.innerHTML = `
      <p class="intro">One shared list of support actions across Children's Services, Housing, Health, Education, DWP, Police and commissioned services. Actions are created from family plans or allocated from platform signals. Each partner updates status and reports back here, so the lead practitioner and family only tell their story once.</p>
      <div class="grid g-3-2" style="margin-bottom:16px">
        <div class="card"><div class="card-h"><h3>Open actions by status</h3><span class="sub">${active.length} open</span></div>
          ${C.stackBar([
            { label: 'Overdue', value: (byStatus.Overdue || []).length, color: 'var(--critical)' },
            { label: 'Open', value: (byStatus.Open || []).length, color: 'var(--s1)' },
            { label: 'In progress', value: (byStatus['In progress'] || []).length, color: 'var(--s4)' },
            { label: 'Waiting on partner', value: (byStatus['Waiting on partner'] || []).length, color: 'var(--s7)' }], 18)}
          <div class="legend" style="margin-top:10px">${[['Overdue', 'var(--critical)'], ['Open', 'var(--s1)'], ['In progress', 'var(--s4)'], ['Waiting on partner', 'var(--s7)']].map(([n, c]) => `<span><i style="background:${c}"></i>${n} <b style="color:var(--text)">${(byStatus[n] || []).length}</b></span>`).join('')}</div>
        </div>
        <div class="card"><div class="card-h"><h3>Open actions by service</h3></div>
          <div style="columns:2;column-gap:24px;font-size:12.5px">${Object.keys(svcGroups).sort((a, b) => svcGroups[b].length - svcGroups[a].length).map((s) => `<div class="row" style="justify-content:space-between;break-inside:avoid;padding:2px 0"><a href="javascript:void 0" data-svc="${esc(s)}">${FF.SERVICE_ICON[s] || '•'} ${esc(s)}</a><span class="tnum">${svcGroups[s].length}${svcGroups[s].filter(FF.isOverdue).length ? ` <span class="badge b-critical">${svcGroups[s].filter(FF.isOverdue).length} late</span>` : ''}</span></div>`).join('')}</div>
        </div>
      </div>
      <div class="card">
        <div class="filters">
          <label>Status <select id="a-status">${opts([['active', 'All open'], ['overdue', 'Overdue'], ['Open', 'Open'], ['In progress', 'In progress'], ['Waiting on partner', 'Waiting on partner'], ['Complete', 'Complete'], ['all', 'Everything']], st.status)}</select></label>
          <label>Service <select id="a-svc"><option value="">All services</option>${opts(FF.SERVICES.map((s) => [s, s]), st.service)}</select></label>
          <label>Assigned to <select id="a-who"><option value="">Anyone</option>${opts(D.staff.map((s) => [s.id, s.name]), st.who)}</select></label>
          ${st.fid ? `<span class="badge b-info">Family: ${esc(FF.fam[st.fid].name)} <a href="javascript:void 0" id="a-clearfam">✕</a></span>` : ''}
          <input type="search" id="a-q" placeholder="Search actions, families, people" value="${esc(st.q)}" style="width:240px">
          <span class="spacer"></span><span class="muted small">${list.length} actions</span>
        </div>
        <div class="tbl-wrap"><table class="tbl" id="atbl"><thead><tr><th>Priority</th><th>ID</th><th>Status</th><th>Target</th><th>Family</th><th>Service</th><th>Action</th><th>Assigned to</th><th>Due</th><th>Reports back</th></tr></thead>
          <tbody>${list.slice(0, 250).map((a, i) => FF.actionRow(a, i)).join('')}</tbody></table>
          ${list.length ? '' : '<div class="empty">No actions match.</div>'}${list.length > 250 ? '<div class="empty">Showing first 250. Refine filters.</div>' : ''}</div>
      </div>`;
    const rer = () => V.actions(main, {});
    main.querySelector('#a-status').onchange = (e) => { st.status = e.target.value; rer(); };
    main.querySelector('#a-svc').onchange = (e) => { st.service = e.target.value; rer(); };
    main.querySelector('#a-who').onchange = (e) => { st.who = e.target.value; rer(); };
    main.querySelectorAll('[data-svc]').forEach((x) => (x.onclick = () => { st.service = x.dataset.svc; rer(); }));
    const cf = main.querySelector('#a-clearfam'); if (cf) cf.onclick = () => { st.fid = ''; location.hash = '#/actions'; };
    const q = main.querySelector('#a-q');
    q.oninput = () => { st.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { rer(); const n = main.querySelector('#a-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    FF.bindActionRows(main, rer);
  };

  FF.bindActionRows = (root, rerender) => {
    root.querySelectorAll('tr[data-aid]').forEach((tr) => (tr.onclick = () => FF.openAction(tr.dataset.aid, rerender)));
  };

  // ---------------------------------------------------------------- drawer
  const drawer = document.getElementById('drawer'), scrim = document.getElementById('drawer-scrim'), inner = document.getElementById('drawer-inner');
  FF.closeDrawer = () => { drawer.classList.remove('open'); scrim.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); };
  scrim.onclick = FF.closeDrawer;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') FF.closeDrawer(); });
  FF.openDrawer = (html) => { inner.innerHTML = html; drawer.classList.add('open'); scrim.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); drawer.scrollTop = 0; };

  FF.openAction = (id, rerender) => {
    const a = FF.actions().find((x) => x.id === id);
    const f = FF.fam[a.family_id];
    const ev = a.trigger_event_id ? FF.eventById[a.trigger_event_id] : null;
    const me = FF.state.viewAs || a.assignee_id;
    FF.openDrawer(`
      <div class="row" style="justify-content:space-between"><span class="muted small">${a.id.replace('T', 'A-')} · created ${FF.fmt(a.created)} · ${esc(a.source || '')}</span><button class="btn ghost sm" id="d-close">✕ Close</button></div>
      <h2 style="margin-top:6px">${esc(a.description)}</h2>
      <div class="row" style="margin:8px 0 14px"><span class="status ${FF.statusClass(a)}">${esc(FF.statusText(a))}</span><span class="badge ${a.priority === 'High' ? 'b-critical' : a.priority === 'Medium' ? 'b-warning' : 'b-neutral'}">${a.priority} priority</span><span class="badge b-info">${esc(a.service)}</span></div>
      <dl class="kv">
        <dt>Family</dt><dd><a href="#/family/${f.id}" onclick="FF.closeDrawer()">${esc(f.name)}</a> · ${f.ref} · ${FF.levelBadge(f.level)}</dd>
        <dt>For</dt><dd>${a.target_ids.map((pid) => `${esc(FF.personName(pid))} <span class="muted">(${esc(FF.person[pid].role)})</span>`).join('<br>')}</dd>
        <dt>Due</dt><dd>${FF.fmt(a.due)} <span class="muted">(${FF.relDays(a.due)})</span></dd>
        ${ev ? `<dt>Triggered by</dt><dd><span class="dot ${FF.rules()[ev.type] ? FF.rules()[ev.type].rag : 'A'}"></span> ${esc(ev.label)}${ev.detail ? ' – ' + esc(ev.detail) : ''}<div class="muted small">${esc(ev.source)} · ${FF.fmt(ev.date)}</div></dd>` : ''}
        ${a.outcome ? `<dt>Outcome</dt><dd>${esc(a.outcome)}</dd>` : ''}
      </dl>
      <div class="section-title">Update</div>
      <div class="grid g2" style="gap:10px">
        <label class="small muted">Status<br><select id="d-status" style="width:100%">${['Open', 'In progress', 'Waiting on partner', 'Complete'].map((s) => `<option ${a.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label class="small muted">Assigned to<br><select id="d-who" style="width:100%">${FF.staffOptions(a.assignee_id)}</select></label>
      </div>
      <label class="small muted" style="display:block;margin-top:10px">Report back to the team<br><textarea id="d-text" rows="3" style="width:100%" placeholder="What happened, what's next…"></textarea></label>
      <div class="row" style="margin-top:10px"><button class="btn primary" id="d-save">Save update</button><span class="muted small">Posting as ${esc(FF.staff[me] ? FF.staff[me].name : 'you')}</span></div>
      <div class="section-title">Updates</div>
      <ul class="updates">${(a.updates || []).slice().reverse().map((u) => `<li>${esc(u.text)}<div class="u-meta">${esc(FF.staff[u.by] ? FF.staff[u.by].name : u.by)} · ${FF.fmt(u.date)}</div></li>`).join('') || '<li class="muted">No updates yet.</li>'}</ul>
      <div class="note" style="margin-top:14px">Internal case notes stay in the source system. This record holds only what partners need to coordinate, in line with the data-sharing agreement.</div>
    `);
    inner.querySelector('#d-close').onclick = FF.closeDrawer;
    inner.querySelector('#d-save').onclick = () => {
      const status = inner.querySelector('#d-status').value, who = inner.querySelector('#d-who').value, text = inner.querySelector('#d-text').value.trim();
      const patch = {};
      if (status !== a.status) { patch.status = status; if (status === 'Complete') { patch.completed = D.meta.today; patch.outcome = 'Need reduced'; } }
      if (who !== a.assignee_id) patch.assignee_id = who;
      if (Object.keys(patch).length) FF.patchAction(a.id, patch);
      const autoText = [status !== a.status ? `Status changed to ${status}.` : '', who !== a.assignee_id ? `Reassigned to ${FF.staff[who].name}.` : ''].filter(Boolean).join(' ');
      if (text || autoText) FF.addUpdate(a.id, me, [text, autoText].filter(Boolean).join(' '));
      FF.toast('Action updated');
      FF.closeDrawer(); FF.refreshNav(); if (rerender) rerender();
    };
  };
})();
