import { useMemo, useState } from 'react';
import { requestPersistentStorage } from '@/db';
import { BackupService } from '@/backup/backup-service';
import { StorageQuotaError } from '@/domain/errors';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatBytes, formatDateTime } from '../lib/format';
import { Button } from '../components/Button';

export function BackupView() {
  const { db, repos, storage, refreshStorage } = useDatabase();
  const service = useMemo(() => new BackupService(db, repos.backups), [db, repos.backups]);
  const logs = useAsyncData(async () => {
    const [recent, outbox] = await Promise.all([repos.backups.listRecent(12), repos.outbox.countPending()]);
    return { recent, outbox };
  }, []);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);

  async function handleExport() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const artifact = await service.exportToJson();
      const url = URL.createObjectURL(new Blob([artifact.json], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = artifact.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(`Backup exportado: ${artifact.fileName} (${formatBytes(artifact.size)}).`);
      logs.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível exportar o backup.');
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    if (!file) {
      setError('Escolhe primeiro um ficheiro de backup.');
      return;
    }
    if (!confirm('Substituir todos os dados locais pelo conteúdo deste backup? Esta ação não pode ser desfeita sem outro backup.')) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await service.importFromJson(await file.text(), file.name);
      setMessage(`Backup restaurado: ${result.restored} registos. A aplicação vai recarregar.`);
      logs.reload();
      setTimeout(() => window.location.reload(), 900);
    } catch (reason) {
      if (reason instanceof StorageQuotaError) {
        setError(`${reason.message} Uso: ${formatBytes(reason.usage)} · Quota: ${formatBytes(reason.quota)}.`);
      } else {
        setError(reason instanceof Error ? reason.message : 'Não foi possível importar o backup.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePersist() {
    setBusy(true);
    setError(null);
    try {
      const granted = await requestPersistentStorage();
      await refreshStorage();
      setMessage(granted ? 'O navegador concedeu armazenamento persistente.' : 'O navegador não concedeu armazenamento persistente; mantém backups regulares.');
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
        <p className="mt-1 text-sm text-rd-muted">Exporta, restaura e acompanha o armazenamento local e a fila outbox.</p>
      </header>

      {message ? <div className="rounded-xl border border-rd-green/30 bg-rd-green/10 p-4 text-sm text-green-100">{message}</div> : null}
      {error ? <div className="rounded-xl border border-rd-danger/30 bg-rd-danger/10 p-4 text-sm text-red-200">{error}</div> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-xl border border-white/10 bg-rd-card/60 p-5">
          <h3 className="font-bold">Exportar</h3>
          <p className="mt-1 text-sm leading-6 text-rd-muted">Gera um JSON com todas as tabelas de domínio, revisões, anexos (Blob em base64) e outbox.</p>
          <Button className="mt-4" onClick={handleExport} disabled={busy}>{busy ? 'A preparar…' : 'Exportar backup'}</Button>
        </article>

        <article className="rounded-xl border border-white/10 bg-rd-card/60 p-5">
          <h3 className="font-bold">Importar</h3>
          <p className="mt-1 text-sm leading-6 text-rd-muted">O restauro substitui os dados atuais e é validado por checksum antes de escrever.</p>
          <input
            type="file"
            accept=".json,application/json"
            onChange={event => setFile(event.target.files?.[0] ?? null)}
            className="mt-4 block w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-rd-muted file:mr-3 file:rounded-md file:border-0 file:bg-rd-primary file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
          />
          <Button variant="secondary" className="mt-3" onClick={handleImport} disabled={busy || !file}>{busy ? 'A restaurar…' : 'Restaurar backup'}</Button>
        </article>
      </div>

      <article className="rounded-xl border border-white/10 bg-rd-card/60 p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <h3 className="font-bold">Armazenamento</h3>
            <p className="mt-1 text-sm text-rd-muted">
              {storage.persisted ? 'Persistente: o navegador não deve despejar estes dados automaticamente.' : 'Ainda não persistente: o navegador pode libertar espaço sob pressão.'}
            </p>
            <p className="mt-1 text-xs text-rd-muted">
              Uso: {formatBytes(storage.usage)} · Quota: {formatBytes(storage.quota)}
            </p>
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
            </div>
          )) : <p className="text-sm text-rd-muted">{logs.loading ? 'A ler o histórico…' : 'Ainda não há backups registados.'}</p>}
        </div>
      </article>
    </section>
  );
}
