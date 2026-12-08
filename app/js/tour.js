/* First-visit guided walkthrough: spotlights the key areas of the platform, page by page */
(function () {
  const FF = window.FF, esc = FF.esc;
  const KEY = 'ff_platform_tour_done_v1';
  const DEMO_FAMILY = 'F037';

  const STEPS = [
    { route: '#/overview', title: 'Welcome to the Families First Data Platform',
      text: 'This prototype brings Children\'s Services, Housing, Health, Education, DWP and Police data together around the family. It is filled with <b>100 entirely synthetic families</b>. This two-minute tour shows the main areas. You can replay it at any time from the sidebar.' },
    { route: '#/overview', target: '.strip', title: '1 · The headline picture',
      text: 'Strategic leads start here. It shows the size of the cohort, how many families are critical, and two prevention measures: <b>families not yet known to services</b> who show multi-agency signals, and families whose <b>need exceeds their current support</b>. Click any tile to jump to the matching list.' },
    { route: '#/overview', target: '.kpi-layout', title: '2 · KPIs you can drill into',
      text: 'The scorecard lists the Phase 1 indicators against target. <b>Click any measure</b> and the panel on the right explains it, shows its trend and the wards involved, and lists the <b>actual families, children or actions</b> behind the number, each linked to the case. The ward and ethnicity filters recalculate everything.' },
    { route: '#/priorities', target: '#pq', pad: 4, title: '3 · Who needs attention first',
      text: 'Every family is ranked by transparent Red/Amber rules applied to signals from each agency. <b>Click a row</b> to see exactly which signals make up the score. Nothing is a black box. Use the tabs to find emerging families, support gaps and rising signals.' },
    { route: '#/priorities', target: '#recs', title: '4 · From signal to action',
      text: 'Any signal without an owner becomes a <b>recommended action</b>. The platform suggests the right service and the colleague with most capacity. One click allocates it, or you can dismiss it with a reason. Team capacity is shown just below.' },
    { route: '#/actions', target: '#atbl', title: '5 · One shared task list',
      text: 'Housing officers, social workers, health visitors, schools and Jobcentre colleagues work from the same list. Click an action to update its status, reassign it or report back. The family only has to tell their story once.' },
    { route: '#/actions', target: '.viewas', title: '6 · See it as a practitioner',
      text: 'Switch <b>Viewing as</b> to any team member, such as a housing officer or health visitor. Their own tasks and families come first.' },
    { route: '#/matrix', target: '.matrix', title: '7 · The early warning matrix',
      text: 'Red/Amber flags for every family across six agencies. Below it, the indicator rules (weights, thresholds and look-back windows) can be tuned with practitioners, and every score updates instantly.' },
    { route: `#/family/${DEMO_FAMILY}/network`, target: '#net', wait: 700, title: '8 · Drill into a family\'s network',
      text: 'Each family has a relationship map: children, parents, wider family, professionals, schools and GP. Purple dashed links show <b>connections to other families</b> found by record matching, such as a shared temporary accommodation block or a partner known in another household. Click any node for details.' },
    { route: `#/family/${DEMO_FAMILY}/timeline`, target: '#tl', title: '9 · One chronology across agencies',
      text: 'Support episodes, referrals, signals from every agency and multi-agency actions sit on a single timeline. Hover a mark for detail. The tabs above also give the <b>Summary</b> (why this family is prioritised), <b>Places</b> on a map and the full <b>History</b>.' },
    { route: '#/data', target: '.tbl-wrap', title: '10 · The data behind it',
      text: 'The source systems, how fresh each feed is, how well records match and where each data-sharing agreement stands. The synthetic dataset can be downloaded as CSV.' },
    { route: '#/overview', target: '#tour-replay', title: 'Over to you',
      text: 'Explore freely. Any actions you allocate or rules you change are saved only in this browser. <b>Reset demo changes</b> clears them, and <b>Take the tour</b> replays this walkthrough.' },
  ];

  let i = 0, els = null, raf = null;

  function build() {
    const blocker = document.createElement('div'); blocker.className = 'tour-blocker';
    const hole = document.createElement('div'); hole.className = 'tour-hole';
    const pop = document.createElement('div'); pop.className = 'tour-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true');
    document.body.append(blocker, hole, pop);
    els = { blocker, hole, pop };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
  }
  function teardown() {
    if (!els) return;
    Object.values(els).forEach((e) => e.remove()); els = null;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true);
    try { localStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ }
  }
  function onKey(e) {
    if (e.key === 'Escape') teardown();
    else if (e.key === 'ArrowRight' || e.key === 'Enter') go(i + 1);
    else if (e.key === 'ArrowLeft') go(i - 1);
  }

  function target() { const s = STEPS[i]; return s.target ? document.querySelector(s.target) : null; }

  function place() {
    if (!els) return;
    const s = STEPS[i], t = target(), { hole, pop } = els;
    const vw = window.innerWidth, vh = window.innerHeight, pad = s.pad != null ? s.pad : 8;
    if (!t) {
      hole.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0;`;
      pop.classList.add('center'); pop.style.left = ''; pop.style.top = '';
      return;
    }
    pop.classList.remove('center');
    const r = t.getBoundingClientRect();
    const top = Math.max(6, r.top - pad), left = Math.max(6, r.left - pad);
    const bottom = Math.min(vh - 6, r.bottom + pad), right = Math.min(vw - 6, r.right + pad);
    hole.style.cssText = `left:${left}px;top:${top}px;width:${right - left}px;height:${Math.max(0, bottom - top)}px;`;
    const pw = pop.offsetWidth, ph = pop.offsetHeight, gap = 14;
    let x, y;
    if (vh - bottom > ph + gap) { y = bottom + gap; x = left; }
    else if (top > ph + gap) { y = top - ph - gap; x = left; }
    else if (vw - right > pw + gap) { x = right + gap; y = top; }
    else if (left > pw + gap) { x = left - pw - gap; y = top; }
    else { x = right - pw - 16; y = bottom - ph - 16; } // inside the spotlight, bottom-right
    pop.style.left = Math.max(12, Math.min(vw - pw - 12, x)) + 'px';
    pop.style.top = Math.max(12, Math.min(vh - ph - 12, y)) + 'px';
  }

  function render() {
    const s = STEPS[i], last = i === STEPS.length - 1;
    els.pop.innerHTML = `
      <div class="tour-step">${i === 0 ? 'Quick tour' : `Step ${i} of ${STEPS.length - 2}`}</div>
      <h3>${esc(s.title)}</h3><p>${s.text}</p>
      <div class="tour-dots">${STEPS.map((_, k) => `<span class="${k === i ? 'on' : ''}"></span>`).join('')}</div>
      <div class="tour-btns">
        ${last ? '' : '<button class="btn ghost sm" data-t="skip">Skip tour</button>'}<span class="spacer"></span>
        ${i > 0 ? '<button class="btn sm" data-t="back">Back</button>' : ''}
        <button class="btn primary sm" data-t="next">${i === 0 ? 'Start the tour' : last ? 'Finish' : 'Next'}</button>
      </div>`;
    els.pop.querySelector('[data-t="next"]').onclick = () => go(i + 1);
    const b = els.pop.querySelector('[data-t="back"]'); if (b) b.onclick = () => go(i - 1);
    const k = els.pop.querySelector('[data-t="skip"]'); if (k) k.onclick = teardown;
    els.pop.querySelector('[data-t="next"]').focus();
  }

  function go(n) {
    if (n < 0) return;
    if (n >= STEPS.length) { teardown(); return; }
    i = n;
    const s = STEPS[i];
    FF.closeDrawer && FF.closeDrawer();
    els.pop.style.visibility = 'hidden';
    const cur = location.hash || '#/overview';
    if (cur !== s.route) location.hash = s.route;
    const started = Date.now();
    clearTimeout(raf);
    const settle = () => {
      const t = target();
      const ready = !s.target || t;
      if (!ready && Date.now() - started < 3000) { raf = setTimeout(settle, 50); return; }
      setTimeout(() => {
        const tt = target();
        if (tt) {
          const r = tt.getBoundingClientRect();
          const want = r.height > window.innerHeight * 0.6 ? 'start' : 'center';
          tt.scrollIntoView({ block: want, behavior: 'instant' });
          if (want === 'start') window.scrollBy(0, -80);
        }
        render(); place(); els.pop.style.visibility = 'visible';
      }, cur !== s.route ? s.wait || 350 : 60);
    };
    raf = setTimeout(settle, 30);
  }

  FF.startTour = (from = 0) => { if (els) teardown(); build(); go(from); };

  // first visit (or ?tour=N to open at a given step; ?notour to suppress)
  let done = false;
  try { done = localStorage.getItem(KEY) === '1'; } catch (e) { done = true; }
  const m = location.search.match(/[?&]tour=(\d+)/);
  if (m) setTimeout(() => FF.startTour(Math.min(+m[1], STEPS.length - 1)), 500);
  else if (!done && !/[?&]notour/.test(location.search)) setTimeout(() => FF.startTour(0), 500);
})();
