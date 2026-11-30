import { backupStatus } from "@/lib/backup";
import { db } from "@/lib/db";
import { ActionForm, Submit } from "@/components/ActionForm";
import { runBackupNowAction } from "@/lib/actions/admin";

export default async function AdminBackups() {
  const st = backupStatus();
  const runs = await db.jobRun.findMany({ where: { key: { startsWith: "backup:" } }, orderBy: { startedAt: "desc" }, take: 10 });
  return (
    <>
      <h1>Backups</h1>
      <div className="card">
        <p style={{ marginTop: 0 }}>
          {st.postgres
            ? "Database is Postgres: backups are handled by the database host (encrypted, point-in-time, 30+ days). Check the host's dashboard."
            : <>Daily encrypted backup at 3:00 AM · AES-256-GCM · kept {st.retentionDays} days · folder <code>{st.dir}</code></>}
        </p>
        {!st.encrypted && !st.postgres && <div className="alert error">BACKUP_KEY is not set, so no backups are being written. Set a 64-character hex key in the server environment and keep a copy somewhere safe — without it backups can&apos;t be restored.</div>}
        <ActionForm action={runBackupNowAction} className="inline-form">
          <Submit className="btn sm secondary" pendingText="Backing up…">Back up now</Submit>
        </ActionForm>
      </div>
      <h2>Backup files ({st.files.length})</h2>
      <table className="data">
        <thead><tr><th>File</th><th>Size</th><th>Created</th></tr></thead>
        <tbody>
          {st.files.map((f) => <tr key={f.name}><td><code>{f.name}</code></td><td>{Math.round(f.bytes / 1024)} KB</td><td>{f.at.toLocaleString()}</td></tr>)}
          {st.files.length === 0 && <tr><td colSpan={3} className="muted">No backups yet.</td></tr>}
        </tbody>
      </table>
      <h2>Recent runs</h2>
      <table className="data">
        <thead><tr><th>Day</th><th>Result</th></tr></thead>
        <tbody>{runs.map((r) => <tr key={r.id}><td>{r.key.slice(7)}</td><td className="muted">{r.result ?? "running"}</td></tr>)}</tbody>
      </table>
      <h2>Restore procedure</h2>
      <ol className="card" style={{ paddingLeft: 32 }}>
        <li>Stop the app.</li>
        <li>Decrypt: <code>BACKUP_KEY=… node scripts/restore-backup.mjs backups/&lt;file&gt;.db.enc restored.db</code></li>
        <li>Check it opens (e.g. <code>sqlite3 restored.db &quot;select count(*) from User&quot;</code>).</li>
        <li>Rename the current database (keep it), put <code>restored.db</code> in its place, start the app.</li>
        <li>Record the restore in the audit log / incident notes. Full steps: docs/OPERATIONS.md.</li>
      </ol>
    </>
  );
}
