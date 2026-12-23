import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { requestPersistentStorage } from '@/db';
import { BackupService } from '@/backup/backup-service';
import type { BackupPreview, RestoreConflict, RestoreMode } from '@/backup/backup-format';
import { bytesToArrayBuffer } from '@/domain/blob';
import { StorageQuotaError } from '@/domain/errors';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatBytes, formatDateTime } from '../lib/format';
import { haptic } from '../lib/haptic';
import { Button } from '../components/Button';
import { useToast } from '../components/Toast';

function downloadZip(bytes: Uint8Array, fileName: string): void {
  const url = URL.createObjectURL(new Blob([bytesToArrayBuffer(bytes)], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function shareZip(bytes: Uint8Array, fileName: string): Promise<boolean> {
  if (typeof File === 'undefined') return false;
  const file = new File([bytesToArrayBuffer(bytes)], fileName, { type: 'application/zip' });
  if (!navigator.share || !navigator.canShare?.({ files: [file] })) return false;
  await navigator.share({ files: [file], title: 'Backup Raiz Digital' });
  return true;
}

export function BackupView() {
  const { db, repos, storage, refreshStorage } = useDatabase();
  const { showToast } = useToast();
  const service = useMemo(() => new BackupService(db, repos.backups), [db, repos.backups]);
  const logs = useAsyncData(async () => {
    const [recent, outbox] = await Promise.all([repos.backups.listRecent(12), repos.outbox.countPending()]);
    return { recent, outbox };
  }, []);
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [conflicts, setConflicts] = useState<RestoreConflict[]>([]);
  const [reloadSuggested, setReloadSuggested] = useState(false);

  const totalRecords = preview ? Object.values(preview.manifest.recordCounts).reduce((total, count) => total + count, 0) : 0;

  async function handleExport(share: boolean): Promise<void> {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const artifact = await service.exportToZip();
      if (share) {
        let shared = false;
        try {
          shared = await shareZip(artifact.bytes, artifact.fileName);
        } catch (reason) {
          if (reason instanceof DOMException && reason.name === 'AbortError') {
            logs.reload();
            await refreshStorage();
            return;
          }
        }
        if (!shared) downloadZip(artifact.bytes, artifact.fileName);
        setMessage(shared ? `Backup partilhado: ${artifact.fileName} (${formatBytes(artifact.size)}).` : `Partilha indisponível; ZIP descarregado: ${artifact.fileName} (${formatBytes(artifact.size)}).`);
      } else {
        downloadZip(artifact.bytes, artifact.fileName);
        setMessage(`Backup descarregado: ${artifact.fileName} (${formatBytes(artifact.size)}).`);
      }
      haptic(10);
      showToast('Backup preparado.', 'success');
      logs.reload();
      await refreshStorage();
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      setError(reason instanceof Error ? reason.message : 'Não foi possível exportar o backup.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    setConflicts([]);
    setReloadSuggested(false);
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const parsed = await service.previewBackup(data, file.name);
      setPreview(parsed);
      setMessage(`Backup validado: ${file.name}.`);
    } catch (reason) {
      setPreview(null);
      setError(reason instanceof Error ? reason.message : 'O ficheiro de backup é inválido.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(): Promise<void> {
    if (!preview) {
      setError('Escolhe e valida primeiro um ficheiro de backup.');
      return;
    }
    if (!confirm(mode === 'replace' ? 'Substituir todos os dados locais pelo backup?' : 'Aplicar o backup em modo merge seguro?')) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    setConflicts([]);
    try {
      const result = await service.restore(preview, mode);
      setConflicts(result.conflicts);
      setReloadSuggested(true);
      setMessage(
        `${mode === 'replace' ? 'Backup substituído' : 'Merge concluído'}: ${result.restored} inserido(s), ${result.merged} atualizado(s), ${result.skipped} ignorado(s), ${result.conflicts.length} conflito(s).`
      );
      haptic([12, 40, 12]);
      showToast('Restauro concluído.', 'success');
      setPreview(null);
      if (fileInput.current) fileInput.current.value = '';
      logs.reload();
      await refreshStorage();
    } catch (reason) {
      if (reason instanceof StorageQuotaError) {
        setError(`${reason.message} Uso: ${formatBytes(reason.usage)} · Quota: ${formatBytes(reason.quota)}.`);
      } else {
        setError(reason instanceof Error ? reason.message : 'Não foi possível restaurar o backup.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePersist(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const granted = await requestPersistentStorage();
      await refreshStorage();
      setMessage(granted ? 'O navegador concedeu armazenamento persistente.' : 'O navegador não concedeu armazenamento persistente; mantém backups regulares.');
      haptic(10);
      showToast(granted ? 'Armazenamento persistente ativo.' : 'Persistência não concedida.', granted ? 'success' : 'info');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível pedir armazenamento persistente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto grid max-w-5xl gap-5">
      <header>
        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">Proteção dos dados</p>
        <h2 className="mt-1 text-2xl font-black">Backup</h2>
        <p className="mt-1 text-sm text-rd-muted">ZIP completo com manifesto, checksums, media e restauro transacional.</p>
      </header>

      {message ? (
        <div className="flex flex-col justify-between gap-2 rounded-xl border border-rd-green/30 bg-rd-green/10 p-4 text-sm text-green-100 sm:flex-row sm:items-center">
          <span>{message}</span>
          {reloadSuggested ? <Button variant="secondary" onClick={() => window.location.reload()}>Recarregar app</Button> : null}
        </div>
      ) : null}
      {error ? <div className="rounded-xl border border-rd-danger/30 bg-rd-danger/10 p-4 text-sm text-red-200">{error}</div> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-xl border border-white/10 bg-rd-card/60 p-5">
          <h3 className="font-bold">Exportar</h3>
          <p className="mt-1 text-sm leading-6 text-rd-muted">Gera um ZIP com dump JSON normalizado, schemaVersion, contagens, checksums SHA-256 e pasta media/ com os Blobs.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => handleExport(false)} disabled={busy}>Descarregar ZIP</Button>
            <Button variant="secondary" onClick={() => handleExport(true)} disabled={busy}>Partilhar ZIP</Button>
          </div>
        </article>

        <article className="rounded-xl border border-white/10 bg-rd-card/60 p-5">
          <h3 className="font-bold">Importar</h3>
          <p className="mt-1 text-sm leading-6 text-rd-muted">Aceita ZIP desta versão e JSON antigo. O ficheiro é validado antes de qualquer escrita.</p>
          <input ref={fileInput} type="file" accept=".zip,.json,application/zip,application/json" onChange={handleFile} className="mt-4 block w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-rd-muted file:mr-3 file:rounded-md file:border-0 file:bg-rd-primary file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white" />
          {preview ? (
            <div className="mt-3 rounded-lg border border-rd-primary/30 bg-rd-primary/5 p-3 text-xs text-rd-muted">
              <p><strong className="text-rd-text">{preview.legacy ? 'Backup JSON antigo convertido' : 'Pré-visualização válida'}</strong> · {totalRecords} registo(s) · {preview.manifest.mediaFiles.length} ficheiro(s) de media</p>
              <p className="mt-1">Exportado em {formatDateTime(preview.manifest.exportedAt)} · esquema {preview.manifest.schemaVersion} · checksum {preview.manifest.checksum.slice(0, 12)}…</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {Object.entries(preview.manifest.recordCounts).filter(([, count]) => count > 0).map(([table, count]) => (
                  <span key={table} className="rounded-full bg-black/30 px-2 py-0.5 text-[10px]">{table}: {count}</span>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={mode} onChange={event => setMode(event.target.value as RestoreMode)}>
              <option value="merge">Merge seguro · UUIDv7 + updatedAt</option>
              <option value="replace">Substituir tudo</option>
            </select>
            <Button variant="secondary" onClick={handleRestore} disabled={busy || !preview}>Aplicar backup</Button>
          </div>
        </article>
      </div>

      {conflicts.length ? (
        <article className="rounded-xl border border-rd-warning/30 bg-rd-warning/5 p-4">
          <h3 className="text-sm font-bold text-rd-warning">Conflitos mantidos ({conflicts.length})</h3>
          <div className="mt-2 grid gap-1 text-xs text-rd-muted">
            {conflicts.slice(0, 10).map(conflict => <p key={`${conflict.table}:${conflict.id}`}>{conflict.table} · {conflict.id} · {conflict.reason}</p>)}
            {conflicts.length > 10 ? <p>E mais {conflicts.length - 10}…</p> : null}
          </div>
        </article>
      ) : null}

      <article className="rounded-xl border border-white/10 bg-rd-card/60 p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <h3 className="font-bold">Armazenamento</h3>
            <p className="mt-1 text-sm text-rd-muted">
              {storage.persisted ? 'Persistente: o navegador não deve despejar estes dados automaticamente.' : 'Ainda não persistente: o navegador pode libertar espaço sob pressão.'}
            </p>
            <p className="mt-1 text-xs text-rd-muted">Uso: {formatBytes(storage.usage)} · Quota: {formatBytes(storage.quota)}</p>
          </div>
          <Button variant="secondary" onClick={handlePersist} disabled={busy || storage.persisted}>
            {storage.persisted ? 'Armazenamento protegido' : 'Pedir armazenamento persistente'}
          </Button>
        </div>
      </article>

      <article className="rounded-xl border border-white/10 bg-rd-card/60 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-bold">Histórico de backups</h3>
            <p className="mt-1 text-xs text-rd-muted">{logs.data?.outbox ?? '…'} evento(s) pendentes na outbox.</p>
          </div>
          <Button variant="ghost" onClick={logs.reload}>Atualizar</Button>
        </div>
        <div className="mt-4 grid gap-2">
          {logs.data?.recent.length ? logs.data.recent.map(item => (
            <div key={item.id} className="rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="truncate">{item.ficheiroNome}</strong>
                <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase text-rd-muted">{item.estado}</span>
              </div>
              <p className="mt-1 text-xs text-rd-muted">{formatDateTime(item.createdAt)} · {formatBytes(item.tamanhoBytes)}</p>
              {item.erro ? <p className="mt-1 text-xs text-rd-warning">{item.erro}</p> : null}
            </div>
          )) : <p className="text-sm text-rd-muted">{logs.loading ? 'A ler o histórico…' : 'Ainda não há backups registados.'}</p>}
        </div>
      </article>
    </section>
  );
}
