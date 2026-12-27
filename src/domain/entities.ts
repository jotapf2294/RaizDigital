import type { BaseEntity } from './base';
import type {
  BackupEstado,
  DiarioTipo,
  HortaTipo,
  MetodoRega,
  OutboxEventType,
  OutboxStatus,
  PlantaEstado,
  PlanoAdubacaoTipo
} from './codes';

export interface Horta extends BaseEntity {
  nome: string;
  descricao: string | null;
  localizacao: string | null;
  areaM2: number | null;
  tipo: HortaTipo;
}

export interface Canteiro extends BaseEntity {
  hortaId: string;
  nome: string;
  codigo: string | null;
  comprimentoM: number | null;
  larguraM: number | null;
  areaM2: number | null;
  orientacao: string | null;
  tipoSolo: string | null;
  notas: string | null;
}

export interface PlantaInstancia extends BaseEntity {
  canteiroId: string;
  wikiPlantaId: string | null;
  nomeComum: string;
  nomeCientifico: string | null;
  variedade: string | null;
  dataSementeira: string | null;
  dataPlantacao: string | null;
  dataPrevistaColheita: string | null;
  estado: PlantaEstado;
  quantidade: number;
  notas: string | null;
}

export interface EventoRega extends BaseEntity {
  hortaId: string;
  canteiroId: string | null;
  plantaInstanciaId: string | null;
  dataEvento: string;
  litros: number;
  metodo: MetodoRega;
  duracaoMin: number | null;
  notas: string | null;
}

export interface EventoAdubacao extends BaseEntity {
  hortaId: string;
  canteiroId: string | null;
  plantaInstanciaId: string | null;
  dataEvento: string;
  produto: string;
  quantidade: number;
  unidade: string;
  metodo: string | null;
  notas: string | null;
  planoId?: string | null;
}

export interface PlanoAdubacao extends BaseEntity {
  hortaId: string;
  canteiroId: string | null;
  plantaInstanciaId: string | null;
  tipo: PlanoAdubacaoTipo;
  produto: string;
  dose: number;
  unidade: string;
  intervalDays: number;
  nextDueAt: string;
  lastAppliedAt: string | null;
  ativo: boolean;
  notas: string | null;
}

export interface DiarioCampo extends BaseEntity {
  hortaId: string;
  canteiroId: string | null;
  plantaInstanciaId: string | null;
  dataEvento: string;
  tipo: DiarioTipo;
  titulo: string;
  conteudo: string;
  climaJson: string | null;
}

export interface WikiPlanta extends BaseEntity {
  nomeComum: string;
  nomeCientifico: string | null;
  familia: string | null;
  categoria: string | null;
  ciclo: string | null;
  descricao: string;
  epocaSementeira: string | null;
  epocaPlantacao: string | null;
  espacamento: string | null;
  luz: string | null;
  rega: string | null;
  solo: string | null;
  ph: string | null;
  faseLunarIdeal: string | null;
  faseLunarSementeira?: string | null;
  faseLunarPoda?: string | null;
  faseLunarColheita?: string | null;
  editedManually?: boolean;
  adubacaoRecomendada: string | null;
  germinacao: string | null;
  diasAteColheita: number | null;
  companheirismo: string | null;
  pragas: string[];
  tags: string[];
  fontes: string[];
  searchTokens?: string[];
}

export interface WikiRevisao extends BaseEntity {
  wikiPlantaId: string;
  versao: number;
  snapshotJson: string;
  autor: string | null;
  motivo: string | null;
}

export interface CadernoPasta extends BaseEntity {
  nome: string;
  pastaPaiId: string | null;
  ordem: number;
  icone?: string | null;
}

export interface CadernoDoc extends BaseEntity {
  pastaId: string | null;
  titulo: string;
  conteudoMd: string;
  tags: string[];
  favorito: boolean;
  fixado: boolean;
  searchTokens?: string[];
}

export interface CadernoRevisao extends BaseEntity {
  cadernoDocId: string;
  versao: number;
  snapshotJson: string;
  autor: string | null;
  motivo: string | null;
}

export interface AnexoMedia extends BaseEntity {
  entidadeTipo: string;
  entidadeId: string;
  tipoMime: string;
  nomeOriginal: string;
  tamanhoBytes: number;
  hashSha256: string;
  largura: number | null;
  altura: number | null;
  blob: Blob;
  thumbnail: Blob | null;
}

export interface OutboxItem extends BaseEntity {
  aggregateType: string;
  aggregateId: string;
  eventType: OutboxEventType;
  payloadJson: string;
  status: OutboxStatus;
  attempts: number;
  availableAt: string;
  processedAt: string | null;
  lastError: string | null;
}

export interface BackupLog extends BaseEntity {
  ficheiroNome: string;
  tamanhoBytes: number;
  hashSha256: string;
  estado: BackupEstado;
  concluidoEm: string | null;
  erro: string | null;
}

export interface RotationMute extends BaseEntity {
  canteiroId: string | null;
  wikiPlantaId: string | null;
  epoca: string | null;
  motivo: string | null;
  ate: string | null;
}

export interface AppMeta {
  key: string;
  value: unknown;
  updatedAt: string;
}
