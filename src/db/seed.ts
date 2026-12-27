import { z } from 'zod';
import { createBase } from '@/domain/base';
import type { CadernoDoc, CadernoPasta, Canteiro, EventoRega, Horta, PlantaInstancia, WikiPlanta } from '@/domain/entities';
import { nowIso } from '@/domain/time';
import { WIKI_TEMPLATES } from '@/domain/wiki-templates';
import type { Repositories } from '@/repositories';
import type { RaizDigitalDatabase } from './database';
import { seedIberianBatch1, seedIberianBatch2, seedIberianBatch3, seedIberianBatch4, seedIberianBatch5, type SeedIberiaResult } from './seed-iberia';
import { seedOfficialGuides, type SeedGuidesResult } from './seed-official-guides';
import { seedPracticalGuides, type SeedPracticalGuidesResult } from './seed-practical-guides';
import { seedWikiId } from './seed-utils';
import { withSeedLock } from './seed-lock';

export { seedWikiId } from './seed-utils';

export const SEED_MARKER = 'seed.phase2';
export const SEED_WIKI_PACK_MARKER = 'seed.wiki.pack';
export const SEED_WIKI_VERSION = 1;

export type SeedWikiPack = 'inicial' | 'completo';

export interface SeedWikiOptions {
  pack?: SeedWikiPack;
  updateUnedited?: boolean;
  force?: boolean;
  now?: string;
}

export interface SeedWikiResult {
  pack: SeedWikiPack;
  created: number;
  updated: number;
  skipped: number;
  total: number;
}

type SeedWikiData = Omit<Partial<WikiPlanta>, keyof ReturnType<typeof createBase> | 'searchTokens' | 'editedManually'> & {
  nomeComum: string;
};

export type SeedWikiDefinition = SeedWikiData & {
  slug: string;
  pack: SeedWikiPack;
};

interface SeedPackState {
  version: number;
  pack: SeedWikiPack;
  seededAt: string;
  records: Record<string, { seededAt: string }>;
  templates?: string[];
}

const seedWikiOptionsSchema = z.object({
  pack: z.enum(['inicial', 'completo']).default('inicial'),
  updateUnedited: z.boolean().default(false),
  force: z.boolean().default(false)
});

export const SEED_WIKI_IDS = {
  tomate: seedWikiId('tomate'),
  alface: seedWikiId('alface'),
  manjericao: seedWikiId('manjericao')
} as const;

