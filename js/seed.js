import { initDB, DB, STORES } from './db.js';

const WIKI_UPDATED_AT = 1735689600000;

export const WIKI_SEED = [
  ['tomate','Tomate','Solanum lycopersicum','Hortícolas','Solanaceae','Anual','Fevereiro a abril em abrigo','Março a junho','40-60 cm entre plantas; 80-100 cm entre linhas','Sol total','Regular na raiz; evitar molhar a folhagem','Fértil, bem drenado e rico em matéria orgânica','6,0-6,8','Manjericão, cenoura, alface','Ervilha, funcho','Tuta absoluta, mosca-branca, pulgões, míldio','Tutorar e retirar varas laterais consoante a variedade.','UC ANR / UC IPM - Tomatoes; Junta de Andalucía'],
  ['alface','Alface','Lactuca sativa','Hortícolas','Asteraceae','Anual','Setembro a março','Outubro a abril','20-30 cm entre plantas','Sol a meia-sombra','Uniformemente húmida','Fértil, fresco e bem drenado','6,0-7,0','Cenoura, rabanete, cebolinha','Salsa','Pulgões, caracóis, lagartas','Evitar o pico de calor para reduzir o choque térmico.','University of Maryland Extension; INRAE'],
  ['batata','Batata','Solanum tuberosum','Hortícolas','Solanaceae','Anual','Janeiro a abril','Fevereiro a maio','25-35 cm entre plantas; 60-75 cm entre linhas','Sol total','Regular, sobretudo na formação dos tubérculos','Solto, fértil e bem drenado','5,5-6,5','Feijão, alface, couve','Tomate, pimento','Escaravelho da batata, lagarta-rosada, requeima','Amontoar gradualmente à medida que a planta cresce.','FAO Potato; UC IPM Potato'],
  ['cebola','Cebola','Allium cepa','Hortícolas','Amaryllidaceae','Anual','Agosto a dezembro','Novembro a fevereiro','10-15 cm entre plantas; 25-30 cm entre linhas','Sol total','Moderada; reduzir perto da maturação','Solto, bem drenado e rico em matéria orgânica','6,0-7,0','Cenoura, beterraba, alface','Feijão, ervilha','Mosca-da-cebola, trips, míldio','Reduzir a rega nas últimas semanas antes da colheita.','RHS; University of Minnesota Extension'],
  ['alho','Alho','Allium sativum','Hortícolas','Amaryllidaceae','Anual','Outubro a dezembro','Outubro a janeiro','10-15 cm entre plantas','Sol total','Moderada; reduzir antes da colheita','Solto, bem drenado e fértil','6,0-7,5','Cenoura, beterraba, tomate','Feijão, ervilha','Trips, nemátodes','Plantar dentes inteiros com o gomo voltado para cima.','RHS Garlic; University of New Hampshire Extension'],
  ['cenoura','Cenoura','Daucus carota','Hortícolas','Apiaceae','Anual/bienal cultivada','Todo o ano em clima temperado','Setembro a março','5-8 cm entre plantas; 20-30 cm entre linhas','Sol total a meia-sombra','Regular e uniforme','Solto, profundo e livre de pedras','6,0-7,0','Cebola, alho, ervilha','Endro, funcho','Mosca-da-cenoura, pulgões, nemátodes','Evitar fertilização excessiva em azoto.','RHS; UC IPM'],
  ['pimento','Pimento','Capsicum annuum','Hortícolas','Solanaceae','Anual','Janeiro a março em abrigo','Maio a junho','40-50 cm entre plantas','Sol total','Regular; evitar alternância de seca e excesso','Fértil e bem drenado','6,0-6,8','Manjericão, cebola','Feijão, funcho','Pulgões, mosca-branca, ácaros','A adaptação e o tamanho variam bastante por variedade.','UC Davis; Missouri Botanical Garden'],
  ['courgette','Courgette','Cucurbita pepo','Hortícolas','Cucurbitaceae','Anual','Abril a junho','Maio a julho','80-120 cm entre plantas','Sol total','Regular na raiz','Fértil, profundo e bem drenado','6,0-7,5','Feijão, milho, cebolinha','Batata','Pulgões, mosca-branca, oídio','Mais sensível ao calor de verão que o pepino.','RHS; UC IPM Cucurbits'],
  ['feijao','Feijão','Phaseolus vulgaris','Leguminosas','Fabaceae','Anual','Abril a julho','Maio a julho','8-15 cm entre plantas; 45-60 cm entre linhas','Sol total','Regular; evitar excesso na floração','Leve, fértil e bem drenado','6,0-7,0','Milho, cenoura, couve','Cebola, alho, funcho','Pulgões, lagartas, ferrugem','Existe grande diferença entre feijão anão e de trepar.','RHS; University of Minnesota Extension'],
  ['morango','Morango','Fragaria × ananassa','Fruteiras','Rosaceae','Perene','Plantação de plantas jovens: setembro a novembro ou fevereiro','Outono ou primavera','30-40 cm entre plantas','Sol total','Regular no solo; evitar molhar frutos','Fértil, rico em matéria orgânica e bem drenado','5,5-6,5','Alface, cebolinha, espinafre','Couve','Ácaros, pulgões, caracóis, podridão cinzenta','Renovar plantas conforme a produtividade e a variedade.','RHS; UC ANR Strawberry'],
  ['limoeiro','Limoeiro','Citrus × limon','Fruteiras','Rutaceae','Perene','Usa muda enxertada; plantar no outono ou primavera','Outono a primavera','3-5 m conforme porta-enxerto','Sol total','Profunda e regular; adaptar à chuva','Bem drenado e fértil','5,5-6,5','Nenhuma consociação específica indicada','Nenhuma consociação específica indicada','Cochonilhas, pulgões, tetraníquidos, doenças fúngicas','Evitar encharcamento e geadas.','UC IPM Citrus; RHS Citrus'],
  ['macieira','Macieira','Malus domestica','Fruteiras','Rosaceae','Perene','Plantação em dormência: outono a inverno','Novembro a março','3-5 m em forma tradicional','Sol total','Regular em formação e seca','Profundo, fértil e bem drenado','6,0-7,0','Nenhuma consociação específica indicada','Nenhuma consociação específica indicada','Pulgões, lagarta carpocapsa, míldio, sarna','Escolher porta-enxerto e distância conforme a forma de condução.','RHS Apples; UMass Apple'],
  ['laranjeira','Laranjeira','Citrus × sinensis','Fruteiras','Rutaceae','Perene','Usa muda enxertada; plantar no outono ou primavera','Outono a primavera','4-6 m conforme porta-enxerto','Sol total','Profunda e regular','Profundo, fértil e bem drenado','5,5-6,5','Nenhuma consociação específica indicada','Nenhuma consociação específica indicada','Cochonilhas, pulgões, ácaros, trips','Evitar encharcamento e geadas.','UC IPM Citrus; RHS Citrus'],
  ['alecrim','Alecrim','Salvia rosmarinus','Aromáticas','Lamiaceae','Perene','Semente ou estaca na primavera','Primavera ou outono','60-120 cm','Sol total','Baixa depois de estabelecido','Leve, pobre a médio e muito bem drenado','6,0-7,5','Couve, feijão','Nenhuma consociação específica indicada','Cochonilhas, podridões por excesso de água','A pouca exigência hídrica exige drenagem muito boa.','RHS Rosemary; Missouri Botanical Garden'],
  ['manjericao','Manjericão','Ocimum basilicum','Aromáticas','Lamiaceae','Anual','Março a julho','Depois do risco de geada','20-30 cm','Sol total','Regular, solo ligeiramente húmido','Fértil e bem drenado','6,0-7,5','Tomate, pimento','Erva-doce','Pulgões, mosca-branca, míldio','Colheitas frequentes estimulam ramos laterais.','RHS Basil; University of Minnesota Extension'],
  ['salsa','Salsa','Petroselinum crispum','Aromáticas','Apiaceae','Bienal cultivada como anual','Março a agosto ou setembro a novembro','Primavera ou outono','15-20 cm','Sol a meia-sombra','Regular','Fértil, húmido e bem drenado','6,0-7,0','Tomate, cenoura, cebola','Alface','Pulgões, limaceiros','Germinação lenta; manter húmida até emergir.','RHS Parsley; University of Maryland Extension'],
  ['hortela','Hortelã','Mentha spicata / Mentha × piperita','Aromáticas','Lamiaceae','Perene','Estaca ou divisão na primavera','Primavera ou outono','30-45 cm; conter expansão','Sol a meia-sombra','Regular; prefere solo fresco','Fértil, húmido e bem drenado','6,0-7,5','Couve, tomate','Nenhuma consociação específica indicada','Pulgões, ferrugem da hortelã','Os valores variam entre espécies e formas cultivadas.','RHS Mint; Missouri Botanical Garden'],
  ['couve','Couve','Brassica oleracea','Hortícolas','Brassicaceae','Anual/bienal conforme o tipo','Abril a agosto usualmente','Junho a outubro','30-60 cm conforme variedade','Sol total','Regular e uniforme','Fértil, rico em matéria orgânica e bem drenado','6,5-7,5','Feijão, cebola, alecrim','Morango, tomate','Lagarta-da-couve, pulgão-da-couve, mosca-da-couve','Distinguir variedades como couve-flor, brócolo e repolho.','RHS Cabbages; UC IPM Cole crops']
].map(([id,nome,nomeCientifico,categoria,familia,ciclo,epocaSemear,epocaPlantacao,espacamento,luz,rega,solo,ph,amigos,inimigos,pragas,notas,fontes]) => ({
  id, nome, nomeCientifico, categoria, familia, ciclo, epocaSemear, epocaPlantacao,
  espacamento, luz, rega, solo, ph,
  amigos: amigos === 'Nenhuma consociação específica indicada' ? [] : amigos.split(',').map(value => value.trim()),
  inimigos: inimigos === 'Nenhuma consociação específica indicada' ? [] : inimigos.split(',').map(value => value.trim()),
  pragas: pragas.split(',').map(value => value.trim()),
  notas,
  fontes: fontes.split(';').map(value => value.trim()),
  locale: 'Ibérico / Mediterrânico',
  updatedAt: WIKI_UPDATED_AT
}));

export async function ensureWikiSeed() {
  await initDB();
  const existing = await DB.get(STORES.META, 'wiki.seed');
  if (existing?.version === 1) return false;

  let added = false;
  for (const plant of WIKI_SEED) {
    const existing = await DB.get(STORES.WIKI, plant.id);
    if (!existing) {
      await DB.put(STORES.WIKI, plant);
      added = true;
    }
  }
  await DB.put(STORES.META, {
    id: 'wiki.seed',
    version: 1,
    count: WIKI_SEED.length,
    updatedAt: WIKI_UPDATED_AT
  });
  return added;
}
