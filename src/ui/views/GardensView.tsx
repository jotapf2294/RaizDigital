import { useEffect, useState, type FormEvent } from 'react';
import { createBase } from '@/domain/base';
import {
  HORTA_TIPOS,
  HORTA_TIPO_LABELS,
  METODOS_REGA,
  METODO_REGA_LABELS,
  type HortaTipo,
  type MetodoRega
} from '@/domain/codes';
import type { Canteiro, EventoRega, Horta, PlantaInstancia } from '@/domain/entities';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { cx } from '../lib/cx';
import { formatDate, formatDateTime, nowDateTimeLocal, parseNumber, todayDateInput } from '../lib/format';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Field, controlClass } from '../components/Field';
import { Modal } from '../components/Modal';

function valueOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function FormError({ error }: { error: string | null }) {
  return error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null;
}

function HortaForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: (id: string) => void }) {
  const { repos } = useDatabase();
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

function CanteiroForm({ hortaId, onCancel, onSaved }: { hortaId: string; onCancel: () => void; onSaved: (id: string) => void }) {
  const { repos } = useDatabase();
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [area, setArea] = useState('');
  const [tipoSolo, setTipoSolo] = useState('');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nome.trim()) {
      setError('Indica o nome do canteiro.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const canteiro: Canteiro = {
        ...createBase(),
        hortaId,
        nome: nome.trim(),
        codigo: valueOrNull(codigo),
        comprimentoM: null,
        larguraM: null,
        areaM2: parseNumber(area),
        orientacao: null,
        tipoSolo: valueOrNull(tipoSolo),
        notas: valueOrNull(notas)
      };
      await repos.canteiros.create(canteiro);
      onSaved(canteiro.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível criar o canteiro.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Nome *">
        <input className={controlClass} value={nome} onChange={event => setNome(event.target.value)} autoFocus placeholder="Ex.: Canteiro norte" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Código">
          <input className={controlClass} value={codigo} onChange={event => setCodigo(event.target.value)} placeholder="Ex.: CN-01" />
        </Field>
        <Field label="Área (m²)">
          <input className={controlClass} type="number" min="0" step="0.1" value={area} onChange={event => setArea(event.target.value)} />
        </Field>
      </div>
      <Field label="Tipo de solo">
        <input className={controlClass} value={tipoSolo} onChange={event => setTipoSolo(event.target.value)} placeholder="Ex.: franco-arenoso" />
      </Field>
      <Field label="Notas">
        <textarea className={controlClass} rows={3} value={notas} onChange={event => setNotas(event.target.value)} />
      </Field>
      <FormError error={error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A criar…' : 'Criar canteiro'}</Button>
      </div>
    </form>
  );
}

function PlantaForm({ canteiroId, onCancel, onSaved }: { canteiroId: string; onCancel: () => void; onSaved: () => void }) {
  const { repos } = useDatabase();
  const [nomeComum, setNomeComum] = useState('');
  const [nomeCientifico, setNomeCientifico] = useState('');
  const [variedade, setVariedade] = useState('');
  const [quantidade, setQuantidade] = useState('1');
  const [dataSementeira, setDataSementeira] = useState('');
  const [dataPlantacao, setDataPlantacao] = useState(todayDateInput());
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const quantity = parseNumber(quantidade);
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
      const planta: PlantaInstancia = {
        ...createBase(),
        canteiroId,
        wikiPlantaId: null,
        nomeComum: nomeComum.trim(),
        nomeCientifico: valueOrNull(nomeCientifico),
        variedade: valueOrNull(variedade),
        dataSementeira: valueOrNull(dataSementeira),
        dataPlantacao: valueOrNull(dataPlantacao),
        dataPrevistaColheita: null,
        estado: 'ativa',
        quantidade: quantity,
        notas: valueOrNull(notas)
      };
      await repos.plantas.create(planta);
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível guardar a planta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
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
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : 'Adicionar planta'}</Button>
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

export function GardensView({ selectedHortaId, onSelectHorta, onDataChanged }: {
  selectedHortaId: string | null;
  onSelectHorta: (id: string | null) => void;
  onDataChanged: () => void;
}) {
  const { repos } = useDatabase();
  const hortas = useAsyncData(() => repos.hortas.listWithCounts(), []);
  const [selectedCanteiroId, setSelectedCanteiroId] = useState<string | null>(null);
  const [modal, setModal] = useState<'horta' | 'canteiro' | 'planta' | 'rega' | null>(null);

  const selectedHorta = hortas.data?.find(item => item.id === selectedHortaId) ?? null;
  const canteiros = useAsyncData(
    () => selectedHortaId ? repos.canteiros.listByHorta(selectedHortaId) : Promise.resolve([]),
    [selectedHortaId]
  );
  const plantas = useAsyncData(
    () => selectedCanteiroId ? repos.plantas.listByCanteiro(selectedCanteiroId) : Promise.resolve([]),
    [selectedCanteiroId]
  );
  const regas = useAsyncData(
    () => selectedHortaId ? repos.eventosRega.listRecentByHorta(selectedHortaId, 8) : Promise.resolve([]),
    [selectedHortaId]
  );

  useEffect(() => {
    const list = hortas.data;
    if (!list) return;
    if (!list.length) {
      if (selectedHortaId) onSelectHorta(null);
      return;
    }
    if (!selectedHortaId) onSelectHorta(list[0].id);
  }, [hortas.data, selectedHortaId, onSelectHorta]);

  useEffect(() => {
    const list = canteiros.data ?? [];
    if (!list.length) {
      setSelectedCanteiroId(null);
      return;
    }
    if (!selectedCanteiroId) setSelectedCanteiroId(list[0].id);
  }, [canteiros.data, selectedCanteiroId]);

  const selectedCanteiro = canteiros.data?.find(item => item.id === selectedCanteiroId) ?? null;
  const reloadHortas = () => {
    hortas.reload();
    onDataChanged();
  };

  return (
    <section className="mx-auto grid max-w-7xl gap-5">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">Espaços de cultivo</p>
          <h2 className="mt-1 text-2xl font-black">As minhas hortas</h2>
          <p className="mt-1 max-w-2xl text-sm text-rd-muted">Hortas, canteiros e plantas. A água fica registada no contexto de cada horta.</p>
        </div>
        <Button onClick={() => setModal('horta')}>＋ Nova horta</Button>
      </header>

      {hortas.error ? <div className="rounded-xl border border-rd-danger/30 bg-rd-danger/10 p-4 text-sm text-red-200">{hortas.error.message}</div> : null}

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="grid content-start gap-2">
          {hortas.data?.map(horta => {
            const active = horta.id === selectedHortaId;
            return (
              <button
                key={horta.id}
                type="button"
                onClick={() => onSelectHorta(horta.id)}
                className={cx(
                  'rounded-xl border p-3 text-left transition',
                  active ? 'border-rd-primary bg-rd-primary/10' : 'border-white/10 bg-rd-card/60 hover:bg-white/5'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <strong className="truncate">{horta.nome}</strong>
                  <span className="shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold text-rd-muted">{HORTA_TIPO_LABELS[horta.tipo]}</span>
                </div>
                <p className="mt-1 text-xs text-rd-muted">{horta.canteiros} canteiro(s) · {horta.plantas} planta(s)</p>
              </button>
            );
          })}
          {!hortas.loading && !hortas.data?.length ? (
            <EmptyState icon="🌱" title="Ainda não há hortas" description="Cria a primeira horta para começar." action={<Button onClick={() => setModal('horta')}>Nova horta</Button>} />
          ) : null}
        </aside>

        <div className="grid min-w-0 content-start gap-4">
          {selectedHorta ? (
            <>
              <article className="rounded-2xl border border-white/10 bg-rd-card/70 p-5">
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-black">{selectedHorta.nome}</h3>
                      <span className="rounded-full bg-rd-green/15 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-rd-green">{HORTA_TIPO_LABELS[selectedHorta.tipo]}</span>
                    </div>
                    <p className="mt-1 text-sm text-rd-muted">
                      {[selectedHorta.localizacao, selectedHorta.areaM2 ? `${selectedHorta.areaM2} m²` : null].filter(Boolean).join(' · ') || 'Sem localização definida'}
                    </p>
                    {selectedHorta.descricao ? <p className="mt-3 max-w-3xl text-sm leading-6 text-rd-muted">{selectedHorta.descricao}</p> : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setModal('rega')}>💧 Registar rega</Button>
                    <Button onClick={() => setModal('canteiro')}>＋ Canteiro</Button>
                  </div>
                </div>
              </article>

              <div className="grid gap-4 xl:grid-cols-2">
                <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
                  <h3 className="font-bold">Canteiros</h3>
                  <p className="mt-1 text-xs text-rd-muted">Seleciona um canteiro para ver as plantas.</p>
                  <div className="mt-3 grid gap-2">
                    {canteiros.data?.map(canteiro => {
                      const active = canteiro.id === selectedCanteiroId;
                      return (
                        <button
                          key={canteiro.id}
                          type="button"
                          onClick={() => setSelectedCanteiroId(canteiro.id)}
                          className={cx(
                            'rounded-lg border px-3 py-2 text-left text-sm transition',
                            active ? 'border-rd-green bg-rd-green/10' : 'border-white/5 bg-black/20 hover:bg-white/5'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong>{canteiro.nome}</strong>
                            <span className="text-[10px] text-rd-muted">{canteiro.codigo || 'sem código'}</span>
                          </div>
                          <span className="mt-1 block text-xs text-rd-muted">
                            {[canteiro.areaM2 ? `${canteiro.areaM2} m²` : null, canteiro.tipoSolo].filter(Boolean).join(' · ') || 'Sem detalhes'}
                          </span>
                        </button>
                      );
                    })}
                    {!canteiros.loading && !canteiros.data?.length ? <p className="text-sm text-rd-muted">Ainda não há canteiros nesta horta.</p> : null}
                  </div>
                </article>

                <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold">Plantas</h3>
                      <p className="mt-1 text-xs text-rd-muted">{selectedCanteiro ? selectedCanteiro.nome : 'Seleciona um canteiro'}</p>
                    </div>
                    <Button variant="secondary" disabled={!selectedCanteiro} onClick={() => setModal('planta')}>＋ Planta</Button>
                  </div>
                  <div className="mt-3 grid gap-2">
                    {plantas.data?.map(planta => (
                      <div key={planta.id} className="rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <strong>{planta.nomeComum}</strong>
                          <span className="text-[10px] font-bold uppercase text-rd-green">{planta.estado}</span>
                        </div>
                        <p className="mt-1 text-xs text-rd-muted">
                          {[planta.variedade, `${planta.quantidade} un.`, planta.dataPlantacao ? `plantada ${formatDate(planta.dataPlantacao)}` : null].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    ))}
                    {!plantas.loading && !plantas.data?.length ? <p className="text-sm text-rd-muted">{selectedCanteiro ? 'Ainda não há plantas neste canteiro.' : 'Escolhe um canteiro.'}</p> : null}
                  </div>
                </article>
              </div>

              <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
                <h3 className="font-bold">Regas recentes</h3>
                <div className="mt-3 grid gap-2">
                  {regas.data?.map(rega => (
                    <div key={rega.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-sm">
                      <div>
                        <strong>{rega.litros} L</strong>
                        <span className="ml-2 text-xs text-rd-muted">{METODO_REGA_LABELS[rega.metodo]}</span>
                      </div>
                      <span className="text-xs text-rd-muted">{formatDateTime(rega.dataEvento)}</span>
                    </div>
                  ))}
                  {!regas.loading && !regas.data?.length ? <p className="text-sm text-rd-muted">Ainda não há regas registadas nesta horta.</p> : null}
                </div>
              </article>
            </>
          ) : (
            <EmptyState icon="🏡" title="Seleciona ou cria uma horta" description="Os canteiros, plantas e regas aparecem aqui." action={<Button onClick={() => setModal('horta')}>Nova horta</Button>} />
          )}
        </div>
      </div>

      <Modal open={modal === 'horta'} title="Nova horta" onClose={() => setModal(null)}>
        {modal === 'horta' ? <HortaForm onCancel={() => setModal(null)} onSaved={id => { setModal(null); reloadHortas(); onSelectHorta(id); }} /> : null}
      </Modal>
      <Modal open={modal === 'canteiro'} title="Novo canteiro" onClose={() => setModal(null)}>
        {modal === 'canteiro' && selectedHorta ? <CanteiroForm hortaId={selectedHorta.id} onCancel={() => setModal(null)} onSaved={id => { setModal(null); canteiros.reload(); setSelectedCanteiroId(id); reloadHortas(); }} /> : null}
      </Modal>
      <Modal open={modal === 'planta'} title="Nova planta" onClose={() => setModal(null)}>
        {modal === 'planta' && selectedCanteiro ? <PlantaForm canteiroId={selectedCanteiro.id} onCancel={() => setModal(null)} onSaved={() => { setModal(null); plantas.reload(); reloadHortas(); }} /> : null}
      </Modal>
      <Modal open={modal === 'rega'} title="Registar rega" onClose={() => setModal(null)}>
        {modal === 'rega' && selectedHorta ? <RegaForm hortaId={selectedHorta.id} canteiroId={selectedCanteiro?.id ?? null} canteiroName={selectedCanteiro?.nome ?? null} onCancel={() => setModal(null)} onSaved={() => { setModal(null); regas.reload(); }} /> : null}
      </Modal>
    </section>
  );
}
