const state = { data: null, filter: "", statusFilter: "all", sort: "priority" };
const PRIORITY = { blocked: 0, draft: 1, stale: 2, ready: 3, active: 4, merged: 5, closed: 6 };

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
      state.data = { latest: d.latest, statuses: d.statuses, forkStatuses: d.forkStatuses, historyCount: (state.data?.historyCount ?? 0) + 1 };
    } else {
      state.data = { latest: null, statuses: {}, forkStatuses: [], historyCount: state.data?.historyCount ?? 0, error: d.error };
    }
  } catch (e) {
    state.data = { latest: null, statuses: {}, forkStatuses: [], historyCount: state.data?.historyCount ?? 0, error: String(e) };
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

function forkStatuses(d) {
  if (!d?.latest) return [];
  if (d.forkStatuses && d.forkStatuses.length) return d.forkStatuses;
  return d.latest.forkStatuses ?? [];
}

function render() {
  const d = state.data;
  const latest = d?.latest;
  const st = statuses(d);
  const fst = forkStatuses(d);
  const prs = latest?.prs ?? [];
  const forks = latest?.forks ?? [];
  const warnings = [...(d?.warnings ?? []), ...(latest?.errors ?? []), ...(d?.error ? [d.error] : [])];
  const errors = [...new Set(warnings)];

  document.getElementById("lastScan").textContent = latest?.scannedAt ? `Last scan: ${new Date(latest.scannedAt).toLocaleString()}` : "No scan yet";

  const counts = { ready:0, blocked:0, draft:0, stale:0, merged:0, closed:0, active:0 };
  for (const p of prs) { const s = st[p.number]?.status ?? "blocked"; counts[s] = (counts[s] ?? 0) + 1; }
  for (const f of forks) { const s = fst[forks.indexOf(f)]?.status ?? "active"; counts[s] = (counts[s] ?? 0) + 1; }
  document.getElementById("summary").innerHTML = `
    <div class="stat"><div class="n">${prs.length}</div><div class="l">PRs</div></div>
    <div class="stat"><div class="n">${forks.length}</div><div class="l">Forks</div></div>
    <div class="stat"><div class="n">${counts.ready}</div><div class="l">Ready</div></div>
    <div class="stat"><div class="n">${counts.blocked}</div><div class="l">Blocked</div></div>
    <div class="stat"><div class="n">${counts.draft}</div><div class="l">Drafts</div></div>
    <div class="stat"><div class="n">${counts.stale}</div><div class="l">Stale</div></div>
  `;

  document.getElementById("errors").innerHTML = errors.map(e => `<div class="error">⚠ ${escapeHtml(e)}</div>`).join("");

  let items = [
    ...prs.map(p => ({ kind: "pr", pr: p, st: st[p.number] })),
    ...forks.map((f, i) => ({ kind: "fork", fork: f, st: fst[i] })),
  ];
  if (state.statusFilter !== "all") items = items.filter(i => (i.st?.status ?? "blocked") === state.statusFilter);
  const q = state.filter.trim().toLowerCase();
  if (q) items = items.filter(i => {
    const hay = i.kind === "pr" ? `${i.pr.title} ${i.pr.author} ${i.st?.statusLine ?? ""}` : `${i.fork.name} ${i.fork.owner} ${i.st?.statusLine ?? ""}`;
    return hay.toLowerCase().includes(q);
  });

  const sortFn = {
    priority: (a,b) => (PRIORITY[a.st?.status] ?? 9) - (PRIORITY[b.st?.status] ?? 9),
    age: (a,b) => (b.st?.ageDays ?? b.st?.idleDays ?? -1) - (a.st?.ageDays ?? a.st?.idleDays ?? -1),
    idle: (a,b) => (b.st?.idleDays ?? -1) - (a.st?.idleDays ?? -1),
    number: (a,b) => (b.pr?.number ?? 0) - (a.pr?.number ?? 0),
  }[state.sort];
  items.sort(sortFn);

  const list = document.getElementById("list");
  if (!items.length) {
    list.innerHTML = `<div class="empty">${(prs.length || forks.length) ? "No items match the current filters." : "No scan data yet. Click “Scan now”."}</div>`;
  } else {
    list.innerHTML = items.map(item => {
      const status = item.st?.status ?? "blocked";
      if (item.kind === "pr") {
        const pr = item.pr, st2 = item.st;
        return `<div class="item">
          <span class="badge ${status}">${status}</span>
          <div>
            <div class="title"><a href="${escapeHtml(pr.url)}" target="_blank" rel="noopener">#${pr.number} ${escapeHtml(pr.title)}</a></div>
            <div class="status">${escapeHtml(st2?.statusLine ?? "—")}</div>
            <div class="action">→ ${escapeHtml(st2?.nextAction ?? "—")}</div>
          </div>
          <div class="meta">@${escapeHtml(pr.author)}<br>${escapeHtml(pr.headRefName)} → ${escapeHtml(pr.baseRefName)}</div>
        </div>`;
      }
      const f = item.fork, st2 = item.st;
      return `<div class="item">
        <span class="badge ${status}">fork</span>
        <div>
          <div class="title"><a href="${escapeHtml(f.url)}" target="_blank" rel="noopener">${escapeHtml(f.owner)}/${escapeHtml(f.name)}</a></div>
          <div class="status">${escapeHtml(st2?.statusLine ?? "—")}</div>
          <div class="action">→ ${escapeHtml(st2?.nextAction ?? "—")}</div>
        </div>
        <div class="meta">fork</div>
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