const SEED_WIKI_DEFINITIONS: readonly SeedWikiDefinition[] = [
  {
    slug: 'laranjeira', pack: 'inicial', nomeComum: 'Laranjeira', nomeCientifico: 'Citrus × sinensis', familia: 'Rutaceae', categoria: 'Citrinos', ciclo: 'Perene',
    descricao: 'Citrino de sol, sensível a geadas e a solos encharcados. Produz melhor com rega profunda e poda arejada.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Profundo, fértil e bem drenado', ph: '5,5-6,5', rega: 'Profunda e regular; reduzir no inverno',
    adubacaoRecomendada: 'Orgânica: composto e estrume curado na primavera. Mineral: adubo cítrico pobre em cloro no verão.',
    espacamento: '4-6 m', germinacao: 'Muda enxertada', diasAteColheita: null,
    companheirismo: 'Boas: calêndula, alho, ervilha. Evitar: tomate, batata.',
    pragas: ['Cochonilha', 'Mosca-branca', 'Ácaro', 'Pulgão'], tags: ['citrino', 'árvore', 'fruto', 'perene'],
    epocaSementeira: 'Muda enxertada no outono ou primavera', epocaPlantacao: 'Outono a primavera'
  },
  {
    slug: 'limoeiro', pack: 'inicial', nomeComum: 'Limoeiro', nomeCientifico: 'Citrus × limon', familia: 'Rutaceae', categoria: 'Citrinos', ciclo: 'Perene',
    descricao: 'Citrino vigoroso e quase contínuo na floração. Evita ventos fortes, geadas e excesso de água.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Bem drenado e rico em matéria orgânica', ph: '5,5-6,5', rega: 'Regular no verão; deixar secar entre regas',
    adubacaoRecomendada: 'Orgânica: composto na copa. Mineral: potássio e magnésio na primavera.',
    espacamento: '3-5 m', germinacao: 'Muda enxertada', diasAteColheita: null,
    companheirismo: 'Boas: calêndula, manjericão. Evitar: tomate, pimento.',
    pragas: ['Cochonilha', 'Trips', 'Ácaro', 'Míldio'], tags: ['citrino', 'árvore', 'fruto', 'perene'],
    epocaSementeira: 'Muda enxertada na primavera', epocaPlantacao: 'Primavera ou outono'
  },
  {
    slug: 'macieira', pack: 'inicial', nomeComum: 'Macieira', nomeCientifico: 'Malus domestica', familia: 'Rosaceae', categoria: 'Fruteiras', ciclo: 'Perene',
    descricao: 'Árvore de clima temperado; precisa de polinização cruzada e poda de inverno.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Profundo, fértil e bem drenado', ph: '6,0-7,0', rega: 'Regular na formação; moderada depois',
    adubacaoRecomendada: 'Orgânica: composto no inverno. Mineral: equilíbrio com potássio na frutificação.',
    espacamento: '3-5 m', germinacao: 'Muda enxertada', diasAteColheita: null,
    companheirismo: 'Boas: alho, cebolinha, calêndula. Evitar: batata.',
    pragas: ['Bichado','Pulgão','Míldio','Sarna'], tags: ['árvore','fruto','perene','temperado'],
    epocaSementeira: 'Muda enxertada em dormência', epocaPlantacao: 'Outono a inverno'
  },
  {
    slug: 'pereira', pack: 'completo', nomeComum: 'Pereira', nomeCientifico: 'Pyrus communis', familia: 'Rosaceae', categoria: 'Fruteiras', ciclo: 'Perene',
    descricao: 'Fruteira de floração precoce, sensível a geadas tardias. Podar em minguante e manter palha na base.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Fértil, fresco e bem drenado', ph: '6,0-7,0', rega: 'Regular no primeiro verão',
    adubacaoRecomendada: 'Orgânica: composto no outono. Mineral: potássio na primavera.',
    espacamento: '3-5 m', germinacao: 'Muda enxertada', diasAteColheita: null,
    companheirismo: 'Boas: alho, calêndula. Evitar: batata.',
    pragas: ['Bichado','Pulgão','Sarna','Fogo bacteriano'], tags: ['árvore','fruto','perene'],
    epocaSementeira: 'Muda enxertada em dormência', epocaPlantacao: 'Outono a inverno'
  },
  {
    slug: 'figueira', pack: 'completo', nomeComum: 'Figueira', nomeCientifico: 'Ficus carica', familia: 'Moraceae', categoria: 'Fruteiras', ciclo: 'Perene',
    descricao: 'Rústica e tolerante à seca. Prefere calor, sol e poda moderada para arejar a copa.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Bem drenado, mesmo pobre', ph: '6,0-7,5', rega: 'Moderada; tolera seca depois de estabelecida',
    adubacaoRecomendada: 'Orgânica: composto e cinza de madeira moderada. Mineral: pouco azoto.',
    espacamento: '3-6 m', germinacao: 'Estaca', diasAteColheita: null,
    companheirismo: 'Boas: alecrim, lavanda. Evitar: plantas muito exigentes em água.',
    pragas: ['Mosca-do-figo','Cochonilha','Ferrugem'], tags: ['árvore','fruto','perene','mediterrânico'],
    epocaSementeira: 'Estaca no inverno', epocaPlantacao: 'Outono ou primavera'
  },
  {
    slug: 'oliveira', pack: 'completo', nomeComum: 'Oliveira', nomeCientifico: 'Olea europaea', familia: 'Oleaceae', categoria: 'Fruteiras', ciclo: 'Perene',
    descricao: 'Árvore mediterrânica de longa vida. Exige sol, drenagem e poda de renovação.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Pedregoso, alcalino e bem drenado', ph: '6,5-8,0', rega: 'Baixa; profunda apenas em seca prolongada',
    adubacaoRecomendada: 'Orgânica: composto no inverno. Mineral: boro e potássio conforme análise.',
    espacamento: '5-8 m', germinacao: 'Estaca ou muda', diasAteColheita: null,
    companheirismo: 'Boas: lavanda, alecrim, leguminosas. Evitar: excesso de água na copa.',
    pragas: ['Mosca-da-oliveira','Cochonilha','Traça'], tags: ['árvore','fruto','perene','mediterrânico'],
    epocaSementeira: 'Estaca na primavera', epocaPlantacao: 'Outono ou primavera'
  },
  {
    slug: 'tomate', pack: 'inicial', nomeComum: 'Tomate', nomeCientifico: 'Solanum lycopersicum', familia: 'Solanaceae', categoria: 'Hortícolas', ciclo: 'Anual',
    descricao: 'Fruto de pleno sol; tutorar, arejar e regar na raiz para reduzir doenças.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Fértil, profundo e bem drenado', ph: '6,0-6,8', rega: 'Regular e profunda na raiz',
    adubacaoRecomendada: 'Orgânica: composto na plantação e cobertura. Mineral: potássio e cálcio na frutificação.',
    espacamento: '40-60 cm entre plantas', germinacao: '5-10 dias', diasAteColheita: 90,
    companheirismo: 'Boas: manjericão, cenoura, alface. Evitar: batata, funcho.',
    pragas: ['Tuta absoluta','Mosca-branca','Pulgão','Míldio'], tags: ['hortícola','fruto','solanaceae','tutor'],
    epocaSementeira: 'Fevereiro a abril em abrigo', epocaPlantacao: 'Março a junho'
  },
  {
    slug: 'alface', pack: 'inicial', nomeComum: 'Alface', nomeCientifico: 'Lactuca sativa', familia: 'Asteraceae', categoria: 'Hortícolas', ciclo: 'Anual',
    descricao: 'Cultura rápida de tempo ameno; manter humidade uniforme e evitar calor forte.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol a meia-sombra', solo: 'Fresco, fértil e bem drenado', ph: '6,0-7,0', rega: 'Frequente e ligeira',
    adubacaoRecomendada: 'Orgânica: composto leve. Mineral: azoto moderado no início.',
    espacamento: '20-30 cm entre plantas', germinacao: '7-14 dias', diasAteColheita: 60,
    companheirismo: 'Boas: cenoura, rabanete, cebolinha. Evitar: salsa.',
    pragas: ['Pulgão','Caracóis','Lagartas','Míldio'], tags: ['hortícola','folha','rápida'],
    epocaSementeira: 'Setembro a março', epocaPlantacao: 'Outubro a abril'
  },
  {
    slug: 'cenoura', pack: 'inicial', nomeComum: 'Cenoura', nomeCientifico: 'Daucus carota', familia: 'Apiaceae', categoria: 'Hortícolas', ciclo: 'Anual/bienal cultivada',
    descricao: 'Raiz de solo solto e profundo. Semear ralo e desbastar para evitar deformações.',
    faseLunarSementeira: 'Lua minguante', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno a meia-sombra', solo: 'Solto, profundo e sem pedras', ph: '6,0-7,0', rega: 'Regular e uniforme',
    adubacaoRecomendada: 'Orgânica: composto bem curado. Mineral: evitar azoto excessivo.',
    espacamento: '5-8 cm entre plantas', germinacao: '10-20 dias', diasAteColheita: 80,
    companheirismo: 'Boas: cebola, alho, ervilha. Evitar: endro, funcho.',
    pragas: ['Mosca-da-cenoura','Pulgão','Nematodes'], tags: ['hortícola','raiz','solo-solto'],
    epocaSementeira: 'Todo o ano em clima temperado', epocaPlantacao: 'Setembro a março'
  },
  {
    slug: 'cebola', pack: 'completo', nomeComum: 'Cebola', nomeCientifico: 'Allium cepa', familia: 'Amaryllidaceae', categoria: 'Hortícolas', ciclo: 'Anual',
    descricao: 'Bolbo de dias longos ou curtos conforme a variedade. Reduzir rega antes da colheita.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Solto, fértil e bem drenado', ph: '6,0-7,0', rega: 'Moderada; parar antes da maturação',
    adubacaoRecomendada: 'Orgânica: composto e cinza. Mineral: fósforo na plantação; pouco azoto tardio.',
    espacamento: '10-15 cm entre plantas', germinacao: '10-20 dias', diasAteColheita: 120,
    companheirismo: 'Boas: cenoura, beterraba, alface. Evitar: feijão, ervilha.',
    pragas: ['Mosca-da-cebola','Trips','Míldio'], tags: ['hortícola','bolbo','allium'],
    epocaSementeira: 'Agosto a dezembro', epocaPlantacao: 'Novembro a fevereiro'
  },
  {
    slug: 'courgette', pack: 'completo', nomeComum: 'Courgette', nomeCientifico: 'Cucurbita pepo', familia: 'Cucurbitaceae', categoria: 'Hortícolas', ciclo: 'Anual',
    descricao: 'Planta vigorosa de verão; colher cedo e manter rega regular para evitar flores a cair.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Fértil, profundo e bem drenado', ph: '6,0-7,5', rega: 'Regular na raiz',
    adubacaoRecomendada: 'Orgânica: composto e estrume curado. Mineral: potássio na floração.',
    espacamento: '80-120 cm entre plantas', germinacao: '5-10 dias', diasAteColheita: 55,
    companheirismo: 'Boas: feijão, milho, cebolinha. Evitar: batata.',
    pragas: ['Pulgão','Mosca-branca','Oídio'], tags: ['hortícola','fruto','verão'],
    epocaSementeira: 'Abril a junho', epocaPlantacao: 'Maio a julho'
  },
  {
    slug: 'manjericao', pack: 'inicial', nomeComum: 'Manjericão', nomeCientifico: 'Ocimum basilicum', familia: 'Lamiaceae', categoria: 'Aromáticas', ciclo: 'Anual',
    descricao: 'Aromática de sol e calor. Colher pontas para estimular ramos laterais.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Fértil e bem drenado', ph: '6,0-7,5', rega: 'Regular, sem encharcar',
    adubacaoRecomendada: 'Orgânica: composto leve. Mineral: pouco azoto; potássio moderado.',
    espacamento: '20-30 cm', germinacao: '8-14 dias', diasAteColheita: 70,
    companheirismo: 'Boas: tomate, pimento. Evitar: erva-doce.',
    pragas: ['Pulgão','Mosca-branca','Míldio'], tags: ['aromática','culinária','lamiaceae'],
    epocaSementeira: 'Março a julho', epocaPlantacao: 'Depois do risco de geada'
  },
  {
    slug: 'alecrim', pack: 'inicial', nomeComum: 'Alecrim', nomeCientifico: 'Salvia rosmarinus', familia: 'Lamiaceae', categoria: 'Aromáticas', ciclo: 'Perene',
    descricao: 'Arbusto mediterrânico resistente à seca. Exige drenagem e poda leve depois da floração.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Leve, pobre a médio e muito bem drenado', ph: '6,0-7,5', rega: 'Baixa depois de estabelecido',
    adubacaoRecomendada: 'Orgânica: composto uma vez por ano. Mineral: evitar excesso de azoto.',
    espacamento: '60-120 cm', germinacao: '15-30 dias', diasAteColheita: 90,
    companheirismo: 'Boas: couve, feijão. Evitar: excesso de água.',
    pragas: ['Cochonilha','Podridão radicular'], tags: ['aromática','medicinal','perene','seco'],
    epocaSementeira: 'Semente ou estaca na primavera', epocaPlantacao: 'Primavera ou outono'
  },
  {
    slug: 'hortela', pack: 'inicial', nomeComum: 'Hortelã', nomeCientifico: 'Mentha spicata', familia: 'Lamiaceae', categoria: 'Aromáticas', ciclo: 'Perene',
    descricao: 'Perene expansiva; cultivar em vaso ou conter as raízes. Prefere humidade sem encharcar.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol a meia-sombra', solo: 'Fértil, fresco e bem drenado', ph: '6,0-7,5', rega: 'Regular; solo fresco',
    adubacaoRecomendada: 'Orgânica: composto na primavera. Mineral: pouco azoto.',
    espacamento: '30-45 cm; conter expansão', germinacao: '10-20 dias', diasAteColheita: 60,
    companheirismo: 'Boas: couve, tomate. Evitar: outras mentas no mesmo vaso.',
    pragas: ['Pulgão','Ferrugem da hortelã'], tags: ['aromática','medicinal','perene','vaso'],
    epocaSementeira: 'Estaca ou divisão na primavera', epocaPlantacao: 'Primavera ou outono'
  },
  {
    slug: 'lavanda', pack: 'inicial', nomeComum: 'Lavanda', nomeCientifico: 'Lavandula angustifolia', familia: 'Lamiaceae', categoria: 'Medicinais', ciclo: 'Perene',
    descricao: 'Aromática mediterrânica de sol e solo seco. Podar depois da floração, sem cortar madeira velha em excesso.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Pobre, pedregoso e bem drenado', ph: '6,5-8,0', rega: 'Baixa; evitar humidade na copa',
    adubacaoRecomendada: 'Orgânica: composto leve. Mineral: evitar azoto.',
    espacamento: '40-60 cm', germinacao: '14-28 dias', diasAteColheita: 120,
    companheirismo: 'Boas: alecrim, oliveira, tomate. Evitar: plantas exigentes em água.',
    pragas: ['Cochonilha','Podridão'], tags: ['medicinal','aromática','perene','seco'],
    epocaSementeira: 'Semente ou estaca na primavera', epocaPlantacao: 'Primavera ou outono'
  },
  {
    slug: 'camomila', pack: 'completo', nomeComum: 'Camomila', nomeCientifico: 'Matricaria chamomilla', familia: 'Asteraceae', categoria: 'Medicinais', ciclo: 'Anual',
    descricao: 'Flor medicinal de crescimento rápido; colher flores abertas e secar à sombra.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol a meia-sombra', solo: 'Leve e bem drenado', ph: '6,0-7,5', rega: 'Moderada',
    adubacaoRecomendada: 'Orgânica: composto leve. Mineral: pouco azoto.',
    espacamento: '20-30 cm', germinacao: '7-14 dias', diasAteColheita: 70,
    companheirismo: 'Boas: hortícolas em geral. Evitar: excesso de azoto.',
    pragas: ['Pulgão','Oídio'], tags: ['medicinal','flor','anual'],
    epocaSementeira: 'Setembro a abril', epocaPlantacao: 'Outono a primavera'
  },
  {
    slug: 'calendula', pack: 'completo', nomeComum: 'Calêndula', nomeCientifico: 'Calendula officinalis', familia: 'Asteraceae', categoria: 'Medicinais', ciclo: 'Anual',
    descricao: 'Flor medicinal e companheira, atrai polinizadores e ajuda a distrair pragas.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Fértil e bem drenado', ph: '5,5-7,0', rega: 'Moderada',
    adubacaoRecomendada: 'Orgânica: composto. Mineral: pouco azoto.',
    espacamento: '25-40 cm', germinacao: '7-14 dias', diasAteColheita: 60,
    companheirismo: 'Boas: tomate, alface, couve. Evitar: poucas incompatibilidades conhecidas.',
    pragas: ['Pulgão','Oídio'], tags: ['medicinal','flor','companheira'],
    epocaSementeira: 'Primavera a outono', epocaPlantacao: 'Primavera a outono'
  },
  {
    slug: 'tremoco', pack: 'inicial', nomeComum: 'Tremoço', nomeCientifico: 'Lupinus spp.', familia: 'Fabaceae', categoria: 'Leguminosas de cobertura', ciclo: 'Anual',
    descricao: 'Leguminosa de cobertura e adubação verde; fixa azoto e melhora a estrutura do solo.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol a meia-sombra', solo: 'Pobre a médio, bem drenado', ph: '5,5-7,0', rega: 'Moderada',
    adubacaoRecomendada: 'Orgânica: incorporar a biomassa no solo. Mineral: dispensar azoto; corrigir fósforo/potássio conforme análise.',
    espacamento: 'Semeadura densa', germinacao: '7-14 dias', diasAteColheita: 60,
    companheirismo: 'Boas: hortícolas antes da rotação. Evitar: excesso de azoto.',
    pragas: ['Pulgão','Caracóis'], tags: ['cobertura','leguminosa','azoto','solo'],
    epocaSementeira: 'Outono a primavera', epocaPlantacao: 'Outono a primavera'
  },
  {
    slug: 'ervilhaca', pack: 'completo', nomeComum: 'Ervilhaca', nomeCientifico: 'Vicia sativa', familia: 'Fabaceae', categoria: 'Leguminosas de cobertura', ciclo: 'Anual',
    descricao: 'Cobertura rústica de inverno; fixa azoto e protege o solo da erosão.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol a meia-sombra', solo: 'Tolerante, evitar encharcamento', ph: '5,5-7,5', rega: 'Baixa a moderada',
    adubacaoRecomendada: 'Orgânica: corte e incorporação antes da floração completa. Mineral: dispensar azoto; corrigir o solo conforme análise.',
    espacamento: 'Semeadura densa', germinacao: '5-12 dias', diasAteColheita: 45,
    companheirismo: 'Boas: cereais e hortícolas em rotação. Evitar: excesso de azoto.',
    pragas: ['Pulgão','Caracóis'], tags: ['cobertura','leguminosa','inverno','azoto'],
    epocaSementeira: 'Outono a inverno', epocaPlantacao: 'Outono a inverno'
  },
  {
    slug: 'fava', pack: 'completo', nomeComum: 'Fava', nomeCientifico: 'Vicia faba', familia: 'Fabaceae', categoria: 'Leguminosas de cobertura', ciclo: 'Anual',
    descricao: 'Leguminosa de inverno para grão e adubação verde. Suporta frio e melhora o solo.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Fértil e bem drenado', ph: '6,0-7,5', rega: 'Moderada',
    adubacaoRecomendada: 'Orgânica: composto leve. Evitar azoto mineral.',
    espacamento: '20-30 cm', germinacao: '7-14 dias', diasAteColheita: 120,
    companheirismo: 'Boas: couve, cenoura. Evitar: cebola, alho.',
    pragas: ['Pulgão-negro','Caracóis','Ferrugem'], tags: ['cobertura','leguminosa','grão','inverno'],
    epocaSementeira: 'Outono a inverno', epocaPlantacao: 'Outono a inverno'
  },
  {
    slug: 'feijao-trepador', pack: 'inicial', nomeComum: 'Feijão trepador', nomeCientifico: 'Phaseolus vulgaris', familia: 'Fabaceae', categoria: 'Trepadeiras', ciclo: 'Anual',
    descricao: 'Leguminosa de hábito trepador; precisa de tutor alto e rega regular na floração.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Leve, fértil e bem drenado', ph: '6,0-7,0', rega: 'Regular; evitar excesso na floração',
    adubacaoRecomendada: 'Orgânica: composto. Mineral: pouco azoto; fósforo e potássio moderados.',
    espacamento: '20-30 cm com tutor', germinacao: '6-12 dias', diasAteColheita: 75,
    companheirismo: 'Boas: milho, cenoura, couve. Evitar: cebola, alho.',
    pragas: ['Pulgão','Lagarta','Ferrugem'], tags: ['trepadeira','leguminosa','tutor','grão'],
    epocaSementeira: 'Abril a julho', epocaPlantacao: 'Maio a julho'
  },
  {
    slug: 'videira', pack: 'completo', nomeComum: 'Videira', nomeCientifico: 'Vitis vinifera', familia: 'Vitaceae', categoria: 'Trepadeiras', ciclo: 'Perene',
    descricao: 'Trepadeira de fruto; poda de inverno e desbaste de verão são essenciais. Escolher porta-enxerto conforme o solo.',
    faseLunarSementeira: 'Lua crescente', faseLunarPoda: 'Lua minguante', faseLunarColheita: 'Lua cheia',
    luz: 'Sol pleno', solo: 'Bem drenado, mesmo pedregoso', ph: '6,0-7,5', rega: 'Moderada; reduzir na maturação',
    adubacaoRecomendada: 'Orgânica: composto no inverno. Mineral: potássio e magnésio conforme análise.',
    espacamento: '1,5-3 m', germinacao: 'Estaca enxertada', diasAteColheita: null,
    companheirismo: 'Boas: alho, cebola, calêndula. Evitar: couve e batata.',
    pragas: ['Míldio','Oídio','Cochonilha','Traça'], tags: ['trepadeira','fruto','perene','vinho'],
    epocaSementeira: 'Estaca no inverno', epocaPlantacao: 'Inverno a primavera'
  },
  {
    slug: 'pleurotus', pack: 'inicial', nomeComum: 'Pleurotus (repolga)', nomeCientifico: 'Pleurotus ostreatus', familia: 'Pleurotaceae', categoria: 'Fungos', ciclo: 'Curto',
    descricao: 'Cogumelo saprófito cultivado em palha ou serradura pasteurizada. Exige humidade alta e boa ventilação.',
    faseLunarSementeira: 'Lua nova', faseLunarPoda: 'Não aplicável', faseLunarColheita: 'Lua minguante',
    luz: 'Sombra / luz indireta', solo: 'Substrato pasteurizado', ph: '5,0-6,5', rega: 'Humidade alta, sem encharcar',
    adubacaoRecomendada: 'Orgânica: substrato próprio (palha/serrradura). Mineral: não aplicar fertilizante convencional.',
    espacamento: 'Blocos ou sacos', germinacao: 'Colonização 10-21 dias', diasAteColheita: 30,
    companheirismo: 'Boas: zona isolada e ventilada. Evitar: proximidade de cultivos sensíveis a humidade e esporos.',
    pragas: ['Mofo verde','Mosquito-do-vinagre','Molho bacteriano'], tags: ['fungo','cogumelo','sombra','substrato'],
    epocaSementeira: 'Todo o ano com temperatura controlada', epocaPlantacao: 'Todo o ano'
  },
  {
    slug: 'shiitake', pack: 'completo', nomeComum: 'Shiitake', nomeCientifico: 'Lentinula edodes', familia: 'Omphalotaceae', categoria: 'Fungos', ciclo: 'Curto',
    descricao: 'Cogumelo de madeira; cultivar em troncos ou substrato próprio. Alternar períodos húmidos e de descanso.',
    faseLunarSementeira: 'Lua nova', faseLunarPoda: 'Não aplicável', faseLunarColheita: 'Lua minguante',
    luz: 'Sombra', solo: 'Substrato específico para cogumelos', ph: '5,0-6,5', rega: 'Humidade alta com renovação de ar',
    adubacaoRecomendada: 'Orgânica: substrato de madeira próprio. Mineral: não aplicar; controlar humidade e contaminação.',
    espacamento: 'Blocos ou troncos espaçados', germinacao: 'Colonização 20-40 dias', diasAteColheita: 45,
    companheirismo: 'Boas: zona isolada e ventilada. Evitar: proximidade de cultivos sensíveis a humidade e esporos.',
    pragas: ['Mofo verde','Trichoderma','Mosca-do-fungo'], tags: ['fungo','cogumelo','sombra','madeira'],
    epocaSementeira: 'Todo o ano com temperatura adequada', epocaPlantacao: 'Todo o ano'
  }
];

