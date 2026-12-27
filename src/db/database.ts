import Dexie, { type Table } from 'dexie';
import type {
  AnexoMedia,
  AppMeta,
  BackupLog,
  CadernoDoc,
  CadernoPasta,
  CadernoRevisao,
  Canteiro,
  DiarioCampo,
  EventoAdubacao,
  EventoRega,
  Horta,
  OutboxItem,
  PlantaInstancia,
  PlanoAdubacao,
  RotationMute,
  WikiPlanta,
  WikiRevisao
} from '@/domain/entities';
import { applyMigrations } from './migrations';

export class RaizDigitalDatabase extends Dexie {
  declare hortas: Table<Horta, string>;
  declare canteiros: Table<Canteiro, string>;
  declare outbox: Table<OutboxItem, string>;
  declare meta: Table<AppMeta, string>;

  get plantasInstancias(): Table<PlantaInstancia, string> { return this.table<PlantaInstancia, string>('plantas_instancias'); }
  get eventosRega(): Table<EventoRega, string> { return this.table<EventoRega, string>('eventos_rega'); }
  get eventosAdubacao(): Table<EventoAdubacao, string> { return this.table<EventoAdubacao, string>('eventos_adubacao'); }
  get diariosCampo(): Table<DiarioCampo, string> { return this.table<DiarioCampo, string>('diarios_campo'); }
  get wikiPlantas(): Table<WikiPlanta, string> { return this.table<WikiPlanta, string>('wiki_plantas'); }
  get wikiRevisoes(): Table<WikiRevisao, string> { return this.table<WikiRevisao, string>('wiki_revisoes'); }
  get cadernoPastas(): Table<CadernoPasta, string> { return this.table<CadernoPasta, string>('caderno_pastas'); }
  get cadernoDocs(): Table<CadernoDoc, string> { return this.table<CadernoDoc, string>('caderno_docs'); }
  get cadernoRevisoes(): Table<CadernoRevisao, string> { return this.table<CadernoRevisao, string>('caderno_revisoes'); }
  get anexosMedia(): Table<AnexoMedia, string> { return this.table<AnexoMedia, string>('anexos_media'); }
  get planosAdubacao(): Table<PlanoAdubacao, string> { return this.table<PlanoAdubacao, string>('planos_adubacao'); }
  get rotationMutes(): Table<RotationMute, string> { return this.table<RotationMute, string>('rotation_mutes'); }
  get backupsLog(): Table<BackupLog, string> { return this.table<BackupLog, string>('backups_log'); }

  constructor(name = 'raiz-digital') {
    super(name);
    applyMigrations(this);
  }
}
