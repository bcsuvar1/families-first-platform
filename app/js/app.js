/* App shell: hash router, nav counters, "viewing as" persona */
(function () {
  const FF = window.FF, D = FF.D, esc = FF.esc;
  const TITLES = { overview: 'KPI overview', map: 'Borough map', priorities: 'Prioritisation & allocation', actions: 'Multi-agency support actions',
    matrix: 'Risk matrix & indicator rules', families: 'Family register', data: 'Data & governance' };
  const main = document.getElementById('main');

  FF.refreshNav = () => {
    const recs = FF.recommendations().filter((r) => r.rag === 'R').length;
    document.getElementById('nav-rec').textContent = recs || '';
    const od = FF.actions().filter(FF.isOverdue).length;
    document.getElementById('nav-overdue').textContent = od || '';
  };

  function route() {
    const raw = location.hash.replace(/^#\/?/, '') || 'overview';
    const [path, qs] = raw.split('?');
    const parts = path.split('/');
    const params = Object.fromEntries(new URLSearchParams(qs || ''));
    const name = parts[0];
    const view = FF.views[name] || FF.views.overview;
    document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === name));
    if (name !== 'family') document.getElementById('page-title').textContent = TITLES[name] || 'Overview';
    FF.closeDrawer && FF.closeDrawer();
    FF.chart.hideTip();
    try { view(main, params, parts); } catch (e) { console.error(e); main.innerHTML = `<div class="empty">Something went wrong rendering this view: ${esc(e.message)}</div>`; }
    if (!FF._keepScroll) window.scrollTo(0, 0);
  }

  // persona
  const sel = document.getElementById('view-as');
  sel.innerHTML = `<option value="">Strategic lead (all teams)</option>` + Object.entries(FF.group(D.staff, 'service')).map(([svc, list]) =>
    `<optgroup label="${esc(svc)}">${list.map((s) => `<option value="${s.id}">${esc(s.name)} – ${esc(s.role)}</option>`).join('')}</optgroup>`).join('');
  sel.value = FF.state.viewAs || '';
  sel.onchange = () => { FF.state.viewAs = sel.value || null; FF.save(); FF.toast(sel.value ? `Viewing as ${FF.staff[sel.value].name}` : 'Viewing as strategic lead'); route(); };

  document.getElementById('asof').innerHTML = `Data as at <b>${FF.fmt(D.meta.today)}</b>`;
  document.getElementById('tour-replay').onclick = () => FF.startTour && FF.startTour();
  document.getElementById('reset-demo').onclick = () => { if (confirm('Clear all actions, updates and rule changes made in this demo?')) FF.resetDemo(); };

  let rT;
  window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { if (!/^#\/family\/[^/]+\/(network|map)/.test(location.hash)) { FF._keepScroll = true; route(); FF._keepScroll = false; } }, 250); });
  window.addEventListener('hashchange', route);
  FF.refreshNav();
  route();
})();
