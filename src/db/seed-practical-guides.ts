import { createBase } from '@/domain/base';
import type { CadernoDoc, CadernoPasta } from '@/domain/entities';
import { nowIso } from '@/domain/time';
import type { Repositories } from '@/repositories';
import type { RaizDigitalDatabase } from './database';
import { seedWikiId } from './seed-utils';

export const PRACTICAL_GUIDES_MARKER = 'seed.practicalGuides.v1';
export const PRACTICAL_GUIDES_FOLDER_ID = seedWikiId('pasta:guias-praticos');

// IDs das sub-pastas de categoria que uma versão anterior criava
// automaticamente. Mantidos apenas para migração: se existirem na BD,
// são removidas e os guias regressam à pasta raiz — a organização
// em pastas passa a ser feita pelo utilizador.
export const LEGACY_SUBFOLDER_IDS: readonly string[] = [
  seedWikiId('pasta:guias-praticos:horta'),
  seedWikiId('pasta:guias-praticos:solo'),
  seedWikiId('pasta:guias-praticos:agua'),
  seedWikiId('pasta:guias-praticos:energia'),
  seedWikiId('pasta:guias-praticos:animais'),
  seedWikiId('pasta:guias-praticos:conservacao')
];

interface PracticalGuide {
  slug: string;
  titulo: string;
  instituicao: string;
  fonteUrl: string;
  tags: string[];
  resumo: string;
  pontos: string[];
  favorito?: boolean;
  fixado?: boolean;
}

export interface SeedPracticalGuidesResult {
  created: number;
  updated: number;
  skipped: number;
  total: number;
}

