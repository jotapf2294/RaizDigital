import { useEffect, useState } from 'react';
import { DIARIO_TIPO_LABELS } from '@/domain/codes';
import type { AnexoMedia, DiarioCampo } from '@/domain/entities';
import { useDatabase } from '../../context/DatabaseContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import { formatDateTime } from '../../lib/format';

function PhotoThumb({ anexo }: { anexo: AnexoMedia }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(anexo.thumbnail ?? anexo.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [anexo]);
  return (
    <div className="h-16 w-16 overflow-hidden rounded-lg border border-white/10 bg-black/20">
      {url ? <img src={url} alt={anexo.nomeOriginal} className="h-full w-full object-cover" /> : null}
    </div>
  );
}

export function DiaryEntryCard({ entry }: { entry: DiarioCampo }) {
  const { repos } = useDatabase();
  const anexos = useAsyncData(() => repos.anexos.listByEntity('diario_campo', entry.id), [entry.id]);

  return (
    <article className="rounded-lg border border-white/5 bg-black/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[9px] font-black uppercase text-rd-green">{DIARIO_TIPO_LABELS[entry.tipo]}</span>
        <span className="text-[10px] text-rd-muted">{formatDateTime(entry.dataEvento)}</span>
      </div>
      <h5 className="mt-1 text-sm font-bold">{entry.titulo}</h5>
      {entry.conteudo ? <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-rd-muted">{entry.conteudo}</p> : null}
      {anexos.data?.length ? <div className="mt-2 flex flex-wrap gap-1">{anexos.data.map(anexo => <PhotoThumb key={anexo.id} anexo={anexo} />)}</div> : null}
    </article>
  );
}
