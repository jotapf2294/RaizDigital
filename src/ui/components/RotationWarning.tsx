import { useEffect, useState } from 'react';
import type { WikiPlanta } from '@/domain/entities';
import { checkRotationConflict, epocaAtual, janelaEpoca, type PlantaComFamilia, type RotationConflict } from '@/domain/crop-rotation';
import { useDatabase } from '../context/DatabaseContext';
import { haptic } from '../lib/haptic';
import { formatDate } from '../lib/format';
import { Button } from './Button';

export interface RotationWarningProps {
  canteiroId: string;
  wiki: WikiPlanta | null;
  plantasHistorico: PlantaComFamilia[];
  agora: Date;
  onSilence: (canteiroId: string | null, epoca: string | null) => void;
  onUnsilence: (canteiroId: string | null, epoca: string | null) => void;
}

/** Indicador discreto de rotação de culturas e janelas de época ibéricas. */
export function RotationWarning({ canteiroId, wiki, plantasHistorico, agora, onSilence, onUnsilence }: RotationWarningProps) {
  const { repos } = useDatabase();
  const [mutes, setMutes] = useState<{ canteiroId: string | null; epoca: string | null }[]>([]);
  const epoca = epocaAtual(agora);

  const familia = wiki?.familia ?? null;
  const conflicto: RotationConflict | null = familia ? checkRotationConflict(canteiroId, familia, plantasHistorico, agora) : null;
  const janela = wiki ? janelaEpoca(wiki) : { sementeira: [], plantacao: [], colheita: [] };

  useEffect(() => {
    async function carregar() {
      const lista = await repos.rotationMutes.listByCanteiro(canteiroId);
      setMutes(lista.map(m => ({ canteiroId: m.canteiroId, epoca: m.epoca })));
    }
    carregar();
  }, [canteiroId, repos]);

  const temConflito = conflicto?.conflict ?? false;
  const mostrar = temConflito || janela.sementeira.length > 0 || janela.plantacao.length > 0;

  if (!mostrar) return null;

  return (
    <section className="rounded-xl border border-white/10 bg-rd-card/60 p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
        <h4 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.14em] text-rd-muted">
          <span aria-hidden="true">🔄</span> Rotação e época
        </h4>
      </div>

      {temConflito && conflicto?.ultimaOcupacao ? (
        <div className="rounded-lg border border-rd-warning/30 bg-rd-warning/10 p-2.5 mb-2.5">
          <p className="text-[11px] font-bold text-rd-warning">
            ⚠️ A família <strong>{conflicto.familia}</strong> já ocupou este canteiro há {conflicto.mesesDesde} mês(es).
          </p>
          <p className="text-[10px] text-rd-muted mt-0.5">
            Última ocupação: {formatDate(conflicto.ultimaOcupacao.updatedAt)} · considere outra família botânica neste canteiro.
          </p>
          {!silenciado() && (
            <div className="mt-2 flex items-center gap-1.5">
              <Button variant="ghost" onClick={() => { onSilence(canteiroId, epoca); haptic(8); }}>
                Silenciar aviso nesta época
              </Button>
              <Button variant="ghost" onClick={() => { onSilence(canteiroId, null); haptic(8); }}>
                Silenciar neste canteiro
              </Button>
            </div>
          )}
          {silenciado() && (
            <p className="mt-1.5 text-[10px] text-rd-muted">Aviso silenciado para esta época.</p>
          )}
        </div>
      ) : null}

      {(janela.sementeira.length > 0 || janela.plantacao.length > 0) && (
        <div className="rounded-lg border border-rd-primary/25 bg-rd-primary/5 p-2.5">
          <div className="flex flex-wrap gap-2 text-[10px] font-bold">
            {janela.sementeira.length ? (
              <span className="rounded-full bg-black/25 px-2 py-0.5">
                🌱 Sementeira: {janela.sementeira.join(' · ')}
              </span>
            ) : null}
            {janela.plantacao.length ? (
              <span className="rounded-full bg-black/25 px-2 py-0.5">
                🌿 Plantação: {janela.plantacao.join(' · ')}
              </span>
            ) : null}
            {janela.colheita.length ? (
              <span className="rounded-full bg-black/25 px-2 py-0.5">
                ⏱ Colheita: {janela.colheita.join(' · ')}
              </span>
            ) : null}
          </div>
          {wiki?.diasAteColheita !== null && (
            <p className="mt-1 text-[10px] text-rd-muted">
              Estimativa: {wiki?.diasAteColheita} dias até colheita após plantação.
            </p>
          )}
        </div>
      )}

      {silenciado() && !temConflito && (
        <Button variant="ghost" onClick={() => { onUnsilence(canteiroId, epoca); haptic(8); }}>
          Reactivar aviso desta época
        </Button>
      )}
    </section>
  );

  function silenciado(): boolean {
    return mutes.some(m => m.canteiroId === canteiroId && m.epoca === epoca);
  }
}