function toWikiPlanta(definition: SeedWikiDefinition, now: string): WikiPlanta {
  const { slug, pack, ...data } = definition;
  void pack;
  return {
    ...createBase(now),
    ...data,
    id: seedWikiId(slug),
    editedManually: false,
    nomeComum: data.nomeComum,
    nomeCientifico: data.nomeCientifico ?? null,
    familia: data.familia ?? null,
    categoria: data.categoria ?? null,
    ciclo: data.ciclo ?? null,
    descricao: data.descricao ?? '',
    epocaSementeira: data.epocaSementeira ?? null,
    epocaPlantacao: data.epocaPlantacao ?? null,
    espacamento: data.espacamento ?? null,
    luz: data.luz ?? null,
    rega: data.rega ?? null,
    solo: data.solo ?? null,
    ph: data.ph ?? null,
    faseLunarIdeal: data.faseLunarSementeira ?? data.faseLunarIdeal ?? null,
    faseLunarSementeira: data.faseLunarSementeira ?? null,
    faseLunarPoda: data.faseLunarPoda ?? null,
    faseLunarColheita: data.faseLunarColheita ?? null,
    adubacaoRecomendada: data.adubacaoRecomendada ?? null,
    germinacao: data.germinacao ?? null,
    diasAteColheita: data.diasAteColheita ?? null,
    companheirismo: data.companheirismo ?? null,
    pragas: data.pragas ?? [],
    tags: data.tags ?? [],
    fontes: data.fontes ?? ['Pack Raiz Digital']
  };
}

