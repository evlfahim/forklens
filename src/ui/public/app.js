const state = { data: null, filter: "", statusFilter: "all", sort: "priority" };
const PRIORITY = { blocked: 0, draft: 1, stale: 2, ready: 3, merged: 4, closed: 5 };

async function api(path, opts) {
  const r = await fetch(path, opts);
  return r.json();
}

async function load() {
  const d = await api("/api/data");
  state.data = d;
  render();
}

async function doScan() {
  const btn = document.getElementById("scanBtn");
  btn.disabled = true; btn.textContent = "Scanning…";
  try {
    const d = await api("/api/scan", { method: "POST" });
    if (d.latest) {
      state.data = { latest: d.latest, statuses: d.statuses, historyCount: (state.data?.historyCount ?? 0) + 1 };
    } else {
      state.data = { latest: null, statuses: {}, historyCount: state.data?.historyCount ?? 0, error: d.error };
    }
  } catch (e) {
    state.data = { latest: null, statuses: {}, historyCount: state.data?.historyCount ?? 0, error: String(e) };
  } finally {
    btn.disabled = false; btn.textContent = "Scan now";
    render();
  }
}

function statuses(d) {
  if (!d?.latest) return {};
  if (d.statuses && Object.keys(d.statuses).length) return d.statuses;
  return d.latest.statuses ?? {};
}

function render() {
  const d = state.data;
  const latest = d?.latest;
  const st = statuses(d);
  const prs = latest?.prs ?? [];
  const forks = latest?.forks ?? [];
  const warnings = [...(d?.warnings ?? []), ...(latest?.errors ?? []), ...(d?.error ? [d.error] : [])];
  const errors = [...new Set(warnings)];

  document.getElementById("lastScan").textContent = latest?.scannedAt ? `Last scan: ${new Date(latest.scannedAt).toLocaleString()}` : "No scan yet";

  // summary
  const counts = { ready:0, blocked:0, draft:0, stale:0, merged:0, closed:0 };
  for (const p of prs) {
    const s = st[p.number]?.status ?? "blocked";
    counts[s] = (counts[s] ?? 0) + 1;
  }
  document.getElementById("summary").innerHTML = `
    <div class="stat"><div class="n">${prs.length}</div><div class="l">PRs</div></div>
    <div class="stat"><div class="n">${forks.length}</div><div class="l">Forks</div></div>
    <div class="stat"><div class="n">${counts.ready}</div><div class="l">Ready</div></div>
    <div class="stat"><div class="n">${counts.blocked}</div><div class="l">Blocked</div></div>
    <div class="stat"><div class="n">${counts.draft}</div><div class="l">Drafts</div></div>
    <div class="stat"><div class="n">${counts.stale}</div><div class="l">Stale</div></div>
  `;

  // errors
  document.getElementById("errors").innerHTML = errors.map(e => `<div class="error">⚠ ${escapeHtml(e)}</div>`).join("");

  // list
  let items = prs.map(p => ({ pr: p, st: st[p.number] }));
  if (state.statusFilter !== "all") items = items.filter(i => (i.st?.status ?? "blocked") === state.statusFilter);
  const q = state.filter.trim().toLowerCase();
  if (q) items = items.filter(i => i.pr.title.toLowerCase().includes(q) || i.pr.author.toLowerCase().includes(q) || (i.st?.statusLine ?? "").toLowerCase().includes(q));

  const sortFn = {
    priority: (a,b) => (PRIORITY[a.st?.status] ?? 9) - (PRIORITY[b.st?.status] ?? 9),
    age: (a,b) => (b.st?.ageDays ?? -1) - (a.st?.ageDays ?? -1),
    idle: (a,b) => (b.st?.idleDays ?? -1) - (a.st?.idleDays ?? -1),
    number: (a,b) => b.pr.number - a.pr.number,
  }[state.sort];
  items.sort(sortFn);

  const list = document.getElementById("list");
  if (!items.length) {
    list.innerHTML = `<div class="empty">${prs.length ? "No PRs match the current filters." : "No scan data yet. Click “Scan now”."}</div>`;
  } else {
    list.innerHTML = items.map(({pr, st}) => {
      const status = st?.status ?? "blocked";
      return `<div class="item">
        <span class="badge ${status}">${status}</span>
        <div>
          <div class="title"><a href="${escapeHtml(pr.url)}" target="_blank" rel="noopener">#${pr.number} ${escapeHtml(pr.title)}</a></div>
          <div class="status">${escapeHtml(st?.statusLine ?? "—")}</div>
          <div class="action">→ ${escapeHtml(st?.nextAction ?? "—")}</div>
        </div>
        <div class="meta">@${escapeHtml(pr.author)}<br>${escapeHtml(pr.headRefName)} → ${escapeHtml(pr.baseRefName)}</div>
      </div>`;
    }).join("");
  }

  document.getElementById("footer").textContent = `${forks.length} fork(s) · ${d?.historyCount ?? 0} scan(s) in history`;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

document.getElementById("scanBtn").addEventListener("click", doScan);
document.getElementById("filter").addEventListener("input", e => { state.filter = e.target.value; render(); });
document.getElementById("statusFilter").addEventListener("change", e => { state.statusFilter = e.target.value; render(); });
document.getElementById("sort").addEventListener("change", e => { state.sort = e.target.value; render(); });

load();
