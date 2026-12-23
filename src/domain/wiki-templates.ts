import type { WikiPlanta } from './entities';

export interface WikiTemplate {
  id: string;
  nome: string;
  descricao: string;
  values: Partial<WikiPlanta>;
}

export const WIKI_TEMPLATES: readonly WikiTemplate[] = [
  {
    id: 'horticola',
    nome: 'Hortícola',
    descricao: 'Culturas anuais de folha, raiz, fruto ou bolbo.',
    values: { categoria: 'Hortícola', ciclo: 'Anual', luz: 'Sol pleno', solo: 'Fértil e bem drenado', ph: '6,0-7,0', rega: 'Regular na raiz', faseLunarIdeal: 'Lua crescente', espacamento: '20-40 cm entre plantas', germinacao: '7-14 dias', diasAteColheita: 70, adubacaoRecomendada: 'Composto maduro antes da plantação; reforço conforme a cultura.', tags: ['hortícola'] }
  },
  {
    id: 'aromatica',
    nome: 'Aromática',
    descricao: 'Ervas culinárias e de infusão.',
    values: { categoria: 'Aromática', ciclo: 'Perene ou anual', luz: 'Sol pleno', solo: 'Leve e bem drenado', ph: '6,0-7,5', rega: 'Moderada; evitar encharcar', faseLunarIdeal: 'Lua crescente', espacamento: '20-30 cm entre plantas', germinacao: '8-16 dias', diasAteColheita: 75, adubacaoRecomendada: 'Pouco azoto; composto bem curado.', tags: ['aromática'] }
  },
  {
    id: 'arvore',
    nome: 'Árvore de fruto',
    descricao: 'Fruteiras de porte arbóreo.',
    values: { categoria: 'Fruteira', ciclo: 'Perene', luz: 'Sol pleno', solo: 'Profundo e bem drenado', ph: '6,0-7,0', rega: 'Profunda e regular na formação', faseLunarIdeal: 'Lua minguante', espacamento: '3-6 m', germinacao: 'Muda enxertada', diasAteColheita: null, adubacaoRecomendada: 'Matéria orgânica estável; poda e adubação equilibrada.', tags: ['árvore', 'fruto'] }
  },
  {
    id: 'arbusto',
    nome: 'Arbusto',
    descricao: 'Pequenos frutos, sebes e aromáticas perenes.',
    values: { categoria: 'Arbusto', ciclo: 'Perene', luz: 'Sol a meia-sombra', solo: 'Fértil e drenado', ph: '5,5-7,0', rega: 'Regular após plantação', faseLunarIdeal: 'Lua minguante', espacamento: '60-150 cm', germinacao: 'Estaca ou semente', diasAteColheita: null, adubacaoRecomendada: 'Cobertura orgânica anual.', tags: ['arbusto'] }
  },
  {
    id: 'medicinal',
    nome: 'Medicinal',
    descricao: 'Plantas de uso tradicional e bem-estar.',
    values: { categoria: 'Medicinal', ciclo: 'Perene ou anual', luz: 'Sol pleno', solo: 'Bem drenado', ph: '6,0-7,0', rega: 'Moderada', faseLunarIdeal: 'Lua cheia', espacamento: '30-50 cm', germinacao: '10-21 dias', diasAteColheita: 90, adubacaoRecomendada: 'Composto leve; evitar excesso de fertilizante.', tags: ['medicinal'] }
  },
  {
    id: 'fungo',
    nome: 'Fungo',
    descricao: 'Cogumelos cultivados em substrato.',
    values: { categoria: 'Fungo', ciclo: 'Curto', luz: 'Sombra', solo: 'Substrato estéril', ph: '5,0-6,5', rega: 'Humidade alta, sem encharcar', faseLunarIdeal: 'Lua nova', espacamento: 'Blocos ou sacos', germinacao: 'Colonização do substrato', diasAteColheita: 30, adubacaoRecomendada: 'Não aplicar fertilizante convencional.', tags: ['fungo'] }
  },
  {
    id: 'trepadeira',
    nome: 'Trepadeira',
    descricao: 'Culturas que precisam de tutor ou suporte.',
    values: { categoria: 'Trepadeira', ciclo: 'Anual ou perene', luz: 'Sol pleno', solo: 'Fértil e drenado', ph: '6,0-7,0', rega: 'Regular', faseLunarIdeal: 'Lua crescente', espacamento: '30-60 cm', germinacao: '7-15 dias', diasAteColheita: 80, adubacaoRecomendada: 'Composto na base e cobertura durante o crescimento.', tags: ['trepadeira'] }
  },
  {
    id: 'cobertura',
    nome: 'Cobertura do solo',
    descricao: 'Culturas de proteção, adubação verde e biodiversidade.',
    values: { categoria: 'Cobertura', ciclo: 'Anual ou curto', luz: 'Sol a meia-sombra', solo: 'Tolerante', ph: '5,5-7,5', rega: 'Baixa a moderada', faseLunarIdeal: 'Lua crescente', espacamento: 'Semeadura densa', germinacao: '5-12 dias', diasAteColheita: 45, adubacaoRecomendada: 'Normalmente dispensa adubação; incorporar ou cortar antes da semente.', tags: ['cobertura', 'adubação verde'] }
  }
];
