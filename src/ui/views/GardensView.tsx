import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createBase } from '@/domain/base';
import {
  HORTA_TIPOS,
  HORTA_TIPO_LABELS,
  METODOS_REGA,
  METODO_REGA_LABELS,
  type HortaTipo,
  type MetodoRega
} from '@/domain/codes';
import type { Canteiro, EventoAdubacao, EventoRega, Horta, PlantaInstancia, PlanoAdubacao, WikiPlanta } from '@/domain/entities';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { cx } from '../lib/cx';
import { nowIso } from '@/domain/time';
import { type PlantaComFamilia } from '@/domain/crop-rotation';
import { formatDate, formatDateTime, nowDateTimeLocal, parseNumber, todayDateInput } from '../lib/format';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Field, controlClass } from '../components/Field';
import { Modal } from '../components/Modal';
import { RotationWarning } from '../components/RotationWarning';
import { SkeletonList } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { haptic } from '../lib/haptic';
import { BatchWateringForm } from './gardens/BatchWateringForm';
import { DiaryEntryCard } from './gardens/DiaryEntryCard';
import { DiaryForm } from './gardens/DiaryForm';
import { PlanForm } from './gardens/PlanForm';

const HORTA_ICONS: Record<HortaTipo, string> = {
  horta: '🌿',
  estufa: '🏡',
  varanda: '🪴',
  interior: '🪟',
  outro: '🌱'
};

type GardenDetailTab = 'resumo' | 'canteiros' | 'plantas' | 'regas' | 'adubacoes';

function valueOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function FormError({ error }: { error: string | null }) {
  return error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null;
}

function HortaForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: (id: string) => void }) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<HortaTipo>('horta');
  const [localizacao, setLocalizacao] = useState('');
  const [area, setArea] = useState('');
  const [descricao, setDescricao] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nome.trim()) {
      setError('Indica o nome da horta.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const horta: Horta = {
        ...createBase(),
        nome: nome.trim(),
        descricao: valueOrNull(descricao),
        localizacao: valueOrNull(localizacao),
        areaM2: parseNumber(area),
        tipo
      };
      await repos.hortas.create(horta);
      haptic(12);
      showToast('Horta criada.', 'success');
      onSaved(horta.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível criar a horta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Nome *">
        <input className={controlClass} value={nome} onChange={event => setNome(event.target.value)} autoFocus placeholder="Ex.: Horta da varanda" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo">
          <select className={controlClass} value={tipo} onChange={event => setTipo(event.target.value as HortaTipo)}>
            {HORTA_TIPOS.map(value => <option key={value} value={value}>{HORTA_TIPO_LABELS[value]}</option>)}
          </select>
        </Field>
        <Field label="Área (m²)">
          <input className={controlClass} type="number" min="0" step="0.1" value={area} onChange={event => setArea(event.target.value)} />
        </Field>
      </div>
      <Field label="Localização">
        <input className={controlClass} value={localizacao} onChange={event => setLocalizacao(event.target.value)} placeholder="Ex.: varanda sul" />
      </Field>
      <Field label="Descrição">
        <textarea className={controlClass} rows={3} value={descricao} onChange={event => setDescricao(event.target.value)} />
      </Field>
      <FormError error={error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A criar…' : 'Criar horta'}</Button>
      </div>
    </form>
  );
}

function CanteiroForm({ hortaId, canteiro, onCancel, onSaved }: { hortaId: string; canteiro?: Canteiro | null; onCancel: () => void; onSaved: () => void }) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [nome, setNome] = useState(canteiro?.nome ?? '');
  const [codigo, setCodigo] = useState(canteiro?.codigo ?? '');
  const [area, setArea] = useState(canteiro?.areaM2 !== null && canteiro?.areaM2 !== undefined ? String(canteiro.areaM2) : '');
  const [tipoSolo, setTipoSolo] = useState(canteiro?.tipoSolo ?? '');
  const [notas, setNotas] = useState(canteiro?.notas ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nome.trim()) {
      setError('Indica o nome do canteiro ou vaso.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next: Canteiro = canteiro
        ? { ...canteiro, nome: nome.trim(), codigo: valueOrNull(codigo), areaM2: parseNumber(area), tipoSolo: valueOrNull(tipoSolo), notas: valueOrNull(notas), updatedAt: new Date().toISOString() }
        : { ...createBase(), hortaId, nome: nome.trim(), codigo: valueOrNull(codigo), comprimentoM: null, larguraM: null, areaM2: parseNumber(area), orientacao: null, tipoSolo: valueOrNull(tipoSolo), notas: valueOrNull(notas) };
      if (canteiro) await repos.canteiros.update(next);
      else await repos.canteiros.create(next);
      haptic(12);
      showToast(canteiro ? 'Canteiro atualizado.' : 'Canteiro criado.', 'success');
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível guardar o canteiro.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Nome *"><input className={controlClass} value={nome} onChange={event => setNome(event.target.value)} autoFocus placeholder="Ex.: Canteiro norte ou vaso 3" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Código"><input className={controlClass} value={codigo} onChange={event => setCodigo(event.target.value)} placeholder="Ex.: CN-01" /></Field>
        <Field label="Área (m²)"><input className={controlClass} type="number" min="0" step="0.1" value={area} onChange={event => setArea(event.target.value)} /></Field>
      </div>
      <Field label="Tipo de solo / substrato"><input className={controlClass} value={tipoSolo} onChange={event => setTipoSolo(event.target.value)} placeholder="Ex.: franco-arenoso, substrato leve" /></Field>
      <Field label="Notas"><textarea className={controlClass} rows={3} value={notas} onChange={event => setNotas(event.target.value)} /></Field>
      <FormError error={error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : canteiro ? 'Guardar alterações' : 'Criar canteiro'}</Button>
      </div>
    </form>
  );
}

function PlantaForm({ canteiros, defaultCanteiroId, planta, wikiPlants, plantasHistorico, onCancel, onSaved }: {
  canteiros: Canteiro[];
  defaultCanteiroId?: string | null;
  planta?: PlantaInstancia | null;
  wikiPlants: WikiPlanta[];
  plantasHistorico: PlantaComFamilia[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [canteiroId, setCanteiroId] = useState(planta?.canteiroId ?? defaultCanteiroId ?? canteiros[0]?.id ?? '');
  const [wikiPlantaId, setWikiPlantaId] = useState(planta?.wikiPlantaId ?? '');
  const [nomeComum, setNomeComum] = useState(planta?.nomeComum ?? '');
  const [nomeCientifico, setNomeCientifico] = useState(planta?.nomeCientifico ?? '');
  const [variedade, setVariedade] = useState(planta?.variedade ?? '');
  const [quantidade, setQuantidade] = useState(String(planta?.quantidade ?? 1));
  const [dataSementeira, setDataSementeira] = useState(planta?.dataSementeira ?? '');
  const [dataPlantacao, setDataPlantacao] = useState(planta?.dataPlantacao ?? todayDateInput());
  const [notas, setNotas] = useState(planta?.notas ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const agora = new Date();
  const wikiSelected = wikiPlants.find(item => item.id === wikiPlantaId) ?? null;
  const plantasNoCanteiro = plantasHistorico.filter(p => p.canteiroId === canteiroId);

  function chooseWikiPlant(id: string) {
    setWikiPlantaId(id);
    const plant = wikiPlants.find(item => item.id === id);
    if (!plant) return;
    setNomeComum(plant.nomeComum);
    setNomeCientifico(plant.nomeCientifico ?? '');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const quantity = parseNumber(quantidade);
    if (!canteiroId) {
      setError('Escolhe um canteiro ou vaso.');
      return;
    }
    if (!nomeComum.trim()) {
      setError('Indica o nome da planta.');
      return;
    }
    if (quantity === null || !Number.isInteger(quantity) || quantity < 1) {
      setError('A quantidade tem de ser um inteiro positivo.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const record: PlantaInstancia = {
        ...(planta ?? createBase()),
        canteiroId,
        wikiPlantaId: wikiPlantaId || null,
        nomeComum: nomeComum.trim(),
        nomeCientifico: valueOrNull(nomeCientifico),
        variedade: valueOrNull(variedade),
        dataSementeira: valueOrNull(dataSementeira),
        dataPlantacao: valueOrNull(dataPlantacao),
        dataPrevistaColheita: planta?.dataPrevistaColheita ?? null,
        estado: planta?.estado ?? 'ativa',
        quantidade: quantity,
        notas: valueOrNull(notas),
        updatedAt: new Date().toISOString()
      };
      if (planta) await repos.plantas.update(record);
      else await repos.plantas.create(record);
      haptic(12);
      showToast(planta ? 'Planta atualizada.' : 'Planta adicionada à horta.', 'success');
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível guardar a planta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Canteiro / vaso *">
        <select className={controlClass} value={canteiroId} onChange={event => setCanteiroId(event.target.value)}>
          {canteiros.map(item => <option key={item.id} value={item.id}>{item.nome}{item.codigo ? ` · ${item.codigo}` : ''}</option>)}
        </select>
      </Field>
      <Field label="Ficha da Wiki" hint="Opcional. Ao escolher, preenche o nome comum e científico.">
        <select className={controlClass} value={wikiPlantaId} onChange={event => chooseWikiPlant(event.target.value)}>
          <option value="">Sem ficha da Wiki</option>
          {wikiPlants.map(plant => <option key={plant.id} value={plant.id}>{plant.nomeComum}{plant.familia ? ` · ${plant.familia}` : ''}</option>)}
        </select>
      </Field>

      {wikiSelected ? (
        <div className="rounded-xl border border-rd-primary/25 bg-rd-primary/5 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <strong className="block truncate text-sm">📖 {wikiSelected.nomeComum}</strong>
              <p className="truncate text-xs italic text-rd-muted">{wikiSelected.nomeCientifico || 'Sem nome científico'}</p>
            </div>
            <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold text-rd-muted">{wikiSelected.familia || 'Sem família'}</span>
          </div>
          {wikiSelected.descricao ? <p className="mt-2 line-clamp-2 text-xs leading-5 text-rd-muted">{wikiSelected.descricao}</p> : null}
          <div className="mt-2 flex flex-wrap gap-1 text-[10px] font-bold">
            {wikiSelected.luz ? <span className="rounded-full bg-black/25 px-2 py-0.5">☀️ {wikiSelected.luz}</span> : null}
            {wikiSelected.rega ? <span className="rounded-full bg-black/25 px-2 py-0.5">💧 {wikiSelected.rega}</span> : null}
            {wikiSelected.faseLunarSementeira ? <span className="rounded-full bg-black/25 px-2 py-0.5">🌙 {wikiSelected.faseLunarSementeira}</span> : null}
            {wikiSelected.espacamento ? <span className="rounded-full bg-black/25 px-2 py-0.5">📏 {wikiSelected.espacamento}</span> : null}
            {wikiSelected.diasAteColheita !== null ? <span className="rounded-full bg-black/25 px-2 py-0.5">⏱ {wikiSelected.diasAteColheita} d</span> : null}
          </div>
        </div>
      ) : null}

      <RotationWarning
        canteiroId={canteiroId}
        wiki={wikiSelected}
        plantasHistorico={plantasNoCanteiro}
        agora={agora}
        onSilence={(canteiroIdMute, epoca) => repos.rotationMutes.toggle(canteiroIdMute, epoca, 'Silenciado pelo utilizador ao adicionar planta', nowIso())}
        onUnsilence={(canteiroIdMute, epoca) => repos.rotationMutes.unsilence(canteiroIdMute, epoca, nowIso())}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome comum *">
          <input className={controlClass} value={nomeComum} onChange={event => setNomeComum(event.target.value)} autoFocus placeholder="Ex.: Tomate" />
        </Field>
        <Field label="Nome científico">
          <input className={controlClass} value={nomeCientifico} onChange={event => setNomeCientifico(event.target.value)} placeholder="Ex.: Solanum lycopersicum" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Variedade">
          <input className={controlClass} value={variedade} onChange={event => setVariedade(event.target.value)} />
        </Field>
        <Field label="Quantidade *">
          <input className={controlClass} type="number" min="1" step="1" value={quantidade} onChange={event => setQuantidade(event.target.value)} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Sementeira">
          <input className={controlClass} type="date" value={dataSementeira} onChange={event => setDataSementeira(event.target.value)} />
        </Field>
        <Field label="Plantação / transplante">
          <input className={controlClass} type="date" value={dataPlantacao} onChange={event => setDataPlantacao(event.target.value)} />
        </Field>
      </div>
      <Field label="Notas">
        <textarea className={controlClass} rows={3} value={notas} onChange={event => setNotas(event.target.value)} />
      </Field>
      <FormError error={error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : planta ? 'Guardar alterações' : 'Adicionar planta'}</Button>
      </div>
    </form>
  );
}

function RegaForm({ hortaId, canteiroId, canteiroName, onCancel, onSaved }: {
  hortaId: string;
  canteiroId: string | null;
  canteiroName: string | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [dataEvento, setDataEvento] = useState(nowDateTimeLocal());
  const [litros, setLitros] = useState('');
  const [metodo, setMetodo] = useState<MetodoRega>('regador');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const liters = parseNumber(litros);
    const date = new Date(dataEvento);
    if (!dataEvento || Number.isNaN(date.getTime())) {
      setError('Indica uma data válida.');
      return;
    }
    if (liters === null || liters < 0) {
      setError('Indica os litros aplicados.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const evento: EventoRega = {
        ...createBase(),
        hortaId,
        canteiroId,
        plantaInstanciaId: null,
        dataEvento: date.toISOString(),
        litros: liters,
        metodo,
        duracaoMin: null,
        notas: valueOrNull(notas)
      };
      await repos.eventosRega.create(evento);
      haptic(12);
      showToast('Rega registada.', 'success');
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível registar a rega.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      {canteiroName ? <p className="rounded-lg bg-white/5 px-3 py-2 text-xs text-rd-muted">Canteiro associado: <strong className="text-rd-text">{canteiroName}</strong></p> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Data e hora *">
          <input className={controlClass} type="datetime-local" value={dataEvento} onChange={event => setDataEvento(event.target.value)} />
        </Field>
        <Field label="Litros *">
          <input className={controlClass} type="number" min="0" step="0.1" value={litros} onChange={event => setLitros(event.target.value)} autoFocus />
        </Field>
      </div>
      <Field label="Método">
        <select className={controlClass} value={metodo} onChange={event => setMetodo(event.target.value as MetodoRega)}>
          {METODOS_REGA.map(value => <option key={value} value={value}>{METODO_REGA_LABELS[value]}</option>)}
        </select>
      </Field>
      <Field label="Notas">
        <textarea className={controlClass} rows={3} value={notas} onChange={event => setNotas(event.target.value)} />
      </Field>
      <FormError error={error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : 'Registar rega'}</Button>
      </div>
    </form>
  );
}

function AdubacaoForm({ hortaId, onCancel, onSaved }: { hortaId: string; onCancel: () => void; onSaved: () => void }) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [dataEvento, setDataEvento] = useState(nowDateTimeLocal());
  const [produto, setProduto] = useState('Composto');
  const [quantidade, setQuantidade] = useState('');
  const [unidade, setUnidade] = useState('kg');
  const [metodo, setMetodo] = useState('Incorporado no solo');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const quantity = parseNumber(quantidade);
    const date = new Date(dataEvento);
    if (!dataEvento || Number.isNaN(date.getTime())) {
      setError('Indica uma data válida.');
      return;
    }
    if (!produto.trim()) {
      setError('Indica o produto ou material aplicado.');
      return;
    }
    if (quantity === null || quantity <= 0) {
      setError('Indica uma quantidade válida.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const evento: EventoAdubacao = {
        ...createBase(),
        hortaId,
        canteiroId: null,
        plantaInstanciaId: null,
        dataEvento: date.toISOString(),
        produto: produto.trim(),
        quantidade: quantity,
        unidade: unidade.trim() || 'unidade',
        metodo: valueOrNull(metodo),
        notas: valueOrNull(notas)
      };
      await repos.eventosAdubacao.create(evento);
      haptic(12);
      showToast('Adubação registada.', 'success');
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível registar a adubação.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Data e hora *">
          <input className={controlClass} type="datetime-local" value={dataEvento} onChange={event => setDataEvento(event.target.value)} />
        </Field>
        <Field label="Produto *">
          <input className={controlClass} value={produto} onChange={event => setProduto(event.target.value)} placeholder="Ex.: composto, húmus, cinza" autoFocus />
        </Field>
        <Field label="Quantidade *">
          <input className={controlClass} type="number" min="0" step="0.01" value={quantidade} onChange={event => setQuantidade(event.target.value)} />
        </Field>
        <Field label="Unidade">
          <input className={controlClass} value={unidade} onChange={event => setUnidade(event.target.value)} placeholder="kg, L, punhado…" />
        </Field>
      </div>
      <Field label="Método">
        <select className={controlClass} value={metodo} onChange={event => setMetodo(event.target.value)}>
          {['Incorporado no solo', 'Cobertura', 'Regador', 'Gota a gota', 'Aspersão', 'Outro'].map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </Field>
      <Field label="Notas">
        <textarea className={controlClass} rows={3} value={notas} onChange={event => setNotas(event.target.value)} />
      </Field>
      <FormError error={error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : 'Registar adubação'}</Button>
      </div>
    </form>
  );
}

export function GardensView({ selectedHortaId, focusCanteiroId = null, onSelectHorta, onDataChanged }: {
  selectedHortaId: string | null;
  focusCanteiroId?: string | null;
  onSelectHorta: (id: string | null) => void;
  onDataChanged: () => void;
}) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const hortas = useAsyncData(() => repos.hortas.listWithCounts(), []);
  const wikiPlants = useAsyncData(() => repos.wiki.listActive(1000), []);
  const wikiPorFamilia = new Map<string, string | null>();
  wikiPlants.data?.forEach(w => wikiPorFamilia.set(w.id, w.familia ?? null));
  const [selectedCanteiroId, setSelectedCanteiroId] = useState<string | null>(null);
  const [plantaCanteiroId, setPlantaCanteiroId] = useState<string | null>(null);
  const [modal, setModal] = useState<'horta' | 'canteiro' | 'planta' | 'rega' | 'adubacao' | 'rega-lote' | 'plano-adubacao' | null>(null);
  const [detailTab, setDetailTab] = useState<GardenDetailTab>('resumo');
  const [selectedPlantaId, setSelectedPlantaId] = useState<string | null>(null);
  const [editingCanteiro, setEditingCanteiro] = useState<Canteiro | null>(null);
  const [editingPlanta, setEditingPlanta] = useState<PlantaInstancia | null>(null);
  const [diaryOpen, setDiaryOpen] = useState(false);
  const consumedFocusCanteiro = useRef<string | null>(null);

  const effectiveHortaId = hortas.data?.some(item => item.id === selectedHortaId)
    ? selectedHortaId
    : hortas.data?.[0]?.id ?? null;
  const selectedHorta = hortas.data?.find(item => item.id === effectiveHortaId) ?? null;
  const canteiros = useAsyncData(async () => {
    if (!effectiveHortaId) return { hortaId: null, items: [] as Canteiro[] };
    return { hortaId: effectiveHortaId, items: await repos.canteiros.listByHorta(effectiveHortaId) };
  }, [effectiveHortaId]);
  const canteirosList = canteiros.data?.hortaId === effectiveHortaId ? canteiros.data.items : [];
  const plantas = useAsyncData(async () => {
    const canteiroIds = canteirosList.map(canteiro => canteiro.id);
    return { canteiroIds: canteiroIds.join('|'), items: await repos.plantas.listByCanteiros(canteiroIds) };
  }, [canteiros.data]);
  const plantasList = plantas.data?.canteiroIds === canteirosList.map(canteiro => canteiro.id).join('|') ? plantas.data.items : [];
  const plantasComFamilia = plantasList.map(p => ({
    id: p.id,
    canteiroId: p.canteiroId,
    wikiPlantaId: p.wikiPlantaId,
    familia: p.wikiPlantaId ? wikiPorFamilia.get(p.wikiPlantaId) ?? null : null,
    updatedAt: p.updatedAt
  }));
  const selectedPlanta = plantasList.find(item => item.id === selectedPlantaId) ?? null;
  const selectedPlantaWiki = selectedPlanta?.wikiPlantaId ? wikiPlants.data?.find(item => item.id === selectedPlanta.wikiPlantaId) ?? null : null;
  const diarioEntradas = useAsyncData(
    () => selectedPlantaId ? repos.diarios.listByPlanta(selectedPlantaId, 30) : Promise.resolve([]),
    [selectedPlantaId]
  );
  const regas = useAsyncData(async () => {
    if (!effectiveHortaId) return { hortaId: null, items: [] as EventoRega[] };
    return { hortaId: effectiveHortaId, items: await repos.eventosRega.listRecentByHorta(effectiveHortaId, 8) };
  }, [effectiveHortaId]);
  const regasList = regas.data?.hortaId === effectiveHortaId ? regas.data.items : [];
  const adubacoes = useAsyncData(async () => {
    if (!effectiveHortaId) return { hortaId: null, items: [] as EventoAdubacao[] };
    return { hortaId: effectiveHortaId, items: await repos.eventosAdubacao.listRecentByHorta(effectiveHortaId, 8) };
  }, [effectiveHortaId]);
  const adubacoesList = adubacoes.data?.hortaId === effectiveHortaId ? adubacoes.data.items : [];
  const ultimaAdubacao = adubacoesList[0] ?? null;
  const planos = useAsyncData(async () => {
    if (!effectiveHortaId) return { hortaId: null, items: [] as PlanoAdubacao[] };
    return { hortaId: effectiveHortaId, items: await repos.planosAdubacao.listByHorta(effectiveHortaId, true) };
  }, [effectiveHortaId]);
  const planosList = planos.data?.hortaId === effectiveHortaId ? planos.data.items : [];

  useEffect(() => {
    setPlantaCanteiroId(null);
    setDetailTab('resumo');
    setSelectedPlantaId(null);
    setDiaryOpen(false);
  }, [effectiveHortaId]);

  useEffect(() => {
    setDiaryOpen(false);
  }, [selectedPlantaId]);

  useEffect(() => {
    if (canteiros.data && canteiros.data.hortaId !== effectiveHortaId) {
      setSelectedCanteiroId(null);
      return;
    }
    const list = canteiros.data?.items ?? [];
    if (!list.length) {
      if (selectedCanteiroId) setSelectedCanteiroId(null);
      return;
    }
    if (focusCanteiroId && consumedFocusCanteiro.current !== focusCanteiroId && list.some(item => item.id === focusCanteiroId)) {
      consumedFocusCanteiro.current = focusCanteiroId;
      setSelectedCanteiroId(focusCanteiroId);
      return;
    }
    // O canteiro selecionado pode ter sido apagado noutro sítio — repõe para um válido.
    if (selectedCanteiroId && !list.some(item => item.id === selectedCanteiroId)) {
      setSelectedCanteiroId(list[0].id);
      return;
    }
    if (!selectedCanteiroId) setSelectedCanteiroId(list[0].id);
  }, [canteiros.data, effectiveHortaId, focusCanteiroId, selectedCanteiroId]);

  const reloadHortas = () => {
    hortas.reload();
    onDataChanged();
  };

  async function openPlantaModal(): Promise<void> {
    if (!selectedHorta) return;
    try {
      let canteiroId = selectedCanteiroId ?? canteirosList[0]?.id ?? null;
      if (!canteiroId) {
        const canteiro: Canteiro = {
          ...createBase(),
          hortaId: selectedHorta.id,
          nome: 'Canteiro principal',
          codigo: null,
          comprimentoM: null,
          larguraM: null,
          areaM2: null,
          orientacao: null,
          tipoSolo: null,
          notas: null
        };
        await repos.canteiros.create(canteiro);
        canteiroId = canteiro.id;
        canteiros.reload();
      }
      setPlantaCanteiroId(canteiroId);
      setEditingPlanta(null);
      setModal('planta');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível preparar o canteiro da planta.', 'error');
    }
  }

  function openCanteiroModal(canteiro: Canteiro | null = null): void {
    setEditingCanteiro(canteiro);
    setModal('canteiro');
  }

  function openEditPlanta(planta: PlantaInstancia): void {
    setSelectedPlantaId(null);
    setEditingPlanta(planta);
    setPlantaCanteiroId(planta.canteiroId);
    setModal('planta');
  }

  async function deleteCanteiro(canteiro: Canteiro): Promise<void> {
    try {
      const plants = await repos.plantas.listByCanteiro(canteiro.id);
      const alternatives = canteirosList.filter(item => item.id !== canteiro.id);
      if (plants.length && !alternatives.length) {
        showToast('Move ou apaga as plantas primeiro: é necessário outro canteiro.', 'error');
        return;
      }
      const target = alternatives[0] ?? null;
      if (!confirm(`Apagar o canteiro “${canteiro.nome}”?${plants.length && target ? ` As ${plants.length} planta(s) passam para “${target.nome}”.` : ''}`)) return;
      if (target) {
        for (const planta of plants) {
          await repos.plantas.update({ ...planta, canteiroId: target.id, updatedAt: new Date().toISOString() });
        }
      }
      await repos.canteiros.softDelete(canteiro.id);
      if (selectedCanteiroId === canteiro.id) setSelectedCanteiroId(target?.id ?? null);
      canteiros.reload();
      plantas.reload();
      reloadHortas();
      haptic(10);
      showToast('Canteiro apagado.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar o canteiro.', 'error');
    }
  }

  async function deleteHorta(): Promise<void> {
    if (!selectedHorta) return;
    if (!confirm(`Apagar a horta “${selectedHorta.nome}”? Todos os canteiros, plantas, regas, adubações, registos do diário, anexos e planos de adubação associados serão apagados juntos.`)) return;
    try {
      await repos.hortas.deleteHortaBranch(selectedHorta.id);
      onSelectHorta(null);
      setSelectedCanteiroId(null);
      hortas.reload();
      onDataChanged();
      haptic(12);
      showToast('Horta e registos associados apagados.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar a horta.', 'error');
    }
  }

  async function deletePlanta(planta: PlantaInstancia): Promise<void> {
    if (!confirm(`Apagar a planta “${planta.nomeComum}”?`)) return;
    try {
      await repos.plantas.softDelete(planta.id);
      if (selectedPlantaId === planta.id) setSelectedPlantaId(null);
      plantas.reload();
      reloadHortas();
      haptic(10);
      showToast('Planta apagada.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar a planta.', 'error');
    }
  }

  async function deleteRega(rega: EventoRega): Promise<void> {
    if (!confirm(`Apagar o registo de rega de ${rega.litros} L?`)) return;
    try {
      await repos.eventosRega.softDelete(rega.id);
      regas.reload();
      haptic(8);
      showToast('Registo de rega apagado.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar a rega.', 'error');
    }
  }

  async function deleteAdubacao(adubacao: EventoAdubacao): Promise<void> {
    if (!confirm(`Apagar a adubação de ${adubacao.produto}?`)) return;
    try {
      await repos.eventosAdubacao.softDelete(adubacao.id);
      adubacoes.reload();
      haptic(8);
      showToast('Registo de adubação apagado.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar a adubação.', 'error');
    }
  }

  async function applyPlan(plan: PlanoAdubacao): Promise<void> {
    if (!confirm(`Aplicar o plano “${plan.produto}” (${plan.dose} ${plan.unidade}) agora?`)) return;
    try {
      await repos.planosAdubacao.apply(plan.id);
      adubacoes.reload();
      planos.reload();
      haptic(12);
      showToast('Plano aplicado e próxima data atualizada.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível aplicar o plano.', 'error');
    }
  }

  async function deletePlan(plan: PlanoAdubacao): Promise<void> {
    if (!confirm(`Apagar o plano “${plan.produto}”?`)) return;
    try {
      await repos.planosAdubacao.softDelete(plan.id);
      planos.reload();
      haptic(8);
      showToast('Plano apagado.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar o plano.', 'error');
    }
  }

  return (
    <section className="mx-auto grid max-w-7xl gap-5">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">Espaços de cultivo</p>
          <h2 className="mt-1 flex items-center gap-2 text-2xl font-black"><span aria-hidden="true">🌿</span>Hortas</h2>
          <p className="mt-1 max-w-2xl text-sm text-rd-muted">Organiza hortas, plantas e regas. A água fica registada no contexto de cada horta.</p>
        </div>
        <Button onClick={() => setModal('horta')}>＋ Nova horta</Button>
      </header>

      {hortas.error ? <div className="rounded-xl border border-rd-danger/30 bg-rd-danger/10 p-4 text-sm text-red-200">{hortas.error.message}</div> : null}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          { icon: '🌿', label: 'Hortas', value: hortas.data?.length ?? 0 },
          { icon: '🌱', label: 'Plantas', value: hortas.data?.reduce((total, horta) => total + horta.plantas, 0) ?? 0 },
          { icon: '💧', label: 'Regas recentes', value: regasList.length }
        ].map(item => (
          <div key={item.label} className="flex items-center gap-2 rounded-xl border border-white/10 bg-rd-card/50 p-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-black/25 text-lg" aria-hidden="true">{item.icon}</span>
            <span className="min-w-0">
              <strong className="block text-lg font-black leading-5">{item.value}</strong>
              <span className="block truncate text-[10px] font-bold uppercase tracking-wide text-rd-muted">{item.label}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="grid content-start gap-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[10px] font-black uppercase tracking-[0.16em] text-rd-muted">Os teus espaços</h3>
            <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold text-rd-muted">{hortas.data?.length ?? 0}</span>
          </div>
          {hortas.loading && !hortas.data ? <SkeletonList rows={3} /> : null}
          {hortas.data?.map(horta => {
            const active = horta.id === effectiveHortaId;
            return (
              <button
                key={horta.id}
                type="button"
                onClick={() => onSelectHorta(horta.id)}
                aria-current={active ? 'true' : undefined}
                className={cx(
                  'group flex items-center gap-3 rounded-xl border p-3 text-left transition',
                  active
                    ? 'border-rd-primary bg-rd-primary/10 shadow-lg shadow-rd-primary/5'
                    : 'border-white/10 bg-rd-card/50 hover:border-white/20 hover:bg-white/5'
                )}
              >
                <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xl', active ? 'bg-rd-primary text-white' : 'bg-black/25')} aria-hidden="true">
                  {HORTA_ICONS[horta.tipo] ?? '🌱'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <strong className="truncate text-sm">{horta.nome}</strong>
                    <span className="shrink-0 text-[10px] font-bold text-rd-muted">{HORTA_TIPO_LABELS[horta.tipo]}</span>
                  </span>
                  <span className="mt-1 flex gap-3 text-[11px] text-rd-muted">
                    <span>🌱 {horta.plantas} planta(s)</span>
                  </span>
                </span>
                <span className="shrink-0 text-rd-muted" aria-hidden="true">{active ? '●' : '›'}</span>
              </button>
            );
          })}
          {!hortas.loading && !hortas.data?.length ? (
            <p className="rounded-xl border border-dashed border-white/10 p-3 text-xs leading-5 text-rd-muted">Ainda não há hortas. Cria a primeira à direita.</p>
          ) : null}
        </aside>

        <div className="grid min-w-0 content-start gap-4">
          {selectedHorta ? (
            <>
              <article className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-rd-primary/20 via-rd-card/70 to-rd-card/30 p-5">
                <div className="pointer-events-none absolute -right-6 -top-8 text-8xl opacity-10" aria-hidden="true">{HORTA_ICONS[selectedHorta.tipo] ?? '🌱'}</div>
                <div className="relative flex flex-col justify-between gap-4 md:flex-row md:items-start">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-rd-muted">
                      <span>Hortas</span><span>/</span><span className="text-rd-primary">{selectedHorta.nome}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="text-3xl" aria-hidden="true">{HORTA_ICONS[selectedHorta.tipo] ?? '🌱'}</span>
                      <h3 className="text-2xl font-black">{selectedHorta.nome}</h3>
                      <span className="rounded-full bg-rd-green/15 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-rd-green">{HORTA_TIPO_LABELS[selectedHorta.tipo]}</span>
                    </div>
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-rd-muted">
                      <span>📍 {selectedHorta.localizacao || 'Sem localização'}</span>
                      <span>📐 {selectedHorta.areaM2 ? `${selectedHorta.areaM2} m²` : 'Área não indicada'}</span>
                    </p>
                    {selectedHorta.descricao ? <p className="mt-3 max-w-3xl text-sm leading-6 text-rd-muted">{selectedHorta.descricao}</p> : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="danger" onClick={deleteHorta}>🗑️ Apagar horta</Button>
                  </div>
                </div>
              </article>

              <div role="tablist" aria-label="Detalhe da horta" className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-rd-card/50 p-1">
                {[
                  { id: 'resumo' as const, label: 'Resumo', icon: '📊', count: null },
                  { id: 'canteiros' as const, label: 'Canteiros', icon: '🪴', count: canteirosList.length },
                  { id: 'plantas' as const, label: 'Plantas', icon: '🌱', count: plantasList.length },
                  { id: 'regas' as const, label: 'Regas', icon: '💧', count: regasList.length },
                  { id: 'adubacoes' as const, label: 'Adubações', icon: '🌾', count: adubacoesList.length }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={detailTab === tab.id}
                    onClick={() => setDetailTab(tab.id)}
                    className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${detailTab === tab.id ? 'bg-white/10 text-rd-text' : 'text-rd-muted hover:bg-white/5 hover:text-rd-text'}`}
                  >
                    <span aria-hidden="true">{tab.icon}</span>{tab.label}
                    {tab.count !== null ? <span className="rounded-full bg-black/30 px-1.5 py-0.5 text-[10px]">{tab.count}</span> : null}
                  </button>
                ))}
              </div>

              {detailTab === 'resumo' ? (
                <div className="grid gap-3">
                  <div className="grid gap-2 sm:grid-cols-3">
                    {[
                      { icon: '🌱', label: 'Plantas', value: plantasList.length, hint: 'ativas' },
                      { icon: '💧', label: 'Regas', value: regasList.length, hint: regasList[0] ? formatDate(regasList[0].dataEvento) : 'sem registos' },
                      { icon: '🌾', label: 'Adubação', value: ultimaAdubacao ? 'Registada' : 'Pendente', hint: ultimaAdubacao ? formatDate(ultimaAdubacao.dataEvento) : 'sem registo' }
                    ].map(item => (
                      <article key={item.label} className="flex items-center gap-2 rounded-xl border border-white/10 bg-rd-card/50 p-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/25 text-xl" aria-hidden="true">{item.icon}</span>
                        <span className="min-w-0">
                          <strong className="block truncate text-lg font-black leading-5">{item.value}</strong>
                          <span className="block text-[10px] font-bold uppercase tracking-wide text-rd-muted">{item.label}</span>
                          <span className="block truncate text-[10px] text-rd-muted">{item.hint}</span>
                        </span>
                      </article>
                    ))}
                  </div>
                  <article className="rounded-xl border border-white/10 bg-rd-card/50 p-4">
                    <h3 className="flex items-center gap-2 font-bold"><span aria-hidden="true">🔎</span>Estado rápido</h3>
                    <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                      <div className="rounded-lg bg-black/20 px-3 py-2"><dt className="text-[10px] font-bold uppercase text-rd-muted">Última rega</dt><dd className="mt-0.5 text-sm">{regasList[0] ? `${formatDateTime(regasList[0].dataEvento)} · ${regasList[0].litros} L` : 'Sem registos'}</dd></div>
                      <div className="rounded-lg bg-black/20 px-3 py-2"><dt className="text-[10px] font-bold uppercase text-rd-muted">Última adubação</dt><dd className="mt-0.5 text-sm">{ultimaAdubacao ? formatDateTime(ultimaAdubacao.dataEvento) : 'Sem registos'}</dd></div>
                    </dl>
                  </article>
                </div>
              ) : null}

              <div className="grid gap-4">
                {detailTab === 'canteiros' ? (
                  <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
                    <header className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-2 font-bold"><span aria-hidden="true">🪴</span>Canteiros e vasos</h3>
                        <p className="mt-1 text-xs text-rd-muted">Agrupa plantas, area e substrato.</p>
                      </div>
                      <Button onClick={() => openCanteiroModal(null)}>＋ Canteiro</Button>
                    </header>
                    <div className="mt-3 grid gap-2">
                      {canteiros.loading && !canteiros.data ? <SkeletonList rows={2} /> : null}
                      {canteirosList.map(canteiro => {
                        const count = plantasList.filter(planta => planta.canteiroId === canteiro.id).length;
                        return (
                          <div key={canteiro.id} className="flex items-center gap-2 rounded-lg border border-white/5 bg-black/20 px-3 py-2">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-rd-green/10 text-lg" aria-hidden="true">🪴</span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <strong className="truncate">{canteiro.nome}</strong>
                                <span className="text-[10px] text-rd-muted">{count} planta(s)</span>
                              </div>
                              <p className="truncate text-xs text-rd-muted">{[canteiro.codigo, canteiro.areaM2 !== null ? `${canteiro.areaM2} m²` : null, canteiro.tipoSolo].filter(Boolean).join(' · ') || 'Sem detalhes'}</p>
                              {canteiro.notas ? <p className="truncate line-clamp-1 text-[10px] text-rd-muted">{canteiro.notas}</p> : null}
                            </div>
                            <Button variant="secondary" onClick={() => openCanteiroModal(canteiro)} aria-label={`Editar ${canteiro.nome}`}>✏️</Button>
                            <Button variant="danger" onClick={() => deleteCanteiro(canteiro)} aria-label={`Apagar ${canteiro.nome}`}>🗑️</Button>
                          </div>
                        );
                      })}
                      {!canteiros.loading && !canteirosList.length ? (
                        <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-rd-muted">
                          <div className="mb-1 text-2xl" aria-hidden="true">🪴</div>
                          Ainda não há canteiros ou vasos.
                        </div>
                      ) : null}
                    </div>
                  </article>
                ) : null}

                {detailTab === 'plantas' ? (
                <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
                  <header className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-2 font-bold"><span aria-hidden="true">🌱</span>Plantas</h3>
                      <p className="mt-1 truncate text-xs text-rd-muted">Plantas ativas nesta horta.</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button variant="secondary" disabled={!selectedHorta} onClick={openPlantaModal}>＋ Planta</Button>
                    </div>
                  </header>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {plantas.loading && !plantas.data ? <SkeletonList rows={2} /> : null}
                    {plantasList.map(planta => (
                      <button
                        key={planta.id}
                        type="button"
                        onClick={() => setSelectedPlantaId(planta.id)}
                        className="group flex items-center gap-2 rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-left text-sm transition hover:border-white/20 hover:bg-white/5"
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-rd-green/10 text-lg" aria-hidden="true">🌱</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <strong className="truncate">{planta.nomeComum}</strong>
                            <span className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold uppercase text-rd-green">{planta.estado}</span>
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-rd-muted">
                            {[planta.variedade, `${planta.quantidade} un.`, planta.dataPlantacao ? `plantada ${formatDate(planta.dataPlantacao)}` : null].filter(Boolean).join(' · ') || 'Sem detalhes'}
                          </span>
                          <span className="block truncate text-[10px] text-rd-muted">
                            🪴 {canteirosList.find(c => c.id === planta.canteiroId)?.nome ?? 'Sem canteiro'}
                          </span>
                        </span>
                        <span className="shrink-0 text-rd-muted transition group-hover:translate-x-0.5" aria-hidden="true">›</span>
                      </button>
                    ))}
                    {!plantas.loading && !plantasList.length ? (
                      <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-rd-muted">
                        <div className="mb-1 text-2xl" aria-hidden="true">🌱</div>
                        Ainda não há plantas nesta horta.
                      </div>
                    ) : null}
                  </div>
                </article>
                ) : null}

                {detailTab === 'regas' ? (
              <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 font-bold"><span aria-hidden="true">💧</span>Regas recentes</h3>
                    <p className="mt-1 text-xs text-rd-muted">Água aplicada nesta horta.</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button variant="secondary" onClick={() => setModal('rega')}>＋ Rega</Button>
                    <Button variant="secondary" onClick={() => setModal('rega-lote')}>💧 Rega em lote</Button>
                  </div>
                </header>
                <div className="mt-3 grid gap-2">
                  {regas.loading && !regas.data ? <SkeletonList rows={2} /> : null}
                  {regasList.map(rega => (
                    <div key={rega.id} className="flex items-center gap-2 rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-sm">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-rd-primary/10 text-lg" aria-hidden="true">💧</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <strong>{rega.litros} L</strong>
                          <span className="text-[10px] text-rd-muted">{formatDateTime(rega.dataEvento)}</span>
                        </div>
                        <span className="text-xs text-rd-muted">{METODO_REGA_LABELS[rega.metodo]}</span>
                        {rega.notas ? <p className="mt-1 line-clamp-2 text-xs leading-5 text-rd-muted" title={rega.notas}>📝 {rega.notas}</p> : null}
                      </div>
                      <button type="button" onClick={() => deleteRega(rega)} aria-label="Apagar rega" title="Apagar rega" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-base text-red-300 transition hover:bg-red-400/10">🗑️</button>
                    </div>
                  ))}
                  {!regas.loading && !regasList.length ? (
                    <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-rd-muted">
                      <div className="mb-1 text-2xl" aria-hidden="true">💧</div>
                      Ainda não há regas registadas nesta horta.
                    </div>
                  ) : null}
                </div>
              </article>
              ) : null}

              {detailTab === 'adubacoes' ? (
                <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
                  <header className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-2 font-bold"><span aria-hidden="true">🌾</span>Adubações recentes</h3>
                      <p className="mt-1 text-xs text-rd-muted">Produtos e materiais aplicados nesta horta.</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button variant="secondary" onClick={() => setModal('adubacao')}>＋ Adubação</Button>
                      <Button variant="secondary" onClick={() => setModal('plano-adubacao')}>＋ Plano</Button>
                    </div>
                  </header>
                  <section className="mt-3 rounded-lg border border-white/5 bg-black/20 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-black uppercase tracking-wide text-rd-muted">Planos de adubação</h4>
                      <span className="text-[10px] text-rd-muted">{planosList.length}</span>
                    </div>
                    <div className="mt-2 grid gap-2">
                      {planosList.map(plan => {
                        const overdue = plan.nextDueAt <= nowIso();
                        return (
                          <div key={plan.id} className={`flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-2 text-xs ${overdue ? 'border-rd-warning/30 bg-rd-warning/5' : 'border-white/5 bg-white/[0.02]'}`}>
                            <span className="text-lg" aria-hidden="true">📅</span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <strong className="truncate text-sm">{plan.produto}</strong>
                                <span className="rounded-full bg-white/5 px-2 py-0.5 text-[9px] font-bold text-rd-muted">{plan.tipo}</span>
                                {overdue ? <span className="rounded-full bg-rd-warning/15 px-2 py-0.5 text-[9px] font-bold text-rd-warning">Em atraso</span> : null}
                              </div>
                              <p className="mt-0.5 text-[10px] text-rd-muted">{plan.dose} {plan.unidade} · cada {plan.intervalDays} dias · próxima {formatDate(plan.nextDueAt)}</p>
                            </div>
                            <Button variant="secondary" onClick={() => applyPlan(plan)}>Aplicar</Button>
                            <Button variant="danger" onClick={() => deletePlan(plan)} aria-label={`Apagar plano ${plan.produto}`}>🗑️</Button>
                          </div>
                        );
                      })}
                      {!planosList.length ? <p className="text-xs text-rd-muted">Sem planos ativos. Cria um para programar a próxima adubação.</p> : null}
                    </div>
                  </section>
                  <div className="mt-3 grid gap-2">
                    {adubacoes.loading && !adubacoes.data ? <SkeletonList rows={2} /> : null}
                    {adubacoesList.map(adubacao => (
                      <div key={adubacao.id} className="flex items-center gap-2 rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-sm">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-rd-warning/10 text-lg" aria-hidden="true">🌾</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="truncate">{adubacao.produto}</strong>
                            <span className="text-[10px] text-rd-muted">{formatDateTime(adubacao.dataEvento)}</span>
                          </div>
                          <span className="text-xs text-rd-muted">{adubacao.quantidade} {adubacao.unidade}{adubacao.metodo ? ` · ${adubacao.metodo}` : ''}</span>
                          {adubacao.notas ? <p className="mt-1 line-clamp-2 text-xs leading-5 text-rd-muted" title={adubacao.notas}>📝 {adubacao.notas}</p> : null}
                        </div>
                        <button type="button" onClick={() => deleteAdubacao(adubacao)} aria-label="Apagar adubação" title="Apagar adubação" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-base text-red-300 transition hover:bg-red-400/10">🗑️</button>
                      </div>
                    ))}
                    {!adubacoes.loading && !adubacoesList.length ? (
                      <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-rd-muted">
                        <div className="mb-1 text-2xl" aria-hidden="true">🌾</div>
                        Ainda não há adubações registadas nesta horta.
                      </div>
                    ) : null}
                  </div>
                </article>
              ) : null}
              </div>
            </>
          ) : (
            <EmptyState icon="🏡" title="Seleciona ou cria uma horta" description="As plantas e regas aparecem aqui." />
          )}
        </div>
      </div>

      <Modal open={modal === 'horta'} title="Nova horta" onClose={() => setModal(null)}>
        {modal === 'horta' ? <HortaForm onCancel={() => setModal(null)} onSaved={id => { setModal(null); reloadHortas(); onSelectHorta(id); }} /> : null}
      </Modal>
      <Modal open={modal === 'canteiro'} title={editingCanteiro ? 'Editar canteiro' : 'Novo canteiro'} onClose={() => { setModal(null); setEditingCanteiro(null); }}>
        {modal === 'canteiro' && selectedHorta ? <CanteiroForm hortaId={selectedHorta.id} canteiro={editingCanteiro} onCancel={() => { setModal(null); setEditingCanteiro(null); }} onSaved={() => { setModal(null); setEditingCanteiro(null); canteiros.reload(); plantas.reload(); reloadHortas(); }} /> : null}
      </Modal>
      <Modal open={modal === 'planta'} title={editingPlanta ? 'Editar planta' : 'Nova planta'} onClose={() => { setModal(null); setEditingPlanta(null); }}>
        {modal === 'planta' && selectedHorta ? <PlantaForm canteiros={canteirosList} defaultCanteiroId={plantaCanteiroId} planta={editingPlanta} wikiPlants={wikiPlants.data ?? []} plantasHistorico={plantasComFamilia} onCancel={() => { setModal(null); setEditingPlanta(null); }} onSaved={() => { setModal(null); setPlantaCanteiroId(null); setEditingPlanta(null); plantas.reload(); reloadHortas(); }} /> : null}
      </Modal>
      <Modal open={modal === 'rega'} title="Registar rega" onClose={() => setModal(null)}>
        {modal === 'rega' && selectedHorta ? <RegaForm hortaId={selectedHorta.id} canteiroId={null} canteiroName={null} onCancel={() => setModal(null)} onSaved={() => { setModal(null); regas.reload(); }} /> : null}
      </Modal>

      <Modal open={modal === 'adubacao'} title="Registar adubação" onClose={() => setModal(null)}>
        {modal === 'adubacao' && selectedHorta ? <AdubacaoForm hortaId={selectedHorta.id} onCancel={() => setModal(null)} onSaved={() => { setModal(null); adubacoes.reload(); }} /> : null}
      </Modal>

      <Modal open={modal === 'rega-lote'} title="Rega em lote" onClose={() => setModal(null)}>
        {modal === 'rega-lote' && selectedHorta ? <BatchWateringForm horta={selectedHorta} canteiros={canteirosList} plantas={plantasList} onCancel={() => setModal(null)} onSaved={() => { setModal(null); regas.reload(); plantas.reload(); }} /> : null}
      </Modal>

      <Modal open={modal === 'plano-adubacao'} title="Novo plano de adubação" onClose={() => setModal(null)}>
        {modal === 'plano-adubacao' && selectedHorta ? <PlanForm hortaId={selectedHorta.id} canteiros={canteirosList} plantas={plantasList} onCancel={() => setModal(null)} onSaved={() => { setModal(null); planos.reload(); }} /> : null}
      </Modal>

      <Modal open={Boolean(selectedPlanta)} title={selectedPlanta?.nomeComum ?? 'Planta'} onClose={() => setSelectedPlantaId(null)}>
        {selectedPlanta ? (
          <div className="grid gap-4">
            <div className="flex items-start gap-3">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-rd-green/15 text-3xl" aria-hidden="true">🌱</span>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.14em] text-rd-green">{selectedPlanta.estado}</p>
                <p className="truncate text-sm italic text-rd-muted">{selectedPlanta.nomeCientifico || 'Sem nome científico'}</p>
                <p className="mt-1 text-[11px] text-rd-muted">Em {selectedHorta?.nome ?? 'horta'}</p>
              </div>
            </div>
            <dl className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg bg-black/20 px-3 py-2"><dt className="text-[10px] font-bold uppercase text-rd-muted">Variedade</dt><dd className="mt-0.5 text-sm">{selectedPlanta.variedade || '—'}</dd></div>
              <div className="rounded-lg bg-black/20 px-3 py-2"><dt className="text-[10px] font-bold uppercase text-rd-muted">Quantidade</dt><dd className="mt-0.5 text-sm">{selectedPlanta.quantidade} un.</dd></div>
              <div className="rounded-lg bg-black/20 px-3 py-2"><dt className="text-[10px] font-bold uppercase text-rd-muted">Sementeira</dt><dd className="mt-0.5 text-sm">{selectedPlanta.dataSementeira ? formatDate(selectedPlanta.dataSementeira) : '—'}</dd></div>
              <div className="rounded-lg bg-black/20 px-3 py-2"><dt className="text-[10px] font-bold uppercase text-rd-muted">Plantação</dt><dd className="mt-0.5 text-sm">{selectedPlanta.dataPlantacao ? formatDate(selectedPlanta.dataPlantacao) : '—'}</dd></div>
              <div className="rounded-lg bg-black/20 px-3 py-2"><dt className="text-[10px] font-bold uppercase text-rd-muted">Colheita prevista</dt><dd className="mt-0.5 text-sm">{selectedPlanta.dataPrevistaColheita ? formatDate(selectedPlanta.dataPrevistaColheita) : '—'}</dd></div>
              <div className="rounded-lg bg-black/20 px-3 py-2"><dt className="text-[10px] font-bold uppercase text-rd-muted">Criada</dt><dd className="mt-0.5 text-sm">{formatDate(selectedPlanta.createdAt)}</dd></div>
            </dl>
            {selectedPlantaWiki ? (
              <section className="rounded-lg border border-rd-primary/25 bg-rd-primary/5 p-3">
                <h4 className="text-xs font-black uppercase tracking-wide text-rd-primary">📖 Ficha da Wiki</h4>
                <p className="mt-1 text-sm font-bold">{selectedPlantaWiki.nomeComum}</p>
                <p className="text-xs italic text-rd-muted">{selectedPlantaWiki.nomeCientifico || 'Sem nome científico'} · {selectedPlantaWiki.familia || 'Sem família'}</p>
                <div className="mt-2 grid gap-1 text-xs text-rd-muted sm:grid-cols-2">
                  <span>☀️ {selectedPlantaWiki.luz || 'Luz não indicada'}</span>
                  <span>💧 {selectedPlantaWiki.rega || 'Rega não indicada'}</span>
                  <span>🌙 {selectedPlantaWiki.faseLunarSementeira || selectedPlantaWiki.faseLunarIdeal || 'Fase não indicada'}</span>
                  <span>📏 {selectedPlantaWiki.espacamento || 'Espaçamento não indicado'}</span>
                </div>
                {selectedPlantaWiki.adubacaoRecomendada ? <p className="mt-2 text-xs leading-5 text-rd-muted">🌾 {selectedPlantaWiki.adubacaoRecomendada}</p> : null}
              </section>
            ) : null}
            {selectedPlanta.notas ? <p className="rounded-lg bg-black/20 p-3 text-sm leading-6 text-rd-muted">{selectedPlanta.notas}</p> : null}

            <section className="rounded-lg border border-white/10 bg-black/10 p-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-black uppercase tracking-wide text-rd-muted">📔 Diário da planta</h4>
                <Button variant="secondary" onClick={() => setDiaryOpen(value => !value)}>{diaryOpen ? 'Fechar' : '＋ Registo'}</Button>
              </div>
              {diaryOpen && selectedHorta ? (
                <div className="mt-3">
                  <DiaryForm
                    hortaId={selectedHorta.id}
                    planta={selectedPlanta}
                    onCancel={() => setDiaryOpen(false)}
                    onSaved={() => { setDiaryOpen(false); diarioEntradas.reload(); }}
                  />
                </div>
              ) : null}
              <div className="mt-3 grid gap-2">
                {diarioEntradas.data?.map(entry => <DiaryEntryCard key={entry.id} entry={entry} />)}
                {!diaryOpen && !diarioEntradas.data?.length ? <p className="text-xs text-rd-muted">Sem registos de colheita, praga ou tratamento.</p> : null}
              </div>
            </section>

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => openEditPlanta(selectedPlanta)}>✏️ Editar</Button>
              <Button variant="danger" onClick={() => deletePlanta(selectedPlanta)}>🗑️ Apagar planta</Button>
              <Button variant="secondary" onClick={() => setSelectedPlantaId(null)}>Fechar</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
