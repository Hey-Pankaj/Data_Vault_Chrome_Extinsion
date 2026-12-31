import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileJson,
  Lock,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  exportVaultBackup,
  importVaultBackup,
  parseAndInspectBackup,
  previewDecryptedBackup,
  type DecryptedBackupPreview,
  type InspectedBackupInfo,
} from '../services';
import type { BackupImportMode, BackupImportSummary } from '../types';

interface BackupRestorePageProps {
  onRefreshVault: () => Promise<void>;
  onNotify: (msg: string, variant?: 'success' | 'error' | 'info') => void;
}

export function BackupRestorePage({ onRefreshVault, onNotify }: BackupRestorePageProps) {
  const [encryptExport, setEncryptExport] = useState(true);
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [exportConfirm, setExportConfirm] = useState('');
  const [includeSettings, setIncludeSettings] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const [rawBackupText, setRawBackupText] = useState('');
  const [fileName, setFileName] = useState('');
  const [inspected, setInspected] = useState<InspectedBackupInfo | null>(null);
  const [decryptedPreview, setDecryptedPreview] = useState<DecryptedBackupPreview | null>(null);
  const [importPassphrase, setImportPassphrase] = useState('');
  const [importMode, setImportMode] = useState<BackupImportMode>('merge');
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<BackupImportSummary | null>(null);

  const handleExport = async (e: FormEvent) => {
    e.preventDefault();
    setExportError(null);

    if (encryptExport) {
      if (exportPassphrase.trim().length < 6) {
        setExportError('Encryption passphrase must be at least 6 characters.');
        return;
      }
      if (exportPassphrase !== exportConfirm) {
        setExportError('Backup passphrases do not match.');
        return;
      }
    }

    setExporting(true);
    try {
      const backupObj = await exportVaultBackup({
        encrypted: encryptExport,
        passphrase: exportPassphrase,
        includeSettings,
      });

      const blob = new Blob([JSON.stringify(backupObj, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = encryptExport
        ? `vaultx-encrypted-backup-${stamp}.json`
        : `vaultx-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setExportPassphrase('');
      setExportConfirm('');
      onNotify(
        encryptExport ? 'Encrypted JSON backup downloaded.' : 'Plain JSON backup downloaded.',
        'success',
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportSummary(null);
    setInspected(null);
    setDecryptedPreview(null);
    setConfirmOverwrite(false);

    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    try {
      const text = await file.text();
      const { info } = parseAndInspectBackup(text);
      setRawBackupText(text);
      setInspected(info);
      if (!info.encrypted) {
        setDecryptedPreview(await previewDecryptedBackup(text));
      }
    } catch (err) {
      setRawBackupText('');
      setImportError(err instanceof Error ? err.message : 'Could not parse selected backup file.');
    }
  };

  const handlePreviewEncrypted = async () => {
    if (!rawBackupText) return;
    setImportError(null);
    try {
      const preview = await previewDecryptedBackup(rawBackupText, importPassphrase);
      setDecryptedPreview(preview);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to preview encrypted backup.');
    }
  };

  const handleImport = async (e: FormEvent) => {
    e.preventDefault();
    if (!rawBackupText) return;
    if (importMode === 'replace' && !confirmOverwrite) {
      setImportError('Please confirm overwriting existing VaultX data before proceeding.');
      return;
    }

    setImportError(null);
    setImporting(true);
    try {
      const summary = await importVaultBackup({
        rawText: rawBackupText,
        mode: importMode,
        passphrase: importPassphrase,
      });
      setImportSummary(summary);
      setImportPassphrase('');
      setConfirmOverwrite(false);
      await onRefreshVault();
      onNotify('Backup restored successfully.', 'success');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-50">Backup &amp; Restore</h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Export Zod-validated, AES-256-GCM encrypted or plain JSON backups with import preview and
          rollback recovery.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Export Card */}
        <form onSubmit={handleExport} className="pdv-card space-y-4 rounded-2xl p-5">
          <div className="flex items-center gap-2.5 border-b border-zinc-800 pb-3">
            <Download className="h-5 w-5 text-violet-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Export Backup</h3>
              <p className="text-xs text-zinc-400">
                Includes all profiles, fields, categories, and snippets.
              </p>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-3.5">
            <input
              type="checkbox"
              checked={encryptExport}
              onChange={(e) => setEncryptExport(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-violet-500"
            />
            <div>
              <p className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                <Lock className="h-3.5 w-3.5 text-violet-400" />
                Encrypt backup with passphrase (Recommended)
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                PBKDF2-SHA256 (250,000 iterations) + AES-256-GCM encryption.
              </p>
            </div>
          </label>

          {encryptExport ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Backup Passphrase
                </label>
                <input
                  type="password"
                  value={exportPassphrase}
                  onChange={(e) => setExportPassphrase(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Confirm Passphrase
                </label>
                <input
                  type="password"
                  value={exportConfirm}
                  onChange={(e) => setExportConfirm(e.target.value)}
                  placeholder="Re-enter passphrase"
                  className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              Unencrypted backups store personal info in readable JSON. Keep the file safe.
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={includeSettings}
              onChange={(e) => setIncludeSettings(e.target.checked)}
              className="h-4 w-4 rounded accent-violet-500"
            />
            Include extension preferences and excluded domains
          </label>

          {exportError && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {exportError}
            </p>
          )}

          <button
            type="submit"
            disabled={exporting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {exporting ? 'Generating Backup...' : 'Download JSON Backup'}
          </button>
        </form>

        {/* Import / Restore Card */}
        <form onSubmit={handleImport} className="pdv-card space-y-4 rounded-2xl p-5">
          <div className="flex items-center gap-2.5 border-b border-zinc-800 pb-3">
            <Upload className="h-5 w-5 text-blue-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Import &amp; Restore</h3>
              <p className="text-xs text-zinc-400">
                Supports VaultX v2 and Personal Data Vault v1 backups with automatic rollback safety.
              </p>
            </div>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-700 bg-[#0b0b13] px-4 py-6 text-center transition hover:border-violet-500/50">
            <FileJson className="h-7 w-7 text-violet-400" />
            <span className="mt-2 text-xs font-medium text-zinc-200">
              {fileName || 'Choose a .json backup file'}
            </span>
            <span className="mt-0.5 text-[11px] text-zinc-500">
              Validated with Zod before modifying stored data
            </span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFilePick(e)}
              className="hidden"
            />
          </label>

          {inspected && (
            <div className="rounded-xl border border-zinc-800 bg-[#0b0b13] p-3.5 text-xs">
              <div className="flex items-center gap-2 text-zinc-100">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>
                  {inspected.encrypted
                    ? 'Encrypted Backup (AES-256-GCM)'
                    : 'Validated Plain Backup'}
                </span>
              </div>
              {inspected.exportedAt && (
                <p className="mt-1 text-[11px] text-zinc-400">
                  Exported: {new Date(inspected.exportedAt).toLocaleString()}
                </p>
              )}
              {decryptedPreview && (
                <p className="mt-1.5 text-[11px] text-violet-200">
                  Import Preview: {decryptedPreview.profileCount} profile(s) ·{' '}
                  {decryptedPreview.fieldCount} populated fields · {decryptedPreview.snippetCount}{' '}
                  snippets
                </p>
              )}
            </div>
          )}

          {inspected?.encrypted && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-zinc-300">
                Decryption Passphrase
              </label>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={importPassphrase}
                  onChange={(e) => setImportPassphrase(e.target.value)}
                  placeholder="Enter backup passphrase"
                  required
                  className="flex-1 rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handlePreviewEncrypted()}
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-[#12121e] px-3 py-2 text-xs text-zinc-200 hover:border-violet-500/40"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </button>
              </div>
            </div>
          )}

          {inspected && (
            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-zinc-300">Restore Mode</label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-zinc-800 bg-[#0b0b13] p-2.5 text-xs">
                  <input
                    type="radio"
                    name="restoreMode"
                    checked={importMode === 'merge'}
                    onChange={() => {
                      setImportMode('merge');
                      setConfirmOverwrite(false);
                    }}
                    className="mt-0.5 accent-violet-500"
                  />
                  <div>
                    <p className="font-medium text-zinc-100">Merge Safely</p>
                    <p className="text-[11px] text-zinc-400">Fill empty fields &amp; skip duplicates</p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-zinc-800 bg-[#0b0b13] p-2.5 text-xs">
                  <input
                    type="radio"
                    name="restoreMode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="mt-0.5 accent-violet-500"
                  />
                  <div>
                    <p className="font-medium text-zinc-100">Replace Vault</p>
                    <p className="text-[11px] text-zinc-400">Overwrite current profiles &amp; data</p>
                  </div>
                </label>
              </div>

              {importMode === 'replace' && (
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <input
                    type="checkbox"
                    checked={confirmOverwrite}
                    onChange={(e) => setConfirmOverwrite(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-amber-500"
                  />
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    I confirm overwriting all existing profiles, fields, and snippets with this
                    backup.
                  </span>
                </label>
              )}
            </div>
          )}

          {importError && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {importError}
            </p>
          )}

          {importSummary && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Restore complete ({importSummary.mode})
              </div>
              <p className="mt-1 text-[11px] text-emerald-200/80">
                Profiles added: {importSummary.profilesAdded} · Categories:{' '}
                {importSummary.categoriesAdded} · Fields added: {importSummary.fieldsAdded} ·
                Updated: {importSummary.fieldsUpdated} · Snippets: {importSummary.snippetsAdded} ·
                Duplicates skipped: {importSummary.duplicatesSkipped}
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={!inspected || importing}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-500/35 bg-blue-500/20 px-4 py-2.5 text-xs font-medium text-blue-100 transition hover:bg-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {importing ? 'Restoring...' : 'Restore Selected Backup'}
          </button>
        </form>
      </div>
    </div>
  );
}
