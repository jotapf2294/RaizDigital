import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { createBase } from '@/domain/base';
import { DIARIO_TIPOS, DIARIO_TIPO_LABELS, type DiarioTipo } from '@/domain/codes';
import type { DiarioCampo, PlantaInstancia } from '@/domain/entities';
import { MediaService } from '@/media/media-service';
import { useDatabase } from '../../context/DatabaseContext';
import { nowDateTimeLocal } from '../../lib/format';
import { haptic } from '../../lib/haptic';
import { Button } from '../../components/Button';
import { Field, controlClass } from '../../components/Field';
import { useToast } from '../../components/Toast';

export function DiaryForm({ hortaId, planta, onCancel, onSaved }: {
  hortaId: string;
  planta: PlantaInstancia;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const media = useMemo(() => new MediaService(repos.anexos), [repos.anexos]);
  const [tipo, setTipo] = useState<DiarioTipo>('observacao');
  const [dataEvento, setDataEvento] = useState(nowDateTimeLocal());
  const [titulo, setTitulo] = useState('');
  const [conteudo, setConteudo] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function choosePhotos(event: ChangeEvent<HTMLInputElement>): void {
    setPhotos([...(event.target.files ?? [])]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const date = new Date(dataEvento);
    if (!titulo.trim()) {
      setError('Indica um título.');
      return;
    }
    if (!dataEvento || Number.isNaN(date.getTime())) {
      setError('Indica uma data válida.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const entry: DiarioCampo = {
        ...createBase(),
        hortaId,
        canteiroId: planta.canteiroId,
        plantaInstanciaId: planta.id,
        dataEvento: date.toISOString(),
        tipo,
        titulo: titulo.trim(),
        conteudo: conteudo.trim(),
        climaJson: null
      };
      await repos.diarios.create(entry);
      let failedPhotos = 0;
      for (const file of photos) {
        try {
          await media.save({ entidadeTipo: 'diario_campo', entidadeId: entry.id, file, nomeOriginal: file.name });
        } catch {
          failedPhotos += 1;
        }
      }
      haptic(12);
      showToast(failedPhotos ? `Registo guardado; ${failedPhotos} foto(s) falharam.` : 'Registo do diário guardado.', failedPhotos ? 'info' : 'success');
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível guardar o registo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo">
          <select className={controlClass} value={tipo} onChange={event => setTipo(event.target.value as DiarioTipo)}>
            {DIARIO_TIPOS.map(value => <option key={value} value={value}>{DIARIO_TIPO_LABELS[value]}</option>)}
          </select>
        </Field>
        <Field label="Data e hora *"><input className={controlClass} type="datetime-local" value={dataEvento} onChange={event => setDataEvento(event.target.value)} /></Field>
      </div>
      <Field label="Título *"><input className={controlClass} value={titulo} onChange={event => setTitulo(event.target.value)} autoFocus placeholder="Ex.: Colheita de 3 tomates" /></Field>
      <Field label="Notas"><textarea className={controlClass} rows={4} value={conteudo} onChange={event => setConteudo(event.target.value)} placeholder="Observações, tratamento, quantidade colhida…" /></Field>
      <Field label="Fotografias" hint="São comprimidas antes de guardar.">
        <input className={controlClass} type="file" accept="image/*" multiple onChange={choosePhotos} />
      </Field>
      {photos.length ? <p className="text-xs text-rd-muted">{photos.length} foto(s) selecionada(s).</p> : null}
      {error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : 'Guardar registo'}</Button>
      </div>
    </form>
  );
}
