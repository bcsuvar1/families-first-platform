/* Families First Data Platform - small SVG/HTML chart kit (thin marks, recessive grid, hover tooltips) */
(function () {
  const FF = window.FF;
  const esc = FF.esc;
  const C = (FF.chart = {});
  const NS = 'http://www.w3.org/2000/svg';

  // ---------------------------------------------------------------- tooltip
  const tt = document.getElementById('tooltip');
  C.showTip = (html, ev) => {
    tt.innerHTML = html; tt.classList.add('on');
    const pad = 14; const r = tt.getBoundingClientRect();
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + r.width > window.innerWidth - 8) x = ev.clientX - r.width - pad;
    if (y + r.height > window.innerHeight - 8) y = ev.clientY - r.height - pad;
    tt.style.left = x + 'px'; tt.style.top = y + 'px';
  };
  C.hideTip = () => tt.classList.remove('on');
  // declarative tooltips: any element with data-tip
  document.addEventListener('mousemove', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t) C.showTip(t.getAttribute('data-tip'), e); else if (!e.target.closest || !e.target.closest('[data-tipown]')) C.hideTip();
  });

  const nice = (max) => {
    if (max <= 0) return 1;
    const p = 10 ** Math.floor(Math.log10(max)); const n = max / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  };
  const ticks = (max, n = 4) => { const top = nice(max); const step = top / n; return Array.from({ length: n + 1 }, (_, i) => FF.round(i * step, 2)); };
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };

  // ---------------------------------------------------------------- horizontal bars (HTML)
  // rows: [{label, value, color?, tip?, href?, sub?}] ; opts: {max, fmt, target, targetLabel}
  C.hbars = (rows, opts = {}) => {
    const max = opts.max || Math.max(1, ...rows.map((r) => r.value));
    const fmt = opts.fmt || ((v) => v);
    const tick = opts.target != null ? `<span class="tick" style="left:${(100 * opts.target) / max}%" data-tip="${esc(opts.targetLabel || 'Target')}: ${fmt(opts.target)}"></span>` : '';
    return `<div class="hbar">` + rows.map((r) => {
      const w = Math.max(0, (100 * r.value) / max);
      const lbl = r.href ? `<a href="${r.href}">${esc(r.label)}</a>` : esc(r.label);
      const tip = esc(r.tip || `<b>${esc(r.label)}</b><br>${fmt(r.value)}`);
      return `<div class="lbl" title="${esc(r.label)}">${lbl}${r.sub ? ` <span class="muted small">${esc(r.sub)}</span>` : ''}</div>
        <div class="track" data-tip="${tip}"><div class="fill" style="width:${w}%;background:${r.color || 'var(--s1)'}"></div>${tick}</div>
        <div class="val">${fmt(r.value)}</div>`;
    }).join('') + `</div>`;
  };

  // ---------------------------------------------------------------- columns (grouped or stacked), SVG
  // cats: [label], series: [{name, color, values:[]}], opts: {height, stacked, fmt, tipTitle(i)}
  C.columns = (host, cats, series, opts = {}) => {
    host.innerHTML = '';
    host.classList.add('chart');
    const W = host.clientWidth || 600, H = opts.height || 220;
    const m = { l: 34, r: 8, t: 8, b: 26 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const totals = cats.map((_, i) => (opts.stacked ? FF.sum(series, (s) => s.values[i] || 0) : Math.max(...series.map((s) => s.values[i] || 0))));
    const tk = ticks(Math.max(1, ...totals));
    const top = tk[tk.length - 1];
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': opts.aria || 'column chart' }, host);
    tk.forEach((t) => {
      const y = m.t + ih - (ih * t) / top;
      el('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: t === 0 ? 'baseline' : 'grid-line' }, svg);
      const tx = el('text', { x: m.l - 6, y: y + 3.5, 'text-anchor': 'end', class: 'axis-label' }, svg); tx.textContent = t;
    });
    const bw = iw / cats.length;
    const every = Math.ceil(cats.length / Math.max(1, Math.floor(iw / 46)));
    cats.forEach((c, i) => {
      if (i % every === 0) { const t = el('text', { x: m.l + bw * i + bw / 2, y: H - 8, 'text-anchor': 'middle', class: 'axis-label' }, svg); t.textContent = c; }
    });
    const gap = 2;
    const groupW = Math.min(bw * 0.72, opts.stacked ? 26 : 14 * series.length + gap * (series.length - 1));
    cats.forEach((c, i) => {
      const x0 = m.l + bw * i + (bw - groupW) / 2;
      let acc = 0;
      series.forEach((s, si) => {
        const v = s.values[i] || 0; if (!v) return;
        const h = (ih * v) / top;
        let x, y, w;
        if (opts.stacked) { x = x0; w = groupW; y = m.t + ih - (ih * (acc + v)) / top; acc += v; }
        else { w = (groupW - gap * (series.length - 1)) / series.length; x = x0 + si * (w + gap); y = m.t + ih - h; }
        const hh = Math.max(1, opts.stacked ? h - (acc - v > 0 ? gap : 0) : h);
        const r = Math.min(4, w / 2, hh);
        // rounded top only (data-end), anchored on baseline
        const path = `M${x},${y + hh}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hh}Z`;
        el('path', { d: path, fill: s.color }, svg);
      });
      // hit target for the whole category
      const hit = el('rect', { x: m.l + bw * i, y: m.t, width: bw, height: ih, fill: 'transparent', 'data-tipown': '1' }, svg);
      hit.addEventListener('mousemove', (e) => {
        const rows = series.map((s) => `<div class="tt-row"><span><span class="tt-sw" style="background:${s.color}"></span>${esc(s.name)}</span><b>${(opts.fmt || ((v) => v))(s.values[i] || 0)}</b></div>`).join('');
        C.showTip(`<b>${esc(opts.tipTitle ? opts.tipTitle(i) : c)}</b>${rows}`, e);
      });
      hit.addEventListener('mouseleave', C.hideTip);
    });
  };

  // ---------------------------------------------------------------- line chart with crosshair, SVG
  // series: [{name, color, values:[] (null = gap), dashed?}], opts: {height, fmt, yMax, target, targetLabel}
  C.lines = (host, cats, series, opts = {}) => {
    host.innerHTML = '';
    host.classList.add('chart');
    const W = host.clientWidth || 600, H = opts.height || 200;
    const m = { l: 36, r: 12, t: 10, b: 26 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const vals = series.flatMap((s) => s.values.filter((v) => v != null));
    const tk = ticks(opts.yMax || Math.max(1, ...vals, opts.target || 0));
    const top = tk[tk.length - 1];
    const fmt = opts.fmt || ((v) => v);
    const X = (i) => m.l + (cats.length === 1 ? iw / 2 : (iw * i) / (cats.length - 1));
    const Y = (v) => m.t + ih - (ih * v) / top;
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': opts.aria || 'line chart' }, host);
    tk.forEach((t) => {
      el('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: t === 0 ? 'baseline' : 'grid-line' }, svg);
      const tx = el('text', { x: m.l - 6, y: Y(t) + 3.5, 'text-anchor': 'end', class: 'axis-label' }, svg); tx.textContent = opts.yFmt ? opts.yFmt(t) : t;
    });
    const every = Math.ceil(cats.length / Math.max(1, Math.floor(iw / 46)));
    cats.forEach((c, i) => { if (i % every === 0 || i === cats.length - 1) { const t = el('text', { x: X(i), y: H - 8, 'text-anchor': 'middle', class: 'axis-label' }, svg); t.textContent = c; } });
    if (opts.target != null) {
      el('line', { x1: m.l, x2: W - m.r, y1: Y(opts.target), y2: Y(opts.target), stroke: '#191919', 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0.55 }, svg);
      const t = el('text', { x: W - m.r, y: Y(opts.target) - 4, 'text-anchor': 'end', class: 'axis-label' }, svg); t.textContent = opts.targetLabel || `Target ${fmt(opts.target)}`;
    }
    if (opts.marker != null) {
      el('line', { x1: X(opts.marker), x2: X(opts.marker), y1: m.t, y2: m.t + ih, stroke: '#8a93a0', 'stroke-width': 1, 'stroke-dasharray': '2 3' }, svg);
      const t = el('text', { x: X(opts.marker) + 4, y: m.t + 10, class: 'axis-label' }, svg); t.textContent = opts.markerLabel || '';
    }
    series.forEach((s) => {
      let d = ''; let pen = false;
      s.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + X(i) + ',' + Y(v); pen = true; });
      if (s.area) {
        const first = s.values.findIndex((v) => v != null); const last = s.values.length - 1 - [...s.values].reverse().findIndex((v) => v != null);
        el('path', { d: d + `L${X(last)},${Y(0)}L${X(first)},${Y(0)}Z`, fill: s.color, opacity: 0.1 }, svg);
      }
      el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': s.dashed ? '5 4' : null }, svg);
    });
    // crosshair
    const cross = el('line', { y1: m.t, y2: m.t + ih, stroke: '#191919', 'stroke-width': 1, opacity: 0 }, svg);
    const dots = series.map((s) => el('circle', { r: 4.5, fill: s.color, stroke: '#fff', 'stroke-width': 2, opacity: 0 }, svg));
    const hit = el('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent', 'data-tipown': '1' }, svg);
    hit.addEventListener('mousemove', (e) => {
      const rect = svg.getBoundingClientRect();
      const px = ((e.clientX - rect.left) * W) / rect.width;
      const i = Math.max(0, Math.min(cats.length - 1, Math.round(((px - m.l) / iw) * (cats.length - 1))));
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('opacity', 0.35);
      series.forEach((s, si) => { const v = s.values[i]; if (v == null) dots[si].setAttribute('opacity', 0); else { dots[si].setAttribute('cx', X(i)); dots[si].setAttribute('cy', Y(v)); dots[si].setAttribute('opacity', 1); } });
      const rows = series.map((s) => `<div class="tt-row"><span><span class="tt-sw" style="background:${s.color}"></span>${esc(s.name)}</span><b>${s.values[i] == null ? '–' : fmt(s.values[i])}</b></div>`).join('');
      C.showTip(`<b>${esc(opts.tipTitle ? opts.tipTitle(i) : cats[i])}</b>${rows}`, e);
    });
    hit.addEventListener('mouseleave', () => { cross.setAttribute('opacity', 0); dots.forEach((d) => d.setAttribute('opacity', 0)); C.hideTip(); });
  };

  // ---------------------------------------------------------------- sparkline (string)
  C.spark = (values, color = 'var(--s1)', w = 96, h = 26) => {
    const v = values.filter((x) => x != null);
    if (v.length < 2) return '';
    const max = Math.max(...v), min = Math.min(...v);
    const span = max - min || 1;
    const pts = values.map((x, i) => (x == null ? null : [(w * i) / (values.length - 1), h - 3 - ((h - 6) * (x - min)) / span]));
    let d = ''; let pen = false;
    pts.forEach((p) => { if (!p) { pen = false; return; } d += (pen ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1); pen = true; });
    const last = pts.filter(Boolean).pop();
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${last[0]}" cy="${last[1]}" r="3" fill="${color}"/></svg>`;
  };

  // ---------------------------------------------------------------- 100% stacked bar (string) - for composition with legend
  C.stackBar = (parts, h = 14) => {
    const tot = FF.sum(parts, (p) => p.value) || 1;
    return `<div style="display:flex;gap:2px;height:${h}px;border-radius:4px;overflow:hidden">` + parts.filter((p) => p.value).map((p) =>
      `<div style="flex:${p.value} 0 0;background:${p.color}" data-tip="${esc(`<b>${esc(p.label)}</b><br>${p.value} (${Math.round((100 * p.value) / tot)}%)`)}"></div>`).join('') + `</div>`;
  };

  C.legend = (items) => `<div class="legend">${items.map((i) => `<span><i class="${i.line ? 'line' : ''}" style="background:${i.color}"></i>${esc(i.name)}</span>`).join('')}</div>`;
})();