const PRACTICAL_GUIDES: readonly PracticalGuide[] = [
  // 🌱 Horta e Cultivo
  {
    slug: 'planeamento-horta-familiar',

    titulo: 'Planeamento da horta familiar: rotação e consociação',
    instituicao: 'Raiz Digital · com base em DGADR, INIAV e manual de boas práticas hortas biológicas',
    fonteUrl: 'https://www.hortasbiologicas.pt/rotacao-de-culturas-em-hortas-pequenas/',
    tags: ['planeamento', 'rotação', 'consociação', 'solo', 'início'],
    favorito: true,
    fixado: true,
    resumo: 'Como organizar o espaço da horta, alternar famílias botânicas e combinar culturas para reduzir pragas e manter o solo fértil ao longo dos anos.',
    pontos: [
      'Divida a horta em canteiros permanentes e defina caminhos de acesso para não pisar o solo de cultivo.',
      'Não repita a mesma família botânica no mesmo canteiro durante 2–3 anos (rotação).',
      'Alternar famílias: folhosa (alface, espinafre) → fruto (tomate, pimento) → raiz (cenoura, rabanete) → leguminosa (ervilha, feijão).',
      'Use leguminosas para introduzir azoto no sistema e preparar o solo para culturas exigentes.',
      'Na consociação, evite pares com exigências hídricas muito diferentes ou que competem pelos mesmos nutrientes.',
      'Bons vizinhos em hortícolas: manjericão, cebolinho e calêndula. Funcho, alho e cebola tendem a competir ou inibir algumas leguminosas.',
      'Registe o cultivo de cada ano por canteiro para não esquecer a rotação na estação seguinte.'
    ]
  },
  {
    slug: 'consociacao-plantas-companheiras',

    titulo: 'Consociação de plantas: companheiras e antagonistas na horta',
    instituicao: 'Raiz Digital · com base em guias de consociação e horticultura biológica',
    fonteUrl: 'https://www.hortasbiologicas.pt/consorciacao/',
    tags: ['consociação', 'plantas-companheiras', 'horta', 'pragas', 'polinização'],
    favorito: false,
    resumo: 'Quais plantas se beneficiam mutuamente quando cultivadas juntas e quais evitar, para reduzir pragas e melhorar a produção.',
    pontos: [
      'Manjericão protege o tomateiro contra moscas-brancas e melhora o sabor dos tomates.',
      'Cenoura e cebola são boas companheiras: a cebola repele a moscada-cenoura e a cenoura afasta a mosca-da-cebola.',
      'Calêndula atrai polinizadores e repele nemátodos; plante perto de tomates, pimentos e abóboras.',
      'Alho e cebola afastam pulgões e ácaros; plante ao redor de rosas, morangos e couves.',
      'Evite plantar batata perto de tomate, pimento e beringela (mesma família, partilham pragas e doenças).',
      'Funcho é antagonista de quase todas as outras hortícolas; plante isolado.',
      'Ervilha e feijão fixam azoto no solo, beneficiando culturas vizinhas exigentes (couve, milho, abóbora).',
      'Não plante culturas da mesma família no mesmo local ano após ano; combine consociação com rotação.'
    ]
  },
  {
    slug: 'calendario-sazonal-iberico',

    titulo: 'Calendário sazonal para o clima ibérico',
    instituicao: 'Raiz Digital · com base em MAPA (Espanha), INIAV e Flora-On/UTAD',
    fonteUrl: 'https://www.mapa.gob.es/',
    tags: ['calendário', 'sazonal', 'clima', 'ibérico', 'planeamento'],
    favorito: false,
    resumo: 'O que semear, plantar e colher mês a mês no clima ibérico, distinguindo áreas litorâneas/sul do interior e norte.',
    pontos: [
      'Inverno (dezembro–fevereiro): semear alface, espinafre, rabanete, ervilha e fava em abrigo; planejar a estação.',
      'Primavera (março–maio): semear tomate, pimento, beringela e abobrinha em semeadouro; transplantar após risco de geada.',
      'Verão (junho–agosto): colher tomate, pepino, courgette e pimento; semear couves de outono e couve-galega.',
      'Outono (setembro–novembro): semear alface, espinafre, rabanete, ervilha e fava diretamente no solo; plantar alho e cebola.',
      'No interior e norte, adiar plantações de verão e adiantar as de inverno; proteger de geadas com mantas ou estufa.',
      'No litoral e sul, as estações são mais brandas; pode-se estender o cultivo de verão até outubro.',
      'Registe as datas efetivas de cada ano no seu diário de horta para ajustar o calendário ao seu microclima.'
    ]
  },
  {
    slug: 'cultivo-protegido-estufa-tunel',

    titulo: 'Cultivo protegido: estufa, túnel e sombra',
    instituicao: 'Raiz Digital · com base em DGADR e INIAV, práticas de cultivo protegido',
    fonteUrl: 'https://www.dgadr.gov.pt/',
    tags: ['estufa', 'túnel', 'sombra', 'cultivo-protegido', 'clima'],
    favorito: false,
    resumo: 'Como usar estufas, túneis e redes de sombra para prolongar a época de cultivo e proteger plantas de geadas, vento e calor excessivo.',
    pontos: [
      'Estufa e túnel: proteger culturas sensíveis de geadas no inverno e adiantar plantações da primavera.',
      'Ventilar de manhã e fechar ao fim do dia para evitar acumulação de humidade e doenças fúngicas.',
      'Rede de sombra no verão para reduzir temperatura e evitar queimaduras solares em folhas e frutos.',
      'Regar na base e evitar molhar a folhagem em ambientes fechados (reduz oídio e míldio).',
      'Limpar estruturas, calhas e ferramentas entre ciclos de cultivo para evitar pragas e doenças.',
      'Isolar plantas novas antes de as juntar às existentes para evitar introduzir pragas.',
      'Monitorizar temperatura e humidade dentro da estufa; abrir ventilação se exceder 25–30°C.'
    ]
  },
  {
    slug: 'cultivo-vasos-espacos-pequenos',

    titulo: 'Cultivo em vasos e espaços pequenos (varanda, pátio, terraço)',
    instituicao: 'Raiz Digital · com base em práticas de horticultura urbana e container gardening',
    fonteUrl: 'https://www.dgadr.gov.pt/',
    tags: ['vaso', 'varanda', 'espaço-pequeno', 'horta-urbana', 'substrato'],
    favorito: false,
    resumo: 'Como cultivar alimentos em vasos, caixotes e espaços reduzidos: escolha de substratos, contenção de raízes e gestão de rega.',
    pontos: [
      'Escolha vasos com furos de drenagem e tamanho adequado: ervas em vasos pequenos (15–20 cm), hortícolas de fruto em vasos grandes (30–40 cm+).',
      'Use substrato orgânico leve e bem drenado; não encha com terra de jardim pura (compacta e drena mal).',
      'Plantas expansivas (hortelã, erva-cidreira, abóbora) devem ficar em vasos individuais para não invadir as outras.',
      'Regue com mais frequência em vasos: o substrato seca mais rápido que o solo de canteiro.',
      'Aplique mulch mesmo em vasos para reduzir evaporação da superfície do substrato.',
      'Adube levemente e com frequência (composto líquido ou chá de composto) pois nutrientes escoam com a rega.',
      'Posicione vasos conforme a luz: aromáticas e fruteiras precisam de sol pleno; folhosas toleram meia-sombra.'
    ]
  },

  // 🌾 Solo e Adubação
  {
    slug: 'compostagem-caseira',

    titulo: 'Compostagem caseira: do resíduo ao húmus',
    instituicao: 'Raiz Digital · com base em guia EGF, CM Albergaria e guia prático de compostagem',
    fonteUrl: 'https://www.egf.pt/media/4gojt1ym/guia-compostagem-egf.pdf',
    tags: ['composto', 'solo', 'resíduos', 'húmus'],
    favorito: true,
    resumo: 'Como produzir composto estável em casa, equilibrando materiais verdes e castanhos, e usá-lo sem riscos agronómicos.',
    pontos: [
      'Misture, por volume, cerca de 60% de material castanho (seco, carbono) e 40% de material verde (húmido, azoto).',
      'Materiais verdes: restos de vegetais e frutas, borras de café, relva cortada, ervas daninhas sem semente.',
      'Materiais castanhos: folhas secas, palha, serradura não tratada, cartão sem tinta, ramos triturados.',
      'Evite restos de carne, peixe, óleos, laticínios e fezes de animais domésticos (atraem pragas e geram cheiro).',
      'Mantenha a humidade de esponja espremida e vire a pilha regularmente para arejar.',
      'Adicione uma camada de terra ou composto maduro entre camadas para introduzir microrganismos.',
      'O composto está pronto quando é escuro, desmorona na mão e cheira a terra de floresta (não a podre).'
    ]
  },
  {
    slug: 'adubacao-organica-natural',

    titulo: 'Adubação orgânica e fertilização natural',
    instituicao: 'Raiz Digital · com base em Manual de Fertilização das Culturas (INIAV) e normas de produção integrada',
    fonteUrl: 'https://www.iniav.pt/images/publicacoes/livros-manuais/Manual_Fertilizacao_das_culturas.pdf',
    tags: ['adubação', 'orgânico', 'fertilização', 'solo', 'nutrientes'],
    favorito: true,
    resumo: 'Como alimentar o solo com matéria orgânica e adubos naturais, respeitando as necessidades de cada cultura e evitando excessos.',
    pontos: [
      'Faça análise de solo antes de corrigir pH, fósforo ou potássio; adube com base em resultados, não às cegas.',
      'Preferir composto maduro e húmus para a fração orgânica; evite estrume fresco junto a partes edíveis.',
      'Divida aplicações de azoto em culturas de ciclo longo para evitar lixiviação e crescimento excessivo de folhagem.',
      'Não aplique adubos concentrados junto ao caule ou às raízes das plantas.',
      'Aplique composto na cobertura ou incorpore ligeiramente no solo antes da plantação.',
      'Use cinza de madeira com moderação para corrigir solos ácidos (fornece potássio e cálcio).',
      'Registe cada aplicação para avaliar a resposta da cultura na estação seguinte.'
    ]
  },
  {
    slug: 'adubacao-verde-aprofundado',

    titulo: 'Adubação verde aprofundado: leguminosas e cereais de cobertura',
    instituicao: 'Raiz Digital · com base em fichas técnicas de adubação verde e INIAV',
    fonteUrl: 'https://adrepes.pt/wp-content/uploads/FT-2.5-Adubacao-verde-logos_todos.pdf',
    tags: ['adubo-verde', 'leguminosas', 'cobertura', 'azoto', 'solo'],
    favorito: false,
    resumo: 'Guia detalhado sobre adubos verdes: quais plantas usar, quando semear e cortar, e como incorporar no solo para maximizar a fertilidade.',
    pontos: [
      'Leguminosas (trevo, ervilhaca, fava, tremoço, vagem) fixam azoto atmosférico através de bactérias nas raízes.',
      'Cereais (centeio, aveia, triticale) produzem muita biomassa, protegem contra erosão e capturam nutrientes residuais.',
      'Misture leguminosa com cereal para equilibrar biomassa e aporte de azoto (ex: ervilhaca + centeio).',
      'Semeie no outono para cobertura de inverno ou na primavera para adubação de verão.',
      'Corte o adubo verde antes da floração completa para maximizar o conteúdo de azoto e evitar sementes voluntárias.',
      'Incorpore no solo com enxada ou deixe como mulch na superfície para libertação lenta de nutrientes.',
      'Espere 2–3 semanas após a incorporação antes de plantar a cultura seguinte, para evitar imobilização de azoto.',
      'Adubos verdes de verão (milhão, girassol) protegem o solo seco e quente entre culturas.'
    ]
  },
  {
    slug: 'mulching-aprofundado',

    titulo: 'Mulching aprofundado: coberturas orgânicas e inorgânicas',
    instituicao: 'Raiz Digital · com base em guias de mulching e práticas de horticultura biológica',
    fonteUrl: 'https://www.hortasbiologicas.pt/mulching-na-horta-guia-completo/',
    tags: ['mulching', 'cobertura', 'solo', 'erva-seca', 'palha'],
    favorito: false,
    resumo: 'Como aplicar mulching na horta: tipos de materiais, espessura, benefícios e cuidados para cada cultura.',
    pontos: [
      'Mulch orgânico: palha, folhas secas, relva cortada, casca de pinheiro, composto, aparas de madeira não tratada.',
      'Aplique camada de 5–10 cm de espessura; camadas muito grossas impedem a entrada de água e ar.',
      'Mantenha o mulch afastado do caule das plantas (5–10 cm) para evitar podridão e ataques de roedores.',
      'Palha é ideal para tomates, pimentos e abóboras; folhas secas para couves e alfaces; relva seca para canteiros de verão.',
      'Mulch inorgânico: pedras, cascalho, plástico biodegradável; úteis para caminhos e culturas perenes.',
      'O mulch reduz a evaporação da água do solo, controla ervas daninhas e regula a temperatura do solo.',
      'Renove o mulch orgânico à medida que se decompõe; incorpore o material decomposto no solo no final da estação.',
      'Não use relva tratada com herbicidas ou folhas de árvores doentes como mulch.'
    ]
  },
  {
    slug: 'solarizacao-solo',

    titulo: 'Solarização do solo: controlo natural de doenças e ervas daninhas',
    instituicao: 'Raiz Digital · com base em pesquisas de manejo integrado e solarização do solo',
    fonteUrl: 'https://www.agrolink.com.br/agrolinkfito/manejo-integrado/manejo-integrado-de-doencas/solarizacao-do-solo-para-o-controle-de-plantas-daninhas_482783.html',
    tags: ['solarização', 'solo', 'doenças', 'ervas-daninhas', 'controle-natural'],
    favorito: false,
    resumo: 'Como usar a solarização do solo para eliminar patógenos, sementes de ervas daninhas e pragas do solo usando apenas calor solar.',
    pontos: [
      'A solarização consiste em cobrir o solo húmido com plástico transparente durante 4–6 semanas no verão.',
      'O calor acumulado sob o plástico pode atingir 40–55°C, eliminando fungos, bactérias, nemátodos e sementes de ervas daninhas.',
      'Prepare o solo: remova resíduos de culturas, nivele e regue abundantemente antes de colocar o plástico.',
      'Use plástico transparente de 0,05–0,1 mm, bem esticado e selado nas bordas com terra ou pedras.',
      'Mais eficaz em regiões com alta insolação e temperaturas elevadas (junho a setembro em Portugal).',
      'Não use plástico preto (absorve calor mas não transmite para o solo) nem plástico opaco.',
      'Após a solarização, não revolva o solo profundamente para não trazer sementes de ervas daninhas de camadas profundas.',
      'Combine com adubação verde após a solarização para restaurar a microbiota benéfica do solo.'
    ]
  },

  // 💧 Água e Rega
  {
    slug: 'regadio-eficiente-horta',

    titulo: 'Regadio eficiente: poupança de água na horta',
    instituicao: 'Raiz Digital · com base em guia técnico regadio, FENAREG e práticas de hortas biológicas',
    fonteUrl: 'http://www.fenareg.pt/wp-content/uploads/Guia_Tecnico-AGIR-RedeT_final.pdf',
    tags: ['regadio', 'água', 'poupança', 'gota-a-gota', 'mulch'],
    favorito: true,
    resumo: 'Técnicas para regar menos e melhor: rega localizada, mulch, horários adequados e monitorização da humidade do solo.',
    pontos: [
      'Regue cedo de manhã ou ao fim do dia, nunca nas horas de maior calor, para reduzir evaporação.',
      'Prefira rega localizada (gota-a-gota ou microaspersão): pode poupar mais de 40–50% de água em relação à aspersão.',
      'Aplique mulch (palha, folhas secas, relva seca) sobre o solo para reduzir evaporação e suprimir ervas daninhas.',
      'Verifique a humidade do solo antes de regar: a superfície seca não significa que o solo profundo precise de água.',
      'Regue profundamente e com menos frequência, em vez de regas curtas e diárias, para estimular raízes profundas.',
      'Agrupe plantas com necessidades hídricas semelhantes no mesmo canteiro.',
      'Repare fugas e mantenha filtros e emissores do sistema de gota-a-goto limpos.'
    ]
  },
  {
    slug: 'captacao-agua-chuva-cisterna',

    titulo: 'Captação de água da chuva: dimensionamento e cisterna',
    instituicao: 'Raiz Digital · com base em guias técnicos de captação de água pluvial',
    fonteUrl: 'http://fluxus.eco.br/wp-content/uploads/2022/03/Guia-Pratico-para-captacao-e-aproveitamento-de-agua-de-chuva_-2.pdf',
    tags: ['água', 'chuva', 'cisterna', 'captção', 'regadio'],
    favorito: false,
    resumo: 'Como calcular o volume de água captável, dimensionar a cisterna e instalar um sistema de captação de água da chuva para a horta.',
    pontos: [
      '1 mm de chuva sobre 1 m² de telhado = 1 litro de água captável (exemplo: telhado de 50 m² com 10 mm de chuva = 500 litros).',
      'Descarte os primeiros minutos de chuva (desvio inicial) para remover poeira e detritos do telhado antes de encher a cisterna.',
      'Instale canaletas e rufos com inclinação adequada para evitar acumulação de água e entupimentos.',
      'Use depósito com tampa hermética para evitar criadouros de mosquitos e contaminação por detritos e luz.',
      'Coloque filtro de malha fina na entrada da cisterna para reter folhas e insetos.',
      'Elevar a cisterna cria pressão natural para rega por gravidade; use bomba se necessário para maior distância.',
      'Água da chuva é ideal para plantas (sem cloro nem cal), mas não potável para consumo humano sem tratamento.',
      'Limpe canaletas e filtros regularmente, especialmente antes da época das chuvas.'
    ]
  },

  // ☀️ Energia e Eletricidade
  {
    slug: 'eletricidade-domestica-basica',

    titulo: 'Eletricidade doméstica básica: segurança e contadores',
    instituicao: 'Raiz Digital · com base em normas de segurança elétrica e DGEG',
    fonteUrl: 'https://www.dgeg.gov.pt/',
    tags: ['eletricidade', 'segurança', 'casa', 'contador', 'disjuntor'],
    favorito: true,
    resumo: 'Noções básicas de eletricidade em casa: como identificar disjuntores, quando desligar a corrente e sinais de alerta de instalações elétricas.',
    pontos: [
      'Saber onde fica o quadro elétrico e qual disjuntor controla cada circuito da casa (iluminação, tomas, cozinha, aquecimento, horta).',
      'Desligar o disjuntor geral (ou o específico do circuito) antes de qualquer intervenção em tomadas, interruptores ou aparelhos.',
      'Nunca tocar em instalações elétricas com mãos húmidas ou em pisos molhados.',
      'Substituir lâmpadas apenas com a corrente desligada e a lâmpada fria.',
      'Não sobrecarregar tomadas com múltiplos adaptadores ou extensões em cadeia.',
      'Sinais de alerta: disjuntores que desarmam frequentemente, tomadas quentes, cheiro a queimado, luzes a piscar sem motivo.',
      'Em caso de cheiro a queimado ou faíscas, desligar o disjuntor geral e chamar eletricista certificado.',
      'Manter aparelhos elétricos afastados de fontes de água e nunca usar equipamentos elétricos na chuva ou perto de poças.'
    ]
  },
  {
    slug: 'energia-solar-horta',

    titulo: 'Energia solar para a horta: bomba de água e iluminação',
    instituicao: 'Raiz Digital · com base em DGEG e guias de energias renováveis',
    fonteUrl: 'https://www.dgeg.gov.pt/',
    tags: ['solar', 'energia', 'renovável', 'bomba-água', 'iluminação'],
    favorito: false,
    resumo: 'Como usar painéis solares para alimentar bombas de água, iluminação e pequenos aparelhos na horta, sem depender da rede elétrica.',
    pontos: [
      'Dimensionar o painel solar conforme o consumo do aparelho (bomba de água, lâmpada LED, controlador de rega).',
      'Usar bateria para armazenar energia e permitir funcionamento à noite ou em dias nublados.',
      'Controlador de carga é obrigatório para proteger a bateria contra sobrecarga e descarga profunda.',
      'Posicionar painéis virados a sul, com inclinação de 30–40°, sem sombras durante o dia.',
      'Para bombas de água, preferir bombas de corrente contínua (12V ou 24V) compatíveis com painéis solares.',
      'Iluminação LED de baixo consumo é ideal para sistemas solares (baixo consumo, longa duração).',
      'Proteger cabos e ligações contra humidade e roedores com canalizações adequadas.',
      'Manter painéis limpos (poeira, folhas, fezes de pássaros) para máxima eficiência.'
    ]
  },

  // 🐝 Animais e Apicultura
  {
    slug: 'apicultura-iniciantes',

    titulo: 'Apicultura para iniciantes: primeiras colmeias e colheita de mel',
    instituicao: 'Raiz Digital · com base em FNAP, manual de apicultura e práticas de apiário',
    fonteUrl: 'http://fnap.pt/web/wp-content/uploads/APINFO_Manual-de-Apicultura.pdf',
    tags: ['apicultura', 'abelhas', 'colmeia', 'mel', 'apiário'],
    favorito: false,
    resumo: 'Como começar na apicultura: escolha de colmeias, equipamento essencial, instalação do apiário e cuidados básicos com as abelhas.',
    pontos: [
      'Escolha o modelo de colmeia Langstroth, o mais usado para apicultura racional, permitindo inspecionar quadros individuais sem destruir favos.',
      'Registe o apiário junto das autoridades locais (SIRCA em Portugal) antes de instalar as primeiras colmeias.',
      'Equipamento essencial: fato de apicultor, luvas, enfumador, ferramenta de colmeia, escova e caixas para transporte de favos.',
      'Instale as colmeias em local abrigado do vento, com exposição ao sol da manhã e fonte de água próxima.',
      'Faça inspeções regulares (a cada 7–10 dias na primavera/verão) para verificar a presença da rainha, postura e reservas de mel e pólen.',
      'Não abra a colmeia em dias frios, chuvosos ou com vento forte; as abelhas ficam agressivas e a cria arrefece.',
      'Colha o mel apenas quando as células estiverem operculadas (seladas com cera), indicando que está maduro e com baixo teor de água.',
      'Deixe sempre reservas suficientes de mel e pólen para as abelhas sobreviverem ao inverno.'
    ]
  },
  {
    slug: 'galinhas-caseiras-galinheiro',

    titulo: 'Galinhas caseiras: galinheiro, cuidados e produção de ovos',
    instituicao: 'Raiz Digital · com base em guias de criação de galinhas e legislação portuguesa',
    fonteUrl: 'https://www.zooplus.pt/magazine/passaros/adotar-um-passaro/criar-galinhas-dez-dicas-essenciais',
    tags: ['galinhas', 'galinheiro', 'aves', 'ovos', 'criação'],
    favorito: false,
    resumo: 'Como criar galinhas em casa: construção do galinheiro, alimentação, cuidados de saúde e produção de ovos frescos.',
    pontos: [
      'Em Portugal, a criação de galinhas está sujeita a regras de espaço e declaração das aves junto das autoridades competentes.',
      'O galinheiro deve ter mínimo de 1 m² por 3–4 galinhas, com pernoite protegido de predadores (raposas, gatos, ratos).',
      'Forneça poleiros elevados e caixas de ninhos (1 ninho por 4–5 galinhas) com palha ou serradura limpa.',
      'A área ao ar livre (parque) deve ter mínimo de 4 m² por galinha, com sombra e abrigo contra chuva e vento.',
      'Alimente com ração específica para galinhas poedeiras, complementada com restos de vegetais, casca de ovo e ervas.',
      'Água sempre disponível e limpa; troque diariamente e limpe os bebedouros regularmente.',
      'Limpe o galinheiro semanalmente e faça desinfeção completa a cada 2–3 meses para evitar ácaros e doenças.',
      'Colete os ovos diariamente e guarde-os no frigorífico com a ponta mais grossa para cima.'
    ]
  },

  // 🥫 Conservação e Ferramentas
  {
    slug: 'plantas-medicinais-aromaticas',

    titulo: 'Plantas medicinais e aromáticas: cultivo, colheita e secagem',
    instituicao: 'Raiz Digital · com base em INIAV e guias técnicos de plantas aromáticas e medicinais',
    fonteUrl: 'https://www.iniav.pt/images/publicacoes/livros-manuais/silva-lusitana/Plantas-Aromaticas-3.pdf',
    tags: ['plantas-medicinais', 'aromáticas', 'cultivo', 'colheita', 'secagem'],
    favorito: false,
    resumo: 'Como cultivar, colher e secar plantas medicinais e aromáticas para uso doméstico, preservando os princípios ativos.',
    pontos: [
      'A maioria das PAM é de fácil cultivo; prefira solos bem drenados e exposição solar adequada a cada espécie.',
      'Colha folhas antes da floração para maior concentração de princípios ativos; flores no momento de abertura plena.',
      'Secagem: local arejado, à sombra, com temperatura não superior a 40°C para folhas e flores, 70°C para cascas e raízes.',
      'As plantas devem ficar com 5–10% de humidade (folhas/flores) ou 12–20% (sementes/cascas/raízes) antes de guardar.',
      'Armazene em frascos de vidro escuro, herméticos, em local seco e escuro; etiquete com data e espécie.',
      'Plantas invasoras (hortelã, erva-cidreira) devem ser cultivadas em vasos ou com barreiras de rizoma.',
      'Não use plantas colhidas junto a estradas ou zonas tratadas com pesticidas para consumo medicinal.'
    ]
  },
  {
    slug: 'conservacao-alimentos-caseira',

    titulo: 'Conservação de alimentos: secagem, conserva e congelamento',
    instituicao: 'Raiz Digital · com base em FAO e boas práticas de segurança alimentar',
    fonteUrl: 'https://www.fao.org/',
    tags: ['conservação', 'secagem', 'conserva', 'congelamento', 'segurança-alimentar'],
    favorito: false,
    resumo: 'Métodos caseiros para conservar o excedente da colheita: secagem ao sol, conserva em vinagre/azeite e congelamento.',
    pontos: [
      'Secagem: ervas, frutas e vegetais em local arejado, à sombra e com boa circulação de ar; evitar sol direto que destrói vitaminas.',
      'Conserva em vinagre: pepinos, cebolas, pimentos e alhos em vinagre com sal e especiarias; esterilizar frascos antes de usar.',
      'Conserva em azeite: ervas aromáticas, alho e pimentos secos em azeite; manter sempre cobertos pelo azeite para evitar bolor.',
      'Congelamento: escaldar vegetais (cenoura, ervilha, feijão) em água a ferver por 2–3 minutos, arrefecer e congelar.',
      'Etiquetar tudo com data e conteúdo; usar recipientes herméticos ou sacos de congelamento.',
      'Não congelar alimentos já descongelados (exceto se forem cozinhados primeiro).',
      'Manter congelador a -18°C ou menos; verificar regularmente o estado dos alimentos conservados.'
    ]
  },
  {
    slug: 'ferramentas-horta-manutencao',

    titulo: 'Ferramentas de horta: manutenção, afiação e limpeza',
    instituicao: 'Raiz Digital · com base em práticas de horticultura e jardim',
    fonteUrl: 'https://www.dgadr.gov.pt/',
    tags: ['ferramentas', 'manutenção', 'afiação', 'limpeza', 'horta'],
    favorito: false,
    resumo: 'Como cuidar das ferramentas de horta (enxada, pá, tesoura, serrote) para durarem mais e trabalharem melhor.',
    pontos: [
      'Limpar ferramentas após cada uso: remover terra e resíduos de plantas com escova e água.',
      'Secar bem antes de guardar para evitar ferrugem; guardar em local seco e arejado.',
      'Afiar lâminas (tesouras, serrotes, facas de poda) regularmente com lima ou afiador; ferramentas afiadas cortam melhor e não danificam as plantas.',
      'Desinfetar lâminas entre plantas diferentes (especialmente ao podar) para não espalhar doenças: álcool a 70% ou solução de água sanitária diluída.',
      'Aplicar uma camada fina de óleo nas partes metálicas para proteger contra ferrugem.',
      'Verificar cabos de madeira: lixar lascas e aplicar óleo de linhaça para evitar ressecamento e rachaduras.',
      'Substituir cabos partidos ou ferramentas com lâminas danificadas que não podem ser recuperadas.'
    ]
  },
  {
    slug: 'controlo-lesmas-caracois',

    titulo: 'Controlo natural de lesmas e caracóis',
    instituicao: 'Raiz Digital · com base em proteção integrada e horticultura biológica',
    fonteUrl: 'https://www.iniav.pt/',
    tags: ['lesmas', 'caracóis', 'pragas', 'natural', 'controlo'],
    favorito: false,
    resumo: 'Métodos naturais para proteger as culturas de lesmas e caracóis sem usar produtos químicos tóxicos.',
    pontos: [
      'Barreiras físicas: cinza de madeira, serragem, casca de ovo esmagada ou areia grossa ao redor das plantas vulneráveis.',
      'Armadilhas de cerveja: enterrar um recipiente pequeno com cerveja ao nível do solo; lesmas são atraídas e afogam-se.',
      'Recolha manual ao anoitecer ou depois da chuva, usando luva e recipiente com água com sabão.',
      'Incentivar predadores naturais: patos, galinhas, sapos, ouriços e besouros terrestres comem lesmas e caracóis.',
      'Evitar regar à noite; regar de manhã para que o solo esteja seco à noite quando lesmas estão ativas.',
      'Plantas repelentes: alecrim, lavanda, salsa e manjericão perto de culturas sensíveis.',
      'Não usar granulados de metaldeído (tóxico para cães, gatos e vida selvagem); preferir fosfato de ferro se usar produto comercial.'
    ]
  },
  {
    slug: 'ervas-daninhas-sem-quimicos',

    titulo: 'Controlo de ervas daninhas sem produtos químicos',
    instituicao: 'Raiz Digital · com base em práticas de horticultura biológica e INIAV',
    fonteUrl: 'https://www.iniav.pt/',
    tags: ['ervas-daninhas', 'biológico', 'controlo', 'mulch', 'solo'],
    favorito: false,
    resumo: 'Mecânicas e culturais para controlar ervas daninhas na horta sem recorrer a herbicidas químicos.',
    pontos: [
      'Mulch (palha, folhas secas, relva seca, casca de pinheiro) bloqueia a luz e impede o crescimento de ervas daninhas.',
      'Monda manual com enxada ou pá pequena, preferencialmente quando o solo está húmido e as ervas são jovens.',
      'Cobertura viva: plantar culturas de crescimento rápido (alface, rúcula) entre culturas principais para ocupar o solo.',
      'Solarização: cobrir o solo com plástico transparente no verão para matar sementes de ervas daninhas pelo calor.',
      'Falso semeador: preparar o canteiro, regar para fazer germinar ervas, eliminá-las antes de semear a cultura.',
      'Não deixar ervas daninhas florescerem e produzirem sementes, caso contrário multiplicam-se rapidamente.',
      'Ferramentas de monda devem ser limpas após uso para não espalhar sementes entre canteiros.'
    ]
  },
  {
    slug: 'protecao-integrada-pragas',

    titulo: 'Proteção integrada: controlo de pragas sem químicos',
    instituicao: 'Raiz Digital · com base em normas de proteção integrada (DGAV/DGADR) e práticas de agricultura biológica',
    fonteUrl: 'https://www.dgav.pt/wp-content/uploads/2021/01/MANUAL-DE-PROT-FITOSS-EM-PROT-INTEGR-E-AGRIC-BIOLOG-DE-CULT-OLEAGINOSAS.pdf',
    tags: ['pragas', 'proteção-integrada', 'biológico', 'auxiliares'],
    favorito: true,
    resumo: 'Controlar pragas por hierarquia de meios, deixando o fitofármaco como último recurso e priorizando prevenção e auxiliares naturais.',
    pontos: [
      'Prevenir com rotação, variedades tolerantes, arejamento, higiene de ferramentas e solo saudável.',
      'Monitorizar com inspeção visual regular e armadilhas (cromáticas, de feromona) antes de intervir.',
      'Favorecer predadores naturais (joaninhas, sirfidas, vespas parasitóides) com flores de nectário e sebes.',
      'Intervir em focos pequenos, removendo partes afetadas manualmente antes de se espalhar.',
      'Use redes anti-inseto nas fases jovens das culturas mais vulneráveis (crucíferas, cucurbitáceas).',
      'Aplique Bacillus thuringiensis em lagartas jovens apenas quando necessário e respeite doses e intervalos.',
      'Não aplique perto da floração ou de pontos de água para proteger polinizadores e vida aquática.'
    ]
  }
];

