import * as vscode from "vscode";

interface Core {
  scan: (opts?: { repo?: string; limit?: number }) => Promise<{ forks: unknown[]; prs: any[]; scannedAt: string; errors: string[] }>;
  classifyAll: (prs: any[], opts?: { staleDays?: number }) => { status: string; statusLine: string; nextAction: string; ageDays: number | null; idleDays: number | null }[];
  computeWarnings: (latest: any, opts?: { staleHours?: number }) => string[];
  defaultStorePath: (baseDir?: string) => string;
  recordScan: (filePath: string, scan: any, statuses?: Record<number, any>) => Promise<any>;
  getLatest: (filePath: string) => Promise<any>;
}

let statusBar: vscode.StatusBarItem;
let output: vscode.OutputChannel;
let lastScan: { prs: any[]; statuses: any[]; errors: string[] } | null = null;

async function loadCore(): Promise<Core> {
  try {
    return (await import("forklens")) as unknown as Core;
  } catch (e: any) {
    // Core dist missing — attempt a build once, then retry.
    output?.appendLine(`forklens core import failed (${e?.message ?? e}); attempting build…`);
    try {
      const { execSync } = await import("node:child_process");
      const path = await import("node:path");
      const root = path.resolve(__dirname, "..", "..");
      execSync("npm run build", { cwd: root, stdio: "inherit", shell: process.platform === "win32" ? "cmd.exe" : "/bin/sh" });
      return (await import("forklens")) as unknown as Core;
    } catch (e2: any) {
      throw new Error(`ForkLens core unavailable: ${e?.message ?? e} (build failed: ${e2?.message ?? e2})`);
    }
  }
}

function config() {
  const cfg = vscode.workspace.getConfiguration("forklens");
  return { repo: cfg.get<string>("repo") || undefined, staleDays: cfg.get<number>("staleDays") ?? 14 };
}

async function doScan(context: vscode.ExtensionContext): Promise<void> {
  const core = await loadCore();
  const { repo, staleDays } = config();
  const result = await core.scan({ repo, limit: 50 });
  const statuses = core.classifyAll(result.prs, { staleDays });
  const statusMap: Record<number, any> = {};
  result.prs.forEach((p, i) => { statusMap[p.number] = statuses[i]; });
  try {
    await core.recordScan(core.defaultStorePath(), result, statusMap);
  } catch (e: any) {
    output.appendLine(`store error: ${e?.message ?? e}`);
  }
  lastScan = { prs: result.prs, statuses, errors: result.errors };
  updateStatusBar();
  renderWebview(context);
  const open = result.prs.filter((p) => p.state === "open");
  const blocked = statuses.filter((s) => s.status === "blocked").length;
  const drafts = statuses.filter((s) => s.status === "draft").length;
  const stale = statuses.filter((s) => s.status === "stale").length;
  const msg = `ForkLens: ${open.length} open · ${blocked} blocked · ${drafts} draft · ${stale} stale`;
  if (result.errors.length) {
    vscode.window.showWarningMessage(`${msg} — ${result.errors.length} scan error(s)`, "Show").then((c) => { if (c) renderWebview(context); });
  } else {
    vscode.window.showInformationMessage(msg, "Show").then((c) => { if (c) renderWebview(context); });
  }
}

function updateStatusBar(): void {
  if (!lastScan) {
    statusBar.text = "$(git-pull-request) ForkLens: not scanned";
    statusBar.tooltip = "Run ForkLens: Scan forks & PRs";
    return;
  }
  const open = lastScan.prs.filter((p) => p.state === "open");
  const blocked = lastScan.statuses.filter((s) => s.status === "blocked").length;
  const drafts = lastScan.statuses.filter((s) => s.status === "draft").length;
  const stale = lastScan.statuses.filter((s) => s.status === "stale").length;
  statusBar.text = `$(git-pull-request) ForkLens: ${open.length} open · ${blocked} blocked · ${drafts} draft · ${stale} stale`;
  statusBar.tooltip = `${open.length} open PRs — click to open the dashboard`;
}

function renderWebview(context: vscode.ExtensionContext): void {
  const panel = vscode.window.createWebviewPanel("forklens", "ForkLens", vscode.ViewColumn.One, { enableScripts: false });
  panel.webview.html = webviewHtml(lastScan);
}

function webviewHtml(scan: { prs: any[]; statuses: any[]; errors: string[] } | null): string {
  const rows = scan
    ? scan.prs.map((p, i) => {
        const s = scan.statuses[i];
        return `<tr><td>#${p.number}</td><td>${escapeHtml(p.title)}</td><td>${escapeHtml(s.statusLine)}</td><td>${escapeHtml(s.nextAction)}</td></tr>`;
      }).join("")
    : `<tr><td colspan="4">No scan yet — run “ForkLens: Scan forks & PRs”.</td></tr>`;
  const errors = scan?.errors?.length
    ? `<div class="err">${scan.errors.map((e) => escapeHtml(e)).join("<br>")}</div>`
    : "";
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);padding:16px}
    table{width:100%;border-collapse:collapse;font-size:12px}
    td,th{border-bottom:1px solid var(--vscode-panel-border);padding:6px 8px;text-align:left;vertical-align:top}
    th{text-transform:uppercase;font-size:10px;opacity:.7}
    .err{color:var(--vscode-errorForeground);margin-bottom:12px}
  </style></head><body>
  <h2>ForkLens</h2>${errors}
  <table><thead><tr><th>#</th><th>Title</th><th>Status</th><th>Next action</th></tr></thead><tbody>${rows}</tbody></table>
  </body></html>`;
}

function escapeHtml(s: string): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  output = vscode.window.createOutputChannel("ForkLens");
  context.subscriptions.push(output);
  statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = "forklens.openDashboard";
  statusBar.show();
  context.subscriptions.push(statusBar);

  context.subscriptions.push(
    vscode.commands.registerCommand("forklens.scan", async () => {
      try { await doScan(context); }
      catch (e: any) { vscode.window.showErrorMessage(`ForkLens scan failed: ${e?.message ?? e}`); }
    }),
    vscode.commands.registerCommand("forklens.openDashboard", () => {
      if (!lastScan) { vscode.window.showInformationMessage("Run ForkLens: Scan forks & PRs first."); return; }
      renderWebview(context);
    })
  );

  // Best-effort initial scan; never blocks activation.
  doScan(context).catch((e) => output.appendLine(`initial scan failed: ${e?.message ?? e}`));
}

export function deactivate(): void {}
