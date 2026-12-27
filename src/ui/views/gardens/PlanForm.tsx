import { useState, type FormEvent } from 'react';
import { createBase } from '@/domain/base';
import { PLANO_ADUBACAO_TIPOS, PLANO_ADUBACAO_TIPO_LABELS, type PlanoAdubacaoTipo } from '@/domain/codes';
import type { Canteiro, PlantaInstancia, PlanoAdubacao } from '@/domain/entities';
import { useDatabase } from '../../context/DatabaseContext';
import { parseNumber, todayDateInput } from '../../lib/format';
import { haptic } from '../../lib/haptic';
import { Button } from '../../components/Button';
import { Field, controlClass } from '../../components/Field';
import { useToast } from '../../components/Toast';

export function PlanForm({ hortaId, canteiros, plantas, onCancel, onSaved }: {
  hortaId: string;
  canteiros: Canteiro[];
  plantas: PlantaInstancia[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [scope, setScope] = useState<'horta' | 'canteiro' | 'planta'>('horta');
  const [scopeId, setScopeId] = useState('');
  const [tipo, setTipo] = useState<PlanoAdubacaoTipo>('organica');
  const [produto, setProduto] = useState('Composto');
  const [dose, setDose] = useState('1');
  const [unidade, setUnidade] = useState('punhado');
  const [intervalDays, setIntervalDays] = useState('30');
  const [nextDueAt, setNextDueAt] = useState(todayDateInput());
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const quantity = parseNumber(dose);
    const interval = parseNumber(intervalDays);
    if (!produto.trim()) {
      setError('Indica o produto.');
      return;
    }
    if (quantity === null || quantity <= 0 || interval === null || !Number.isInteger(interval) || interval < 1) {
      setError('Indica dose e intervalo válidos.');
      return;
    }
    if (!nextDueAt || Number.isNaN(new Date(`${nextDueAt}T12:00:00`).getTime())) {
      setError('Indica a próxima data de aplicação.');
      return;
    }
    if (scope !== 'horta' && !scopeId) {
      setError('Escolhe o canteiro ou a planta.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const record: PlanoAdubacao = {
        ...createBase(),
        hortaId,
        canteiroId: scope === 'canteiro' ? scopeId : scope === 'planta' ? plantas.find(item => item.id === scopeId)?.canteiroId ?? null : null,
        plantaInstanciaId: scope === 'planta' ? scopeId : null,
        tipo,
        produto: produto.trim(),
        dose: quantity,
        unidade: unidade.trim() || 'unidade',
        intervalDays: interval,
        nextDueAt: new Date(`${nextDueAt}T12:00:00`).toISOString(),
        lastAppliedAt: null,
        ativo: true,
        notas: notas.trim() || null,
        updatedAt: new Date().toISOString()
      };
      await repos.planosAdubacao.create(record);
      haptic(12);
      showToast('Plano de adubação criado.', 'success');
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível guardar o plano.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Aplicar a">
          <select className={controlClass} value={scope} onChange={event => { setScope(event.target.value as typeof scope); setScopeId(''); }}>
            <option value="horta">Toda a horta</option>
            <option value="canteiro">Canteiro / vaso</option>
            <option value="planta">Planta</option>
          </select>
        </Field>
        {scope !== 'horta' ? (
          <Field label={scope === 'canteiro' ? 'Canteiro' : 'Planta'}>
            <select className={controlClass} value={scopeId} onChange={event => setScopeId(event.target.value)}>
              <option value="">Escolher…</option>
              {(scope === 'canteiro' ? canteiros : plantas).map(item => <option key={item.id} value={item.id}>{'nome' in item ? item.nome : item.nomeComum}</option>)}
            </select>
          </Field>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo">
          <select className={controlClass} value={tipo} onChange={event => setTipo(event.target.value as PlanoAdubacaoTipo)}>
            {PLANO_ADUBACAO_TIPOS.map(value => <option key={value} value={value}>{PLANO_ADUBACAO_TIPO_LABELS[value]}</option>)}
          </select>
        </Field>
        <Field label="Produto *"><input className={controlClass} value={produto} onChange={event => setProduto(event.target.value)} /></Field>
        <Field label="Dose *"><input className={controlClass} type="number" min="0.01" step="0.01" value={dose} onChange={event => setDose(event.target.value)} /></Field>
        <Field label="Unidade"><input className={controlClass} value={unidade} onChange={event => setUnidade(event.target.value)} /></Field>
        <Field label="Intervalo (dias) *"><input className={controlClass} type="number" min="1" step="1" value={intervalDays} onChange={event => setIntervalDays(event.target.value)} /></Field>
        <Field label="Próxima aplicação"><input className={controlClass} type="date" value={nextDueAt} onChange={event => setNextDueAt(event.target.value)} /></Field>
      </div>
      <Field label="Notas"><textarea className={controlClass} rows={2} value={notas} onChange={event => setNotas(event.target.value)} /></Field>
      {error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : 'Criar plano'}</Button>
      </div>
    </form>
  );
}
