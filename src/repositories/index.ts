import type { RaizDigitalDatabase } from '@/db/database';
import { AnexosMediaRepository } from './anexos-repository';
import { BackupsLogRepository } from './backups-repository';
import { CadernoDocsRepository } from './caderno-docs-repository';
import { CadernoPastasRepository } from './caderno-pastas-repository';
import { CadernoRevisoesRepository } from './caderno-revisoes-repository';
import { CanteirosRepository } from './canteiros-repository';
import { CardActionsRepository } from './card-actions-repository';
import { DiariosRepository } from './diarios-repository';
import { EventosAdubacaoRepository, EventosRegaRepository } from './eventos-repository';
import { HortasRepository } from './hortas-repository';
import { OutboxRepository } from './outbox-repository';
import { PlantasRepository } from './plantas-repository';
import { PlanosAdubacaoRepository } from './planos-adubacao-repository';
import { RotationMutesRepository } from './rotation-mutes-repository';
import { WikiRepository } from './wiki-repository';
import { WikiRevisoesRepository } from './wiki-revisoes-repository';

export interface Repositories {
  hortas: HortasRepository;
  canteiros: CanteirosRepository;
  plantas: PlantasRepository;
  eventosRega: EventosRegaRepository;
  eventosAdubacao: EventosAdubacaoRepository;
  planosAdubacao: PlanosAdubacaoRepository;
  diarios: DiariosRepository;
  wiki: WikiRepository;
  wikiRevisoes: WikiRevisoesRepository;
  cadernoPastas: CadernoPastasRepository;
  cadernoDocs: CadernoDocsRepository;
  cadernoRevisoes: CadernoRevisoesRepository;
  anexos: AnexosMediaRepository;
  outbox: OutboxRepository;
  backups: BackupsLogRepository;
  cardActions: CardActionsRepository;
  rotationMutes: RotationMutesRepository;
}

export function createRepositories(db: RaizDigitalDatabase): Repositories {
  return {
    hortas: new HortasRepository(db),
    canteiros: new CanteirosRepository(db),
    plantas: new PlantasRepository(db),
    eventosRega: new EventosRegaRepository(db),
    eventosAdubacao: new EventosAdubacaoRepository(db),
    planosAdubacao: new PlanosAdubacaoRepository(db),
    diarios: new DiariosRepository(db),
    wiki: new WikiRepository(db),
    wikiRevisoes: new WikiRevisoesRepository(db),
    cadernoPastas: new CadernoPastasRepository(db),
    cadernoDocs: new CadernoDocsRepository(db),
    cadernoRevisoes: new CadernoRevisoesRepository(db),
    anexos: new AnexosMediaRepository(db),
    outbox: new OutboxRepository(db),
    backups: new BackupsLogRepository(db),
    cardActions: new CardActionsRepository(db),
    rotationMutes: new RotationMutesRepository(db)
  };
}

export * from './base-repository';
export * from './outbox-repository';