export async function seedWikiPack(db: RaizDigitalDatabase, repos: Repositories, options: SeedWikiOptions = {}): Promise<SeedWikiResult> {
  const parsed = seedWikiOptionsSchema.parse({
    pack: options.pack ?? 'inicial',
    updateUnedited: options.updateUnedited ?? false,
    force: options.force ?? false
  });
  const now = options.now ?? nowIso();
  const marker = await db.meta.get(SEED_WIKI_PACK_MARKER);
  const state = marker?.value && typeof marker.value === 'object' ? marker.value as SeedPackState : undefined;
  const records = { ...(state?.records ?? {}) };
  const selected = SEED_WIKI_DEFINITIONS.filter(definition => parsed.pack === 'completo' || definition.pack === 'inicial');

  let created = 0;
  let updated = 0;
  let skipped = 0;
  for (const definition of selected) {
    const plant = toWikiPlanta(definition, now);
    const existing = await db.wikiPlantas.get(plant.id);
    if (!existing) {
      const saved = await repos.wiki.saveWithRevision(plant, 'seed', `Pack Wiki ${parsed.pack}`);
      records[saved.id] = { seededAt: saved.updatedAt };
      created += 1;
      continue;
    }
    if (existing.deletedAt) {
      skipped += 1;
      continue;
    }
    const recordMarker = records[plant.id];
    const isEdited = existing.editedManually === true
      || (existing.editedManually === undefined && !recordMarker)
      || Boolean(recordMarker?.seededAt && existing.updatedAt > recordMarker.seededAt);
    if (parsed.force || (parsed.updateUnedited && !isEdited)) {
      const saved = await repos.wiki.saveWithRevision({ ...plant, createdAt: existing.createdAt }, 'seed', `Atualização do pack Wiki ${parsed.pack}`);
      records[saved.id] = { seededAt: saved.updatedAt };
      updated += 1;
    } else {
      skipped += 1;
    }
  }

  await db.meta.put({
    key: SEED_WIKI_PACK_MARKER,
    value: {
      version: SEED_WIKI_VERSION,
      pack: parsed.pack,
      seededAt: now,
      records,
      templates: WIKI_TEMPLATES.map(template => template.id)
    } satisfies SeedPackState,
    updatedAt: now
  });
  return { pack: parsed.pack, created, updated, skipped, total: selected.length };
}

