/* Single Family Network View: graph builder + anchored force layout + SVG renderer (pan, zoom, drag, highlight) */
(function () {
  const FF = window.FF, esc = FF.esc;
  const NS = 'http://www.w3.org/2000/svg';

  const GROUP_STYLE = {
    child: { color: '#475569', fill: '#eef2f7', r: 31, label: 'Child' },
    hh: { color: 'var(--s1)', fill: '#eaf3fd', r: 29, label: 'Household adult' },
    ext: { color: 'var(--s2)', fill: '#fff1ea', r: 25, label: 'Wider family' },
    org: { color: '#00a888', fill: '#e5f8f3', r: 23, label: 'School / GP / Hub' },
    pro: { color: 'var(--s6)', fill: '#e6f4e8', r: 21, label: 'Professional' },
    place: { color: '#8a93a0', fill: '#f3f5f8', r: 19, label: 'Address' },
    fam: { color: 'var(--s7)', fill: '#f0ecfd', r: 27, label: 'Linked family' },
  };
  FF.NET_GROUPS = GROUP_STYLE;
  const ORG_GLYPH = { 'Primary school': '✎', 'Secondary school': '✎', Nursery: '✿', 'GP practice': '✚', 'Family Hub': '⌂', 'TA provider': '⌂' };

  // ---------------------------------------------------------------- graph
  FF.buildNetwork = (fid, layers) => {
    const f = FF.fam[fid];
    const A = FF.assess(fid);
    const nodes = [], edges = [], N = {};
    const addNode = (n) => { if (!N[n.id]) { N[n.id] = n; nodes.push(n); } return N[n.id]; };
    const addEdge = (a, b, label, kind) => { if (!N[a] || !N[b] || a === b) return; const k = [a, b].sort().join('|') + label; if (edges.some((e) => e.k === k)) return; edges.push({ k, s: a, t: b, label, kind }); };

    const flagsByPerson = {};
    A.flags.forEach((x) => { const pid = x.ev ? x.ev.person_id : x.personId; if (pid) { const o = (flagsByPerson[pid] = flagsByPerson[pid] || { R: 0, A: 0, list: [] }); o[x.rag]++; o.list.push(x); } });

    const members = FF.membersOf(fid);
    const kids = members.filter((p) => p.role === 'Child' && p.family_ids[0] === fid).sort((a, b) => a.dob.localeCompare(b.dob));
    const otherKids = members.filter((p) => p.role === 'Child' && p.family_ids[0] !== fid);
    members.forEach((p) => {
      const grp = p.role === 'Child' ? 'child' : p.household && p.family_ids[0] === fid ? 'hh' : 'ext';
      addNode({ id: p.id, type: 'person', group: grp, p, label: p.first_name, sub: `${p.role.replace(' (whereabouts unknown)', '')}${p.dob ? ', ' + FF.age(p.dob) : ''}`,
        flags: flagsByPerson[p.id], cross: p.family_ids.length > 1 });
    });
    otherKids.forEach((p) => (N[p.id].group = 'child'));

    // relationships (de-cluttered)
    const memberSet = new Set(members.map((p) => p.id));
    const rels = FF.D.relationships.filter((r) => memberSet.has(r.from) && memberSet.has(r.to));
    const parentEdgeOf = new Set(rels.filter((r) => r.type === 'Parent' || r.type === 'Sibling').filter((r) => !FF.person[r.to].is_child).map((r) => r.from));
    rels.forEach((r) => {
      const from = FF.person[r.from], to = FF.person[r.to];
      if ((r.type === 'Grandparent' || r.type === 'Aunt') && parentEdgeOf.has(r.from)) return;
      if (r.type === 'Sibling' && from.is_child && to.is_child) return; // drawn as a chain below
      addEdge(r.from, r.to, r.type, r.type === 'Ex-partner' ? 'family ex' : 'family');
    });
    for (let i = 1; i < kids.length; i++) addEdge(kids[i - 1].id, kids[i].id, 'Sibling', 'family');

    if (layers.org) {
      members.forEach((p) => {
        if (p.school_id && FF.org[p.school_id]) {
          const o = FF.org[p.school_id];
          addNode({ id: o.id, type: 'org', group: 'org', o, label: o.name.replace(/ (Primary|Academy|High|School|College|Community College|Nursery|Pre-school|Day Nursery)$/, ''), sub: o.type, glyph: ORG_GLYPH[o.type] });
          addEdge(p.id, o.id, p.attendance_pct != null ? `Attends · ${p.attendance_pct}%` : 'Attends', 'service');
        }
      });
      const gp = FF.org[f.gp_id];
      addNode({ id: gp.id, type: 'org', group: 'org', o: gp, label: gp.name.replace(/ (Medical Centre|Health Practice|Surgery|Medical Group|Practice|Family Practice)$/, ''), sub: 'GP practice', glyph: '✚' });
      members.filter((p) => p.gp_id === gp.id && p.household).forEach((p) => addEdge(p.id, gp.id, 'GP', 'service'));
      const hub = FF.org[f.family_hub_id];
      addNode({ id: hub.id, type: 'org', group: 'org', o: hub, label: hub.name.replace(' Best Start Family Hub', ''), sub: 'Family Hub', glyph: '⌂' });
      const main = members.find((p) => p.role === 'Mother' && p.household) || members.find((p) => p.household && !p.is_child);
      if (main) addEdge(main.id, hub.id, 'Family Hub', 'service');
    }
    if (layers.pro) {
      const acts = (FF.actionsByFam()[fid] || []).filter((a) => a.status !== 'Complete');
      const lead = f.lead_worker_id ? FF.staff[f.lead_worker_id] : null;
      if (lead) {
        addNode({ id: lead.id, type: 'staff', group: 'pro', s: lead, label: lead.name.split(' ')[0] + ' ' + lead.name.split(' ').slice(-1)[0][0] + '.', sub: 'Lead · ' + lead.role.replace(' Practitioner', '').replace(' Social Worker', ' SW') });
        kids.forEach((c) => addEdge(lead.id, c.id, 'Lead practitioner', 'service'));
      }
      acts.forEach((a) => {
        const s = FF.staff[a.assignee_id];
        addNode({ id: s.id, type: 'staff', group: 'pro', s, label: s.name.split(' ')[0] + ' ' + s.name.split(' ').slice(-1)[0][0] + '.', sub: s.role.length > 26 ? s.service : s.role });
        a.target_ids.forEach((t) => addEdge(s.id, t, a.service, 'service'));
      });
    }
    if (layers.place) {
      const seen = {};
      members.forEach((p) => {
        if (!p.address_id) return;
        const ad = FF.addr[p.address_id];
        if (!seen[ad.id]) {
          seen[ad.id] = 1;
          addNode({ id: ad.id, type: 'place', group: 'place', ad, label: ad.type, sub: ad.label.length > 26 ? ad.label.slice(0, 25) + '…' : ad.label, glyph: ad.type === 'Temporary accommodation' ? '⌂' : '◇' });
        }
        addEdge(p.id, ad.id, 'Lives at', 'service');
      });
      if (f.previous_address_id) {
        const ad = FF.addr[f.previous_address_id];
        addNode({ id: ad.id, type: 'place', group: 'place', ad, label: 'Previous address', sub: ad.label, glyph: '◇' });
        addEdge(f.address_id, ad.id, 'Moved from', 'service ex');
      }
    }
    if (layers.cross) {
      members.filter((p) => p.family_ids.length > 1).forEach((p) => {
        p.family_ids.filter((x) => x !== fid).forEach((ofid) => {
          const of = FF.fam[ofid];
          const oa = FF.assess(ofid);
          addNode({ id: 'fam:' + ofid, type: 'family', group: 'fam', fam: of, label: of.ref, sub: of.name.replace(' family', ''), band: oa.band });
          addEdge(p.id, 'fam:' + ofid, 'Also linked to', 'cross');
        });
      });
      // shared temporary accommodation block
      const home = FF.addr[f.address_id];
      if (home.org_id) {
        const neighbours = FF.D.families.filter((x) => x.id !== fid && FF.addr[x.address_id].org_id === home.org_id);
        if (neighbours.length) {
          const o = FF.org[home.org_id];
          addNode({ id: o.id, type: 'org', group: 'org', o, label: o.name.replace(' (TA hostel)', '').replace(' (TA)', ''), sub: `TA · ${neighbours.length} other cohort famil${neighbours.length > 1 ? 'ies' : 'y'}`, glyph: '⌂' });
          const hhAdult = members.find((p) => p.household && !p.is_child);
          if (hhAdult) addEdge(hhAdult.id, o.id, 'Placed in TA', 'service');
          neighbours.slice(0, 4).forEach((x) => {
            addNode({ id: 'fam:' + x.id, type: 'family', group: 'fam', fam: x, label: x.ref, sub: x.name.replace(' family', ''), band: FF.assess(x.id).band });
            addEdge(o.id, 'fam:' + x.id, 'Same TA', 'cross');
          });
        }
      }
    }
    return { nodes, edges };
  };

  // ---------------------------------------------------------------- layout
  function layout(g, W, H) {
    const cx = W / 2, cy = H / 2;
    // [start angle, end angle, radius]; angle 0 = up, clockwise (radians)
    const sectors = { child: [0, 0, 0], hh: [-0.6, 0.6, 190], ext: [-0.95, 0.95, 290], fam: [1.15, 1.75, 330], org: [1.95, 3.2, 260], pro: [3.3, 4.45, 300], place: [-1.8, -1.1, 320] };
    // angles: 0 = up, clockwise; convert
    const byG = FF.group(g.nodes, 'group');
    Object.keys(byG).forEach((grp) => {
      const list = byG[grp];
      const [a0, a1, rad] = sectors[grp];
      list.forEach((n, i) => {
        if (grp === 'child') {
          const k = list.length; const sp = 82;
          n.tx = cx + (i - (k - 1) / 2) * sp; n.ty = cy + (i % 2 ? 22 : -10);
        } else {
          const t = list.length === 1 ? (a0 + a1) / 2 : a0 + ((a1 - a0) * i) / (list.length - 1);
          const r = rad + (list.length > 5 ? (i % 2) * 46 : 0);
          n.tx = cx + Math.sin(t) * r * 1.25; n.ty = cy - Math.cos(t) * r;
        }
        n.x = n.tx + ((i * 37) % 11) - 5; n.y = n.ty + ((i * 53) % 13) - 6;
        n.r = GROUP_STYLE[grp].r; n.vx = 0; n.vy = 0;
      });
    });
    const idx = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
    const L = { family: 120, 'family ex': 150, service: 150, 'service ex': 110, cross: 150 };
    for (let it = 0; it < 320; it++) {
      const alpha = 1 - it / 320;
      for (let i = 0; i < g.nodes.length; i++) {
        const a = g.nodes[i];
        for (let j = i + 1; j < g.nodes.length; j++) {
          const b = g.nodes[j];
          let dx = b.x - a.x, dy = b.y - a.y; let d2 = dx * dx + dy * dy || 0.01; const d = Math.sqrt(d2);
          let f = 5200 / d2;
          const min = a.r + b.r + 58;
          if (d < min) f += (min - d) * 0.5;
          dx /= d; dy /= d;
          a.vx -= dx * f * alpha; a.vy -= dy * f * alpha; b.vx += dx * f * alpha; b.vy += dy * f * alpha;
        }
      }
      g.edges.forEach((e) => {
        const a = idx[e.s], b = idx[e.t];
        const dx = b.x - a.x, dy = b.y - a.y; const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const f = (d - (L[e.kind] || 140)) * 0.012 * alpha;
        a.vx += (dx / d) * f; a.vy += (dy / d) * f; b.vx -= (dx / d) * f; b.vy -= (dy / d) * f;
      });
      g.nodes.forEach((n) => {
        const k = n.group === 'child' ? 0.08 : 0.03;
        n.vx += (n.tx - n.x) * k * alpha; n.vy += (n.ty - n.y) * k * alpha;
        n.x += n.vx; n.y += n.vy; n.vx *= 0.55; n.vy *= 0.55;
      });
    }
  }

  // ---------------------------------------------------------------- render
  FF.renderNetwork = (host, g, opts) => {
    host.querySelectorAll('svg').forEach((s) => s.remove());
    const W = host.clientWidth || 900, H = host.clientHeight || 640;
    layout(g, W, H);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Family network diagram');
    host.appendChild(svg);
    const root = document.createElementNS(NS, 'g'); svg.appendChild(root);
    let view = { x: 0, y: 0, k: 1 };
    const applyView = () => root.setAttribute('transform', `translate(${view.x},${view.y}) scale(${view.k})`);

    // fit to content
    const xs = g.nodes.map((n) => n.x), ys = g.nodes.map((n) => n.y);
    const minX = Math.min(...xs) - 70, maxX = Math.max(...xs) + 70, minY = Math.min(...ys) - 60, maxY = Math.max(...ys) + 70;
    const k = Math.min(1.15, W / (maxX - minX), H / (maxY - minY));
    view = { k, x: (W - (maxX + minX) * k) / 2, y: (H - (maxY + minY) * k) / 2 + 10 };
    applyView();

    const idx = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
    const eLayer = document.createElementNS(NS, 'g'); root.appendChild(eLayer);
    const lLayer = document.createElementNS(NS, 'g'); root.appendChild(lLayer);
    const nLayer = document.createElementNS(NS, 'g'); root.appendChild(nLayer);
    const eEls = g.edges.map((e) => {
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('class', 'edge ' + e.kind);
      eLayer.appendChild(line);
      let lab = null;
      if (opts.labels) {
        lab = document.createElementNS(NS, 'text'); lab.setAttribute('class', 'elabel'); lab.setAttribute('text-anchor', 'middle'); lab.textContent = e.label;
        lLayer.appendChild(lab);
      }
      return { e, line, lab };
    });
    const drawEdges = () => eEls.forEach(({ e, line, lab }) => {
      const a = idx[e.s], b = idx[e.t];
      line.setAttribute('x1', a.x); line.setAttribute('y1', a.y); line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
      if (lab) { lab.setAttribute('x', (a.x + b.x) / 2); lab.setAttribute('y', (a.y + b.y) / 2 + 3); }
    });

    const nEls = g.nodes.map((n) => {
      const s = GROUP_STYLE[n.group];
      const grp = document.createElementNS(NS, 'g');
      grp.setAttribute('class', 'node'); grp.setAttribute('tabindex', '0');
      let shape;
      if (n.type === 'org' || n.type === 'place') {
        shape = document.createElementNS(NS, 'rect');
        const r = n.r; shape.setAttribute('x', -r); shape.setAttribute('y', -r); shape.setAttribute('width', 2 * r); shape.setAttribute('height', 2 * r); shape.setAttribute('rx', n.type === 'place' ? 5 : 9);
        if (n.type === 'place') shape.setAttribute('transform', 'rotate(45)');
      } else {
        shape = document.createElementNS(NS, 'circle'); shape.setAttribute('r', n.r);
      }
      shape.setAttribute('fill', s.fill); shape.setAttribute('stroke', s.color); shape.setAttribute('stroke-width', n.group === 'child' ? 3 : 2.4);
      if (n.group === 'fam') shape.setAttribute('stroke-dasharray', '5 3');
      grp.appendChild(shape);
      if (n.cross) {
        const ring = document.createElementNS(NS, 'circle'); ring.setAttribute('r', n.r + 5); ring.setAttribute('fill', 'none'); ring.setAttribute('stroke', 'var(--s7)'); ring.setAttribute('stroke-width', 1.6); ring.setAttribute('stroke-dasharray', '4 3'); grp.appendChild(ring);
      }
      const ic = document.createElementNS(NS, 'text');
      ic.setAttribute('text-anchor', 'middle'); ic.setAttribute('dy', '0.35em');
      ic.setAttribute('font-size', n.type === 'person' ? 13 : 14); ic.setAttribute('font-weight', 700); ic.setAttribute('fill', s.color);
      ic.textContent = n.type === 'person' ? FF.initials(n.p.first_name + ' ' + n.p.last_name) : n.type === 'staff' ? FF.initials(n.s.name) : n.type === 'family' ? '⌂' : n.glyph || '•';
      grp.appendChild(ic);
      const t1 = document.createElementNS(NS, 'text'); t1.setAttribute('class', 'nlabel'); t1.setAttribute('text-anchor', 'middle'); t1.setAttribute('y', n.r + 15); t1.textContent = n.label; grp.appendChild(t1);
      const t2 = document.createElementNS(NS, 'text'); t2.setAttribute('class', 'nsub'); t2.setAttribute('text-anchor', 'middle'); t2.setAttribute('y', n.r + 28); t2.textContent = n.sub || ''; grp.appendChild(t2);
      if (n.flags && (n.flags.R || n.flags.A)) {
        const bx = n.r * 0.75, by = -n.r * 0.75;
        const b = document.createElementNS(NS, 'circle'); b.setAttribute('cx', bx); b.setAttribute('cy', by); b.setAttribute('r', 10);
        b.setAttribute('fill', n.flags.R ? 'var(--critical)' : 'var(--warning)'); b.setAttribute('stroke', '#fff'); b.setAttribute('stroke-width', 2); grp.appendChild(b);
        const bt = document.createElementNS(NS, 'text'); bt.setAttribute('x', bx); bt.setAttribute('y', by); bt.setAttribute('dy', '0.35em'); bt.setAttribute('text-anchor', 'middle');
        bt.setAttribute('font-size', 10.5); bt.setAttribute('font-weight', 700); bt.setAttribute('fill', n.flags.R ? '#fff' : '#3a2a00'); bt.textContent = n.flags.R + n.flags.A; grp.appendChild(bt);
      }
      if (n.band) {
        const b = document.createElementNS(NS, 'circle'); b.setAttribute('cx', n.r * 0.75); b.setAttribute('cy', -n.r * 0.75); b.setAttribute('r', 7);
        b.setAttribute('fill', FF.bandColor(n.band)); b.setAttribute('stroke', '#fff'); b.setAttribute('stroke-width', 2); grp.appendChild(b);
      }
      nLayer.appendChild(grp);
      return { n, grp };
    });
    const drawNodes = () => nEls.forEach(({ n, grp }) => grp.setAttribute('transform', `translate(${n.x},${n.y})`));
    drawEdges(); drawNodes();

    // highlight neighbours
    const nb = {}; g.edges.forEach((e) => { (nb[e.s] = nb[e.s] || new Set()).add(e.t); (nb[e.t] = nb[e.t] || new Set()).add(e.s); });
    const highlight = (id) => {
      nEls.forEach(({ n, grp }) => grp.classList.toggle('dim', !!id && n.id !== id && !(nb[id] && nb[id].has(n.id))));
      eEls.forEach(({ e, line, lab }) => { const on = !id || e.s === id || e.t === id; line.classList.toggle('dim', !on); if (lab) lab.style.opacity = on ? 1 : 0.1; });
    };

    // interactions: drag node, pan, zoom
    let drag = null, pan = null, moved = false;
    const pt = (ev) => { const r = svg.getBoundingClientRect(); return { x: ((ev.clientX - r.left) * W) / r.width, y: ((ev.clientY - r.top) * H) / r.height }; };
    nEls.forEach(({ n, grp }) => {
      grp.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); drag = { n, p: pt(ev), x: n.x, y: n.y }; moved = false; grp.setPointerCapture(ev.pointerId); });
      grp.addEventListener('pointermove', (ev) => {
        if (!drag || drag.n !== n) return;
        const p = pt(ev); const dx = (p.x - drag.p.x) / view.k, dy = (p.y - drag.p.y) / view.k;
        if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
        n.x = drag.x + dx; n.y = drag.y + dy; drawEdges(); drawNodes();
      });
      grp.addEventListener('pointerup', () => { if (drag && !moved && opts.onSelect) { opts.onSelect(n); highlight(n.id); } drag = null; });
      grp.addEventListener('mouseenter', () => { if (!drag) highlight(n.id); });
      grp.addEventListener('mouseleave', () => { if (!drag) highlight(opts.selected ? opts.selected() : null); });
      grp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && opts.onSelect) opts.onSelect(n); });
    });
    svg.addEventListener('pointerdown', (ev) => { pan = { p: { x: ev.clientX, y: ev.clientY }, x: view.x, y: view.y }; svg.classList.add('panning'); });
    svg.addEventListener('pointermove', (ev) => { if (!pan) return; const r = svg.getBoundingClientRect(); view.x = pan.x + ((ev.clientX - pan.p.x) * W) / r.width; view.y = pan.y + ((ev.clientY - pan.p.y) * H) / r.height; applyView(); });
    window.addEventListener('pointerup', () => { pan = null; svg.classList.remove('panning'); }, { once: false });
    svg.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const p = pt(ev); const f = ev.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nk = Math.max(0.3, Math.min(3, view.k * f));
      view.x = p.x - ((p.x - view.x) * nk) / view.k; view.y = p.y - ((p.y - view.y) * nk) / view.k; view.k = nk; applyView();
    }, { passive: false });
    return { highlight };
  };
})();
