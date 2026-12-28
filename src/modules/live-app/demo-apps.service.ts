import type { NormalizedPlace } from '../data-connectors/places.service.ts';
import type { AdaptiveSkin } from '../ui-composer/ui-schema.service.ts';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildExploreDemoHtml(prompt: string, places: NormalizedPlace[]): string {
  const safeTitle = escapeHtml(prompt.slice(0, 80));
  const serialized = JSON.stringify(places).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; font-family: Inter, system-ui, -apple-system, sans-serif; }
  body { margin: 0; padding: 24px; background: #ffffff; color: #18181b; }
  .top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; }
  h1 { margin: 0; font-size: 22px; letter-spacing: -0.02em; }
  .sub { margin: 4px 0 0; font-size: 13px; color: #71717a; }
  .controls { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
  input { flex: 1; min-width: 200px; padding: 11px 16px; border-radius: 999px; border: 1px solid #e4e4e7; font-size: 14px; outline: none; }
  input:focus { border-color: #2563eb; }
  .pill { padding: 10px 16px; border-radius: 999px; border: none; background: #f4f4f5; color: #18181b; font-size: 13px; font-weight: 600; cursor: pointer; }
  .pill.active { background: #18181b; color: #ffffff; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 14px; }
  .card { border: 1px solid #ececec; border-radius: 20px; padding: 16px; background: #fafafa; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; transition: transform 160ms ease, border-color 160ms ease; }
  .card:hover { transform: translateY(-2px); border-color: #2563eb; }
  .name { font-size: 15px; font-weight: 700; margin: 0; }
  .addr { font-size: 13px; color: #52525b; margin: 4px 0 0; }
  .meta { font-size: 11px; color: #71717a; }
  .actions { display: flex; gap: 8px; margin-top: 8px; }
  .btn { flex: 1; padding: 9px 12px; border-radius: 999px; border: 1px solid #e4e4e7; background: #ffffff; color: #18181b; font-size: 12px; font-weight: 600; cursor: pointer; text-align: center; text-decoration: none; }
  .btn.primary { background: #2563eb; border-color: #2563eb; color: #ffffff; }
  .btn.saved { background: #18181b; border-color: #18181b; color: #ffffff; }
  .empty { padding: 32px; text-align: center; color: #71717a; border: 1px dashed #e4e4e7; border-radius: 20px; }
</style>
</head>
<body>
  <div class="top">
    <div>
      <h1>${safeTitle}</h1>
      <p class="sub" id="summary">Live interactive explorer · Filter, shortlist favorites, and open directions</p>
    </div>
    <button class="pill" id="exportBtn">Export shortlist CSV</button>
  </div>
  <div class="controls">
    <input id="search" type="search" placeholder="Filter by name or street..." />
    <button class="pill active" data-tab="all">All</button>
    <button class="pill" data-tab="saved">Shortlisted (<span id="savedCount">0</span>)</button>
  </div>
  <div class="grid" id="grid"></div>
<script>
  const PLACES = ${serialized};
  let saved = new Set();
  let tab = 'all';
  let query = '';

  function render() {
    const list = PLACES.filter(p => {
      if (tab === 'saved' && !saved.has(p.id)) return false;
      if (query) {
        const q = query.toLowerCase();
        return p.name.toLowerCase().includes(q) || p.address.toLowerCase().includes(q);
      }
      return true;
    });
    document.getElementById('savedCount').textContent = String(saved.size);
    const grid = document.getElementById('grid');
    if (!list.length) {
      grid.innerHTML = '<div class="empty">No places match your current filter.</div>';
      return;
    }
    grid.innerHTML = list.map(p => {
      const isSaved = saved.has(p.id);
      const dir = 'https://www.openstreetmap.org/directions?to=' + encodeURIComponent(p.lat + ',' + p.lng);
      return '<div class="card">' +
        '<div><p class="name">' + p.name.replace(/</g, '&lt;') + '</p>' +
        '<p class="addr">' + p.address.replace(/</g, '&lt;') + '</p>' +
        '<p class="meta">Source: ' + p.source_label.replace(/</g, '&lt;') + '</p></div>' +
        '<div class="actions">' +
        '<button class="btn ' + (isSaved ? 'saved' : '') + '" data-save="' + p.id + '">' + (isSaved ? 'Shortlisted' : 'Shortlist') + '</button>' +
        '<a class="btn primary" href="' + dir + '" target="_blank" rel="noopener">Directions</a>' +
        '</div></div>';
    }).join('');
    grid.querySelectorAll('[data-save]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-save');
        if (saved.has(id)) saved.delete(id); else saved.add(id);
        render();
      });
    });
  }

  document.getElementById('search').addEventListener('input', e => { query = e.target.value; render(); });
  document.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      tab = btn.getAttribute('data-tab');
      document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b === btn));
      render();
    });
  });
  document.getElementById('exportBtn').addEventListener('click', () => {
    const rows = [['Name','Address','Lat','Lng','Source']];
    PLACES.filter(p => saved.size === 0 || saved.has(p.id)).forEach(p => rows.push([p.name, p.address, p.lat, p.lng, p.source_label]));
    const csv = rows.map(r => r.map(v => '"' + String(v).replace(/"/g,'""') + '"').join(',')).join('\\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'places-shortlist.csv';
    a.click();
  });
  render();
</script>
</body>
</html>`;
}

function buildEmergencyDemoHtml(prompt: string): string {
  const safeTitle = escapeHtml(prompt.slice(0, 90));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; font-family: Inter, system-ui, sans-serif; }
  body { margin: 0; padding: 24px; background: #fff5f5; color: #18181b; }
  .banner { background: #dc2626; color: #ffffff; border-radius: 20px; padding: 20px 24px; margin-bottom: 18px; }
  .banner h1 { margin: 0 0 6px; font-size: 22px; }
  .banner p { margin: 0; font-size: 14px; opacity: 0.95; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
  .card { background: #ffffff; border: 1px solid #fecaca; border-radius: 20px; padding: 18px; }
  h2 { margin: 0 0 12px; font-size: 16px; }
  .step { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; border: 1px solid #f4f4f5; margin-bottom: 8px; cursor: pointer; font-size: 14px; }
  .step.done { background: #f0fdf4; border-color: #86efac; text-decoration: line-through; color: #166534; }
  .call { display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; border-radius: 14px; background: #fef2f2; margin-bottom: 8px; }
  .call a { background: #dc2626; color: #fff; text-decoration: none; padding: 10px 16px; border-radius: 999px; font-weight: 700; font-size: 13px; }
  .timer { font-family: ui-monospace, monospace; font-size: 36px; font-weight: 800; margin: 8px 0 12px; }
  .btn { padding: 10px 18px; border-radius: 999px; border: none; font-weight: 600; cursor: pointer; font-size: 13px; margin-right: 8px; }
  .btn.primary { background: #dc2626; color: #fff; }
  .btn.ghost { background: #f4f4f5; color: #18181b; }
</style>
</head>
<body>
  <div class="banner">
    <h1>High-Priority Safety Response</h1>
    <p>${safeTitle}</p>
  </div>
  <div class="grid">
    <div class="card">
      <h2>Immediate Checklist (<span id="doneCount">0</span>/4)</h2>
      <div id="steps"></div>
    </div>
    <div class="card">
      <h2>Emergency Contacts</h2>
      <div class="call"><div><strong>General Emergency</strong><div style="font-size:12px;color:#71717a">US / Canada</div></div><a href="tel:911">Call 911</a></div>
      <div class="call"><div><strong>Fire &amp; Rescue</strong><div style="font-size:12px;color:#71717a">Peru</div></div><a href="tel:116">Call 116</a></div>
      <div class="call"><div><strong>Police</strong><div style="font-size:12px;color:#71717a">Peru</div></div><a href="tel:105">Call 105</a></div>
      <h2 style="margin-top:18px">Check-In Countdown</h2>
      <div class="timer" id="clock">03:00</div>
      <button class="btn primary" id="toggleBtn">Start timer</button>
      <button class="btn ghost" id="resetBtn">Reset</button>
    </div>
  </div>
<script>
  const STEPS = [
    'Keep everyone away from standing water and loose electrical wires',
    'Do not touch breakers, outlets, or wet appliances',
    'Shut off main power only if reachable from dry ground',
    'Contact emergency responders with your exact address'
  ];
  const checked = new Set();
  function renderSteps() {
    document.getElementById('doneCount').textContent = String(checked.size);
    const el = document.getElementById('steps');
    el.innerHTML = STEPS.map((s, i) => '<label class="step ' + (checked.has(i) ? 'done' : '') + '"><input type="checkbox" ' + (checked.has(i) ? 'checked' : '') + ' data-i="' + i + '" /><span>' + s + '</span></label>').join('');
    el.querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
      const i = Number(inp.getAttribute('data-i'));
      if (checked.has(i)) checked.delete(i); else checked.add(i);
      renderSteps();
    }));
  }
  let secs = 180, running = false, iv = null;
  function drawClock() {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    document.getElementById('clock').textContent = m + ':' + s;
  }
  document.getElementById('toggleBtn').addEventListener('click', () => {
    running = !running;
    document.getElementById('toggleBtn').textContent = running ? 'Pause' : 'Start timer';
    if (running) { iv = setInterval(() => { if (secs > 0) { secs--; drawClock(); } }, 1000); }
    else { clearInterval(iv); }
  });
  document.getElementById('resetBtn').addEventListener('click', () => { running = false; clearInterval(iv); secs = 180; document.getElementById('toggleBtn').textContent = 'Start timer'; drawClock(); });
  renderSteps(); drawClock();
</script>
</body>
</html>`;
}

function buildProcedureDemoHtml(prompt: string): string {
  const safeTitle = escapeHtml(prompt.slice(0, 90));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; font-family: Inter, system-ui, sans-serif; }
  body { margin: 0; padding: 24px; background: #ffffff; color: #18181b; }
  h1 { margin: 0 0 6px; font-size: 22px; }
  .sub { margin: 0 0 20px; font-size: 13px; color: #71717a; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 18px; }
  .card { border: 1px solid #ececec; border-radius: 20px; padding: 18px; background: #fafafa; }
  .bar { height: 8px; background: #e4e4e7; border-radius: 999px; overflow: hidden; margin-bottom: 14px; }
  .fill { height: 100%; background: #4f46e5; transition: width 200ms ease; }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; background: #ffffff; border: 1px solid #ececec; margin-bottom: 8px; font-size: 13px; }
  input[type="number"] { width: 76px; padding: 6px 8px; border-radius: 8px; border: 1px solid #d4d4d8; text-align: right; font-family: ui-monospace, monospace; }
  .total { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-radius: 14px; background: #eef2ff; color: #3730a3; font-weight: 700; margin-top: 12px; }
  .btn { margin-top: 12px; width: 100%; padding: 12px; border-radius: 999px; border: none; background: #18181b; color: #fff; font-weight: 600; cursor: pointer; }
</style>
</head>
<body>
  <h1>${safeTitle}</h1>
  <p class="sub">Interactive checklist, live budget calculator, and instant JSON export</p>
  <div class="grid">
    <div class="card">
      <div style="display:flex;justify-content:space-between;margin-bottom:8px"><strong>Action Checklist</strong><span id="pct">0%</span></div>
      <div class="bar"><div class="fill" id="fill" style="width:0%"></div></div>
      <div id="tasks"></div>
    </div>
    <div class="card">
      <strong style="display:block;margin-bottom:12px">Editable Cost Estimator (USD)</strong>
      <div id="costs"></div>
      <div class="total"><span>Estimated Total</span><span id="total">$0.00</span></div>
      <button class="btn" id="exportBtn">Download Plan JSON</button>
    </div>
  </div>
<script>
  const TASKS = ['Verify zoning and premise eligibility', 'Gather ID and lease / ownership proof', 'Complete safety inspection affidavit', 'Submit filing and save receipt'];
  const ITEMS = [
    { id: 'f1', label: 'Filing fee', unit: 25, qty: 1 },
    { id: 'f2', label: 'Safety signage & inspection', unit: 40, qty: 1 },
    { id: 'f3', label: 'Document copies', unit: 5, qty: 3 }
  ];
  const done = new Set();
  function renderTasks() {
    const pct = Math.round((done.size / TASKS.length) * 100);
    document.getElementById('pct').textContent = pct + '%';
    document.getElementById('fill').style.width = pct + '%';
    document.getElementById('tasks').innerHTML = TASKS.map((t, i) => '<label class="row" style="cursor:pointer;justify-content:flex-start"><input type="checkbox" ' + (done.has(i)?'checked':'') + ' data-t="' + i + '" /><span>' + t + '</span></label>').join('');
    document.querySelectorAll('[data-t]').forEach(el => el.addEventListener('change', () => {
      const i = Number(el.getAttribute('data-t'));
      if (done.has(i)) done.delete(i); else done.add(i);
      renderTasks();
    }));
  }
  function renderCosts() {
    document.getElementById('costs').innerHTML = ITEMS.map((it, i) => '<div class="row"><div><strong>' + it.label + '</strong><div style="font-size:11px;color:#71717a">$' + it.unit + ' each</div></div><input type="number" min="0" max="100" value="' + it.qty + '" data-c="' + i + '" /></div>').join('');
    document.querySelectorAll('[data-c]').forEach(el => el.addEventListener('input', () => {
      ITEMS[Number(el.getAttribute('data-c'))].qty = Math.max(0, Number(el.value) || 0);
      updateTotal();
    }));
    updateTotal();
  }
  function updateTotal() {
    const sum = ITEMS.reduce((a, b) => a + b.unit * b.qty, 0);
    document.getElementById('total').textContent = '$' + sum.toFixed(2);
  }
  document.getElementById('exportBtn').addEventListener('click', () => {
    const data = { title: ${JSON.stringify(prompt.slice(0, 90))}, completed: Array.from(done).map(i => TASKS[i]), items: ITEMS };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'action-plan.json';
    a.click();
  });
  renderTasks(); renderCosts();
</script>
</body>
</html>`;
}

function buildFocusDemoHtml(prompt: string): string {
  const safeTitle = escapeHtml(prompt.slice(0, 90));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; font-family: Inter, system-ui, sans-serif; }
  body { margin: 0; padding: 28px; background: #ffffff; color: #18181b; }
  .wrap { max-width: 720px; margin: 0 auto; }
  h1 { margin: 0 0 6px; font-size: 24px; letter-spacing: -0.02em; }
  .sub { margin: 0 0 22px; font-size: 13px; color: #71717a; }
  .panel { border: 1px solid #ececec; border-radius: 24px; padding: 24px; background: #fafafa; text-align: center; margin-bottom: 18px; }
  .modes { display: inline-flex; gap: 6px; background: #f4f4f5; padding: 4px; border-radius: 999px; margin-bottom: 18px; }
  .mode { border: none; background: transparent; padding: 8px 16px; border-radius: 999px; font-size: 13px; font-weight: 600; cursor: pointer; color: #52525b; }
  .mode.active { background: #18181b; color: #ffffff; }
  .clock { font-family: ui-monospace, monospace; font-size: 56px; font-weight: 800; letter-spacing: -0.03em; margin: 6px 0 18px; }
  .btn { padding: 12px 24px; border-radius: 999px; border: none; font-weight: 600; font-size: 14px; cursor: pointer; margin: 0 4px; }
  .btn.primary { background: #18181b; color: #fff; }
  .btn.soft { background: #e4e4e7; color: #18181b; }
  .add { display: flex; gap: 8px; margin-bottom: 12px; }
  .add input { flex: 1; padding: 11px 16px; border-radius: 999px; border: 1px solid #e4e4e7; font-size: 14px; }
  .task { display: flex; justify-content: space-between; align-items: center; padding: 11px 14px; border-radius: 14px; border: 1px solid #ececec; background: #fff; margin-bottom: 8px; font-size: 14px; }
  .task.done span { text-decoration: line-through; color: #a1a1aa; }
</style>
</head>
<body>
<div class="wrap">
  <h1>${safeTitle}</h1>
  <p class="sub">Interactive Focus Workspace (Demo showcase — connect DeepSeek, Gemini, or OpenAI in Connect API to generate any bespoke app live)</p>
  <div class="panel">
    <div class="modes">
      <button class="mode active" data-min="25">Focus 25m</button>
      <button class="mode" data-min="5">Short Break 5m</button>
      <button class="mode" data-min="15">Long Break 15m</button>
    </div>
    <div class="clock" id="clock">25:00</div>
    <button class="btn primary" id="startBtn">Start</button>
    <button class="btn soft" id="resetBtn">Reset</button>
  </div>
  <form class="add" id="taskForm">
    <input id="taskInput" placeholder="Add a task to this workspace..." />
    <button class="btn primary" type="submit">Add</button>
  </form>
  <div id="list"></div>
</div>
<script>
  let total = 25 * 60, left = total, running = false, iv = null;
  let tasks = [{ id: 1, text: 'Define goal for this session', done: false }, { id: 2, text: 'Connect DeepSeek API key for unlimited live app generation', done: false }];
  function draw() {
    document.getElementById('clock').textContent = String(Math.floor(left/60)).padStart(2,'0') + ':' + String(left%60).padStart(2,'0');
  }
  document.querySelectorAll('.mode').forEach(b => b.addEventListener('click', () => {
    running = false; clearInterval(iv);
    document.getElementById('startBtn').textContent = 'Start';
    document.querySelectorAll('.mode').forEach(x => x.classList.toggle('active', x === b));
    total = Number(b.getAttribute('data-min')) * 60; left = total; draw();
  }));
  document.getElementById('startBtn').addEventListener('click', () => {
    running = !running;
    document.getElementById('startBtn').textContent = running ? 'Pause' : 'Start';
    if (running) iv = setInterval(() => { if (left > 0) { left--; draw(); } }, 1000);
    else clearInterval(iv);
  });
  document.getElementById('resetBtn').addEventListener('click', () => { running = false; clearInterval(iv); left = total; document.getElementById('startBtn').textContent = 'Start'; draw(); });
  function renderTasks() {
    const el = document.getElementById('list');
    el.innerHTML = tasks.map(t => '<div class="task ' + (t.done?'done':'') + '"><label style="display:flex;gap:10px;align-items:center;cursor:pointer"><input type="checkbox" ' + (t.done?'checked':'') + ' data-id="' + t.id + '" /><span>' + t.text.replace(/</g,'&lt;') + '</span></label><button style="border:none;background:none;color:#71717a;cursor:pointer" data-del="' + t.id + '">Remove</button></div>').join('');
    el.querySelectorAll('[data-id]').forEach(c => c.addEventListener('change', () => { const t = tasks.find(x => x.id === Number(c.getAttribute('data-id'))); if (t) t.done = !t.done; renderTasks(); }));
    el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { tasks = tasks.filter(x => x.id !== Number(b.getAttribute('data-del'))); renderTasks(); }));
  }
  document.getElementById('taskForm').addEventListener('submit', e => {
    e.preventDefault();
    const inp = document.getElementById('taskInput');
    if (!inp.value.trim()) return;
    tasks.push({ id: Date.now(), text: inp.value.trim(), done: false });
    inp.value = ''; renderTasks();
  });
  draw(); renderTasks();
</script>
</body>
</html>`;
}

export function buildDemoLiveAppHtml(
  prompt: string,
  skin: AdaptiveSkin,
  places: NormalizedPlace[] = [],
): string {
  if (skin === 'emergency') return buildEmergencyDemoHtml(prompt);
  if (skin === 'explore') return buildExploreDemoHtml(prompt, places);
  if (skin === 'procedure') return buildProcedureDemoHtml(prompt);
  return buildFocusDemoHtml(prompt);
}