const IDS = {
  hortaPrincipal: '0192a000-0000-7000-8000-000000000001',
  hortaEstufa: '0192a000-0000-7000-8000-000000000002',
  hortaVaranda: '0192a000-0000-7000-8000-000000000003',
  canteiroPrincipalNorte: '0192a000-0000-7000-8000-000000000101',
  canteiroPrincipalSul: '0192a000-0000-7000-8000-000000000102',
  canteiroEstufa: '0192a000-0000-7000-8000-000000000103',
  canteiroVaranda: '0192a000-0000-7000-8000-000000000104',
  plantaTomate: '0192a000-0000-7000-8000-000000000201',
  plantaAlface: '0192a000-0000-7000-8000-000000000202',
  plantaManjericao: '0192a000-0000-7000-8000-000000000203',
  pastaPlaneamento: '0192a000-0000-7000-8000-000000000401',
  docRotacao: '0192a000-0000-7000-8000-000000000402',
  docRega: '0192a000-0000-7000-8000-000000000403',
  regaPrincipal: '0192a000-0000-7000-8000-000000000501',
  regaEstufa: '0192a000-0000-7000-8000-000000000502'
} as const;

function withId(id: string, now: string) {
  return { ...createBase(now), id };
}

async function exists(repository: { findById: (id: string, options: { includeDeleted: boolean }) => Promise<unknown> }, id: string): Promise<boolean> {
  return Boolean(await repository.findById(id, { includeDeleted: true }));
}

