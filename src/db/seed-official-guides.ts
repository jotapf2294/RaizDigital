import { createBase } from '@/domain/base';
import type { CadernoDoc, CadernoPasta } from '@/domain/entities';
import { nowIso } from '@/domain/time';
import type { Repositories } from '@/repositories';
import type { RaizDigitalDatabase } from './database';
import { seedWikiId } from './seed-utils';

export const OFFICIAL_GUIDES_MARKER = 'seed.officialGuides.v1';
export const OFFICIAL_GUIDES_FOLDER_ID = seedWikiId('pasta:guias-oficiais');

interface OfficialGuide {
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

export interface SeedGuidesResult {
  created: number;
  updated: number;
  skipped: number;
  total: number;
}

const DGADR = 'DGADR · Direção-Geral de Agricultura e Desenvolvimento Rural';
const INIAV = 'INIAV · Instituto Nacional de Investigação Agrária e Veterinária';
const GPP = 'GPP · Gabinete de Planeamento, Políticas e Administração Geral';
const APA = 'APA · Agência Portuguesa do Ambiente';
const ICNF = 'ICNF · Instituto da Conservação da Natureza e das Florestas';
const MAPA = 'MAPA · Ministerio de Agricultura, Pesca y Alimentación (Espanha)';
const FAO = 'FAO · Organização das Nações Unidas para a Alimentação e Agricultura';
const EEA = 'EEA · Agência Europeia do Ambiente';
const IPMA = 'IPMA · Instituto Português do Mar e da Atmosfera';
const EU = 'Comissão Europeia · Agricultura e Desenvolvimento Rural';

const OFFICIAL_GUIDES: readonly OfficialGuide[] = [
  {
    slug: 'rega-eficiente', titulo: 'Rega eficiente e gestão da água', instituicao: DGADR, fonteUrl: 'https://www.dgadr.gov.pt/', tags: ['rega', 'água', 'solo'], favorito: true, fixado: true,
    resumo: 'Princípios práticos para reduzir perdas de água e manter as culturas em condições adequadas.',
    pontos: ['Regar cedo de manhã ou ao fim do dia, nunca nas horas de maior calor.', 'Verificar a humidade do solo antes de regar; a superfície seca não significa solo seco.', 'Preferir rega localizada e regas profundas a regas curtas e frequentes.', 'Instalar mulch ou cobertura vegetal para reduzir evaporação.', 'Reparar fugas e manter os sistemas de gota-a-gota limpos e com filtros.', 'Evitar regar folhas quando o risco de doença fúngica é elevado.']
  },
  {
    slug: 'conservacao-solo', titulo: 'Conservação do solo e prevenção da erosão', instituicao: DGADR, fonteUrl: 'https://www.dgadr.gov.pt/', tags: ['solo', 'erosão', 'cobertura'], favorito: true,
    resumo: 'Medidas de base para manter solo fértil, estrutura estável e menos perda por erosão.',
    pontos: ['Manter o solo coberto com palha, mulch ou cobertura viva.', 'Evitar mobilizações profundas desnecessárias.', 'Semear em curvas de nível em terrenos inclinados.', 'Criar faixas de vegetação e valas de infiltração.', 'Incorporar matéria orgânica madura e evitar compactação.', 'Fazer análise de solo periódica antes de corrigir pH ou fertilidade.']
  },
  {
    slug: 'rotacao-consociacao', titulo: 'Rotação e consociação de culturas', instituicao: `${DGADR} / ${INIAV}`, fonteUrl: 'https://www.dgadr.gov.pt/', tags: ['rotação', 'consociação', 'planeamento'], favorito: true,
    resumo: 'Como alternar famílias botânicas e combinar culturas para reduzir pragas e melhorar o solo.',
    pontos: ['Não repetir a mesma família botânica no mesmo canteiro durante 2–3 anos.', 'Alternar culturas de folha, fruto, raiz e leguminosas.', 'Usar leguminosas para introduzir azoto no sistema.', 'Na consociação, evitar pares com exigências hídricas muito diferentes.', 'Manjericão, cebolinho e calêndula são bons vizinhos em hortícolas.', 'Funcho, alho e cebola tendem a competir ou inibir algumas leguminosas.']
  },
  {
    slug: 'compostagem', titulo: 'Compostagem e matéria orgânica', instituicao: `${APA} / ${DGADR}`, fonteUrl: 'https://apambiente.pt/', tags: ['composto', 'solo', 'resíduos'],
    resumo: 'Como produzir composto estável e usá-lo sem riscos agronómicos.',
    pontos: ['Misturar resíduos verdes, restos secos, casca e papel não impresso.', 'Manter humidade de esponja espremida e arejamento regular.', 'Evitar restos de carne, peixe, óleos e lixo não orgânico.', 'Deixar o composto maturar antes de aplicar junto às raízes.', 'Usar composto maduro em cobertura ou incorporação ligeira.', 'Guardar estrume curtido separadamente e usar com moderação.']
  },
  {
    slug: 'fertilizacao-analise-solo', titulo: 'Fertilização racional e análise de solo', instituicao: `${INIAV} / ${GPP}`, fonteUrl: 'https://www.iniav.pt/', tags: ['adubação', 'solo', 'pH'], favorito: true,
    resumo: 'Fertilizar com base em análise em vez de aplicar às cegas.',
    pontos: ['Fazer análise de solo antes de corrigir pH, fósforo ou potássio.', 'Ajustar a adubação à cultura, ao histórico do canteiro e à matéria orgânica.', 'Preferir composto maduro e húmus para a fração orgânica.', 'Dividir aplicações de azoto em culturas de ciclo longo.', 'Não aplicar adubos junto à raiz em doses concentradas.', 'Registar cada aplicação para avaliar resposta na estação seguinte.']
  },
  {
    slug: 'protecao-integrada', titulo: 'Proteção integrada e uso de fitofármacos', instituicao: `${DGADR} / ${GPP}`, fonteUrl: 'https://www.gpp.pt/', tags: ['pragas', 'proteção-integrada', 'segurança'],
    resumo: 'Controlar pragas por hierarquia de meios, deixando o fitofármaco como último recurso.',
    pontos: ['Prevenir com rotação, variedades tolerantes, arejamento e higiene de ferramentas.', 'Monitorizar com inspeção visual e armadilhas antes de intervir.', 'Favorecer predadores naturais e biodiversidade funcional.', 'Intervir em focos pequenos e respeitar doses, intervalos e equipamento.', 'Não aplicar perto de floração ou de pontos de água.', 'Guardar produtos fora do alcance de crianças e eliminar embalagens corretamente.']
  },
  {
    slug: 'horta-biologica', titulo: 'Horta familiar em modo biológico', instituicao: `${DGADR} / ${INIAV}`, fonteUrl: 'https://www.dgadr.gov.pt/', tags: ['horta', 'biológico', 'início'],
    resumo: 'Estrutura mínima para uma horta produtiva, diversa e de baixa dependência externa.',
    pontos: ['Planear canteiros permanentes, caminhos e zonas de compostagem.', 'Diversificar culturas e variedades para reduzir risco climático e de praga.', 'Usar cobertura morta e leguminosas na rotação.', 'Reservar zonas para aromáticas e flores que atraiam polinizadores.', 'Registar sementes, datas e resultados por cultura.', 'Evitar composto muito fresco e estrume não curado.']
  },
  {
    slug: 'sementes-variedades-locais', titulo: 'Sementes e variedades locais', instituicao: `${INIAV} / ${DGADR}`, fonteUrl: 'https://www.iniav.pt/', tags: ['sementes', 'variedades', 'conservação'],
    resumo: 'Boas práticas para guardar e usar sementes adaptadas ao local.',
    pontos: ['Selecionar plantas saudáveis e representativas da variedade.', 'Colher na maturação completa e secar à sombra e em local ventilado.', 'Guardar em recipiente seco, escuro e fresco, com etiqueta de data e origem.', 'Evitar cruzar variedades da mesma espécie no mesmo ano.', 'Testar germinação antes da época de sementeira.', 'Trocar sementes com outros produtores e registar a origem.']
  },
  {
    slug: 'poda-fruteiras', titulo: 'Poda de fruteiras', instituicao: INIAV, fonteUrl: 'https://www.iniav.pt/', tags: ['poda', 'fruteiras', 'pomar'], fixado: true,
    resumo: 'Princípios de poda para arejar, renovar e equilibrar a produção.',
    pontos: ['Podar em período de dormência para a maioria das fruteiras de folha caduca.', 'Remover primeiro ramos mortos, doentes, cruzados e mal inseridos.', 'Arejar o centro da copa e manter ramos bem orientados.', 'Evitar cortes grandes e desinfetar ferramentas entre árvores.', 'Aplicar pasta cicatrizante só quando necessário e permitido.', 'Não podar em dias húmidos ou com previsão de chuva imediata.']
  },
  {
    slug: 'citrinos', titulo: 'Citrinos: rega, poda e pragas', instituicao: `${INIAV} / ${MAPA}`, fonteUrl: 'https://www.mapa.gob.es/', tags: ['citrinos', 'laranjeira', 'limoeiro'],
    resumo: 'Cuidados gerais para citrinos em pomar ou varanda.',
    pontos: ['Regar profundamente e deixar secar ligeiramente entre regas.', 'Evitar encharcamento e solos compactados.', 'Podar para arejar e remover ramos doentes ou muito vigorosos.', 'Vigiar cochonilha, mosca-branca, ácaro e trips nas folhas e frutos.', 'Aplicar composto maduro na primavera e evitar excesso de azoto.', 'Proteger de geadas em zonas frias e de ventos fortes.']
  },
  {
    slug: 'olival', titulo: 'Olival: boas práticas', instituicao: `${MAPA} / ${INIAV}`, fonteUrl: 'https://www.mapa.gob.es/', tags: ['oliveira', 'olival', 'pomar'],
    resumo: 'Gestão de solo, copa e colheita no olival mediterrânico.',
    pontos: ['Manter cobertura vegetal entre linhas para reduzir erosão.', 'Poda de arejamento e renovação, não apenas de redução.', 'Vigiar mosca-da-oliveira e cochonilha desde o verão.', 'Regar só em seca prolongada e com base em solo profundo.', 'Colher sem ferir a copa e limpar o solo antes da campanha.', 'Evitar mobilizações profundas e repetidas.']
  },
  {
    slug: 'vinha', titulo: 'Vinha: proteção e gestão', instituicao: `${MAPA} / ${INIAV}`, fonteUrl: 'https://www.mapa.gob.es/', tags: ['videira', 'vinha', 'pomar'],
    resumo: 'Base para manter a vinha arejada e acompanhar as doenças mais comuns.',
    pontos: ['Poda de inverno para arejar e equilibrar a carga.', 'Despontar e desfolhar com moderação no verão.', 'Vigiar míldio, oídio, traça e cochonilha.', 'Evitar rega excessiva na maturação.', 'Manter enrelvamento ou cobertura entre linhas em zonas inclinadas.', 'Desinfetar ferramentas de poda.']
  },
  {
    slug: 'montado', titulo: 'Montado: gestão de sobreiro e azinho', instituicao: ICNF, fonteUrl: 'https://www.icnf.pt/', tags: ['montado', 'sobreiro', 'azinho', 'floresta'],
    resumo: 'Cuidados para preservar árvores, solo e regeneração no montado.',
    pontos: ['Respeitar densidade e competição por água entre árvores.', 'Proteger regeneração jovem de gado e de roedores.', 'Evitar mobilizações profundas junto às raízes.', 'Vigiar pragas e sinais de declínio na copa.', 'Manter cobertura vegetal e evitar erosão em encostas.', 'Planear poda e pastoreio fora de períodos de stress hídrico.']
  },
  {
    slug: 'coberturas-verdes', titulo: 'Coberturas vegetais e adubação verde', instituicao: `${DGADR} / ${INIAV}`, fonteUrl: 'https://www.dgadr.gov.pt/', tags: ['cobertura', 'adubação-verde', 'solo'],
    resumo: 'Como usar trevo, ervilhaca, tremoco e cereais para proteger e melhorar o solo.',
    pontos: ['Semear após a colheita principal e antes das chuvas de outono.', 'Misturar leguminosa com cereal para equilibrar biomassa e azoto.', 'Cortar antes de produzir semente e incorporar ou deixar como mulch.', 'Evitar que a cobertura domine culturas jovens.', 'Usar tremoceiro em solos ácidos e trevo em solos frescos.', 'Não deixar solo nu no inverno em zonas de erosão.']
  },
  {
    slug: 'biodiversidade-polinizadores', titulo: 'Biodiversidade funcional e polinizadores', instituicao: `${FAO} / ${EEA}`, fonteUrl: 'https://www.fao.org/', tags: ['biodiversidade', 'polinizadores', 'pragas'],
    resumo: 'Criar habitat e reduzir perturbação para atrair auxiliares e polinizadores.',
    pontos: ['Manter flores durante vários meses, especialmente na primavera e outono.', 'Criar zonas de refúgio com pedra, madeira morta e vegetação nativa.', 'Reduzir cortes e fitofármacos junto a sebes e margens.', 'Disponibilizar água limpa em pequenos pontos abrigados.', 'Diversificar cores e formas florais.', 'Observar e registar visitantes antes e depois das alterações.']
  },
  {
    slug: 'prevencao-geada', titulo: 'Prevenção de geada e riscos climáticos', instituicao: `${IPMA} / ${INIAV}`, fonteUrl: 'https://www.ipma.pt/', tags: ['geada', 'clima', 'risco'],
    resumo: 'Medidas antes e durante noites frias com céu limpo e vento fraco.',
    pontos: ['Cobrir plantas sensíveis com manta térmica à tarde, não ao nascer do sol.', 'Regar ligeiramente antes de noite de geada (se o solo estiver seco).', 'Evitar poda e feridas antes de geada forte.', 'Em estufa, manter ventilação mínima e aquecimento seguro.', 'Escolher variedades e localizações abrigadas.', 'Proteger raízes com mulch e plantas jovens com capa individual.']
  },
  {
    slug: 'pos-colheita', titulo: 'Colheita, pós-colheita e conservação', instituicao: `${FAO} / ${DGADR}`, fonteUrl: 'https://www.fao.org/', tags: ['colheita', 'conservação', 'qualidade'],
    resumo: 'Reduzir perdas entre a colheita e o consumo.',
    pontos: ['Colher nas horas frescas e no ponto certo de maturação.', 'Não misturar frutos danificados com sãos.', 'Limpar e secar sem ferir a epiderme.', 'Usar recipientes ventilados e limpos.', 'Separar produtos que produzem etileno (ex.: maçã) de folhosas.', 'Conservar em local fresco, escuro e seco sempre que possível.']
  },
  {
    slug: 'higiene-seguranca-alimentar', titulo: 'Higiene e segurança alimentar na produção', instituicao: `${FAO} / ${EU}`, fonteUrl: 'https://www.fao.org/', tags: ['segurança-alimentar', 'higiene', 'qualidade'],
    resumo: 'Rotinas simples para produzir, lavar e guardar alimentos com segurança.',
    pontos: ['Lavar as mãos antes e depois de manipular produtos e animais.', 'Usar água potável na lavagem final e no consumo.', 'Manter ferramentas, bancadas e caixas limpas.', 'Não usar estrume não curado junto a partes edíveis.', 'Respeitar intervalo de segurança após fitofármacos.', 'Guardar alimentos lavados e secos, separados de químicos e combustíveis.']
  },
  {
    slug: 'pragas-tomateiro', titulo: 'Pragas e doenças do tomateiro', instituicao: `${MAPA} / ${DGADR}`, fonteUrl: 'https://www.mapa.gob.es/', tags: ['tomateiro', 'pragas', 'horta'], fixado: true,
    resumo: 'Prevenção e monitorização das principais pragas do tomateiro.',
    pontos: ['Arejar, tutorar e regar na raiz para reduzir míldio.', 'Vigiar Tuta absoluta com armadilhas e remover folhas minadas.', 'Controlar pulgão cedo com jato de água e auxiliares.', 'Não repetir solanáceas no mesmo canteiro.', 'Remover folhas e frutos com sintomas para o lixo, não para o composto.', 'Seguir as regras de proteção integrada se aplicar fitofármacos.']
  },
  {
    slug: 'cogumelos-boas-praticas', titulo: 'Cultivo de cogumelos: boas práticas', instituicao: `${INIAV} / ${MAPA}`, fonteUrl: 'https://www.iniav.pt/', tags: ['fungos', 'cogumelos', 'substrato'],
    resumo: 'Higiene, humidade e ventilação no cultivo caseiro de fungos.',
    pontos: ['Pasteurizar ou esterilizar o substrato antes da inoculação.', 'Trabalhar com luvas e ferramentas limpas.', 'Manter humidade alta e troca de ar, sem encharcar.', 'Evitar abrir sacos contaminados junto a blocos sãos.', 'Colher antes da libertação de esporos e limpar a base.', 'Eliminar substrato contaminado fora da zona de produção.']
  },
  {
    slug: 'pastagens', titulo: 'Pastagens e maneio do solo', instituicao: `${DGADR} / ${ICNF}`, fonteUrl: 'https://www.dgadr.gov.pt/', tags: ['pastagem', 'solo', 'gado'],
    resumo: 'Equilibrar carga animal, descanso da vegetação e fertilidade do solo.',
    pontos: ['Respeitar períodos de descanso para as plantas recuperarem.', 'Evitar pastoreio em solo encharcado para não compactar.', 'Dividir a área em parcelas e rodar o gado.', 'Corrigir acidez e fertilidade com base em análise.', 'Manter árvores e sebes em faixas de proteção.', 'Controlar invasoras de forma mecânica antes de usar herbicidas.']
  },
  {
    slug: 'residuos-embalagens', titulo: 'Resíduos, embalagens e economia circular', instituicao: `${APA} / ${EU}`, fonteUrl: 'https://apambiente.pt/', tags: ['resíduos', 'embalagens', 'sustentabilidade'],
    resumo: 'Triagem e destino correto de resíduos da atividade agrícola.',
    pontos: ['Triplicar a embalagem de fitofármacos conforme o sistema de recolha local.', 'Nunca queimar embalagens ou resíduos plásticos no campo.', 'Limpar e secar utensílios antes de guardar.', 'Reutilizar caixas e contentores quando seguros.', 'Separar óleos, pilhas e equipamentos elétricos.', 'Preferir compras a granel e materiais duráveis.']
  },
  {
    slug: 'cultivo-protegido', titulo: 'Cultivo protegido: estufa, túnel e sombra', instituicao: `${DGADR} / ${INIAV}`, fonteUrl: 'https://www.dgadr.gov.pt/', tags: ['estufa', 'cultivo-protegido', 'clima'],
    resumo: 'Controlar clima, humidade e arejamento sem criar condições para doenças.',
    pontos: ['Abrir ventilação de manhã e fechar ao fim do dia.', 'Usar sombra no verão e proteger de geada no inverno.', 'Regar na base e evitar folhagem molhada ao fim do dia.', 'Vigiar oídio, míldio e mosca-branca em ambientes fechados.', 'Limpar estruturas, calhas e ferramentas entre ciclos.', 'Isolar plantas novas antes de as juntar às existentes.']
  },
  {
    slug: 'gestao-seca', titulo: 'Gestão da seca e poupança de água', instituicao: `${APA} / ${DGADR}`, fonteUrl: 'https://apambiente.pt/', tags: ['seca', 'rega', 'resiliência'], favorito: true,
    resumo: 'Prioridades para manter a horta em anos secos.',
    pontos: ['Aumentar mulch e matéria orgânica para conservar humidade.', 'Regar menos vezes, mas mais profundamente.', 'Regar ao início da manhã ou ao fim do dia.', 'Agrupar plantas com necessidades hídricas semelhantes.', 'Recolher água da chuva em recipientes tapados.', 'Priorizar culturas e variedades tolerantes à seca.']
  },
  {
    slug: 'frutos-secos', titulo: 'Frutos secos: amendoeira, nogueira e castanheiro', instituicao: `${MAPA} / ${INIAV}`, fonteUrl: 'https://www.mapa.gob.es/', tags: ['amendoeira', 'nogueira', 'castanheiro', 'pomar'],
    resumo: 'Cuidados gerais dos principais frutos secos ibéricos.',
    pontos: ['Garantir solo profundo e bem drenado na plantação.', 'Podar para arejar e remover ramos doentes.', 'Regar apenas árvores jovens ou em seca extrema.', 'Colher no momento certo e secar à sombra e com ar.', 'Vigiar bichado, moniliose e antracnose.', 'Evitar ferir a casca na colheita e no transporte.']
  },
  {
    slug: 'pragas-couves', titulo: 'Pragas das couves e crucíferas', instituicao: `${MAPA} / ${DGADR}`, fonteUrl: 'https://www.mapa.gob.es/', tags: ['couve', 'brassica', 'pragas'],
    resumo: 'Prevenir lagartas, pulgões, mosca-branca e hérnia das crucíferas.',
    pontos: ['Usar rede anti-inseto nas fases jovens.', 'Fazer rotação longa com famílias diferentes.', 'Manter pH adequado para reduzir hérnia das crucíferas.', 'Aplicar Bacillus thuringiensis em lagartas jovens, se necessário.', 'Favorecer joaninhas e outros auxiliares.', 'Remover folhas muito infestadas para fora do composto.']
  },
  {
    slug: 'plantas-invasoras', titulo: 'Controlo de plantas invasoras', instituicao: `${ICNF} / ${APA}`, fonteUrl: 'https://www.icnf.pt/', tags: ['invasoras', 'biodiversidade', 'gestão'],
    resumo: 'Reduzir espécies invasoras sem espalhar propágulos.',
    pontos: ['Identificar a espécie antes de intervir.', 'Remover antes da produção de semente.', 'Não colocar invasoras no composto caseiro.', 'Limpar ferramentas, calçado e máquinas após trabalhar.', 'Replantar com espécies nativas para ocupar o espaço.', 'Em grandes áreas, seguir orientação técnica do ICNF.']
  },
  {
    slug: 'seguranca-maquinas', titulo: 'Segurança com máquinas e ferramentas agrícolas', instituicao: `ACT · Autoridade para as Condições do Trabalho / ${DGADR}`, fonteUrl: 'https://www.act.gov.pt/', tags: ['segurança', 'máquinas', 'trabalho'],
    resumo: 'Regras básicas para roçadoras, motorroçadoras, serras e alfaias.',
    pontos: ['Ler o manual e receber formação antes de usar.', 'Usar óculos, luvas, calçado de segurança e proteção auditiva.', 'Não remover proteções nem alterar dispositivos de segurança.', 'Desligar e esperar que as peças parem antes de limpar ou afinar.', 'Trabalhar com terreno estável e longe de crianças e animais.', 'Ter kit de primeiros socorros e meios de contacto de emergência.']
  }
];

function guideMarkdown(guide: OfficialGuide): string {
  return `# ${guide.titulo}\n\n${guide.resumo}\n\n## Pontos-chave\n${guide.pontos.map(ponto => `- ${ponto}`).join('\n')}\n\n## Fonte oficial\n- ${guide.instituicao}\n- ${guide.fonteUrl}\n\n> Síntese operacional em PT-PT para apoio à horta. Confirma sempre a versão oficial e a legislação aplicável no site da instituição.`;
}

function guideId(slug: string): string {
  return seedWikiId(`guia-oficial:${slug}`);
}

export async function seedOfficialGuides(
  db: RaizDigitalDatabase,
  repos: Repositories,
  { force = false, now = nowIso() }: { force?: boolean; now?: string } = {}
): Promise<SeedGuidesResult> {
  const folder: CadernoPasta = {
    ...createBase(now),
    id: OFFICIAL_GUIDES_FOLDER_ID,
    nome: 'Guias Oficiais',
    pastaPaiId: null,
    ordem: -10,
    icone: '📚'
  };
  const existingFolder = await db.cadernoPastas.get(folder.id);
  if (!existingFolder) await repos.cadernoPastas.create(folder);
  else if (!existingFolder.icone) await repos.cadernoPastas.update({ ...existingFolder, icone: '📚' });

  let created = 0;
  let updated = 0;
  let skipped = 0;
  for (const guide of OFFICIAL_GUIDES) {
    const doc: CadernoDoc = {
      ...createBase(now),
      id: guideId(guide.slug),
      pastaId: folder.id,
      titulo: guide.titulo,
      conteudoMd: guideMarkdown(guide),
      tags: ['guia-oficial', ...guide.tags],
      favorito: guide.favorito ?? false,
      fixado: guide.fixado ?? false
    };
    const existing = await db.cadernoDocs.get(doc.id);
    if (existing?.deletedAt) {
      skipped += 1;
      continue;
    }
    if (existing && !force) {
      skipped += 1;
      continue;
    }
    await repos.cadernoDocs.saveWithRevision(existing ? { ...doc, createdAt: existing.createdAt } : doc, 'seed', `Guia oficial: ${guide.titulo}`);
    if (existing) updated += 1;
    else created += 1;
  }

  await db.meta.put({ key: OFFICIAL_GUIDES_MARKER, value: { version: 1, seededAt: now, total: OFFICIAL_GUIDES.length }, updatedAt: now });
  return { created, updated, skipped, total: OFFICIAL_GUIDES.length };
}
