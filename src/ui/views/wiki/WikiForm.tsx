import { useState, type FormEvent } from 'react';
import { createBase } from '@/domain/base';
import type { WikiPlanta } from '@/domain/entities';
import { WIKI_TEMPLATES } from '@/domain/wiki-templates';
import { useDatabase } from '../../context/DatabaseContext';
import { Button } from '../../components/Button';
import { Field, controlClass } from '../../components/Field';
import { useToast } from '../../components/Toast';
import { haptic } from '../../lib/haptic';

type WikiDraft = Omit<WikiPlanta, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'searchTokens'>;

const EMPTY_DRAFT: WikiDraft = {
  nomeComum: '',
  nomeCientifico: null,
  familia: null,
  categoria: null,
  ciclo: null,
  descricao: '',
  epocaSementeira: null,
  epocaPlantacao: null,
  espacamento: null,
  luz: null,
  rega: null,
  solo: null,
  ph: null,
  faseLunarIdeal: null,
  faseLunarSementeira: null,
  faseLunarPoda: null,
  faseLunarColheita: null,
  adubacaoRecomendada: null,
  germinacao: null,
  diasAteColheita: null,
  companheirismo: null,
  pragas: [],
  tags: [],
  fontes: []
};

function parseList(value: string): string[] {
  return value.split(/[,\n]/).map(item => item.trim()).filter(Boolean);
}

function nullable(value: string): string | null {
  return value.trim() ? value.trim() : null;
}

function draftFromPlant(plant: WikiPlanta): WikiDraft {
  return {
    nomeComum: plant.nomeComum,
    nomeCientifico: plant.nomeCientifico,
    familia: plant.familia,
    categoria: plant.categoria,
    ciclo: plant.ciclo,
    descricao: plant.descricao,
    epocaSementeira: plant.epocaSementeira,
    epocaPlantacao: plant.epocaPlantacao,
    espacamento: plant.espacamento,
    luz: plant.luz,
    rega: plant.rega,
    solo: plant.solo,
    ph: plant.ph,
    faseLunarIdeal: plant.faseLunarIdeal,
    faseLunarSementeira: plant.faseLunarSementeira ?? plant.faseLunarIdeal,
    faseLunarPoda: plant.faseLunarPoda ?? null,
    faseLunarColheita: plant.faseLunarColheita ?? null,
    adubacaoRecomendada: plant.adubacaoRecomendada,
    germinacao: plant.germinacao,
    diasAteColheita: plant.diasAteColheita,
    companheirismo: plant.companheirismo,
    pragas: plant.pragas,
    tags: plant.tags,
    fontes: plant.fontes
  };
}