export async function seedLocalData(db: RaizDigitalDatabase, repos: Repositories, { now = nowIso() } = {}): Promise<{ seeded: boolean; wiki: SeedWikiResult; iberia: SeedIberiaResult; guides: SeedGuidesResult; practicalGuides: SeedPracticalGuidesResult }> {
  return withSeedLock(async () => {
    const wiki = await seedWikiPack(db, repos, { pack: 'inicial', now });
    const iberia1 = await seedIberianBatch1(db, repos, { now });
    const iberia2 = await seedIberianBatch2(db, repos, { now });
    const iberia3 = await seedIberianBatch3(db, repos, { now });
    const iberia4 = await seedIberianBatch4(db, repos, { now });
    const iberia5 = await seedIberianBatch5(db, repos, { now });
    const iberia: SeedIberiaResult = {
      created: iberia1.created + iberia2.created + iberia3.created + iberia4.created + iberia5.created,
      updated: iberia1.updated + iberia2.updated + iberia3.updated + iberia4.updated + iberia5.updated,
      skipped: iberia1.skipped + iberia2.skipped + iberia3.skipped + iberia4.skipped + iberia5.skipped,
      total: iberia1.total + iberia2.total + iberia3.total + iberia4.total + iberia5.total
    };
    const guides = await seedOfficialGuides(db, repos, { now });
    const practicalGuides = await seedPracticalGuides(db, repos, { now });
    const marker = await db.meta.get(SEED_MARKER);
    if (marker) return { seeded: false, wiki, iberia, guides, practicalGuides };

    const daysBefore = (days: number) => new Date(Date.parse(now) - days * 86400000).toISOString();
    const hortas: Horta[] = [
      { ...withId(IDS.hortaPrincipal, now), createdAt: daysBefore(45), nome: 'Horta Principal', descricao: 'Canteiros exteriores e rotação de culturas.', localizacao: 'Quintal', areaM2: 24, tipo: 'horta' },
      { ...withId(IDS.hortaEstufa, now), createdAt: daysBefore(20), nome: 'Estufa', descricao: 'Cultivo protegido e propagação.', localizacao: 'Estufa', areaM2: 9, tipo: 'estufa' },
      { ...withId(IDS.hortaVaranda, now), nome: 'Varanda', descricao: 'Aromáticas e vasos pequenos.', localizacao: 'Varanda sul', areaM2: 4, tipo: 'varanda' }
    ];
    for (const horta of hortas) if (!(await exists(repos.hortas, horta.id))) await repos.hortas.create(horta);

    const canteiros: Canteiro[] = [
      { ...withId(IDS.canteiroPrincipalNorte, now), hortaId: IDS.hortaPrincipal, nome: 'Canteiro Norte', codigo: 'HP-N', comprimentoM: 4, larguraM: 1.2, areaM2: 4.8, orientacao: 'Norte-Sul', tipoSolo: 'Franco-arenoso', notas: 'Boa exposição solar.' },
      { ...withId(IDS.canteiroPrincipalSul, now), hortaId: IDS.hortaPrincipal, nome: 'Canteiro Sul', codigo: 'HP-S', comprimentoM: 3, larguraM: 1.2, areaM2: 3.6, orientacao: 'Norte-Sul', tipoSolo: 'Franco', notas: 'Mais húmido no inverno.' },
      { ...withId(IDS.canteiroEstufa, now), hortaId: IDS.hortaEstufa, nome: 'Mesa interior', codigo: 'E-01', comprimentoM: 2, larguraM: 0.8, areaM2: 1.6, orientacao: 'Leste-Oeste', tipoSolo: 'Substrato leve', notas: 'Rega gota a gota.' },
      { ...withId(IDS.canteiroVaranda, now), hortaId: IDS.hortaVaranda, nome: 'Vasos de aromáticas', codigo: 'V-01', comprimentoM: null, larguraM: null, areaM2: 1.2, orientacao: null, tipoSolo: 'Substrato orgânico', notas: 'Sombra à tarde.' }
    ];
    for (const canteiro of canteiros) if (!(await exists(repos.canteiros, canteiro.id))) await repos.canteiros.create(canteiro);

    const plantas: PlantaInstancia[] = [
      { ...withId(IDS.plantaTomate, now), canteiroId: IDS.canteiroPrincipalNorte, wikiPlantaId: SEED_WIKI_IDS.tomate, nomeComum: 'Tomate', nomeCientifico: 'Solanum lycopersicum', variedade: 'Cherry', dataSementeira: '2026-02-01', dataPlantacao: '2026-03-15', dataPrevistaColheita: '2026-07-01', estado: 'ativa', quantidade: 6, notas: 'Tutores colocados.' },
      { ...withId(IDS.plantaAlface, now), canteiroId: IDS.canteiroEstufa, wikiPlantaId: SEED_WIKI_IDS.alface, nomeComum: 'Alface', nomeCientifico: 'Lactuca sativa', variedade: 'Romana', dataSementeira: '2026-03-01', dataPlantacao: '2026-04-01', dataPrevistaColheita: '2026-06-01', estado: 'ativa', quantidade: 8, notas: null },
      { ...withId(IDS.plantaManjericao, now), canteiroId: IDS.canteiroVaranda, wikiPlantaId: SEED_WIKI_IDS.manjericao, nomeComum: 'Manjericão', nomeCientifico: 'Ocimum basilicum', variedade: 'Genovês', dataSementeira: '2026-04-10', dataPlantacao: '2026-05-01', dataPrevistaColheita: null, estado: 'ativa', quantidade: 2, notas: 'Vaso grande.' }
    ];
    for (const planta of plantas) if (!(await exists(repos.plantas, planta.id))) await repos.plantas.create(planta);

    const regas: EventoRega[] = [
      { ...withId(IDS.regaPrincipal, now), hortaId: IDS.hortaPrincipal, canteiroId: IDS.canteiroPrincipalNorte, plantaInstanciaId: null, dataEvento: daysBefore(4), litros: 12, metodo: 'regador', duracaoMin: 8, notas: 'Rega de demonstração.' },
      { ...withId(IDS.regaEstufa, now), hortaId: IDS.hortaEstufa, canteiroId: IDS.canteiroEstufa, plantaInstanciaId: null, dataEvento: daysBefore(3), litros: 3.5, metodo: 'gota_a_gota', duracaoMin: 20, notas: null }
    ];
    for (const rega of regas) if (!(await exists(repos.eventosRega, rega.id))) await repos.eventosRega.create(rega);

    const pasta: CadernoPasta = { ...withId(IDS.pastaPlaneamento, now), nome: 'Planeamento', pastaPaiId: null, ordem: 1 };
    if (!(await exists(repos.cadernoPastas, pasta.id))) await repos.cadernoPastas.create(pasta);

    const docs: CadernoDoc[] = [
      { ...withId(IDS.docRotacao, now), pastaId: IDS.pastaPlaneamento, titulo: 'Rotação de culturas', conteudoMd: 'Evitar repetir Solanaceae no mesmo canteiro durante três anos.\n\n- [ ] Confirmar família do último cultivo\n- [ ] Escolher cultura de outra família\n\n> [!NOTE]\n> Consultar [[Tomate]] antes de repetir Solanaceae.\n\n| Ano | Canteiro Norte | Canteiro Sul |\n| --- | --- | --- |\n| 2025 | Tomate | Alface |\n| 2026 | Feijão | Cenoura |\n\nLigação rápida: #HortaPrincipal', tags: ['rotação', 'solo'], favorito: true, fixado: true },
      { ...withId(IDS.docRega, now), pastaId: IDS.pastaPlaneamento, titulo: 'Rega de verão', conteudoMd: 'Regar cedo de manhã. Verificar humidade antes de aumentar a dose.', tags: ['rega', 'verão'], favorito: false, fixado: false }
    ];
    for (const doc of docs) if (!(await exists(repos.cadernoDocs, doc.id))) await repos.cadernoDocs.saveWithRevision(doc, 'seed', 'Dados de demonstração');

    await db.meta.put({ key: SEED_MARKER, value: { version: 1, seededAt: now }, updatedAt: now });
    return { seeded: true, wiki, iberia, guides, practicalGuides };
  });
}