function guideMarkdown(guide: PracticalGuide): string {
  return `# ${guide.titulo}\n\n${guide.resumo}\n\n## Pontos-chave\n${guide.pontos.map(ponto => `- ${ponto}`).join('\n')}\n\n## Fonte\n- ${guide.instituicao}\n- ${guide.fonteUrl}\n\n> Guia prático em PT-PT para apoio à horta. Adapte sempre às condições locais e ao seu microclima específico.`;
}

function guideId(slug: string): string {
  return seedWikiId(`guia-pratico:${slug}`);
}

export async function seedPracticalGuides(
  db: RaizDigitalDatabase,
  repos: Repositories,
  { force = false, now = nowIso() }: { force?: boolean; now?: string } = {}
): Promise<SeedPracticalGuidesResult> {
  // 1. Criar pasta raiz "Guias Práticos"
  const rootFolder: CadernoPasta = {
    ...createBase(now),
    id: PRACTICAL_GUIDES_FOLDER_ID,
    nome: '📘 Guias Práticos',
    pastaPaiId: null,
    ordem: -20,
    icone: '📘'
  };
  const existingRoot = await db.cadernoPastas.get(rootFolder.id);
  if (!existingRoot) await repos.cadernoPastas.create(rootFolder);
  else if (!existingRoot.icone) await repos.cadernoPastas.update({ ...existingRoot, icone: '📘' });

  // 2. Limpeza: sub-pastas de categoria criadas por versões anteriores são
  //    removidas — a organização em pastas é feita pelo utilizador.
  for (const legacyId of LEGACY_SUBFOLDER_IDS) {
    const legacy = await db.cadernoPastas.get(legacyId);
    if (legacy && !legacy.deletedAt) await repos.cadernoPastas.softDelete(legacyId);
  }

  // 3. Criar os guias na pasta raiz
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const guide of PRACTICAL_GUIDES) {
    const docId = guideId(guide.slug);

    const doc: CadernoDoc = {
      ...createBase(now),
      id: docId,
      pastaId: PRACTICAL_GUIDES_FOLDER_ID,
      titulo: guide.titulo,
      conteudoMd: guideMarkdown(guide),
      tags: ['guia-pratico', ...guide.tags],
      favorito: guide.favorito ?? false,
      fixado: guide.fixado ?? false
    };
    const existing = await db.cadernoDocs.get(doc.id);
    if (existing?.deletedAt) {
      skipped += 1;
      continue;
    }
    if (existing && !force) {
      // Migração: guias ainda numa sub-pasta legada regressam à pasta raiz.
      // Conteúdo e edições do utilizador são preservados — só a pasta muda.
      // Guias movidos pelo utilizador para pastas próprias não são tocados.
      const inLegacyFolder = Boolean(existing.pastaId) && LEGACY_SUBFOLDER_IDS.includes(existing.pastaId!);
      if (inLegacyFolder) {
        await repos.cadernoDocs.saveWithRevision(
          { ...existing, pastaId: PRACTICAL_GUIDES_FOLDER_ID },
          'seed',
          'Regresso à pasta raiz de guias práticos'
        );
        updated += 1;
      } else {
        skipped += 1;
      }
      continue;
    }
    await repos.cadernoDocs.saveWithRevision(existing ? { ...doc, createdAt: existing.createdAt } : doc, 'seed', `Guia prático: ${guide.titulo}`);
    if (existing) updated += 1;
    else created += 1;
  }

  await db.meta.put({ key: PRACTICAL_GUIDES_MARKER, value: { version: 1, seededAt: now, total: PRACTICAL_GUIDES.length }, updatedAt: now });
  return { created, updated, skipped, total: PRACTICAL_GUIDES.length };
}
