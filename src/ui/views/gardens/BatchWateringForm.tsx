import { useState, type FormEvent } from 'react';
import { createBase } from '@/domain/base';
import { METODOS_REGA, METODO_REGA_LABELS, type MetodoRega } from '@/domain/codes';
import type { Canteiro, EventoRega, Horta, PlantaInstancia } from '@/domain/entities';
import { useDatabase } from '../../context/DatabaseContext';
import { nowDateTimeLocal, parseNumber } from '../../lib/format';
import { haptic } from '../../lib/haptic';
import { Button } from '../../components/Button';
import { Field, controlClass } from '../../components/Field';
import { useToast } from '../../components/Toast';

export function BatchWateringForm({ horta, canteiros, plantas, onCancel, onSaved }: {
  horta: Horta;
  canteiros: Canteiro[];
  plantas: PlantaInstancia[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [scope, setScope] = useState<'horta' | string>('horta');
  const [dataEvento, setDataEvento] = useState(nowDateTimeLocal());
  const [litros, setLitros] = useState('1');
  const [metodo, setMetodo] = useState<MetodoRega>('regador');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const scopedPlants = plantas.filter(planta => planta.estado === 'ativa' && (scope === 'horta' || planta.canteiroId === scope));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const liters = parseNumber(litros);
    const date = new Date(dataEvento);
    if (!dataEvento || Number.isNaN(date.getTime())) {
      setError('Indica uma data válida.');
      return;
    }
    if (liters === null || liters <= 0) {
      setError('Indica os litros por planta.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const at = date.toISOString();
      const events: EventoRega[] = scopedPlants.length
        ? scopedPlants.map(planta => ({
          ...createBase(),
          hortaId: horta.id,
          canteiroId: planta.canteiroId,
          plantaInstanciaId: planta.id,
          dataEvento: at,
          litros: liters,
          metodo,
          duracaoMin: null,
          notas: notas.trim() || 'Rega em lote'
        }))
        : [{
          ...createBase(),
          hortaId: horta.id,
          canteiroId: scope === 'horta' ? null : scope,
          plantaInstanciaId: null,
          dataEvento: at,
          litros: liters,
          metodo,
          duracaoMin: null,
          notas: notas.trim() || 'Rega em lote'
        }];
      await repos.eventosRega.createMany(events);
      haptic(12);
      showToast(`${events.length} registo(s) de rega criados numa transação.`, 'success');
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível registar a rega em lote.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Aplicar a">
        <select className={controlClass} value={scope} onChange={event => setScope(event.target.value)}>
          <option value="horta">Toda a horta</option>
          {canteiros.map(canteiro => <option key={canteiro.id} value={canteiro.id}>{canteiro.nome}</option>)}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Data e hora *"><input className={controlClass} type="datetime-local" value={dataEvento} onChange={event => setDataEvento(event.target.value)} /></Field>
        <Field label="Litros por planta *"><input className={controlClass} type="number" min="0.1" step="0.1" value={litros} onChange={event => setLitros(event.target.value)} /></Field>
      </div>
      <Field label="Método">
        <select className={controlClass} value={metodo} onChange={event => setMetodo(event.target.value as MetodoRega)}>
          {METODOS_REGA.map(value => <option key={value} value={value}>{METODO_REGA_LABELS[value]}</option>)}
        </select>
      </Field>
      <Field label="Notas"><textarea className={controlClass} rows={3} value={notas} onChange={event => setNotas(event.target.value)} /></Field>
      <p className="rounded-lg bg-black/20 px-3 py-2 text-xs text-rd-muted">
        {scopedPlants.length ? `${scopedPlants.length} planta(s) ativa(s) vão receber um registo individual.` : 'Não há plantas ativas neste âmbito; será criado um registo único para o local.'}
      </p>
      {error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : 'Registar em lote'}</Button>
      </div>
    </form>
  );
}