export function WikiForm({ plant, onCancel, onSaved }: { plant: WikiPlanta | null; onCancel: () => void; onSaved: (plant: WikiPlanta) => void }) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [draft, setDraft] = useState<WikiDraft>(() => plant ? draftFromPlant(plant) : { ...EMPTY_DRAFT });
  const [tagsText, setTagsText] = useState((plant?.tags ?? []).join(', '));
  const [pragasText, setPragasText] = useState((plant?.pragas ?? []).join(', '));
  const [fontesText, setFontesText] = useState((plant?.fontes ?? []).join('\n'));
  const [templateId, setTemplateId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function setField<K extends keyof WikiDraft>(key: K, value: WikiDraft[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }

  function applyTemplate(id: string) {
    setTemplateId(id);
    const template = WIKI_TEMPLATES.find(item => item.id === id);
    if (!template) return;
    const values = template.values as Partial<WikiDraft>;
    setDraft(current => ({ ...EMPTY_DRAFT, ...values, nomeComum: current.nomeComum }));
    setTagsText(template.values.tags?.join(', ') ?? '');
    setPragasText(template.values.pragas?.join(', ') ?? '');
    setFontesText(template.values.fontes?.join('\n') ?? '');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.nomeComum.trim()) {
      setError('Indica o nome comum.');
      return;
    }
    if (draft.diasAteColheita !== null && (!Number.isInteger(draft.diasAteColheita) || draft.diasAteColheita < 0)) {
      setError('Os dias até à colheita têm de ser um inteiro não negativo.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const entity: WikiPlanta = {
        ...(plant ?? createBase()),
        ...draft,
        faseLunarIdeal: draft.faseLunarSementeira ?? draft.faseLunarIdeal,
        nomeComum: draft.nomeComum.trim(),
        descricao: draft.descricao.trim(),
        tags: parseList(tagsText),
        pragas: parseList(pragasText),
        fontes: parseList(fontesText)
      };
      const saved = await repos.wiki.saveWithRevision(entity, 'local', plant ? 'Edição na Wiki' : 'Criação na Wiki');
      haptic(12);
      showToast('Ficha da Wiki guardada.', 'success');
      onSaved(saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível guardar a ficha.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      {!plant ? (
        <Field label="Template de ficha" hint="Preenche valores iniciais que podes ajustar.">
          <select className={controlClass} value={templateId} onChange={event => applyTemplate(event.target.value)}>
            <option value="">Ficha em branco</option>
            {WIKI_TEMPLATES.map(template => <option key={template.id} value={template.id}>{template.nome} · {template.descricao}</option>)}
          </select>
        </Field>
      ) : null}

      <section className="grid gap-4">
        <h3 className="text-xs font-black uppercase tracking-[0.16em] text-rd-muted">Identificação</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome comum *"><input className={controlClass} value={draft.nomeComum} onChange={event => setField('nomeComum', event.target.value)} autoFocus /></Field>
          <Field label="Nome científico"><input className={controlClass} value={draft.nomeCientifico ?? ''} onChange={event => setField('nomeCientifico', nullable(event.target.value))} /></Field>
          <Field label="Família"><input className={controlClass} value={draft.familia ?? ''} onChange={event => setField('familia', nullable(event.target.value))} /></Field>
          <Field label="Categoria"><input className={controlClass} value={draft.categoria ?? ''} onChange={event => setField('categoria', nullable(event.target.value))} placeholder="Hortícola, árvore, fungo…" /></Field>
          <Field label="Ciclo"><input className={controlClass} value={draft.ciclo ?? ''} onChange={event => setField('ciclo', nullable(event.target.value))} placeholder="Anual, perene…" /></Field>
          <Field label="Tags" hint="Separadas por vírgulas."><input className={controlClass} value={tagsText} onChange={event => setTagsText(event.target.value)} /></Field>
        </div>
      </section>

      <section className="grid gap-4">
        <h3 className="text-xs font-black uppercase tracking-[0.16em] text-rd-muted">Cultivo</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fase lunar · sementeira"><input className={controlClass} value={draft.faseLunarSementeira ?? ''} onChange={event => setField('faseLunarSementeira', nullable(event.target.value))} placeholder="Lua crescente…" /></Field>
          <Field label="Fase lunar · poda"><input className={controlClass} value={draft.faseLunarPoda ?? ''} onChange={event => setField('faseLunarPoda', nullable(event.target.value))} placeholder="Lua minguante…" /></Field>
          <Field label="Fase lunar · colheita"><input className={controlClass} value={draft.faseLunarColheita ?? ''} onChange={event => setField('faseLunarColheita', nullable(event.target.value))} placeholder="Lua cheia…" /></Field>
          <Field label="Luz"><input className={controlClass} value={draft.luz ?? ''} onChange={event => setField('luz', nullable(event.target.value))} /></Field>
          <Field label="Solo / pH">
            <div className="grid grid-cols-[minmax(0,1fr)_90px] gap-2">
              <input className={controlClass} value={draft.solo ?? ''} onChange={event => setField('solo', nullable(event.target.value))} placeholder="Solo" />
              <input className={controlClass} aria-label="pH" value={draft.ph ?? ''} onChange={event => setField('ph', nullable(event.target.value))} placeholder="pH" />
            </div>
          </Field>
          <Field label="Rega base"><input className={controlClass} value={draft.rega ?? ''} onChange={event => setField('rega', nullable(event.target.value))} /></Field>
          <Field label="Adubação recomendada"><input className={controlClass} value={draft.adubacaoRecomendada ?? ''} onChange={event => setField('adubacaoRecomendada', nullable(event.target.value))} /></Field>
          <Field label="Espaçamento"><input className={controlClass} value={draft.espacamento ?? ''} onChange={event => setField('espacamento', nullable(event.target.value))} /></Field>
          <Field label="Germinação"><input className={controlClass} value={draft.germinacao ?? ''} onChange={event => setField('germinacao', nullable(event.target.value))} placeholder="Ex.: 7-14 dias" /></Field>
          <Field label="Dias até à colheita">
            <input
              className={controlClass}
              type="number"
              min="0"
              step="1"
              value={draft.diasAteColheita ?? ''}
              onChange={event => setField('diasAteColheita', event.target.value === '' ? null : Number(event.target.value))}
            />
          </Field>
          <Field label="Época de sementeira"><input className={controlClass} value={draft.epocaSementeira ?? ''} onChange={event => setField('epocaSementeira', nullable(event.target.value))} /></Field>
          <Field label="Época de plantação"><input className={controlClass} value={draft.epocaPlantacao ?? ''} onChange={event => setField('epocaPlantacao', nullable(event.target.value))} /></Field>
          <Field label="Companheirismo"><input className={controlClass} value={draft.companheirismo ?? ''} onChange={event => setField('companheirismo', nullable(event.target.value))} placeholder="Bons vizinhos / evitar" /></Field>
          <Field label="Pragas" hint="Separadas por vírgulas."><input className={controlClass} value={pragasText} onChange={event => setPragasText(event.target.value)} /></Field>
        </div>
      </section>

      <section className="grid gap-4">
        <h3 className="text-xs font-black uppercase tracking-[0.16em] text-rd-muted">Notas e fontes</h3>
        <Field label="Descrição"><textarea className={controlClass} rows={5} value={draft.descricao} onChange={event => setField('descricao', event.target.value)} /></Field>
        <Field label="Fontes" hint="Uma por linha ou separadas por vírgulas."><textarea className={controlClass} rows={3} value={fontesText} onChange={event => setFontesText(event.target.value)} /></Field>
      </section>

      {error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : plant ? 'Guardar alterações' : 'Criar ficha'}</Button>
      </div>
    </form>
  );
}
