/* ==========================================================================
   Raiz Digital — Offline First (Vanilla JS + IndexedDB)
   Sem dependências externas, sem CDNs, sem frameworks, sem backend.
   Melhorias: Markdown seguro, auto-save rascunhos, estados de tópico,
   atalhos de teclado, último backup, estatísticas.
   ========================================================================== */

// ---------------------------------------------------------------------------
// 1. CONFIGURAÇÃO E ESQUEMA DO INDEXEDDB (versão 2 — compatível com v1)
// ---------------------------------------------------------------------------

const DB_NAME = "forumPessoalDB";
const DB_VERSION = 5;

const STORE_CATEGORIAS = "categorias";
const STORE_TOPICOS = "topicos";
const STORE_RESPOSTAS = "respostas";
const STORE_RASCUNHOS = "rascunhos";
const STORE_META = "meta";
const STORE_TAREFAS = "tarefas";
const STORE_PLANTAS = "plantas";
const STORE_FOTOS = "fotos";

const TIPOS_TAREFA = [
  { valor: "rega", label: "Rega", icone: "💧" },
  { valor: "sementeira", label: "Sementeira", icone: "🌱" },
  { valor: "transplante", label: "Transplante", icone: "🌿" },
  { valor: "adubacao", label: "Adubação", icone: "🧪" },
  { valor: "poda", label: "Poda", icone: "✂️" },
  { valor: "colheita", label: "Colheita", icone: "🧺" },
  { valor: "outra", label: "Outra", icone: "📌" },
];

const FREQUENCIAS_TAREFA = [
  { valor: "nenhuma", label: "Não repete" },
  { valor: "diaria", label: "Diária" },
  { valor: "semanal", label: "Semanal" },
  { valor: "mensal", label: "Mensal" },
];

const ESTADOS_TOPICO = [
  { valor: "aberto", label: "Aberto" },
  { valor: "em-progresso", label: "Em progresso" },
  { valor: "concluido", label: "Concluído" },
  { valor: "arquivado", label: "Arquivado" },
];

// ---------------------------------------------------------------------------
// 2. WRAPPER NATIVO DO INDEXEDDB (Promises, sem bibliotecas externas)
// ---------------------------------------------------------------------------

/* Cria todas as stores/índices em falta (usado em upgrades e reparações). */
function criarStoresEmFalta(db) {
  if (!db.objectStoreNames.contains(STORE_CATEGORIAS)) {
    const storeCategorias = db.createObjectStore(STORE_CATEGORIAS, {
      keyPath: "id",
      autoIncrement: true,
    });
    storeCategorias.createIndex("nome", "nome", { unique: false });
    storeCategorias.createIndex("ordem", "ordem", { unique: false });
  }

  if (!db.objectStoreNames.contains(STORE_TOPICOS)) {
    const storeTopicos = db.createObjectStore(STORE_TOPICOS, {
      keyPath: "id",
      autoIncrement: true,
    });
    storeTopicos.createIndex("categoriaId", "categoriaId", { unique: false });
    storeTopicos.createIndex("sticky", "sticky", { unique: false });
    storeTopicos.createIndex("criadoEm", "criadoEm", { unique: false });
  }

  if (!db.objectStoreNames.contains(STORE_RESPOSTAS)) {
    const storeRespostas = db.createObjectStore(STORE_RESPOSTAS, {
      keyPath: "id",
      autoIncrement: true,
    });
    storeRespostas.createIndex("topicoId", "topicoId", { unique: false });
    storeRespostas.createIndex("criadoEm", "criadoEm", { unique: false });
  }

  if (!db.objectStoreNames.contains(STORE_RASCUNHOS)) {
    const storeRascunhos = db.createObjectStore(STORE_RASCUNHOS, {
      keyPath: "id",
      autoIncrement: true,
    });
    storeRascunhos.createIndex("chave", "chave", { unique: false });
  }

  if (!db.objectStoreNames.contains(STORE_META)) {
    db.createObjectStore(STORE_META, { keyPath: "id" });
  }

  if (!db.objectStoreNames.contains(STORE_TAREFAS)) {
    const storeTarefas = db.createObjectStore(STORE_TAREFAS, {
      keyPath: "id",
      autoIncrement: true,
    });
    storeTarefas.createIndex("data", "data", { unique: false });
    storeTarefas.createIndex("concluida", "concluida", { unique: false });
    storeTarefas.createIndex("categoriaId", "categoriaId", { unique: false });
    storeTarefas.createIndex("tipo", "tipo", { unique: false });
  }

  if (!db.objectStoreNames.contains(STORE_PLANTAS)) {
    const storePlantas = db.createObjectStore(STORE_PLANTAS, {
      keyPath: "id",
      autoIncrement: true,
    });
    storePlantas.createIndex("nome", "nome", { unique: false });
    storePlantas.createIndex("categoria", "categoria", { unique: false });
  }

  if (!db.objectStoreNames.contains(STORE_FOTOS)) {
    const storeFotos = db.createObjectStore(STORE_FOTOS, {
      keyPath: "id",
      autoIncrement: true,
    });
    storeFotos.createIndex("topicoId", "topicoId", { unique: false });
    storeFotos.createIndex("plantaId", "plantaId", { unique: false });
    storeFotos.createIndex("criadoEm", "criadoEm", { unique: false });
  }
}

class IDBWrapper {
  static abrir() {
    return new Promise((resolve, reject) => {
      const requisicao = indexedDB.open(DB_NAME, DB_VERSION);

      requisicao.onupgradeneeded = (event) => {
        criarStoresEmFalta(event.target.result);
      };

      requisicao.onblocked = () => {
        console.warn(
          "Abertura da BD local bloqueada por outra aba aberta com a app. Fecha as outras abas da Raiz Digital e recarrega."
        );
      };

      const aoAbrir = (db) => {
        const todasStores = [
          STORE_CATEGORIAS,
          STORE_TOPICOS,
          STORE_RESPOSTAS,
          STORE_RASCUNHOS,
          STORE_META,
          STORE_TAREFAS,
          STORE_PLANTAS,
          STORE_FOTOS,
        ];
        const faltam = todasStores.filter((nome) => !db.objectStoreNames.contains(nome));
        if (!faltam.length) {
          resolve(db);
          return;
        }

        // BD existente mas sem alguma store (ex.: atualização bloqueada por
        // outra aba): fecha esta ligação e força uma nova versão que cria
        // o que falta, em vez de falhar ao guardar (ex.: tarefas).
        console.warn("IndexedDB sem stores:", faltam.join(", "), "— a reparar automaticamente…");
        const versaoAtual = db.version;
        db.close();
        const reparo = indexedDB.open(DB_NAME, versaoAtual + 1);
        reparo.onupgradeneeded = (event) => criarStoresEmFalta(event.target.result);
        reparo.onsuccess = () => resolve(reparo.result);
        reparo.onerror = () => reject(reparo.error);
        reparo.onblocked = () => {
          console.warn(
            "Reparação da BD bloqueada por outra aba aberta. Fecha as outras abas da Raiz Digital e recarrega esta página."
          );
        };
      };

      requisicao.onsuccess = () => aoAbrir(requisicao.result);
      requisicao.onerror = () => {
        // Versão pedida inferior à existente: abre na versão atual e repara
        if (requisicao.error && requisicao.error.name === "VersionError") {
          const atual = indexedDB.open(DB_NAME);
          atual.onsuccess = () => aoAbrir(atual.result);
          atual.onerror = () => reject(atual.error);
          return;
        }
        reject(requisicao.error);
      };
    });
  }

  static async executar(storeName, modo, operacao) {
    const db = await this.abrir();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, modo);
      const store = transaction.objectStore(storeName);
      const resultado = operacao(store);

      transaction.oncomplete = () => {
        db.close();
        resolve(resultado);
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error);
      };
    });
  }

  static async getAll(storeName, indexName = null, direcao = "next") {
    return this.executar(storeName, "readonly", (store) => {
      return new Promise((resolve, reject) => {
        const requisicao = indexName
          ? store.index(indexName).openCursor(null, direcao)
          : store.openCursor(null, direcao);

        const itens = [];
        requisicao.onsuccess = (event) => {
          const cursor = event.target.result;
          if (cursor) {
            itens.push(cursor.value);
            cursor.continue();
          } else {
            resolve(itens);
          }
        };
        requisicao.onerror = () => reject(requisicao.error);
      });
    });
  }

  static async getById(storeName, id) {
    return this.executar(storeName, "readonly", (store) => {
      return new Promise((resolve, reject) => {
        const requisicao = store.get(id);
        requisicao.onsuccess = () => resolve(requisicao.result);
        requisicao.onerror = () => reject(requisicao.error);
      });
    });
  }

  static async getByIndex(storeName, indexName, chave) {
    return this.executar(storeName, "readonly", (store) => {
      return new Promise((resolve, reject) => {
        const requisicao = store.index(indexName).get(chave);
        requisicao.onsuccess = () => resolve(requisicao.result);
        requisicao.onerror = () => reject(requisicao.error);
      });
    });
  }

  static async getAllByIndex(storeName, indexName, chave) {
    return this.executar(storeName, "readonly", (store) => {
      return new Promise((resolve, reject) => {
        const requisicao = store.index(indexName).openCursor(IDBKeyRange.only(chave));
        const itens = [];
        requisicao.onsuccess = (event) => {
          const cursor = event.target.result;
          if (cursor) {
            itens.push(cursor.value);
            cursor.continue();
          } else {
            resolve(itens);
          }
        };
        requisicao.onerror = () => reject(requisicao.error);
      });
    });
  }

  static async add(storeName, item) {
    return this.executar(storeName, "readwrite", (store) => {
      return new Promise((resolve, reject) => {
        const requisicao = store.add(item);
        requisicao.onsuccess = () => resolve(requisicao.result);
        requisicao.onerror = () => reject(requisicao.error);
      });
    });
  }

  static async put(storeName, item) {
    return this.executar(storeName, "readwrite", (store) => {
      return new Promise((resolve, reject) => {
        const requisicao = store.put(item);
        requisicao.onsuccess = () => resolve(requisicao.result);
        requisicao.onerror = () => reject(requisicao.error);
      });
    });
  }

  static async delete(storeName, id) {
    return this.executar(storeName, "readwrite", (store) => {
      return new Promise((resolve, reject) => {
        const requisicao = store.delete(id);
        requisicao.onsuccess = () => resolve(true);
        requisicao.onerror = () => reject(requisicao.error);
      });
    });
  }

  static async clear(storeName) {
    return this.executar(storeName, "readwrite", (store) => {
      return new Promise((resolve, reject) => {
        const requisicao = store.clear();
        requisicao.onsuccess = () => resolve(true);
        requisicao.onerror = () => reject(requisicao.error);
      });
    });
  }

  static async getTopicosPorCategoria(categoriaId) {
    return this.executar(STORE_TOPICOS, "readonly", (store) => {
      return new Promise((resolve, reject) => {
        const requisicao = store.index("categoriaId").openCursor(IDBKeyRange.only(categoriaId));
        const itens = [];
        requisicao.onsuccess = (event) => {
          const cursor = event.target.result;
          if (cursor) {
            itens.push(cursor.value);
            cursor.continue();
          } else {
            resolve(itens);
          }
        };
        requisicao.onerror = () => reject(requisicao.error);
      });
    });
  }

  static async getRespostasPorTopico(topicoId) {
    return this.executar(STORE_RESPOSTAS, "readonly", (store) => {
      return new Promise((resolve, reject) => {
        const requisicao = store.index("topicoId").openCursor(IDBKeyRange.only(topicoId));
        const itens = [];
        requisicao.onsuccess = (event) => {
          const cursor = event.target.result;
          if (cursor) {
            itens.push(cursor.value);
            cursor.continue();
          } else {
            resolve(itens);
          }
        };
        requisicao.onerror = () => reject(requisicao.error);
      });
    });
  }

  static async getMeta() {
    return this.getById(STORE_META, "app");
  }

  static async setMeta(dados) {
    return this.put(STORE_META, { id: "app", ...dados });
  }
}

// ---------------------------------------------------------------------------
// 3. CAMADA DE DADOS (repositórios)
// ---------------------------------------------------------------------------

const agora = () => new Date().toISOString();

const RepositorioCategorias = {
  listar: () => IDBWrapper.getAll(STORE_CATEGORIAS, "ordem"),
  obter: (id) => IDBWrapper.getById(STORE_CATEGORIAS, Number(id)),
  criar: (categoria) =>
    IDBWrapper.add(STORE_CATEGORIAS, {
      ...categoria,
      criadoEm: agora(),
      atualizadoEm: agora(),
    }),
  atualizar: (id, dados) =>
    IDBWrapper.put(STORE_CATEGORIAS, { ...dados, id: Number(id), atualizadoEm: agora() }),
  eliminar: (id) => IDBWrapper.delete(STORE_CATEGORIAS, Number(id)),
};

const RepositorioTopicos = {
  listarTudo: () => IDBWrapper.getAll(STORE_TOPICOS, "criadoEm", "prev"),
  obter: (id) => IDBWrapper.getById(STORE_TOPICOS, Number(id)),
  listarPorCategoria: (categoriaId) => IDBWrapper.getTopicosPorCategoria(categoriaId),
  criar: (topico) =>
    IDBWrapper.add(STORE_TOPICOS, {
      ...topico,
      sticky: !!topico.sticky,
      fechado: !!topico.fechado,
      estado: topico.estado || "aberto",
      prioridade: topico.prioridade || "normal",
      tags: topico.tags || [],
      criadoEm: agora(),
      atualizadoEm: agora(),
    }),
  atualizar: (id, dados) =>
    IDBWrapper.put(STORE_TOPICOS, { ...dados, id: Number(id), atualizadoEm: agora() }),
  eliminar: (id) => IDBWrapper.delete(STORE_TOPICOS, Number(id)),
};

const RepositorioRespostas = {
  listarPorTopico: (topicoId) => IDBWrapper.getRespostasPorTopico(topicoId),
  obter: (id) => IDBWrapper.getById(STORE_RESPOSTAS, Number(id)),
  criar: (resposta) =>
    IDBWrapper.add(STORE_RESPOSTAS, {
      ...resposta,
      criadoEm: agora(),
      atualizadoEm: agora(),
    }),
  atualizar: (id, dados) =>
    IDBWrapper.put(STORE_RESPOSTAS, { ...dados, id: Number(id), atualizadoEm: agora() }),
  eliminar: (id) => IDBWrapper.delete(STORE_RESPOSTAS, Number(id)),
};

const RepositorioFotos = {
  listarPorTopico: (topicoId) =>
    IDBWrapper.getAllByIndex(STORE_FOTOS, "topicoId", Number(topicoId)),
  obter: (id) => IDBWrapper.getById(STORE_FOTOS, Number(id)),
  criar: (foto) =>
    IDBWrapper.add(STORE_FOTOS, {
      ...foto,
      topicoId: foto.topicoId ? Number(foto.topicoId) : null,
      plantaId: foto.plantaId ? Number(foto.plantaId) : null,
      nome: foto.nome || "Foto",
      criadoEm: agora(),
    }),
  eliminar: (id) => IDBWrapper.delete(STORE_FOTOS, Number(id)),
};

/* Redimensiona a foto para máx. 1200px e converte para JPEG (dataURL),
   para ocupar pouco espaço no IndexedDB mantendo qualidade suficiente. */
function comprimirImagem(arquivo) {
  return new Promise((resolve) => {
    const lerOriginal = () => {
      const leitor = new FileReader();
      leitor.onload = () => resolve(leitor.result);
      leitor.onerror = () => resolve(null);
      leitor.readAsDataURL(arquivo);
    };
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      try {
        const maximo = 1200;
        const escala = Math.min(1, maximo / Math.max(img.width, img.height));
        const largura = Math.round(img.width * escala);
        const altura = Math.round(img.height * escala);
        const canvas = document.createElement("canvas");
        canvas.width = largura;
        canvas.height = altura;
        canvas.getContext("2d").drawImage(img, 0, 0, largura, altura);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      } catch (err) {
        URL.revokeObjectURL(url);
        lerOriginal();
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      lerOriginal();
    };
    img.src = url;
  });
}

function hashTextoSimples(texto) {
  let hash = 0;
  for (let i = 0; i < texto.length; i++) {
    hash = (hash * 31 + texto.charCodeAt(i)) | 0;
  }
  return String(hash);
}

/* Publica a nota (descrição) da tarefa como resposta no tópico associado.
   Não duplica se a nota e o tópico forem os mesmos da última publicação. */
async function publicarNotaDaTarefa(tarefa) {
  if (!tarefa || !tarefa.topicoId || !tarefa.descricao || !tarefa.descricao.trim()) return;
  const nota = tarefa.descricao.trim();
  const hash = hashTextoSimples(nota);
  if (tarefa.ultimaNotaTopicoId === tarefa.topicoId && tarefa.ultimaHashNota === hash) return;

  const topico = await RepositorioTopicos.obter(tarefa.topicoId);
  if (!topico) return;

  await RepositorioRespostas.criar({
    topicoId: tarefa.topicoId,
    conteudo: `📝 **Nota da tarefa “${tarefa.titulo}”** (${formatarDataCurta(tarefa.data || hojeISO(), tarefa.hora || "")})\n\n${nota}`,
  });
  await atualizarTarefaParcial(tarefa.id, {
    ultimaNotaTopicoId: tarefa.topicoId,
    ultimaHashNota: hash,
  });
}

const RepositorioRascunhos = {
  chavePara(tipo, alvoId) {
    return `${tipo}|${alvoId}`;
  },
  obter: (tipo, alvoId) =>
    IDBWrapper.getByIndex(STORE_RASCUNHOS, "chave", RepositorioRascunhos.chavePara(tipo, alvoId)),
  /* Reutiliza o registo existente do rascunho (mesma chave) em vez de criar
     um novo a cada auto-save; apaga eventuais duplicados antigos. */
  async salvar(tipo, alvoId, dados) {
    const chave = RepositorioRascunhos.chavePara(tipo, alvoId);
    const existentes = await IDBWrapper.getAllByIndex(STORE_RASCUNHOS, "chave", chave);
    const base = existentes.length ? { id: existentes[0].id } : {};
    const id = await IDBWrapper.put(STORE_RASCUNHOS, {
      ...base,
      ...dados,
      chave,
      tipo,
      alvoId: Number(alvoId),
      atualizadoEm: agora(),
    });
    for (let i = 1; i < existentes.length; i++) {
      await IDBWrapper.delete(STORE_RASCUNHOS, existentes[i].id);
    }
    return id;
  },
  /* A store usa IDs numéricos (keyPath "id"): é preciso apagar pelos IDs
     dos registos com aquela chave — apagar pela chave textual não apaga nada. */
  async limpar(tipo, alvoId) {
    const chave = RepositorioRascunhos.chavePara(tipo, alvoId);
    const itens = await IDBWrapper.getAllByIndex(STORE_RASCUNHOS, "chave", chave);
    for (const item of itens) {
      await IDBWrapper.delete(STORE_RASCUNHOS, item.id);
    }
  },
};

const RepositorioTarefas = {
  listarTudo: () => IDBWrapper.getAll(STORE_TAREFAS, "data"),
  obter: (id) => IDBWrapper.getById(STORE_TAREFAS, Number(id)),
  criar: (tarefa) =>
    IDBWrapper.add(STORE_TAREFAS, {
      ...tarefa,
      tipo: tarefa.tipo || "outra",
      frequencia: tarefa.frequencia || "nenhuma",
      prioridade: tarefa.prioridade || "normal",
      categoriaId: tarefa.categoriaId ? Number(tarefa.categoriaId) : null,
      topicoId: tarefa.topicoId ? Number(tarefa.topicoId) : null,
      data: tarefa.data || "",
      hora: tarefa.hora || "",
      concluida: false,
      concluidaEm: null,
      proximaTarefaId: null,
      ultimaNotaTopicoId: null,
      ultimaHashNota: null,
      criadoEm: agora(),
      atualizadoEm: agora(),
    }),
  atualizar: (id, dados) =>
    IDBWrapper.put(STORE_TAREFAS, { ...dados, id: Number(id), atualizadoEm: agora() }),
  eliminar: (id) => IDBWrapper.delete(STORE_TAREFAS, Number(id)),
};

/* Atualiza parte da tarefa, preservando os restantes campos. */
async function atualizarTarefaParcial(id, alteracao) {
  const tarefa = await RepositorioTarefas.obter(id);
  if (!tarefa) return null;
  return RepositorioTarefas.atualizar(id, { ...tarefa, ...alteracao });
}

/* Catálogo base da Wiki — semeado na primeira utilização (36 plantas). */
const PLANTAS_WIKI = [
  { nome: "Tomate", cientifico: "Solanum lycopersicum", categoria: "Fruto", icone: "🍅", epoca: "fev–abr (viveiro)", cicloDias: 80, espacamento: "50 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", dicas: "Tutora as plantas e rega regular sem molhar as folhas; colhe quando bem vermelhos e firmes." },
  { nome: "Pimento", cientifico: "Capsicum annuum", categoria: "Fruto", icone: "🫑", epoca: "jan–mar (viveiro)", cicloDias: 75, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", dicas: "Gosta de calor e solo bem drenado; rega pela base e protege do vento forte." },
  { nome: "Beringela", cientifico: "Solanum melongena", categoria: "Fruto", icone: "🍆", epoca: "jan–mar (viveiro)", cicloDias: 80, espacamento: "50 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", dicas: "Terra rica e rega constante; colhe jovens e brilhantes, antes de as sementes engrossarem." },
  { nome: "Pepino", cientifico: "Cucumis sativus", categoria: "Fruto", icone: "🥒", epoca: "mar–mai (direta)", cicloDias: 60, espacamento: "60 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Fácil", dicas: "Trepa bem com tutores ou rede; colhe pequenos e com frequência para não amargarem." },
  { nome: "Curgete", cientifico: "Cucurbita pepo", categoria: "Fruto", icone: "🥒", epoca: "mar–jun (direta)", cicloDias: 50, espacamento: "80 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Produz muito e rápido; colhe com 15–20 cm, antes de ficar com sementes grandes." },
  { nome: "Abóbora", cientifico: "Cucurbita maxima", categoria: "Fruto", icone: "🎃", epoca: "mar–mai (direta)", cicloDias: 100, espacamento: "100 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Precisa de espaço para rastejar; colhe quando a casca endurece e o pedúnculo seca." },
  { nome: "Melão", cientifico: "Cucumis melo", categoria: "Fruta", icone: "🍈", epoca: "mar–mai (direta)", cicloDias: 90, espacamento: "80 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", dicas: "Calor e sol são essenciais; reduz a rega perto da maturação para ficar mais doce." },
  { nome: "Melancia", cientifico: "Citrullus lanatus", categoria: "Fruta", icone: "🍉", epoca: "mar–mai (direta)", cicloDias: 95, espacamento: "100 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", dicas: "Muito espaço e calor; colhe quando a gavinha junto ao pedúnculo estiver seca." },
  { nome: "Feijão-verde", cientifico: "Phaseolus vulgaris", categoria: "Leguminosa", icone: "🫘", epoca: "abr–jun (direta)", cicloDias: 60, espacamento: "30 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Semeia só quando o solo aqueceu; colhe miúdo e com frequência para prolongar a produção." },
  { nome: "Ervilha", cientifico: "Pisum sativum", categoria: "Leguminosa", icone: "🫛", epoca: "out–fev e fev–mar", cicloDias: 70, espacamento: "10 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Clima fresco; precisa de suporte para trepar e colheita frequente das vagens." },
  { nome: "Fava", cientifico: "Vicia faba", categoria: "Leguminosa", icone: "🌿", epoca: "out–nov e fev–mar", cicloDias: 90, espacamento: "25 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Boa de outono/inverno; fixa azoto no solo — excelente rotação com tomates." },
  { nome: "Alface", cientifico: "Lactuca sativa", categoria: "Folha", icone: "🥬", epoca: "jan–set (escalonada)", cicloDias: 45, espacamento: "25 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Fácil", dicas: "Solo sempre fresco e húmido; semeia pouco e muitas vezes para ter colheita contínua." },
  { nome: "Espinafre", cientifico: "Spinacia oleracea", categoria: "Folha", icone: "🍃", epoca: "set–abr", cicloDias: 45, espacamento: "15 cm", profundidade: "2 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", dicas: "Gosta de frio; com calor floresce depressa (picar) — semeia no outono/inverno." },
  { nome: "Couve", cientifico: "Brassica oleracea", categoria: "Folha", icone: "🌿", epoca: "mar–jul (viveiro)", cicloDias: 60, espacamento: "50 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Exigente em água e adubo; colhe as folhas de baixo primeiro, a planta continua." },
  { nome: "Couve-flor", cientifico: "Brassica oleracea var. botrytis", categoria: "Folha", icone: "🌸", epoca: "fev–mai (viveiro)", cicloDias: 80, espacamento: "50 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Média", dicas: "Água e adubo constantes; protege a cabeça do sol dobrando-lhe folhas por cima." },
  { nome: "Brócolo", cientifico: "Brassica oleracea var. italica", categoria: "Folha", icone: "🥦", epoca: "fev–jun (viveiro)", cicloDias: 70, espacamento: "45 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Média", dicas: "Colhe a inflorescência central antes de abrir; surgem rebentos laterais comestíveis." },
  { nome: "Repolho", cientifico: "Brassica oleracea var. capitata", categoria: "Folha", icone: "🥬", epoca: "fev–jul (viveiro)", cicloDias: 90, espacamento: "50 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", dicas: "Solo rico e rega uniforme; cabeças firmes ao tacto estão prontas a colher." },
  { nome: "Acelga", cientifico: "Beta vulgaris", categoria: "Folha", icone: "🍃", epoca: "fev–set", cicloDias: 55, espacamento: "30 cm", profundidade: "2 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", dicas: "Colhe as folhas exteriores regularmente e a planta produz durante meses." },
  { nome: "Cenoura", cientifico: "Daucus carota", categoria: "Raiz", icone: "🥕", epoca: "fev–ago (direta)", cicloDias: 70, espacamento: "5 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", dicas: "Solo solto e fundo sem pedras; rega leve e constante para raízes direitas e doces." },
  { nome: "Beterraba", cientifico: "Beta vulgaris", categoria: "Raiz", icone: "🫜", epoca: "mar–ago (direta)", cicloDias: 60, espacamento: "10 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Desbasta as plantas para raízes redondas; as folhas jovens também se comem." },
  { nome: "Rabanete", cientifico: "Raphanus sativus", categoria: "Raiz", icone: "🔺", epoca: "todo o ano (escalonado)", cicloDias: 30, espacamento: "5 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Fácil", dicas: "Um dos mais rápidos da horta; solo húmido evita raízes rachadas e picantes." },
  { nome: "Nabo", cientifico: "Brassica rapa", categoria: "Raiz", icone: "🌰", epoca: "ago–set e fev–mar", cicloDias: 60, espacamento: "20 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Prefere clima fresco; colhe ainda novo para não ficar fibroso." },
  { nome: "Cebola", cientifico: "Allium cepa", categoria: "Raiz", icone: "🧅", epoca: "jan–mar (semente/filho)", cicloDias: 110, espacamento: "10 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", dicas: "Ciclo longo; para a rega quando as folhas começam a cair e seca ao sol após colher." },
  { nome: "Alho", cientifico: "Allium sativum", categoria: "Raiz", icone: "🧄", epoca: "out–nov (dentes)", cicloDias: 150, espacamento: "12 cm", profundidade: "4 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", dicas: "Planta no outono, ponta para cima; colhe no verão seguinte quando metade das folhas seca." },
  { nome: "Batata", cientifico: "Solanum tuberosum", categoria: "Raiz", icone: "🥔", epoca: "fev–abr (tubérculos)", cicloDias: 90, espacamento: "35 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Amontea a terra à volta das plantas; colhe quando a parte aérea seca." },
  { nome: "Batata-doce", cientifico: "Ipomoea batatas", categoria: "Raiz", icone: "🍠", epoca: "abr–mai (estacas)", cicloDias: 110, espacamento: "40 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", dicas: "Amiga do calor; as ramas alastram muito — deixa-lhe espaço e colhe no outono." },
  { nome: "Salsa", cientifico: "Petroselinum crispum", categoria: "Aromática", icone: "🌿", epoca: "fev–set", cicloDias: 70, espacamento: "20 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", dicas: "Germinação lenta (2–3 semanas); colhe as folhas exteriores com regularidade." },
  { nome: "Coentros", cientifico: "Coriandrum sativum", categoria: "Aromática", icone: "☘️", epoca: "mar–set (escalonado)", cicloDias: 45, espacamento: "15 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Floresce depressa com calor; semeia pouco e muitas vezes para ter folhas frescas." },
  { nome: "Manjericão", cientifico: "Ocimum basilicum", categoria: "Aromática", icone: "🌿", epoca: "mar–mai (viveiro/direta)", cicloDias: 60, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Sensível ao frio; apanha as pontas para ramificar e colhe antes de florir." },
  { nome: "Hortelã", cientifico: "Mentha spicata", categoria: "Aromática", icone: "🍃", epoca: "fev–jun", cicloDias: 60, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Fácil", dicas: "Alastra muito — cultiva em vaso ou com barreiras; aguenta bem a sombra parcial." },
  { nome: "Alecrim", cientifico: "Salvia rosmarinus", categoria: "Aromática", icone: "🌲", epoca: "primavera (estaca)", cicloDias: 0, espacamento: "50 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", dicas: "Perene e muito resistente à seca; poda ligeira após a floração mantém-na compacta." },
  { nome: "Tomilho", cientifico: "Thymus vulgaris", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "30 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", dicas: "Perene de solo pobre e seco; ótimo companion junto a couves e morangos." },
  { nome: "Morango", cientifico: "Fragaria × ananassa", categoria: "Fruta", icone: "🍓", epoca: "fev–abr (mudas)", cicloDias: 90, espacamento: "30 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Média", dicas: "Solo rico e cobertura com palha para os frutos não tocarem no solo; frutos vermelhos e perfumados." },
  { nome: "Piri-piri", cientifico: "Capsicum frutescens", categoria: "Fruto", icone: "🌶️", epoca: "jan–fev (viveiro)", cicloDias: 85, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", dicas: "Muito calor e paciência na germinação; colhe maduro para mais picante." },
  { nome: "Milho", cientifico: "Zea mays", categoria: "Fruto", icone: "🌽", epoca: "abr–jun (direta)", cicloDias: 90, espacamento: "35 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Semear em blocos (não em linha) para boa polinização; colhe com os cabelos secos." },
  { nome: "Girassol", cientifico: "Helianthus annuus", categoria: "Flor", icone: "🌻", epoca: "mar–mai (direta)", cicloDias: 80, espacamento: "50 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", dicas: "Tutorar plantas altas do vento; atrai polinizadores e dá sombra parcial a outras culturas." },
];

/* Segunda remessa de plantas da Wiki (33 novas, com familiares/consorciação). */
const PLANTAS_WIKI_LOTE2 = [
  { nome: "Quiabo", cientifico: "Abelmoschus esculentus", categoria: "Fruto", icone: "🌿", epoca: "abr–jun (direta)", cicloDias: 65, espacamento: "45 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Malvaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 22–28°C", colheita: "jun–out", amigas: "Pimento, beringela", inimigas: "—", problemas: "Pulgões e oídio em tempo húmido.", dicas: "Colhe os frutos jovens (6–10 cm), mexendo sempre — a pele fica fibrosa se esperares." },
  { nome: "Alho-francês", cientifico: "Allium porrum", categoria: "Folha", icone: "🧅", epoca: "fev–mai (viveiro)", cicloDias: 120, espacamento: "20 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Amaryllidaceae", tipoCiclo: "Bianual", germinacao: "10–14 dias a 18–22°C", colheita: "out–abr", amigas: "Cenoura, cebola", inimigas: "Ervilha, feijão", problemas: "Mosca-da-cebola e ferrugem; amontoa terra ao caule para branquear.", dicas: "Transplanta fundo e amontoa terra à medida que cresce para caules longos e brancos." },
  { nome: "Cebolinho", cientifico: "Allium schoenoprasum", categoria: "Aromática", icone: "🌿", epoca: "fev–set", cicloDias: 60, espacamento: "20 cm", profundidade: "1 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Amaryllidaceae", tipoCiclo: "Perene", germinacao: "10–14 dias a 18–22°C", colheita: "primavera–outono", amigas: "Cenoura, tomate", inimigas: "Ervilha, feijão", problemas: "Poucos; pode secar no verão se faltar água.", dicas: "Perene e rústico; corta as flores para prolongar a produção de folhas." },
  { nome: "Chicória", cientifico: "Cichorium intybus", categoria: "Folha", icone: "🥬", epoca: "mar–ago", cicloDias: 90, espacamento: "30 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "out–inverno", amigas: "Cenoura, cebola", inimigas: "—", problemas: "Pulgões em tempo seco.", dicas: "Amarga menos se a colheres nova; ótima para forçar no inverno (raízes na areia)." },
  { nome: "Endívia", cientifico: "Cichorium endivia", categoria: "Folha", icone: "🥗", epoca: "jun–ago", cicloDias: 85, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "out–dez", amigas: "Alface, cenoura", inimigas: "—", problemas: "Apodrecimento se molhares o miolo; rega pela base.", dicas: "Amarra as folhas por dentro 1–2 semanas antes de colher para branquear o centro." },
  { nome: "Rúcula", cientifico: "Eruca sativa", categoria: "Folha", icone: "🍃", epoca: "fev–set (escalonado)", cicloDias: 40, espacamento: "10 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–7 dias a 18–22°C", colheita: "25–40 dias após sementeira", amigas: "Alface, cenoura", inimigas: "—", problemas: "Altica (furinhos) em tempo seco; floresce depressa com calor.", dicas: "Crescimento rápido e sabor picante; semeia pouco e muitas vezes, colhe folhas jovens." },
  { nome: "Agrião", cientifico: "Nasturtium officinale", categoria: "Folha", icone: "🌿", epoca: "mar–set", cicloDias: 50, espacamento: "15 cm", profundidade: "0,5 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Média", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 15–20°C", colheita: "contínua", amigas: "—", inimigas: "—", problemas: "Precisa de água constante; em seca para de crescer.", dicas: "Adora solo encharcado ou à beira de água; colhe as pontas para ramificar." },
  { nome: "Couve-chinesa", cientifico: "Brassica rapa subsp. pekinensis", categoria: "Folha", icone: "🥬", epoca: "jul–set", cicloDias: 60, espacamento: "35 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Média", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "out–nov", amigas: "Cebola, beterraba", inimigas: "Morango", problemas: "Pulgões e lesmas; floresce depressa com calor.", dicas: "Semeia no fim do verão para cabeças compactas sem espigar." },
  { nome: "Daikon", cientifico: "Raphanus sativus var. longipinnatus", categoria: "Raiz", icone: "🫜", epoca: "ago–set e mar–abr", cicloDias: 60, espacamento: "15 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "out–dez", amigas: "Ervilha, alface", inimigas: "—", problemas: "Solos compactados bifurcam a raiz.", dicas: "Raiz gigante e crocante; solo fundo e solto é o segredo, desbasta sem dó." },
  { nome: "Gengibre", cientifico: "Zingiber officinale", categoria: "Raiz", icone: "🫚", epoca: "fev–mar (rizomas)", cicloDias: 240, espacamento: "30 cm", profundidade: "5 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Difícil", familia: "Zingiberaceae", tipoCiclo: "Perene", germinacao: "não germina de semente; planta rizomas com gemas", colheita: "out–nov", amigas: "Cúrcuma, batata-doce", inimigas: "—", problemas: "Não tolera geada nem solo encharcado frio.", dicas: "Em Portugal, cultiva em vaso grande protegido; colhe no outono antes das geadas." },
  { nome: "Cúrcuma", cientifico: "Curcuma longa", categoria: "Raiz", icone: "🫚", epoca: "fev–mar (rizomas)", cicloDias: 240, espacamento: "30 cm", profundidade: "5 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Difícil", familia: "Zingiberaceae", tipoCiclo: "Perene", germinacao: "não germina de semente; planta rizomas com gemas", colheita: "out–nov", amigas: "Gengibre", inimigas: "—", problemas: "Igual ao gengibre: frio e encharcamento matam-na.", dicas: "Vaso grande em estufa ou varanda abrigada; folhas amarelas no outono = pronta a colher." },
  { nome: "Inhame", cientifico: "Dioscorea spp.", categoria: "Raiz", icone: "🍠", epoca: "abr–mai (tubérculos)", cicloDias: 240, espacamento: "50 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Difícil", familia: "Dioscoreaceae", tipoCiclo: "Perene", germinacao: "tubérculos com gemas", colheita: "out–nov", amigas: "Milho (suporte)", inimigas: "—", problemas: "Ciclo muito longo em clima temperado; geadas matam a parte aérea.", dicas: "Precisa de tutor alto para trepar; cultiva em vaso fundo se o inverno for rigoroso." },
  { nome: "Amendoim", cientifico: "Arachis hypogaea", categoria: "Leguminosa", icone: "🥜", epoca: "abr–mai (direta)", cicloDias: 120, espacamento: "30 cm", profundidade: "4 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–28°C", colheita: "set–out", amigas: "Milho, batata", inimigas: "—", problemas: "Solo pesado deforma as vagens; rega irregular racha-as.", dicas: "Após florir, amontoa terra às flores para as vagens se formarem debaixo do solo." },
  { nome: "Lentilha", cientifico: "Lens culinaris", categoria: "Leguminosa", icone: "🫘", epoca: "fev–mar (direta)", cicloDias: 90, espacamento: "5 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "jun–jul", amigas: "Cenoura, cereais", inimigas: "Alho, cebola", problemas: "Solo encharcado apodrece as raízes.", dicas: "Pouca água e solo pobre servem-lhe perfeitamente; colhe quando as vagens secam." },
  { nome: "Grão-de-bico", cientifico: "Cicer arietinum", categoria: "Leguminosa", icone: "🫘", epoca: "fev–abr (direta)", cicloDias: 100, espacamento: "20 cm", profundidade: "4 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 18–25°C", colheita: "jul–ago", amigas: "Cereais, batata", inimigas: "Alho, cebola", problemas: "Não tolera encharcamento nem geadas fortes.", dicas: "Clima seco e sol: ideal para o interior alentejano; colhe as vagens quando secarem." },
  { nome: "Soja", cientifico: "Glycine max", categoria: "Leguminosa", icone: "🫛", epoca: "abr–mai (direta)", cicloDias: 100, espacamento: "8 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–10 dias a 20–25°C", colheita: "set–out (edamame: antes)", amigas: "Milho, feijão", inimigas: "Alho, cebola", problemas: "Pulgões em tempo seco.", dicas: "Para edamame colhe as vagens verdes e cheias; para grão deixa secar na planta." },
  { nome: "Ruibarbo", cientifico: "Rheum rhabarbarum", categoria: "Fruta", icone: "🥬", epoca: "out–nov (divisão)", cicloDias: 0, espacamento: "80 cm", profundidade: "3 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Polygonaceae", tipoCiclo: "Perene", germinacao: "difícil; usa coroas divididas", colheita: "primavera", amigas: "—", inimigas: "—", problemas: "As folhas são tóxicas — comem-se só os talos.", dicas: "Perene de décadas no mesmo sítio; não colhas no primeiro ano e tira as flores." },
  { nome: "Espargo", cientifico: "Asparagus officinalis", categoria: "Folha", icone: "🌿", epoca: "primavera (garras)", cicloDias: 0, espacamento: "40 cm", profundidade: "15 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asparagaceae", tipoCiclo: "Perene", germinacao: "lenta; prefere garras de 1 ano", colheita: "primavera (a partir do 3.º ano)", amigas: "Tomate, salsa", inimigas: "Cebola, alho", problemas: "Não colher nos 2 primeiros anos senão enfraquece.", dicas: "Investimento longo: cama profunda e permanente, colheita de espargos por 15+ anos." },
  { nome: "Alcachofra", cientifico: "Cynara cardunculus", categoria: "Flor", icone: "🌸", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "80 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C", colheita: "primavera–verão", amigas: "Girassol, ervilha", inimigas: "—", problemas: "Pulgões nas inflorescências.", dicas: "Colhe os capítulos antes de abrirem; planta perene que ocupa espaço — planeia bem o sítio." },
  { nome: "Orégão", cientifico: "Origanum vulgare", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "antes da floração", amigas: "Tomate, pimento", inimigas: "—", problemas: "Solo encharcado apodrece as raízes.", dicas: "Seca os raminhos à sombra para guardar; quanto mais sol, mais aromático." },
  { nome: "Segurelha", cientifico: "Satureja hortensis", categoria: "Aromática", icone: "🌿", epoca: "abr–jun", cicloDias: 60, espacamento: "25 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 18–22°C", colheita: "antes de florir", amigas: "Feijão, cebola", inimigas: "—", problemas: "Poucos; seca com falta de água.", dicas: "A companheira clássica do feijão: melhora o sabor e afasta pulgões." },
  { nome: "Erva-cidreira", cientifico: "Melissa officinalis", categoria: "Aromática", icone: "🍋", epoca: "primavera", cicloDias: 0, espacamento: "50 cm", profundidade: "0,3 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "contínua", amigas: "Tomate, fruteiras", inimigas: "—", problemas: "Alastra se não controlares a floração.", dicas: "Perfeita para chá; corta as flores para manter folhas novas e tenras." },
  { nome: "Lavanda", cientifico: "Lavandula angustifolia", categoria: "Flor", icone: "🪻", epoca: "primavera (estacas)", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "difícil; usa estacas", colheita: "início da floração", amigas: "Alecrim, tomilho", inimigas: "—", problemas: "Detesta solo encharcado e adubo excessivo.", dicas: "Poda após a floração (sem cortar madeira velha); atrai abelhas como poucas plantas." },
  { nome: "Calêndula", cientifico: "Calendula officinalis", categoria: "Flor", icone: "🌼", epoca: "fev–mai e set", cicloDias: 60, espacamento: "25 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "contínua (flores)", amigas: "Tomate, couves", inimigas: "—", problemas: "Oídio com humidade excessiva.", dicas: "Flor comestível e medicinal; retira flores secas para prolongar a floração." },
  { nome: "Capuchinha", cientifico: "Tropaeolum majus", categoria: "Flor", icone: "🌺", epoca: "mar–jun (direta)", cicloDias: 60, espacamento: "30 cm", profundidade: "2 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Tropaeolaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "contínua", amigas: "Tomate, feijão", inimigas: "—", problemas: "Pulgões adoram-na (boa planta-armadilha).", dicas: "Flores e folhas comestíveis, sabor picante; cobre o solo e sombreia raízes." },
  { nome: "Borragem", cientifico: "Borago officinalis", categoria: "Flor", icone: "🪻", epoca: "mar–mai (direta)", cicloDias: 60, espacamento: "30 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Boraginaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "contínua (flores)", amigas: "Morango, tomate", inimigas: "—", problemas: "Ressemeia-se sozinha com vontade.", dicas: "Íman de abelhas; flores azuis comestíveis em saladas e bebidas." },
  { nome: "Mirtilo", cientifico: "Vaccinium corymbosum", categoria: "Fruta", icone: "🫐", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "120 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Ericaceae", tipoCiclo: "Perene", germinacao: "difícil; compra mudas enxertadas", colheita: "jun–jul", amigas: "Morango, azálea", inimigas: "—", problemas: "Odeia calcário: exige solo ácido (pH 4,5–5,5).", dicas: "Água da chuva e cobertura de pinha; colhe quando as bagas saem fácil do cacho." },
  { nome: "Framboesa", cientifico: "Rubus idaeus", categoria: "Fruta", icone: "🍓", epoca: "inverno (cana com raiz)", cicloDias: 0, espacamento: "50 cm", profundidade: "5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear; usa rebentos", colheita: "jun–set", amigas: "Mirtilo, amora", inimigas: "—", problemas: "Alastra por rizomas: contém-na com barreiras enterradas.", dicas: "Poda os caules que já frutificaram; frutos colhem-se maduros, de manhã cedo." },
  { nome: "Groselha", cientifico: "Ribes rubrum", categoria: "Fruta", icone: "🍒", epoca: "inverno (estacas)", cicloDias: 0, espacamento: "120 cm", profundidade: "5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Grossulariaceae", tipoCiclo: "Perene", germinacao: "estacas lenhosas no inverno", colheita: "jun–jul", amigas: "Hortelã, melissa", inimigas: "—", problemas: "Pulgões em primaveras secas.", dicas: "Arbusto rústico e produtivo; mulching mantém a humidade e o fruto limpo." },
  { nome: "Physalis", cientifico: "Physalis peruviana", categoria: "Fruta", icone: "🍊", epoca: "fev–mar (viveiro)", cicloDias: 100, espacamento: "60 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "ago–out", amigas: "Tomate, pimento", inimigas: "—", problemas: "Sensível a geadas; o cálice protege o fruto.", dicas: "Colhe quando o cálice seca e estala; frutos ficam melhores amadurecidos na planta." },
  { nome: "Lúcia-lima", cientifico: "Aloysia citrodora", categoria: "Aromática", icone: "🍋", epoca: "primavera (estacas)", cicloDias: 0, espacamento: "80 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Verbenaceae", tipoCiclo: "Perene", germinacao: "20–30 dias a 20°C (difícil); usa estacas", colheita: "primavera–outono (folhas)", amigas: "—", inimigas: "—", problemas: "Perde a folha no inverno; protege em vasos nas zonas frias.", dicas: "A erva do chá de limão mais perfumada que há; poda na primavera para rebentar forte." },
  { nome: "Estragão", cientifico: "Artemisia dracunculus", categoria: "Aromática", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "40 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "não germina bem; usa divisão de touceiras", colheita: "primavera–outono", amigas: "Tomate, beringela", inimigas: "—", problemas: "Solo encharcado apodrece as raízes.", dicas: "O estragão verdadeiro é o russo/francês estéril: propaga por divisão de 2 em 2 anos." },
  { nome: "Mostarda-verde", cientifico: "Brassica juncea", categoria: "Folha", icone: "🍃", epoca: "mar–set (escalonado)", cicloDias: 40, espacamento: "15 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "contínua (folhas jovens)", amigas: "Feijão, ervilha", inimigas: "—", problemas: "Altica em tempo seco; floresce depressa no calor.", dicas: "Folhas picantes, ótima salada de primavera; corta as folhas exteriores." },
];

/* Informação extra (família/ciclo/germinação) para as plantas da 1.ª remessa. */
const PLANTAS_INFO_EXTRA = {
  "Tomate": { familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C" },
  "Pimento": { familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "14–21 dias a 20–25°C" },
  "Beringela": { familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C" },
  "Pepino": { familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 20–25°C" },
  "Curgete": { familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 20–25°C" },
  "Abóbora": { familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C" },
  "Melão": { familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 22–28°C" },
  "Melancia": { familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 22–28°C" },
  "Feijão-verde": { familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–25°C" },
  "Ervilha": { familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 15–20°C" },
  "Fava": { familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 15–20°C" },
  "Alface": { familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 15–20°C" },
  "Espinafre": { familia: "Amaranthaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 15–20°C" },
  "Couve": { familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C" },
  "Couve-flor": { familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C" },
  "Brócolo": { familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C" },
  "Repolho": { familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C" },
  "Acelga": { familia: "Amaranthaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 15–22°C" },
  "Cenoura": { familia: "Apiaceae", tipoCiclo: "Bianual", germinacao: "14–21 dias a 18–22°C" },
  "Beterraba": { familia: "Amaranthaceae", tipoCiclo: "Bianual", germinacao: "10–14 dias a 18–22°C" },
  "Rabanete": { familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C" },
  "Nabo": { familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "5–10 dias a 18–22°C" },
  "Cebola": { familia: "Amaryllidaceae", tipoCiclo: "Bianual", germinacao: "10–14 dias a 20–25°C" },
  "Alho": { familia: "Amaryllidaceae", tipoCiclo: "Bianual", germinacao: "plantar dentes a 4 cm no outono" },
  "Batata": { familia: "Solanaceae", tipoCiclo: "Anual (cultivado)", germinacao: "tubérculos com gomos, não semente" },
  "Batata-doce": { familia: "Convolvulaceae", tipoCiclo: "Perene (cultivado anual)", germinacao: "estacas/ramas enraizadas" },
  "Salsa": { familia: "Apiaceae", tipoCiclo: "Bianual", germinacao: "14–28 dias a 18–22°C" },
  "Coentros": { familia: "Apiaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C" },
  "Manjericão": { familia: "Lamiaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 20–25°C" },
  "Hortelã": { familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "divisão/estolões (semente pouco fiável)" },
  "Alecrim": { familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "estacas; semente lenta e irregular" },
  "Tomilho": { familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C" },
  "Morango": { familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "estolões/mudas (semente raramente usada)" },
  "Piri-piri": { familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "14–21 dias a 20–25°C" },
  "Milho": { familia: "Poaceae", tipoCiclo: "Anual", germinacao: "7–10 dias a 20–25°C" },
  "Girassol": { familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C" },
};

/* Terceira remessa de plantas da Wiki (33 novas, com familiares/consorciação). */
const PLANTAS_WIKI_LOTE3 = [
  { nome: "Chirívia", cientifico: "Pastinaca sativa", categoria: "Raiz", icone: "🥕", epoca: "fev–mai (direta)", cicloDias: 120, espacamento: "10 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Apiaceae", tipoCiclo: "Bianual", germinacao: "14–21 dias a 18–22°C", colheita: "inverno seguinte", amigas: "Cebola, alho-francês, cenoura", inimigas: "—", problemas: "Germinação irregular; moscas das raízes em solos húmidos.", dicas: "Sabor a castanha e cenoura; fica mais doce após as primeiras geadas." },
  { nome: "Aipo", cientifico: "Apium graveolens", categoria: "Folha", icone: "🥬", epoca: "fev–abr (viveiro)", cicloDias: 130, espacamento: "25 cm", profundidade: "0,3 cm", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Difícil", familia: "Apiaceae", tipoCiclo: "Bianual", germinacao: "14–21 dias a 18–22°C", colheita: "out–inverno", amigas: "Cebola, tomate, couves", inimigas: "Cenoura, salsa em excesso", problemas: "Só germina com luz e humidade constantes; seca gretando os talos.", dicas: "O mais exigente dos talos: amontoa terra e não lhe faltes com água." },
  { nome: "Funcho", cientifico: "Foeniculum vulgare", categoria: "Folha", icone: "🌿", epoca: "mar–mai e ago–set", cicloDias: 80, espacamento: "30 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Apiaceae", tipoCiclo: "Bianual", germinacao: "10–14 dias a 18–22°C", colheita: "verão–outono (bolbo)", amigas: "Alface, cebola", inimigas: "Tomate, feijão, pimento (inibe o crescimento)", problemas: "Espiga depressa com calor/calor seco.", dicas: "Bolbo crocante para saladas; retira as hastes florais para engrossar o bolbo." },
  { nome: "Couve-rábano", cientifico: "Brassica oleracea var. gongylodes", categoria: "Raiz", icone: "🟢", epoca: "mar–jul (viveiro/direta)", cicloDias: 65, espacamento: "30 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "verão–outono", amigas: "Cebola, beterraba, ervilha", inimigas: "Morango, tomate", problemas: "Racha com rega irregular; colhe ainda novo.", dicas: "O caule inchado sabe entre couve e maçã; colhe com 6–8 cm de diâmetro." },
  { nome: "Couve-kale", cientifico: "Brassica oleracea var. sabellica", categoria: "Folha", icone: "🥬", epoca: "mar–jul (viveiro)", cicloDias: 70, espacamento: "45 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "out–primavera", amigas: "Cebola, beterraba, hortelã", inimigas: "Morango, feijão-verde", problemas: "Lagarta-da-couve e pulgões.", dicas: "Fica mais doce depois das geadas; colhe as folhas de baixo primeiro." },
  { nome: "Tatsoi", cientifico: "Brassica rapa subsp. narinosa", categoria: "Folha", icone: "🍃", epoca: "ago–out e fev–abr", cicloDias: 45, espacamento: "20 cm", profundidade: "1 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "contínua", amigas: "Cenoura, cebola, ervilha", inimigas: "Morango", problemas: "Altica e pulgões em tempo seco.", dicas: "Roseta compacta tolerante ao frio; ótima salada de inverno." },
  { nome: "Mizuna", cientifico: "Brassica rapa subsp. nipposinica", categoria: "Folha", icone: "🍃", epoca: "mar–set", cicloDias: 40, espacamento: "15 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "contínua", amigas: "Alface, cenoura, ervilha", inimigas: "—", problemas: "Espiga com calor forte e dias longos.", dicas: "Folhas rendilhadas de sabor mostardeiro suave; corta e volta a rebentar." },
  { nome: "Topinambo", cientifico: "Helianthus tuberosus", categoria: "Raiz", icone: "🫚", epoca: "fev–abr (tubérculos)", cicloDias: 130, espacamento: "50 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "não germina de semente; planta tubérculos", colheita: "inverno (após geadas)", amigas: "Milho, girassol", inimigas: "—", problemas: "Muito invasivo se não o contiveres.", dicas: "Tubérculos crocantes tipo alcachofra; ficam mais doces depois do frio." },
  { nome: "Yacon", cientifico: "Smallanthus sonchifolius", categoria: "Raiz", icone: "🍠", epoca: "primavera (rizomas)", cicloDias: 200, espacamento: "60 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "rizomas com gemas", colheita: "out–nov", amigas: "Milho, feijão-verde", inimigas: "—", problemas: "Sensível a geadas fortes; ciclo longo.", dicas: "Raízes doces e crocantes tipo pera; em Portugal cultiva como anual protegido." },
  { nome: "Mandioca", cientifico: "Manihot esculenta", categoria: "Raiz", icone: "🌰", epoca: "primavera (estacas)", cicloDias: 270, espacamento: "80 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Difícil", familia: "Euphorbiaceae", tipoCiclo: "Perene", germinacao: "estacas lenhosas", colheita: "9–12 meses após plantação", amigas: "Milho, feijão, amendoim", inimigas: "—", problemas: "Não tolera geadas; ciclo longo em clima temperado.", dicas: "Só em climas quentes sem geada; cuidado: variedades bravas precisam de preparação." },
  { nome: "Taro", cientifico: "Colocasia esculenta", categoria: "Raiz", icone: "🍠", epoca: "primavera (cormos)", cicloDias: 240, espacamento: "60 cm", profundidade: "8 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Difícil", familia: "Araceae", tipoCiclo: "Perene", germinacao: "cormos e rebentos", colheita: "out–nov", amigas: "—", inimigas: "—", problemas: "Geadas matam-na; precisa de calor e humidade.", dicas: "Planta tropical de zonas húmidas; em Portugal só em estufa ou microclima abrigado." },
  { nome: "Chalota", cientifico: "Allium cepa var. aggregatum", categoria: "Raiz", icone: "🧅", epoca: "out–nov (bolbilhos)", cicloDias: 140, espacamento: "15 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Amaryllidaceae", tipoCiclo: "Bianual", germinacao: "plantar bolbilhos individuais", colheita: "jun–jul", amigas: "Morango, beterraba, cenoura", inimigas: "Ervilha, feijão, fava", problemas: "Doenças da cebola; colhe e cura bem ao sol.", dicas: "Cada bolbo dá um cacho de chalotas saborosas; plantar outono para colher cedo." },
  { nome: "Sálvia", cientifico: "Salvia officinalis", categoria: "Aromática", icone: "🌿", epoca: "primavera (estacas)", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C", colheita: "contínua (antes da floração)", amigas: "Couves, cenoura, tomate", inimigas: "Pepino", problemas: "Oídio em solos húmidos e mal drenados.", dicas: "Subarbusto perene de solo pedregoso; poda leve mantém-na compacta e aromática." },
  { nome: "Arruda", cientifico: "Ruta graveolens", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Rutaceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 18–22°C", colheita: "contínua (folhas)", amigas: "Couves, figueira", inimigas: "—", problemas: "Seiva pode irritar a pele ao sol — usa luvas.", dicas: "Repelente natural de pragas no jardim; planta longe das zonas de passagem." },
  { nome: "Amora", cientifico: "Rubus fruticosus", categoria: "Fruta", icone: "🫐", epoca: "inverno (varas enraizadas)", cicloDias: 0, espacamento: "150 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear; usa varas enraizadas", colheita: "jul–set", amigas: "Framboesa, groselha", inimigas: "—", problemas: "Muito invasiva sem contenção e poda anual.", dicas: "Conduz em arames como uma sebe; colhe quando as bagas saem fácil do cacho." },
  { nome: "Azeda", cientifico: "Rumex acetosa", categoria: "Folha", icone: "🍃", epoca: "mar–set", cicloDias: 60, espacamento: "25 cm", profundidade: "1 cm", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Fácil", familia: "Polygonaceae", tipoCiclo: "Perene", germinacao: "10–14 dias a 18–22°C", colheita: "contínua", amigas: "Alface, cenoura", inimigas: "—", problemas: "Espiga depressa com calor e seca.", dicas: "Sabor a limão nas folhas novas para saladas e sopas; retira as hastes florais." },
  { nome: "Dente-de-leão", cientifico: "Taraxacum officinale", categoria: "Folha", icone: "🌼", epoca: "fev–set", cicloDias: 60, espacamento: "25 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "7–14 dias a 18–22°C", colheita: "primavera (folhas novas)", amigas: "Tomate, cenoura", inimigas: "—", problemas: "Ressemeia-se facilmente (penugem).", dicas: "Folhas, flores e raiz comestíveis; colhe folhas antes da floração, menos amargas." },
  { nome: "Urtiga", cientifico: "Urtica dioica", categoria: "Folha", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "50 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Fácil", familia: "Urticaceae", tipoCiclo: "Perene", germinacao: "difícil; usa divisão de touceiras", colheita: "primavera (pontas novas)", amigas: "Couves, cebola", inimigas: "—", problemas: "Pica! Colhe com luvas; cozida perde o ardor.", dicas: "Superalimento verde e ótima companheira: atrai joaninhas que comem pulgões." },
  { nome: "Beldroega", cientifico: "Portulaca oleracea", categoria: "Folha", icone: "🍃", epoca: "mai–ago (direta)", cicloDias: 45, espacamento: "20 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Portulacaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "contínua", amigas: "Milho, tomate", inimigas: "—", problemas: "Quase nenhuns: tolera seca e calor extremos.", dicas: "Suculenta crocante tipo pepino; cobre o solo e guarda humidade para as vizinhas." },
  { nome: "Cosmos", cientifico: "Cosmos bipinnatus", categoria: "Flor", icone: "🌸", epoca: "abr–mai (direta)", cicloDias: 70, espacamento: "40 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "verão–outono (flores)", amigas: "Tomate, couves", inimigas: "—", problemas: "Caules altos tombam com vento: tutora-os.", dicas: "Íman de polinizadores; corta as flores secas para prolongar a floração." },
  { nome: "Zínia", cientifico: "Zinnia elegans", categoria: "Flor", icone: "🌺", epoca: "mar–mai (direta)", cicloDias: 70, espacamento: "35 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "verão–outono (flores)", amigas: "Tomate, couves", inimigas: "—", problemas: "Oídio com humidade nas folhas.", dicas: "Cores vibrantes até ao frio; colhe flores para arranjos e a planta ramifica." },
  { nome: "Petúnia", cientifico: "Petunia × hybrida", categoria: "Flor", icone: "🌺", epoca: "fev–abr (viveiro)", cicloDias: 80, espacamento: "30 cm", profundidade: "0,2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–22°C (precisa de luz)", colheita: "primavera–verão (flores)", amigas: "Tomate, pimento", inimigas: "—", problemas: "Geadas matam-na; pulgões em vasos.", dicas: "Cobre canteiros e vasos com cascata de cor; retira flores secas para florir mais." },
  { nome: "Tagetes", cientifico: "Tagetes erecta", categoria: "Flor", icone: "🌼", epoca: "fev–mai", cicloDias: 70, espacamento: "30 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "verão–outono (flores)", amigas: "Tomate, couves, feijão", inimigas: "—", problemas: "Lesmas nas mudas novas.", dicas: "Clássica companheira do tomate: as raízes suprimem nemátodos do solo." },
  { nome: "Violeta", cientifico: "Viola × wittrockiana", categoria: "Flor", icone: "🌸", epoca: "ago–set (viveiro)", cicloDias: 90, espacamento: "20 cm", profundidade: "0,3 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Violaceae", tipoCiclo: "Bianual", germinacao: "14–21 dias a 15–20°C", colheita: "inverno–primavera (flores)", amigas: "Alface, couves", inimigas: "—", problemas: "Oídio em tempo quente e húmido.", dicas: "Flores comestíveis para saladas; floresce no frio quando pouco mais floresce." },
  { nome: "Malva", cientifico: "Malva sylvestris", categoria: "Flor", icone: "🌸", epoca: "mar–mai", cicloDias: 90, espacamento: "40 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Malvaceae", tipoCiclo: "Bianual", germinacao: "10–20 dias a 18–22°C", colheita: "primavera–verão (folhas/flores)", amigas: "Couves, fruteiras", inimigas: "—", problemas: "Ferrugem pontual nas folhas velhas.", dicas: "Comestível e medicinal (chá); flores roxas bonitas e polinizadoras satisfeitas." },
  { nome: "Erva-príncipe", cientifico: "Cymbopogon citratus", categoria: "Aromática", icone: "🍋", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "60 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Poaceae", tipoCiclo: "Perene", germinacao: "sementes raramente viáveis; usa divisão", colheita: "contínua", amigas: "Tomate, pimento", inimigas: "—", problemas: "Geadas matam-na: protege no inverno ou cultiva em vaso.", dicas: "O capim-limão dos chás asiáticos; corta os talos pela base conforme precisas." },
  { nome: "Stevia", cientifico: "Stevia rebaudiana", categoria: "Aromática", icone: "🍃", epoca: "primavera (estacas)", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "difícil; usa estacas", colheita: "primavera–outono (folhas)", amigas: "Morango, hortelã", inimigas: "—", problemas: "Geadas são fatais; invernar em vaso protegido.", dicas: "Folhas naturalmente doces para adoçar chás sem açúcar; seca à sombra para guardar." },
  { nome: "Zimbro", cientifico: "Juniperus communis", categoria: "Aromática", icone: "🌲", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "100 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Cupressaceae", tipoCiclo: "Perene", germinacao: "muito lenta; compra plantas", colheita: "bagas no 2.º ano", amigas: "Couves, aromáticas mediterrânicas", inimigas: "—", problemas: "Solo encharcado apodrece as raízes.", dicas: "Arbusto perene para bordaduras secas; bagas para temperar caça e chucrute." },
  { nome: "Louro", cientifico: "Laurus nobilis", categoria: "Aromática", icone: "🌿", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "150 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lauraceae", tipoCiclo: "Perene", germinacao: "lenta; compra mudas", colheita: "contínua (folhas)", amigas: "Couves, feijão", inimigas: "—", problemas: "Cochonilha em vasos secos.", dicas: "Árvore/arbuto aromático de séculos; poda na primavera para manter compacto." },
  { nome: "Trigo", cientifico: "Triticum aestivum", categoria: "Fruto", icone: "🌾", epoca: "nov–dez ou fev–mar", cicloDias: 120, espacamento: "2 cm (a lanço)", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Poaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 15–20°C", colheita: "jun–jul (grão seco)", amigas: "Feijão, ervilha, batata", inimigas: "—", problemas: "Ferrugem e pássaros nas espigas maduras.", dicas: "Cereal de inverno clássico; colhe quando as espigas secam e os grãos estão duros." },
  { nome: "Centeio", cientifico: "Secale cereale", categoria: "Fruto", icone: "🌾", epoca: "out–nov", cicloDias: 150, espacamento: "2 cm (a lanço)", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Poaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 15–20°C", colheita: "jun–jul", amigas: "Ervilha, fava, batata", inimigas: "—", problemas: "Acama (tomba) em solos muito férteis e húmidos.", dicas: "O mais rústico dos cereais: tolera frio e solos pobres; ótimo adubo verde." },
  { nome: "Aveia", cientifico: "Avena sativa", categoria: "Fruto", icone: "🌾", epoca: "fev–abr e out", cicloDias: 100, espacamento: "2 cm (a lanço)", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Poaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 15–20°C", colheita: "jun–ago", amigas: "Ervilha, fava, batata", inimigas: "—", problemas: "Ferrugem em primaveras húmidas.", dicas: "Cresce depressa e abafa ervas daninhas; excelente cobertura de solo no inverno." },
  { nome: "Cevada", cientifico: "Hordeum vulgare", categoria: "Fruto", icone: "🌾", epoca: "nov–dez ou fev–mar", cicloDias: 110, espacamento: "2 cm (a lanço)", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Poaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 15–20°C", colheita: "jun–jul", amigas: "Ervilha, fava, batata", inimigas: "—", problemas: "Ferrugem e oídio em tempo húmido.", dicas: "Cereal rápido e tolerante à seca; a palha é ótimo mulching para a horta." },
];

/* Quarta remessa — só hortícolas (33 novas variedades e culturas de horta). */
const PLANTAS_WIKI_LOTE4 = [
  { nome: "Couve-de-Bruxelas", cientifico: "Brassica oleracea var. gemmifera", categoria: "Folha", icone: "🥬", epoca: "mar–abr (viveiro)", cicloDias: 160, espacamento: "60 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "nov–fev (após geadas)", amigas: "Cebola, beterraba, hortelã", inimigas: "Morango, tomate, feijão-verde", problemas: "Lagarta e hérnia das couves; colhe os botões de baixo para cima.", dicas: "Botões pequenos e firmes são os melhores; o sabor melhora muito com o frio do inverno." },
  { nome: "Couve-roxa", cientifico: "Brassica oleracea var. capitata f. rubra", categoria: "Folha", icone: "🥬", epoca: "fev–jul (viveiro)", cicloDias: 100, espacamento: "50 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "out–inverno", amigas: "Cebola, beterraba, camomila", inimigas: "Morango, tomate, feijão-verde", problemas: "Lagarta-da-couve e pulgões.", dicas: "Cabeças roxas firmes; solos ácidos desvanecem a cor — corrige com calcário se preciso." },
  { nome: "Escarola", cientifico: "Cichorium endivia var. latifolia", categoria: "Folha", icone: "🥗", epoca: "jun–ago", cicloDias: 85, espacamento: "35 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "out–dez", amigas: "Cenoura, cebola, alface", inimigas: "—", problemas: "Apodrece se molhar o miolo; rega pela base.", dicas: "Amarra as folhas no centro 2 semanas antes: miolo amarelo, doce e crocante." },
  { nome: "Radicchio", cientifico: "Cichorium intybus var. foliosum", categoria: "Folha", icone: "🥗", epoca: "jun–ago", cicloDias: 90, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "out–inverno", amigas: "Cenoura, cebola, feijão-verde", inimigas: "—", problemas: "Pulgões em tempo seco; lesmas nas folhas baixas.", dicas: "O roxo intenso e amargor são a assinatura; colhe cabeças firmes no inverno." },
  { nome: "Couve-portuguesa", cientifico: "Brassica oleracea var. costata", categoria: "Folha", icone: "🥬", epoca: "mar–jul (viveiro)", cicloDias: 110, espacamento: "60 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "out–primavera", amigas: "Cebola, beterraba, hortelã", inimigas: "Morango, tomate, feijão-verde", problemas: "Lagarta e pulgões; protege com rede fina.", dicas: "A rainha do caldo verde português; colhe as folhas por baixo, a planta dura anos." },
  { nome: "Grelos de nabo", cientifico: "Brassica rapa", categoria: "Folha", icone: "🌿", epoca: "ago–fev (direta)", cicloDias: 45, espacamento: "20 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "inverno–primavera (flores)", amigas: "Ervilha, cebola, batata", inimigas: "Morango", problemas: "Altica em tempo seco e quente.", dicas: "Colhe os rebentos florais antes de abrirem — o petisco minhoto de inverno." },
  { nome: "Salsifi-preto", cientifico: "Scorzonera hispanica", categoria: "Raiz", icone: "🥕", epoca: "mar–mai (direta)", cicloDias: 120, espacamento: "12 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "out–primavera", amigas: "Cenoura, cebola", inimigas: "—", problemas: "Raízes bifurcadas em solos com pedras.", dicas: "Raiz preta de interior branco com sabor a ostra; solo fundo e solto é essencial." },
  { nome: "Cardo-comestível", cientifico: "Cynara cardunculus", categoria: "Flor", icone: "🌸", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "90 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "difícil; usa rebentos da raiz", colheita: "inverno (talos branqueados)", amigas: "Alcachofra, girassol", inimigas: "Feijão-verde", problemas: "Pulgões nos rebentos novos.", dicas: "Prima da alcachofra: branqueia os talos amarrando-os e tapando com terra/palha." },
  { nome: "Feijão-frade", cientifico: "Vigna unguiculata", categoria: "Leguminosa", icone: "🫘", epoca: "mai–jun (direta)", cicloDias: 80, espacamento: "30 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "ago–set", amigas: "Milho, abóbora, cenoura", inimigas: "Alho, cebola", problemas: "Não tolera solo frio nem encharcado.", dicas: "O feijão das Três Irmãs português; colhe as vagens secas para grão ou verdes." },
  { nome: "Ervilha-torta", cientifico: "Pisum sativum var. macrocarpon", categoria: "Leguminosa", icone: "🫛", epoca: "fev–mar e out", cicloDias: 65, espacamento: "8 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 15–20°C", colheita: "mai–jun", amigas: "Cenoura, rabanete, pepino", inimigas: "Alho, cebola, cebolinho", problemas: "Pulgões e oídio na primavera.", dicas: "Come-se a vagem inteira, plana e estaladiça; colhe frequentemente para não engrossar." },
  { nome: "Milho-pipoca", cientifico: "Zea mays var. everta", categoria: "Fruto", icone: "🍿", epoca: "abr–mai (direta)", cicloDias: 100, espacamento: "25 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Poaceae", tipoCiclo: "Anual", germinacao: "7–10 dias a 20–25°C", colheita: "set–out (espigas secas)", amigas: "Feijão-verde, abóbora, feijão-frade", inimigas: "Tomate", problemas: "Polinização fraca se plantares poucas plantas; lagarta-do-milho.", dicas: "Planta em blocos de 4×4 para polinizar bem; seca completamente antes de guardar." },
  { nome: "Milho-doce", cientifico: "Zea mays var. saccharata", categoria: "Fruto", icone: "🌽", epoca: "abr–mai (direta)", cicloDias: 80, espacamento: "25 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Poaceae", tipoCiclo: "Anual", germinacao: "7–10 dias a 20–25°C", colheita: "jul–set (leiteoso)", amigas: "Feijão-verde, abóbora, pepino", inimigas: "Tomate", problemas: "Passarinhos e lagarta-do-milho.", dicas: "Colhe quando os cabelos escurecem e o grão escoa leite branco ao apertar." },
  { nome: "Painço", cientifico: "Panicum miliaceum", categoria: "Fruto", icone: "🌾", epoca: "mai–jun (direta)", cicloDias: 80, espacamento: "5 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Poaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "set–out", amigas: "Feijão, milho", inimigas: "—", problemas: "Pássaros nas panículas maduras.", dicas: "Cereal rápido e tolerante à seca, ótimo para solos pobres e quentes." },
  { nome: "Sorgo", cientifico: "Sorghum bicolor", categoria: "Fruto", icone: "🌾", epoca: "abr–mai (direta)", cicloDias: 110, espacamento: "10 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Poaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "set–out", amigas: "Feijão, milho, abóbora", inimigas: "—", problemas: "Pássaros; germina mal em solo frio.", dicas: "O cereal da seca: aguenta verões que matam o milho; grão sem glúten." },
  { nome: "Amaranto", cientifico: "Amaranthus cruentus", categoria: "Folha", icone: "🍃", epoca: "abr–jun (direta)", cicloDias: 90, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Amaranthaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "contínua (folhas) / outono (grão)", amigas: "Milho, feijão, cebola", inimigas: "—", problemas: "Ressemeia-se com facilidade.", dicas: "Folhas nutritivas como espinafre e grão pseudo-cereal rico em proteína." },
  { nome: "Quinoa", cientifico: "Chenopodium quinoa", categoria: "Fruto", icone: "🌾", epoca: "mar–mai (direta)", cicloDias: 120, espacamento: "15 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Amaranthaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "ago–set", amigas: "Batata, feijão, milho", inimigas: "—", problemas: "Pássaros nas paniculas maduras; solos encharcados.", dicas: "Lava bem o grão antes de cozinhar (remove saponinas amargas); tolera frio e seca." },
  { nome: "Cebola-verde", cientifico: "Allium fistulosum", categoria: "Raiz", icone: "🧅", epoca: "fev–set", cicloDias: 80, espacamento: "10 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Amaryllidaceae", tipoCiclo: "Perene", germinacao: "10–14 dias a 20–25°C", colheita: "contínua", amigas: "Cenoura, beterraba, camomila", inimigas: "Ervilha, feijão, fava", problemas: "Ferrugem alaranjada em tempo húmido.", dicas: "Não forma bolbo, colhe-se o molho inteiro; perene — corta e volta a brotar." },
  { nome: "Alho-elefante", cientifico: "Allium ampeloprasum", categoria: "Raiz", icone: "🧄", epoca: "out–nov (dentes)", cicloDias: 180, espacamento: "15 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Amaryllidaceae", tipoCiclo: "Bianual", germinacao: "plantar dentes grandes no outono", colheita: "jun–jul", amigas: "Morango, tomate, cenoura", inimigas: "Ervilha, feijão, fava", problemas: "Ferrugem e podridão branca.", dicas: "Dentes gigantes de sabor suave a alho; colhe quando metade das folhas seca." },
  { nome: "Raiz-forte", cientifico: "Armoracia rusticana", categoria: "Raiz", icone: "🫚", epoca: "primavera (pedaços de raiz)", cicloDias: 0, espacamento: "40 cm", profundidade: "5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Perene", germinacao: "não germina bem; usa pedaços de raiz", colheita: "inverno (raízes com 1–2 anos)", amigas: "Batata, ruibarbo", inimigas: "—", problemas: "Espalha-se como praga se deixares fragmentos.", dicas: "Para molho de raiz-forte ralado fresco; cultiva em canto controlado do jardim." },
  { nome: "Abóbora-butternut", cientifico: "Cucurbita moschata", categoria: "Fruto", icone: "🎃", epoca: "abr–mai (direta)", cicloDias: 110, espacamento: "90 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "set–out", amigas: "Milho, feijão-verde, girassol", inimigas: "Batata", problemas: "Oídio no fim do verão; lesmas nos frutos jovens.", dicas: "Polpa doce e cremosa que aguenta meses; colhe com casca dura e pedúnculo seco." },
  { nome: "Cabaça", cientifico: "Lagenaria siceraria", categoria: "Fruto", icone: "🍈", epoca: "abr–mai (direta)", cicloDias: 100, espacamento: "100 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "verão–outono", amigas: "Milho, feijão, girassol", inimigas: "Batata", problemas: "Oídio tardio; precisa de calor constante.", dicas: "Colhida jovem come-se como curgete; madura e seca vira vasilha artesanal." },
  { nome: "Chila", cientifico: "Cucurbita ficifolia", categoria: "Fruto", icone: "🎃", epoca: "abr–mai (direta)", cicloDias: 120, espacamento: "120 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "out–nov", amigas: "Milho, feijão-verde", inimigas: "Batata", problemas: "Ramagem vigorosa pode sufocar vizinhas.", dicas: "A abóbora de cabelo-de-anjo: frutos listrados que guardam meses inteiros." },
  { nome: "Tomate-cereja", cientifico: "Solanum lycopersicum var. cerasiforme", categoria: "Fruto", icone: "🍅", epoca: "fev–abr (viveiro)", cicloDias: 70, espacamento: "50 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "jun–out", amigas: "Manjericão, cenoura, salsa", inimigas: "Ervilha, funcho, batata", problemas: "Míldio e rachamento dos frutos com rega irregular.", dicas: "Produção contínua de petiscos doces; tutora bem — cresce mais que o tomate normal." },
  { nome: "Pepino-limão", cientifico: "Cucumis sativus 'Lemon'", categoria: "Fruto", icone: "🥒", epoca: "mar–mai (direta)", cicloDias: 65, espacamento: "60 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Fácil", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 20–25°C", colheita: "jun–set", amigas: "Milho, ervilha, feijão-verde", inimigas: "Batata", problemas: "Oídio e afídeos; amarga se faltar água.", dicas: "Redondo e amarelo como limão, crocante e doce; colhe pequeno, nunca amarelo-esverdeado velho." },
  { nome: "Melão-cantaloupe", cientifico: "Cucumis melo var. cantalupensis", categoria: "Fruta", icone: "🍈", epoca: "mar–mai (direta)", cicloDias: 90, espacamento: "80 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 22–28°C", colheita: "jul–set", amigas: "Milho, girassol, rabanete", inimigas: "Batata", problemas: "Oídio e fusariose em solos húmidos.", dicas: "A rede na casca e o aroma denunciam a maturação; reduz a água no fim." },
  { nome: "Couve-lombarda", cientifico: "Brassica oleracea var. capitata f. alba", categoria: "Folha", icone: "🥬", epoca: "fev–jul (viveiro)", cicloDias: 100, espacamento: "50 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "out–inverno", amigas: "Cebola, beterraba, hortelã", inimigas: "Morango, tomate, feijão-verde", problemas: "Lagarta e hérnia das couves.", dicas: "Folhas tenras e enroladas, ideal para caldos e charutos; cabeças firmes ao tacto." },
  { nome: "Alface-romana", cientifico: "Lactuca sativa var. longifolia", categoria: "Folha", icone: "🥬", epoca: "jan–set (escalonado)", cicloDias: 65, espacamento: "25 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 15–20°C", colheita: "contínua", amigas: "Cenoura, rabanete, cebola", inimigas: "Salsa (tradição)", problemas: "Espiga com calor; lesmas no coração.", dicas: "A clássica das saladas César; ata levemente as folhas externas para branquear o miolo." },
  { nome: "Espinafre-da-Nova-Zelândia", cientifico: "Tetragonia tetragonioides", categoria: "Folha", icone: "🍃", epoca: "mar–jun (direta)", cicloDias: 55, espacamento: "30 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Aizoaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 18–22°C", colheita: "contínua no verão", amigas: "Milho, feijão-verde", inimigas: "—", problemas: "Quase nenhum — tolera calor e seca como nenhum espinafre.", dicas: "Substituto do espinafre no verão quente; salpica as folhas jovens continuamente." },
  { nome: "Serralha", cientifico: "Sonchus oleraceus", categoria: "Folha", icone: "🌿", epoca: "fev–set", cicloDias: 40, espacamento: "15 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "contínua (folhas jovens)", amigas: "Alface, cenoura", inimigas: "—", problemas: "Espiga e amarga depressa no verão.", dicas: "Verde silvestre comestível (pão-de-leite em Alentejo); colhe folhas antes de florir." },
  { nome: "Mostarda-negra", cientifico: "Brassica nigra", categoria: "Folha", icone: "🌿", epoca: "mar–mai", cicloDias: 60, espacamento: "25 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "folhas: contínua / sementes: verão", amigas: "Ervilha, feijão-verde, cenoura", inimigas: "—", problemas: "Ressemeia-se facilmente.", dicas: "Sementes para mostarda caseira; folhas novas picantes para saladas e refogados." },
  { nome: "Manjericão-limão", cientifico: "Ocimum × citriodorum", categoria: "Aromática", icone: "🍋", epoca: "mar–mai (viveiro)", cicloDias: 60, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 20–25°C", colheita: "verão (contínua)", amigas: "Tomate, pimento", inimigas: "Rúcula, arruda", problemas: "Míldio em tempo frio e húmido.", dicas: "Aroma a limão sem os plantar juntos; belisca as pontas para ramificar sempre." },
  { nome: "Manjericão-tailandês", cientifico: "Ocimum basilicum var. thyrsiflora", categoria: "Aromática", icone: "🌿", epoca: "mar–mai (viveiro)", cicloDias: 65, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 20–25°C", colheita: "verão (contínua)", amigas: "Pimento, tomate, beringela", inimigas: "Rúcula, arruda", problemas: "Geadas matam-no; míldio com humidade.", dicas: "O manjericão do caril verde tailandês, com notas de anis; colhe antes de florir." },
  { nome: "Hortelã-pimenta", cientifico: "Mentha × piperita", categoria: "Aromática", icone: "🍃", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "50 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "não germina fiel; usa divisão", colheita: "primavera–outono", amigas: "Couves, tomate", inimigas: "Salsa (tradição)", problemas: "Ferrugem nas folhas em tempo húmido.", dicas: "Cultiva em vaso ou com barreiras — espalha-se por estolões como a hortelã comum." },
];

/* Quinta remessa — 33 novas culturas de horta (hortícolas, PANC e fruteiras). */
const PLANTAS_WIKI_LOTE5 = [
  { nome: "Salsão-rábano", cientifico: "Apium graveolens var. rapaceum", categoria: "Raiz", icone: "🫚", epoca: "fev–abr (viveiro)", cicloDias: 120, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Apiaceae", tipoCiclo: "Bianual", germinacao: "14–21 dias a 18–22°C (precisa de luz)", colheita: "out–inverno", amigas: "Cebola, tomate, couves", inimigas: "Cenoura em excesso, salsa", problemas: "Germinação lenta e irregular; raízes racham com rega irregular.", dicas: "O primo-roxo do aipo: come-se a raiz grossa e crocante, ótima para sopas e purés." },
  { nome: "Erva-de-Santa-Maria", cientifico: "Dysphania ambrosioides", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 80, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Amaranthaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "contínua (folhas)", amigas: "Tomate, feijão", inimigas: "—", problemas: "Ressemeia-se com facilidade.", dicas: "O paico das cozinhas mexicanas: poucas folhas bastam, o sabor é intenso." },
  { nome: "Ora-pro-nóbis", cientifico: "Pereskia aculeata", categoria: "Folha", icone: "🍃", epoca: "primavera (estacas)", cicloDias: 0, espacamento: "80 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", familia: "Cactaceae", tipoCiclo: "Perene", germinacao: "estacas enraizadas", colheita: "contínua (folhas novas)", amigas: "Milho, girassol (suporte)", inimigas: "—", problemas: "Espinhos nas hastes: colhe com luvas.", dicas: "Treliça comestível riquíssima em proteína; as folhas cozinham-se como espinafre." },
  { nome: "Peixinho-da-horta", cientifico: "Stachys byzantina", categoria: "Folha", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "30 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "divisão de touceiras", colheita: "primavera–verão (folhas)", amigas: "Morango, tomate", inimigas: "—", problemas: "Apodrece as folhas se o solo ficar encharcado.", dicas: "Folhas aveludadas que, empanadas e fritas, sabem a peixe — daí o nome." },
  { nome: "Taioba", cientifico: "Xanthosoma sagittifolium", categoria: "Raiz", icone: "🍃", epoca: "primavera (rizomas)", cicloDias: 270, espacamento: "60 cm", profundidade: "8 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Difícil", familia: "Araceae", tipoCiclo: "Perene", germinacao: "rizomas com gemas", colheita: "outono–inverno (1 ano+, sem geada)", amigas: "Couve, abobrinha", inimigas: "—", problemas: "Folhas cruas irritam a boca — comer sempre cozinhadas.", dicas: "PANC brasileira de folhas grandes tipo couve; em Portugal só em clima ameno e abrigado." },
  { nome: "Araruta", cientifico: "Maranta arundinacea", categoria: "Raiz", icone: "🫚", epoca: "primavera (rizomas)", cicloDias: 300, espacamento: "40 cm", profundidade: "6 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Difícil", familia: "Marantaceae", tipoCiclo: "Perene", germinacao: "rizomas", colheita: "9–12 meses após plantação", amigas: "Gengibre, cúrcuma", inimigas: "—", problemas: "Geadas matam-na; precisa de calor constante.", dicas: "Da raiz extrai-se a fécula araruta; curiosa para colecionadores de PANC em vaso." },
  { nome: "Rabanete-melancia", cientifico: "Raphanus sativus var. watermelon", categoria: "Raiz", icone: "🍉", epoca: "ago–set e mar–abr", cicloDias: 60, espacamento: "10 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "out–nov e primavera", amigas: "Ervilha, alface, cenoura", inimigas: "Batata", problemas: "Solos compactados deformam a raiz.", dicas: "Por fora é nabo branco, por dentro é rosa-choque como melancia — salada arco-íris." },
  { nome: "Vinagreira", cientifico: "Hibiscus sabdariffa", categoria: "Fruta", icone: "🌺", epoca: "fev–abr (viveiro)", cicloDias: 150, espacamento: "80 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Malvaceae", tipoCiclo: "Anual", germinacao: "14–21 dias a 20–25°C", colheita: "out–nov (cálices)", amigas: "Feijão, amendoim", inimigas: "—", problemas: "Não tolera geadas nem solo frio.", dicas: "Os cálices vermelhos fazem o chá de hibisco; planta ornamental e comestível." },
  { nome: "Giló", cientifico: "Solanum aethiopicum", categoria: "Fruto", icone: "🫒", epoca: "fev–mar (viveiro)", cicloDias: 90, espacamento: "50 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "verão–outono", amigas: "Tomate, pimento, manjericão", inimigas: "Ervilha, funcho", problemas: "Amarga se colhido demasiado maduro.", dicas: "O jiló brasileiro, primo da beringela; colhe verde e firme, ainda pequeno." },
  { nome: "Pimenta-cambuci", cientifico: "Capsicum baccatum", categoria: "Fruto", icone: "🫑", epoca: "jan–mar (viveiro)", cicloDias: 90, espacamento: "50 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "14–21 dias a 20–25°C", colheita: "verão–outono", amigas: "Tomate, manjericão, cebola", inimigas: "Ervilha, funcho", problemas: "Germinação lenta; pulgões no verão.", dicas: "Forma de sino e sabor suave a pimento; ótima recheada ou em conservas." },
  { nome: "Cará-moela", cientifico: "Dioscorea bulbifera", categoria: "Raiz", icone: "🥔", epoca: "primavera (bulbilhos)", cicloDias: 240, espacamento: "60 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Dioscoreaceae", tipoCiclo: "Perene", germinacao: "bulbilhos aéreos e tubérculos", colheita: "out–nov", amigas: "Milho (suporte vivo)", inimigas: "—", problemas: "Trepadeira vigorosa: precisa de suporte alto.", dicas: "Dá batatas do ar nas axilas das folhas; as subterrâneas colhem-se no inverno." },
  { nome: "Lótus", cientifico: "Nelumbo nucifera", categoria: "Raiz", icone: "🪷", epoca: "primavera (rizomas em água)", cicloDias: 180, espacamento: "100 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Alta (vive na água)", dificuldade: "Difícil", familia: "Nelumbonaceae", tipoCiclo: "Perene", germinacao: "sementes escarificadas ou rizomas", colheita: "inverno (rizomas)", amigas: "—", inimigas: "—", problemas: "Exige tanque/charco e clima quente.", dicas: "Para hortas aquáticas: rizomas crocantes da cozinha asiática e flores ornamentais." },
  { nome: "Wasabi", cientifico: "Eutrema japonicum", categoria: "Raiz", icone: "🟢", epoca: "primavera (mudas)", cicloDias: 600, espacamento: "30 cm", profundidade: "3 cm", sol: "Sombra", agua: "Alta", dificuldade: "Difícil", familia: "Brassicaceae", tipoCiclo: "Perene", germinacao: "mudas; semente irregular", colheita: "18–24 meses", amigas: "—", inimigas: "—", problemas: "Detesta calor seco e sol direto; ciclo muito longo.", dicas: "O wasabi verdadeiro é de Ribeira fresca e corrente — curiosidade para climas amenos." },
  { nome: "Salicórnia", cientifico: "Salicornia europaea", categoria: "Folha", icone: "🌱", epoca: "abr–mai (direta)", cicloDias: 60, espacamento: "15 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Alta (água salgada)", dificuldade: "Média", familia: "Amaranthaceae", tipoCiclo: "Anual", germinacao: "10–20 dias em solo salino húmido", colheita: "verão (pontas jovens)", amigas: "—", inimigas: "—", problemas: "Precisa de salinidade para prosperar.", dicas: "O 'espargo do mar': crocante e salgada, para solos salinos onde nada mais cresce." },
  { nome: "Funcho-marinho", cientifico: "Crithmum maritimum", categoria: "Aromática", icone: "☘️", epoca: "primavera", cicloDias: 0, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa (água salgada tolera)", dificuldade: "Fácil", familia: "Apiaceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C", colheita: "contínua (folhas)", amigas: "Couves, tomate", inimigas: "—", problemas: "Quase nenhum em solos pobres e secos.", dicas: "Afinca-se nos penhascos do litoral português; folhas em conserva sabem a azeitona verde." },
  { nome: "Elicriso", cientifico: "Helichrysum italicum", categoria: "Aromática", icone: "🌼", epoca: "primavera (estacas)", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "difícil; usa estacas", colheita: "primavera–verão (ramos floridos)", amigas: "Lavanda, alecrim", inimigas: "—", problemas: "Apodrece em solos encharcados no inverno.", dicas: "A 'planta de caril': cheira a especiaria exótica e enche o jardim mediterrânico de cor." },
  { nome: "Artemísia", cientifico: "Artemisia vulgaris", categoria: "Aromática", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "60 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "difícil; usa divisão", colheita: "primavera–verão (folhas)", amigas: "Couves, cenoura", inimigas: "—", problemas: "Alastra bastante se não a controlares.", dicas: "Repelente tradicional de pragas nas couves; chá amargo digestivo de antigamente." },
  { nome: "Losna", cientifico: "Artemisia absinthium", categoria: "Aromática", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "60 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "difícil; usa divisão", colheita: "primavera–verão", amigas: "Couves, groselha", inimigas: "—", problemas: "Amargor extremo; pode inibir plantas vizinhas.", dicas: "Planta de bordadura medicinal (o absinto): só em pequenas quantidades na cozinha." },
  { nome: "Poejo", cientifico: "Mentha pulegium", categoria: "Aromática", icone: "🍃", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "divisão de estolões", colheita: "contínua", amigas: "Couves, tomate", inimigas: "—", problemas: "Tóxico em quantidades grandes (óleo essencial).", dicas: "O poejo da açorda alentejana; gosta de solos húmidos à beira de água." },
  { nome: "Tanaceto", cientifico: "Tanacetum vulgare", categoria: "Aromática", icone: "🌼", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "50 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "verão (flores)", amigas: "Couves, fruteiras", inimigas: "Couves em excesso (alelopatia leve)", problemas: "Tóxico se ingerido; mantém fora do alcance das crianças.", dicas: "Repelente natural clássico plantado nos cantos da horta; flores amarelas em escudo." },
  { nome: "Alcaravia", cientifico: "Carum carvi", categoria: "Aromática", icone: "🌿", epoca: "mar–abr e ago", cicloDias: 90, espacamento: "20 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Apiaceae", tipoCiclo: "Bianual", germinacao: "14–21 dias a 18–22°C", colheita: "verão do 2.º ano (sementes)", amigas: "Ervilha, feijão, rabanete", inimigas: "Endro", problemas: "Sementes caem depressa quando maduras.", dicas: "Sementes para pão e queijos; colhe os umbelas ainda castanhos, antes de soltarem." },
  { nome: "Shiso", cientifico: "Perilla frutescens", categoria: "Aromática", icone: "🍃", epoca: "abr–jun (direta)", cicloDias: 70, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "contínua (folhas)", amigas: "Tomate, couves", inimigas: "—", problemas: "Ressemeia-se; perde sabor com calor extremo pelo fim do ciclo.", dicas: "A erva japonesa da cozinha asiática: folhas verdes ou roxas, sabor de hortelã e limão." },
  { nome: "Pitanga", cientifico: "Eugenia uniflora", categoria: "Fruta", icone: "🍒", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "200 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Myrtaceae", tipoCiclo: "Perene", germinacao: "sementes frescas, 2–4 semanas", colheita: "primavera–verão", amigas: "—", inimigas: "—", problemas: "Sensível a geadas fortes no interior norte.", dicas: "Cerejinha brasileira de sabor agridoce tropical; arbusto ornamental e frutífero." },
  { nome: "Jabuticaba", cientifico: "Plinia cauliflora", categoria: "Fruta", icone: "🫐", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "300 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Difícil", familia: "Myrtaceae", tipoCiclo: "Perene", germinacao: "sementes frescas (planta de vaso)", colheita: "8–15 anos após plantar", amigas: "—", inimigas: "—", problemas: "Produção muito tardia; geadas matam plantas jovens.", dicas: "A árvore que dá frutos no tronco: curiosidade de colecionador, paciência de monge." },
  { nome: "Grumixama", cientifico: "Eugenia brasiliensis", categoria: "Fruta", icone: "🍒", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "250 cm", profundidade: "2 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Média", familia: "Myrtaceae", tipoCiclo: "Perene", germinacao: "sementes frescas", colheita: "primavera–verão", amigas: "Pitanga, araçá", inimigas: "—", problemas: "Crescimento lento; protege de geadas jovens.", dicas: "Cereja brasileira roxa e doce; prima da pitanga, ideal para climas amenos do sul." },
  { nome: "Uvaia", cientifico: "Eugenia pyriformis", categoria: "Fruta", icone: "🍈", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "250 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Myrtaceae", tipoCiclo: "Perene", germinacao: "sementes frescas", colheita: "verão–outono", amigas: "Pitanga, jabuticaba", inimigas: "—", problemas: "Frutos muito perecíveis: colhe e come logo.", dicas: "Sabor a pêssego agridoce; fruta rara e delicada da Mata Atlântica brasileira." },
  { nome: "Araçá", cientifico: "Psidium cattleianum", categoria: "Fruta", icone: "🍎", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "200 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Myrtaceae", tipoCiclo: "Perene", germinacao: "sementes frescas", colheita: "outono–inverno", amigas: "Pitanga, goiabeira", inimigas: "—", problemas: "Pode tornar-se invasivo em zonas húmidas.", dicas: "Goiaba pequena e aromática dos Açores e Madeira; floresce no inverno ameno." },
  { nome: "Goiabeira", cientifico: "Psidium guajava", categoria: "Fruta", icone: "🍐", epoca: "primavera (mudas enxertadas)", cicloDias: 0, espacamento: "300 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Myrtaceae", tipoCiclo: "Perene", germinacao: "sementes (lentas); prefere enxertia", colheita: "verão–outono", amigas: "Araçá, pitanga", inimigas: "—", problemas: "Geadas abaixo de -3°C danificam-na.", dicas: "A goiaba clássica dos trópicos; em Portugal só no sul ou em vaso protegido." },
  { nome: "Acerola", cientifico: "Malpighia emarginata", categoria: "Fruta", icone: "🍒", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "200 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Malpighiaceae", tipoCiclo: "Perene", germinacao: "sementes frescas", colheita: "primavera–outono", amigas: "—", inimigas: "—", problemas: "Intolerante a geadas; frutos muito perecíveis.", dicas: "Recordista de vitamina C: cerejinha azeda tropical para sumos e geleias." },
  { nome: "Romãzeira", cientifico: "Punica granatum", categoria: "Fruta", icone: "🔴", epoca: "inverno (estacas/mudas)", cicloDias: 0, espacamento: "300 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lythraceae", tipoCiclo: "Perene", germinacao: "estacas lenhosas no inverno", colheita: "outono", amigas: "Figueira, oliveira", inimigas: "—", problemas: "Solos encharcados racham os frutos.", dicas: "Arbusto mediterrânico rústico: flores vermelhas na primavera e romãs no outono." },
  { nome: "Feijão-guandu", cientifico: "Cajanus cajan", categoria: "Leguminosa", icone: "🫘", epoca: "abr–mai (direta)", cicloDias: 150, espacamento: "50 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "out–nov (grão seco)", amigas: "Milho, mandioca, abóbora", inimigas: "Alho, cebola", problemas: "Ciclo longo; geadas cortam-no.", dicas: "Arbusto leguminoso das 'Três Irmãs' tropicais: fixa azoto e aguenta seca severa." },
  { nome: "Feijão-de-lima", cientifico: "Phaseolus lunatus", categoria: "Leguminosa", icone: "🫘", epoca: "mai–jun (direta)", cicloDias: 85, espacamento: "25 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "ago–out", amigas: "Milho, cenoura, rabanete", inimigas: "Alho, cebola, funcho", problemas: "Sensível a geadas e solos frios.", dicas: "Grãos grandes e manteigosos ('feijão-manteiga'); colhe as vagens inchadas." },
  { nome: "Melão-de-são-caetano", cientifico: "Momordica charantia", categoria: "Fruto", icone: "🥒", epoca: "abr–mai (direta)", cicloDias: 70, espacamento: "60 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "verão–outono", amigas: "Milho, feijão, girassol (suporte)", inimigas: "—", problemas: "Amargor intenso: colher jovem e firme.", dicas: "O melão amargo asiático e brasileiro: trepador vigoroso para latadas quentes." },
];

/* Sexta remessa — 33 novas (leguminosas, oleaginosas e fruteiras de quintal). */
const PLANTAS_WIKI_LOTE6 = [
  { nome: "Rutaba", cientifico: "Brassica napus var. napobrassica", categoria: "Raiz", icone: "🫜", epoca: "mai–jun (direta)", cicloDias: 120, espacamento: "25 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "out–inverno", amigas: "Cebola, beterraba, hortelã", inimigas: "Morango, tomate, feijão-verde", problemas: "Hérnia das couves em solos ácidos; lagarta-da-couve.", dicas: "O nabo-sueco gigante: colhe as raízes roxas ainda tenras, antes de lenhificarem." },
  { nome: "Ervilha-de-cheiro", cientifico: "Lathyrus odoratus", categoria: "Flor", icone: "🌸", epoca: "fev–abr e out (direta)", cicloDias: 80, espacamento: "25 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 15–20°C (demolhar 24h)", colheita: "primavera–verão (flores)", amigas: "Couves, pepino, milho (suporte)", inimigas: "Alho, cebola", problemas: "Sementes tóxicas: não comer, só ornamental.", dicas: "Perfume intenso nas tardes de verão; colhe flores semanalmente para florir mais." },
  { nome: "Chícharo", cientifico: "Lathyrus sativus", categoria: "Leguminosa", icone: "🫘", epoca: "fev–mar (direta)", cicloDias: 100, espacamento: "15 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 15–20°C", colheita: "jun–jul (grão seco)", amigas: "Cereais, batata, cenoura", inimigas: "Alho, cebola", problemas: "Grão consumido em excesso e cru é tóxico — cozinha sempre bem.", dicas: "Leguminosa rústica do sul da Europa, tolera seca e solos pobres como poucas." },
  { nome: "Tremoço", cientifico: "Lupinus albus", categoria: "Leguminosa", icone: "🌼", epoca: "out–nov e fev–mar", cicloDias: 110, espacamento: "20 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 15–20°C", colheita: "jun–jul (grão seco)", amigas: "Batata, cereais, couves", inimigas: "Alho, cebola", problemas: "Grão amargo precisa de demolha prolongada antes de comer.", dicas: "Adubo verde poderoso: fixa azoto e solta solos compactados com a raiz pivotante." },
  { nome: "Feijão-mungo", cientifico: "Vigna radiata", categoria: "Leguminosa", icone: "🫛", epoca: "mai–jun (direta)", cicloDias: 70, espacamento: "15 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "jul–set", amigas: "Milho, cenoura, pepino", inimigas: "Alho, cebola, funcho", problemas: "Não tolera solo frio nem geadas.", dicas: "Os rebentos de soja caseiros fazem-se com estas sementes em 3–5 dias à janela." },
  { nome: "Feijão-adzuki", cientifico: "Vigna angularis", categoria: "Leguminosa", icone: "🫘", epoca: "mai–jun (direta)", cicloDias: 90, espacamento: "20 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "set–out (grão seco)", amigas: "Milho, abóbora, cenoura", inimigas: "Alho, cebola", problemas: "Geadas cortam-no; solos encharcados apodrecem-no.", dicas: "O feijão vermelho doce da doçaria japonesa; tolera melhor o calor que o feijão comum." },
  { nome: "Linhaça", cientifico: "Linum usitatissimum", categoria: "Fruto", icone: "🌿", epoca: "mar–abr (direta)", cicloDias: 100, espacamento: "5 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Linaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "jun–jul (sementes)", amigas: "Batata, cenoura, linho consorciado", inimigas: "—", problemas: "Quase nenhuns: planta rústica e pouco exigente.", dicas: "Flores azuis efémeras e sementes de ómega-3; semeia denso para fibra ou esparso para grão." },
  { nome: "Gergelim", cientifico: "Sesamum indicum", categoria: "Fruto", icone: "🌾", epoca: "mai–jun (direta)", cicloDias: 110, espacamento: "20 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", familia: "Pedaliaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 22–28°C", colheita: "set–out (cápsulas secas)", amigas: "Amendoim, milho", inimigas: "—", problemas: "Exige calor para germinar; geadas matam-no.", dicas: "Sementes para tahini e pão; colhe quando as cápsulas começam a abrir por baixo." },
  { nome: "Mostarda-branca", cientifico: "Sinapis alba", categoria: "Folha", icone: "🌿", epoca: "mar–set", cicloDias: 45, espacamento: "15 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "folhas: contínua / sementes: verão", amigas: "Ervilha, feijão-verde, cenoura", inimigas: "—", problemas: "Altica e pulgões em tempo seco.", dicas: "Folhas jovens picantes e sementes para mostarda caseira; ótimo adubo verde rápido." },
  { nome: "Manjericão-sagrado", cientifico: "Ocimum tenuiflorum", categoria: "Aromática", icone: "🌿", epoca: "mar–mai (viveiro)", cicloDias: 70, espacamento: "30 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Lamiaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "verão–outono", amigas: "Tomate, pimento (proteger do frio)", inimigas: "Rúcula, arruda", problemas: "Muito sensível a geadas; míldio com humidade.", dicas: "O tulsi indiano: folhas para chás e medicina ayurvédica, aroma a cravinho." },
  { nome: "Camomila", cientifico: "Matricaria chamomilla", categoria: "Flor", icone: "🌼", epoca: "mar–abr e set", cicloDias: 70, espacamento: "20 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 18–22°C (precisa de luz)", colheita: "primavera–verão (flores)", amigas: "Couves, cebola, maçã", inimigas: "—", problemas: "Quase nenhuns; ressemeia-se com alegria.", dicas: "O chá calmante clássico: colhe as cabeças ao meio-dia, seca à sombra." },
  { nome: "Valeriana", cientifico: "Valeriana officinalis", categoria: "Aromática", icone: "🌸", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Caprifoliaceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "raízes no outono do 2.º ano", amigas: "Couves, ervilha, tomate", inimigas: "—", problemas: "Raiz com cheiro forte atrai gatos!", dicas: "Planta medicinal clássica para o sono; flores brancas rosadas muito aromáticas." },
  { nome: "Equinácea", cientifico: "Echinacea purpurea", categoria: "Flor", icone: "🌺", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 20–22°C", colheita: "verão (flores/raízes)", amigas: "Tomate, couves, girassol", inimigas: "—", problemas: "Poucos; vive muitos anos no mesmo sítio.", dicas: "Íman de borboletas e abelhas; tinturas para defesas no inverno, segundo a tradição." },
  { nome: "Sabugueiro", cientifico: "Sambucus nigra", categoria: "Fruta", icone: "🫐", epoca: "inverno (estacas)", cicloDias: 0, espacamento: "250 cm", profundidade: "5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Adoxaceae", tipoCiclo: "Perene", germinacao: "difícil; usa estacas lenhosas", colheita: "mai (flores) / ago–set (bagas cozidas)", amigas: "Couves, cebola, hortelã", inimigas: "—", problemas: "Bagas cruas e folhas são tóxicas — cozinhar sempre.", dicas: "Árvore/arbuto do xarope de sabugueiro; flores em rodelas fritas são um petisco." },
  { nome: "Espinheiro-marítimo", cientifico: "Hippophae rhamnoides", categoria: "Fruta", icone: "🍊", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "200 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", familia: "Elaeagnaceae", tipoCiclo: "Perene", germinacao: "difícil; compra mudas macho+fêmea", colheita: "outono (bagas ácidas)", amigas: "—", inimigas: "—", problemas: "Espinhos nas colheitas: usa luvas grossas.", dicas: "Bagas laranja riquíssimas em vitamina C; fixa azoto e tolera solos pobres e salgados." },
  { nome: "Kiwi", cientifico: "Actinidia deliciosa", categoria: "Fruta", icone: "🥝", epoca: "primavera (mudas enxertadas)", cicloDias: 0, espacamento: "400 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Difícil", familia: "Actinidiaceae", tipoCiclo: "Perene", germinacao: "não semear; usa plantas enxertadas", colheita: "out–nov", amigas: "Citrus jovens, ervas aromáticas", inimigas: "—", problemas: "Precisa macho+fêmea e tutoramento forte; geadas tardias queimam rebentos.", dicas: "O Minho é a capital portuguesa do kiwi; rega regular e poda anual são obrigação." },
  { nome: "Maracujá", cientifico: "Passiflora edulis", categoria: "Fruta", icone: "🌺", epoca: "primavera (semente fresca)", cicloDias: 0, espacamento: "300 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Passifloraceae", tipoCiclo: "Perene", germinacao: "14–30 dias a 20–25°C", colheita: "verão–outono", amigas: "Feijão-de-lima, girassol", inimigas: "—", problemas: "Geadas cortam-no; Madeira/Açores e sul abrigado são o seu lugar.", dicas: "Trepadeira vigorosa para latadas: poliniza melhor com abelhas grandes presentes." },
  { nome: "Maracujá-doce", cientifico: "Passiflora alata", categoria: "Fruta", icone: "🍈", epoca: "primavera (semente fresca)", cicloDias: 0, espacamento: "300 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Passifloraceae", tipoCiclo: "Perene", germinacao: "14–30 dias a 20–25°C", colheita: "verão–outono", amigas: "Feijão-de-lima, girassol", inimigas: "—", problemas: "Igual ao maracujá roxo: frio é o limite.", dicas: "Frutos maiores e muito doces; flor em cruz espetacular, ótimo para muros quentes." },
  { nome: "Tamareira", cientifico: "Phoenix dactylifera", categoria: "Fruta", icone: "🌴", epoca: "primavera (sementes/mudas)", cicloDias: 0, espacamento: "600 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Difícil", familia: "Arecaceae", tipoCiclo: "Perene", germinacao: "lenta; prefere mudas", colheita: "outono (tâmaras maduras)", amigas: "Romãzeira, oliveira", inimigas: "—", problemas: "Só produz bem com verões longos e muito quentes.", dicas: "Palmeira clássica do Algarve: precisa macho+fêmea e paciência de anos." },
  { nome: "Figueira", cientifico: "Ficus carica", categoria: "Fruta", icone: "🌿", epoca: "inverno (estacas)", cicloDias: 0, espacamento: "400 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Moraceae", tipoCiclo: "Perene", germinacao: "estacas lenhosas no inverno", colheita: "verão–início outono", amigas: "Louro, alecrim, hortelã", inimigas: "—", problemas: "Raízes fortes levantam pavimentos; rega irregular racha os figos.", dicas: "Árvore mediterrânica emblemática: dois tipos de figo por ano nas variedades bíferas." },
  { nome: "Oliveira", cientifico: "Olea europaea", categoria: "Fruta", icone: "🫒", epoca: "primavera (estacas/mudas)", cicloDias: 0, espacamento: "500 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Oleaceae", tipoCiclo: "Perene", germinacao: "difícil; usa estacas/varejas", colheita: "out–nov (azeite/azeitonas)", amigas: "Figueira, lavanda, alecrim", inimigas: "—", problemas: "Solos encharcados apodrecem as raízes.", dicas: "A rainha do Mediterrâneo: poda leve anual e colheita antes da maturação total para azeite." },
  { nome: "Amendoeira", cientifico: "Prunus amygdalus", categoria: "Fruta", icone: "🌸", epoca: "primavera (enxertia)", cicloDias: 0, espacamento: "500 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear; usa plantas enxertadas", colheita: "fim verão–outono", amigas: "Lavanda, alecrim, tomilho", inimigas: "—", problemas: "Geadas tardias queimam a floração branca rosada.", dicas: "Florece no fim do inverno: planta onde as geadas tardias não a atinjam." },
  { nome: "Nogueira", cientifico: "Juglans regia", categoria: "Fruta", icone: "🌰", epoca: "outono (sementes)", cicloDias: 0, espacamento: "800 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Difícil", familia: "Juglandaceae", tipoCiclo: "Perene", germinacao: "sementes estratificadas no frio", colheita: "outono", amigas: "Couves, beterraba (longe da copa)", inimigas: "Feijão, tomate (juglona no solo)", problemas: "Demora anos a produzir; sombra densa sob a copa.", dicas: "Árvore majestosa para a vida inteira: a sombra e a juglona mandam no que cresce à volta." },
  { nome: "Aveleira", cientifico: "Corylus avellana", categoria: "Fruta", icone: "🐿️", epoca: "outono (avelãs)", cicloDias: 0, espacamento: "300 cm", profundidade: "4 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Betulaceae", tipoCiclo: "Perene", germinacao: "estratificação fria 3 meses", colheita: "set–out", amigas: "Framboesa, groselha, sabugueiro", inimigas: "—", problemas: "Esquilos colhem antes de ti!", dicas: "Arbusto das sebes tradicionais: varetas flexíveis serviam para cestaria e tutores." },
  { nome: "Castanheiro", cientifico: "Castanea sativa", categoria: "Fruta", icone: "🌰", epoca: "outono (sementes)", cicloDias: 0, espacamento: "800 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Fagaceae", tipoCiclo: "Perene", germinacao: "sementes frescas no outono", colheita: "out–nov", amigas: "Aveleira, mirtilo, hortelã", inimigas: "—", problemas: "Doença da tinta em solos encharcados; ouriços picam.", dicas: "A árvore do magusto português: produz durante séculos e adora solos ácidos." },
  { nome: "Medronheiro", cientifico: "Arbutus unedo", categoria: "Fruta", icone: "🍒", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "300 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Ericaceae", tipoCiclo: "Perene", germinacao: "difícil; usa mudas", colheita: "out–dez (medronhos maduros)", amigas: "Alecrim, tomilho, lavanda", inimigas: "—", problemas: "Crescimento inicial lento.", dicas: "Flores e frutos ao mesmo tempo no outono: o medronho do licor artesanal alentejano." },
  { nome: "Alfarrobeira", cientifico: "Ceratonia siliqua", categoria: "Fruta", icone: "🫘", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "600 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Perene", germinacao: "demolha 24h; lenta", colheita: "set–out (vagens)", amigas: "Oliveira, amendoeira", inimigas: "—", problemas: "Só produz bem com macho+fêmea próximos.", dicas: "Árvore algarvia de sequeiro: vagens doces para farinha e alimento de animais." },
  { nome: "Cornus", cientifico: "Cornus mas", categoria: "Fruta", icone: "🔴", epoca: "inverno (mudas)", cicloDias: 0, espacamento: "300 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Cornaceae", tipoCiclo: "Perene", germinacao: "estratificação longa; usa mudas", colheita: "fim verão–outono", amigas: "Amora, sabugueiro", inimigas: "—", problemas: "Crescimento inicial muito lento.", dicas: "O corniso de frutos vermelhos azedos: flores amarelas no fim do inverno." },
  { nome: "Marmeleiro", cientifico: "Cydonia oblonga", categoria: "Fruta", icone: "🍐", epoca: "inverno (enxertia)", cicloDias: 0, espacamento: "400 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear; usa plantas enxertadas", colheita: "out–nov", amigas: "Pereia, macieira, lavanda", inimigas: "—", problemas: "Pedrado dos frutos em solos calcários pobres.", dicas: "Para marmelada de outono: frutos amarelos e perfumados que pedem cozedura longa." },
  { nome: "Nespereira", cientifico: "Eriobotrya japonica", categoria: "Fruta", icone: "🍊", epoca: "primavera (sementes frescas)", cicloDias: 0, espacamento: "400 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "sementes frescas, 1–2 meses", colheita: "primavera (nêsperas)", amigas: "Figueira, citrinos", inimigas: "—", problemas: "Geadas queimam flor e fruto novo no inverno.", dicas: "Fruta de inverno-primavera quando quase nada mais dá fruta fresca no quintal." },
  { nome: "Caqui", cientifico: "Diospyros kaki", categoria: "Fruta", icone: "🟠", epoca: "inverno (enxertia)", cicloDias: 0, espacamento: "500 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Ebenaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa enxertia", colheita: "out–nov", amigas: "Figueira, marmeleiro", inimigas: "—", problemas: "Variedades adstringentes só amadurecem após geada.", dicas: "Árvore de outono dourado: frutos laranja pendurados mesmo depois da queda das folhas." },
  { nome: "Macieira", cientifico: "Malus domestica", categoria: "Fruta", icone: "🍎", epoca: "inverno (enxertia)", cicloDias: 0, espacamento: "350 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "verão–outono conforme a variedade", amigas: "Lavanda, nasturtium (capuchinha), hortelã", inimigas: "Batata, tomate (doenças partilhadas)", problemas: "Míldio e afídeos; precisa de polinizador de outra variedade.", dicas: "A rainha dos pomares: variedades de verão a inverno para colher o ano quase todo." },
  { nome: "Pereira", cientifico: "Pyrus communis", categoria: "Fruta", icone: "🍐", epoca: "inverno (enxertia)", cicloDias: 0, espacamento: "400 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "verão–outono", amigas: "Macieira, lavanda, capuchinha", inimigas: "Batata, tomate", problemas: "Fogo bacteriano (Erwinia) em tempo húmido e quente; poda com desinfeção.", dicas: "Peras colhem-se antes de maduras e amadurecem na despensa — segredo de gerações." },
];

/* Sétima remessa — 33 típicas de Portugal (couves tradicionais e fruteiras de quintal). */
const PLANTAS_WIKI_LOTE7 = [
  { nome: "Couve-galega", cientifico: "Brassica oleracea var. acephala", categoria: "Folha", icone: "🥬", epoca: "mar–jul (viveiro)", cicloDias: 110, espacamento: "60 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "out–primavera", amigas: "Cebola, beterraba, hortelã", inimigas: "Morango, tomate, feijão-verde", problemas: "Lagarta-da-couve e pulgões.", dicas: "A couve das folhas largas do caldo verde minhoto; colhe as folhas de baixo primeiro." },
  { nome: "Couve-coração", cientifico: "Brassica oleracea var. capitata", categoria: "Folha", icone: "🥬", epoca: "fev–mar (viveiro)", cicloDias: 80, espacamento: "45 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "primavera–verão", amigas: "Cebola, beterraba, aipo", inimigas: "Morango, tomate, feijão-verde", problemas: "Hérnia das couves em solos ácidos; pulgões.", dicas: "Variedade precoce de cabeças tenras para a primavera; colhe antes que fendilhem." },
  { nome: "Erva-de-São-João", cientifico: "Hypericum perforatum", categoria: "Aromática", icone: "🌼", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Hypericaceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 18–22°C", colheita: "início verão (sumidades floridas)", amigas: "Lavanda, alecrim, tomilho", inimigas: "—", problemas: "Não ingerir sem acompanhamento de saúde; fotossensibilidade.", dicas: "A hipericão dos baldios portugueses: flores amarelas no São João para azeite medicinal." },
  { nome: "Tanchagem", cientifico: "Plantago major", categoria: "Folha", icone: "🍃", epoca: "fev–set", cicloDias: 60, espacamento: "25 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Plantaginaceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "contínua (folhas jovens)", amigas: "Quase todas (planta companheira clássica)", inimigas: "—", problemas: "Espalha-se por semente; arranca as espigas se não a quiseres por todo o lado.", dicas: "Folhas novas comestíveis em saladas e cataplasmas tradicionais para picadas." },
  { nome: "Papoila", cientifico: "Papaver rhoeas", categoria: "Flor", icone: "🌺", epoca: "set–out e fev–mar", cicloDias: 70, espacamento: "20 cm", profundidade: "0,3 cm (precisa de luz)", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Papaveraceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 15–20°C", colheita: "primavera (flores)", amigas: "Couves, milho, cereais (não plantar fundo)", inimigas: "—", problemas: "Não gosta de transplante: semear no sítio definitivo.", dicas: "Vermelho dos campos de trigo portugueses em maio; pétalas para chás e corantes." },
  { nome: "Boca-de-leão", cientifico: "Antirrhinum majus", categoria: "Flor", icone: "🌸", epoca: "fev–abr (viveiro)", cicloDias: 90, espacamento: "30 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Plantaginaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "14–21 dias a 18–22°C", colheita: "primavera–verão (flores)", amigas: "Tomate, couves, girassol", inimigas: "—", problemas: "Ferrugem em tempo húmido e abafado.", dicas: "Clássica dos canteiros portugueses: aperta a flor e ela 'ronca' como boca de leão." },
  { nome: "Prímula", cientifico: "Primula vulgaris", categoria: "Flor", icone: "🌸", epoca: "ago–set (viveiro)", cicloDias: 120, espacamento: "25 cm", profundidade: "0,3 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Média", familia: "Primulaceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 15–18°C (precisa de frio)", colheita: "inverno–primavera (flores)", amigas: "Couves, fruteiras (coberto de solo)", inimigas: "—", problemas: "Detesta calor seco e sol direto forte.", dicas: "A flor dos bosques húmidos do norte: floresce no fim do inverno em sombra fresca." },
  { nome: "Urtiga-branca", cientifico: "Lamium album", categoria: "Folha", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "difícil; usa divisão", colheita: "primavera (folhas/flores novas)", amigas: "Couves, cebola, hortelã", inimigas: "—", problemas: "Alastra por estolões em solos ricos.", dicas: "Prima mansa da urtiga que pica: folhas cozidas como espinafre no campo português." },
  { nome: "Salsifi-branco", cientifico: "Tragopogon porrifolius", categoria: "Raiz", icone: "🥕", epoca: "fev–mai (direta)", cicloDias: 120, espacamento: "10 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Bianual", germinacao: "10–20 dias a 18–22°C", colheita: "out–inverno", amigas: "Cenoura, cebola, alface", inimigas: "Couve-flor (trad.)", problemas: "Germinação irregular; raízes bifurcam em solo com pedras.", dicas: "O 'salsifi' de sabor a ostra: flores roxas lindas no 2.º ano se deixares florir." },
  { nome: "Inhame-da-China", cientifico: "Dioscorea polystachya", categoria: "Raiz", icone: "🍠", epoca: "primavera (tubérculos)", cicloDias: 240, espacamento: "50 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Dioscoreaceae", tipoCiclo: "Perene", germinacao: "tubérculos com gemas", colheita: "out–nov (2.º ano)", amigas: "Milho (suporte), feijão", inimigas: "—", problemas: "Tubérculos profundos e difíceis de desenterrar.", dicas: "O nagaimo japonês: trepador que sobe por canas; polpa viscosa e nutritiva." },
  { nome: "Jícama", cientifico: "Pachyrhizus erosus", categoria: "Raiz", icone: "🍐", epoca: "abr–mai (direta)", cicloDias: 180, espacamento: "40 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Fabaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "14–21 dias a 20–25°C", colheita: "out–nov (antes das geadas)", amigas: "Milho, feijão, abóbora", inimigas: "—", problemas: "Folhas e vagens são tóxicas; só a raiz se come.", dicas: "Raiz crocante e aquosa sabe a pera-melão; precisa de estação longa e quente." },
  { nome: "Feijão-lablab", cientifico: "Lablab purpureus", categoria: "Leguminosa", icone: "🫘", epoca: "mai–jun (direta)", cicloDias: 90, espacamento: "30 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "7–14 dias a 20–25°C", colheita: "verão–outono (vagens)", amigas: "Milho, girassol (suporte)", inimigas: "Alho, cebola", problemas: "Vagens cruas de algumas variedades são tóxicas: cozinhar sempre.", dicas: "Trepador ornamental de flores roxas: vagens comestíveis novas, secas depois de cozidas." },
  { nome: "Tomilho-limão", cientifico: "Thymus citriodorus", categoria: "Aromática", icone: "🍋", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "30 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C", colheita: "contínua", amigas: "Couves, morango, tomate", inimigas: "—", problemas: "Apodrece em solos encharcados no inverno.", dicas: "Tomilho com perfume a limão num vasinho à porta da cozinha — ridiculamente útil." },
  { nome: "Ameixeira", cientifico: "Prunus domestica", categoria: "Fruta", icone: "🫐", epoca: "inverno (enxertia)", cicloDias: 0, espacamento: "450 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "verão", amigas: "Tomate (jovem), ervas aromáticas", inimigas: "Pereira, macieira (doenças partilhadas)", problemas: "Enrolamento da folha (Taphrina) em primaveras húmidas.", dicas: "Ameixas de Elvas e Rainha-Cláudia do quintal português: colhe azuladas e doces." },
  { nome: "Cerejeira", cientifico: "Prunus avium", categoria: "Fruta", icone: "🍒", epoca: "inverno (enxertia)", cicloDias: 0, espacamento: "500 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "primavera–início verão", amigas: "Lavanda, borragem, cerejeira-brava", inimigas: "—", problemas: "Pássaros vorazes nas cerejas; chuva racha os frutos.", dicas: "A cereja do Fundão (IGP): rede nos frutos e poda só em tempo seco no verão." },
  { nome: "Ginjeira", cientifico: "Prunus cerasus", categoria: "Fruta", icone: "🍒", epoca: "inverno (enxertia)", cicloDias: 0, espacamento: "350 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "início verão", amigas: "Cerejeira, lavanda, borragem", inimigas: "—", problemas: "Azeda demais para comer crua: é a ginja do licor.", dicas: "A ginjinha de Óbidos e Lisboa: frutos azedinhos para macerar em aguardente." },
  { nome: "Pessegueiro", cientifico: "Prunus persica", categoria: "Fruta", icone: "🍑", epoca: "inverno (enxertia)", cicloDias: 0, espacamento: "450 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "verão", amigas: "Lavanda, alho (proteção), erva-cidreira", inimigas: "Batata, tomate (doenças fúngicas partilhadas)", problemas: "Lepra do pessegueiro (folhas enroladas) em primaveras húmidas.", dicas: "Pessegueiros do Ribatejo e Alentejo: poda anual em taça e desbaste dos frutos." },
  { nome: "Damasqueiro", cientifico: "Prunus armeniaca", categoria: "Fruta", icone: "🍑", epoca: "inverno (enxertia)", cicloDias: 0, espacamento: "450 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "início verão", amigas: "Lavanda, borragem, couves", inimigas: "Batata, tomate", problemas: "Geadas tardias queimam a floração precoce.", dicas: "O alperce do Ribatejo: plantar onde o ar frio não se acumule no inverno." },
  { nome: "Laranjeira", cientifico: "Citrus × sinensis", categoria: "Fruta", icone: "🍊", epoca: "primavera (mudas enxertadas)", cicloDias: 0, espacamento: "400 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Rutaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "inverno–primavera", amigas: "Limoeiro, lavanda, hortelã", inimigas: "—", problemas: "Geadas abaixo de -4°C danificam flor e fruto.", dicas: "A laranja do Algarve: solo bem drenado, rega no verão e colheita ao segundo ano do fruto." },
  { nome: "Limoeiro", cientifico: "Citrus limon", categoria: "Fruta", icone: "🍋", epoca: "primavera (mudas enxertadas)", cicloDias: 0, espacamento: "350 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Rutaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "quase todo o ano", amigas: "Laranjeira, alecrim, hortelã", inimigas: "—", problemas: "Miniadora e cochonilha em ambientes secos.", dicas: "O limoeiro 'Eureka' produz o ano todo: o mais útil dos citrinos no quintal." },
  { nome: "Tangerineira", cientifico: "Citrus reticulata", categoria: "Fruta", icone: "🍊", epoca: "primavera (enxertia)", cicloDias: 0, espacamento: "350 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Rutaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "outono–inverno", amigas: "Laranjeira, limoeiro, lavanda", inimigas: "—", problemas: "Alternância de produção: desbasta frutos no verão.", dicas: "Tangerinas e clementinas descascam fácil: petisco de inverno do Algarve." },
  { nome: "Limeira", cientifico: "Citrus × aurantiifolia", categoria: "Fruta", icone: "🍋‍🟩", epoca: "primavera (enxertia)", cicloDias: 0, espacamento: "350 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Difícil", familia: "Rutaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "verão–outono", amigas: "Laranjeira, limoeiro", inimigas: "—", problemas: "A mais sensível dos citrinos ao frio.", dicas: "A lima da caipirinha e do ceviche: só para quintais quentes ou vasos protegidos." },
  { nome: "Toranjeira", cientifico: "Citrus × paradisi", categoria: "Fruta", icone: "🍊", epoca: "primavera (enxertia)", cicloDias: 0, espacamento: "450 cm", profundidade: "10 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Rutaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa plantas enxertadas", colheita: "inverno", amigas: "Laranjeira, tangerineira", inimigas: "—", problemas: "Árvore grande: precisa de muito sol e espaço.", dicas: "A toranja do pequeno-almoço: frutos enormes no inverno, pouca manutenção." },
  { nome: "Videira", cientifico: "Vitis vinifera", categoria: "Fruta", icone: "🍇", epoca: "inverno (estacas enxertadas)", cicloDias: 0, espacamento: "250 cm linha", profundidade: "15 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", familia: "Vitaceae", tipoCiclo: "Perene", germinacao: "não semear uvas; usa plantas enxertadas em porta-enxertos", colheita: "fim verão–outono", amigas: "Oliveira, amendoeira, ervas aromáticas", inimigas: "Couves em excesso (competição)", problemas: "Míldio e oídio em tempo húmido: tratamentos preventivos e boa ventilação.", dicas: "Não há quintal português sem uma videira na latada a dar uvas de mesa e sombra no verão." },
  { nome: "Groselha-negra", cientifico: "Ribes nigrum", categoria: "Fruta", icone: "🫐", epoca: "inverno (estacas)", cicloDias: 0, espacamento: "150 cm", profundidade: "5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Grossulariaceae", tipoCiclo: "Perene", germinacao: "estacas lenhosas no inverno", colheita: "início verão", amigas: "Groselha, mirtilo, hortelã", inimigas: "—", problemas: "Ácaro das gemas (gemas inchadas e estéreis).", dicas: "Bagas negras intensas para compotas e licores; poda removendo ramos velhos." },
  { nome: "Framboesa-preta", cientifico: "Rubus occidentalis", categoria: "Fruta", icone: "🫐", epoca: "inverno (rebentos)", cicloDias: 0, espacamento: "100 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear; usa rebentos enraizados", colheita: "verão", amigas: "Framboesa, amora, groselha", inimigas: "—", problemas: "Espinhos tal como a amora; poda farтante anual.", dicas: "Bagas roxas quase negras, mais doces que a framboesa vermelha: colhe-as bem maduras." },
  { nome: "Vacínio", cientifico: "Vaccinium myrtillus", categoria: "Fruta", icone: "🫐", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "60 cm", profundidade: "2 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Difícil", familia: "Ericaceae", tipoCiclo: "Perene", germinacao: "difícil; compra mudas", colheita: "verão (bagas pequenas)", amigas: "Mirtilo, urze, pinheiro", inimigas: "—", problemas: "Exige solo muito ácido e fresco.", dicas: "O mirtilo-silvestre das serras portuguesas: bagas pequenas mas intensíssimas." },
  { nome: "Arando-vermelho", cientifico: "Vaccinium vitis-idaea", categoria: "Fruta", icone: "🔴", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "40 cm", profundidade: "1 cm", sol: "Meia-sombra", agua: "Moderada", dificuldade: "Média", familia: "Ericaceae", tipoCiclo: "Perene", germinacao: "difícil; usa mudas/divisão", colheita: "fim verão–outono", amigas: "Mirtilo, vacínio, urze", inimigas: "—", problemas: "Solo calcário mata-o aos poucos.", dicas: "Lingonberry escandinava que também aparece em turfeiras altas: bagas azedas para compotas." },
  { nome: "Noz-pecã", cientifico: "Carya illinoinensis", categoria: "Fruta", icone: "🌰", epoca: "primavera (enxertia)", cicloDias: 0, espacamento: "900 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Difícil", familia: "Juglandaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa enxertia", colheita: "outono", amigas: "Nogueira, castanheiro (longe)", inimigas: "—", problemas: "Demora 7–10 anos a produzir; árvore enorme.", dicas: "A noz do sul dos EUA que já se planta no Alentejo: para quem planta para os netos." },
  { nome: "Pistacheiro", cientifico: "Pistacia vera", categoria: "Fruta", icone: "🌿", epoca: "primavera (enxertia)", cicloDias: 0, espacamento: "600 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Baixa (seca tolera)", dificuldade: "Difícil", familia: "Anacardiaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa enxertia macho+fêmea", colheita: "fim verão–outono", amigas: "Amendoeira, oliveira", inimigas: "—", problemas: "Precisa macho+fêmea e verões quentes e secos.", dicas: "O pistácio do Alentejo em expansão: frutos racham sozinhos quando maduros." },
  { nome: "Tamarilho", cientifico: "Solanum betaceum", categoria: "Fruta", icone: "🍈", epoca: "primavera (semente fresca)", cicloDias: 0, espacamento: "200 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Solanaceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 20–25°C", colheita: "outono–inverno", amigas: "Maracujá, feijoa", inimigas: "Tomate, batata (mesma família)", problemas: "Geadas queimam-no; frutos azedos se verdes.", dicas: "O tomate-de-árvore dos Andes via Madeira: polpa vermelha para sumos e geleias." },
  { nome: "Feijoa", cientifico: "Acca sellowiana", categoria: "Fruta", icone: "🍈", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "250 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Myrtaceae", tipoCiclo: "Perene", germinacao: "sementes frescas, 3–6 semanas", colheita: "outono (frutos caídos)", amigas: "Araçá, goiabeira, pitanga", inimigas: "—", problemas: "Frutos caem verdes se há vento forte.", dicas: "Sabor a ananás-morango; apanha as feijoas do chão quando caem maduras." },
  { nome: "Asimina", cientifico: "Asimina trilobata", categoria: "Fruta", icone: "🍈", epoca: "primavera (mudas enxertadas)", cicloDias: 0, espacamento: "400 cm", profundidade: "3 cm", sol: "Sol / meia-sombra (jovem)", agua: "Moderada", dificuldade: "Média", familia: "Annonaceae", tipoCiclo: "Perene", germinacao: "sementes estratificadas; prefere enxertia", colheita: "fim verão–outono", amigas: "—", inimigas: "—", problemas: "Frutos perecem em dias: comer logo ao colher.", dicas: "A 'banana do norte': fruta tropical rústica que aguenta frio melhor que a maioria." },
];

/* Oitava remessa — 33 novas (brassicas, PANC, raízes andinas e companheiras). */
const PLANTAS_WIKI_LOTE8 = [
  { nome: "Nabiça", cientifico: "Brassica napus", categoria: "Folha", icone: "🌿", epoca: "ago–fev", cicloDias: 60, espacamento: "20 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "inverno–primavera (grelos)", amigas: "Ervilha, cebola, batata", inimigas: "Morango, tomate", problemas: "Altica em tempo seco, lagarta-da-couve.", dicas: "Os grelos tenros de colza/nabiça são petisco de inverno; colhe antes das flores abrirem." },
  { nome: "Rapini", cientifico: "Brassica rapa subsp. sylvestris", categoria: "Folha", icone: "🥦", epoca: "ago–set", cicloDias: 60, espacamento: "25 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "fim inverno–primavera", amigas: "Alho, cebola, ervilha", inimigas: "Morango, tomate", problemas: "Espiga depressa com calor.", dicas: "O cime di rapa italiano: hastes florais amargas para massas e salteados." },
  { nome: "Komatsuna", cientifico: "Brassica rapa var. perviridis", categoria: "Folha", icone: "🍃", epoca: "mar–set", cicloDias: 40, espacamento: "15 cm", profundidade: "1 cm", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "contínua", amigas: "Cenoura, alface, ervilha", inimigas: "Morango", problemas: "Altica em tempo seco.", dicas: "Espinafre japonês de verão: aguenta calor melhor que o espinafre europeu." },
  { nome: "Gai Lan", cientifico: "Brassica oleracea var. alboglabra", categoria: "Folha", icone: "🥬", epoca: "mar–ago", cicloDias: 60, espacamento: "25 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Média", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "primavera–verão (hastes florais)", amigas: "Cebola, beterraba, couves", inimigas: "Morango, tomate", problemas: "Lagarta e pulgões; floresce cedo com calor.", dicas: "O brócolo chinês: colhe os rebentos laterais tenros, do cantinho asiático da horta." },
  { nome: "Couve-do-mar", cientifico: "Crambe maritima", categoria: "Folha", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "80 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa (água salgada tolera)", dificuldade: "Média", familia: "Brassicaceae", tipoCiclo: "Perene", germinacao: "difícil; viveiros ou mudas", colheita: "primavera (rebentos)", amigas: "Couves, borragem, salicórnia", inimigas: "—", problemas: "Solos encharcados apodrecem a raiz pivotante.", dicas: "Delicadeza vitoriana das praias do Atlântico: rebentos branqueados como espargos gigantes." },
  { nome: "Almeirão", cientifico: "Cichorium intybus var. foliosum", categoria: "Folha", icone: "🥗", epoca: "jun–ago", cicloDias: 90, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "out–inverno", amigas: "Cenoura, cebola, ervilha", inimigas: "—", problemas: "Pulgões e míldio em tempo húmido.", dicas: "Parente da chicória, folhas mais largas para saladas de inverno e refogados." },
  { nome: "Maxixe", cientifico: "Cucumis anguria", categoria: "Fruto", icone: "🥒", epoca: "abr–mai (direta)", cicloDias: 70, espacamento: "60 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 20–25°C", colheita: "verão–outono", amigas: "Milho, feijão-verde, girassol", inimigas: "Batata", problemas: "Oídio no fim do verão; precisa de calor.", dicas: "Pepininho brasileiro espinhoso para conservas e carnes: rendimento espantoso em clima quente." },
  { nome: "Bucha", cientifico: "Luffa aegyptiaca", categoria: "Fruto", icone: "🥒", epoca: "abr–mai (direta)", cicloDias: 90, espacamento: "80 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "verão–outono (frutos jovens)", amigas: "Milho, feijão-verde, girassol", inimigas: "Batata", problemas: "Precisa de estação longa e chaude para vingar.", dicas: "Come-se jovem como curgete; madura e seca vira a esponja vegetal da cozinha." },
  { nome: "Abóbora-serpente", cientifico: "Trichosanthes cucumerina", categoria: "Fruto", icone: "🥒", epoca: "abr–mai (direta)", cicloDias: 80, espacamento: "80 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "verão–outono", amigas: "Milho, feijão-verde", inimigas: "Batata", problemas: "Frutos pendurados torcem: endireita-os à mão com pesos.", dicas: "Cabaça comprida como serpente da cozinha asiática; colhe com 60–90 cm, ainda tenra." },
  { nome: "Cocona", cientifico: "Solanum sessiliflorum", categoria: "Fruta", icone: "🍈", epoca: "fev–abr (viveiro)", cicloDias: 180, espacamento: "100 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Solanaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "14–28 dias a 20–25°C", colheita: "verão–outono do 2.º ano", amigas: "Tomate, pimento, manjericão", inimigas: "Ervilha, funcho", problemas: "Sensível a geadas; ciclo longo em clima temperado.", dicas: "Tomate-árvore amazónico de frutos amarelos para sumos; parente exótico do tomate." },
  { nome: "Pimenta-biquinho", cientifico: "Capsicum chinense", categoria: "Fruto", icone: "🫑", epoca: "jan–mar (viveiro)", cicloDias: 85, espacamento: "45 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "14–21 dias a 20–25°C", colheita: "verão–outono", amigas: "Tomate, manjericão, cebola", inimigas: "Ervilha, funcho", problemas: "Germinação lenta; pulgões.", dicas: "A pimenta que não pica: biquinhos doces e crocantes para conservas e petiscos." },
  { nome: "Quenopódio", cientifico: "Chenopodium album", categoria: "Folha", icone: "🍃", epoca: "fev–set", cicloDias: 50, espacamento: "25 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Amaranthaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 18–22°C", colheita: "contínua (folhas jovens)", amigas: "Milho, feijão, batata", inimigas: "—", problemas: "Ressemeia-se muito; nitratos altos se sobreadubado.", dicas: "O 'espinafre-de-terra' das hortas antigas: folhas emfarinhadas para refogados e sopas." },
  { nome: "Atriplex", cientifico: "Atriplex hortensis", categoria: "Folha", icone: "🍃", epoca: "mar–ago", cicloDias: 45, espacamento: "25 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Amaranthaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 18–22°C", colheita: "contínua", amigas: "Cenoura, cebola, couves", inimigas: "Mesma família em excesso", problemas: "Espiga depressa no verão quente.", dicas: "Salada-de-jardim antiga, inclusivé variedades roxas; colhe folhas jovens à mão cheia." },
  { nome: "Claytonia", cientifico: "Claytonia perfoliata", categoria: "Folha", icone: "🍃", epoca: "set–fev (direta)", cicloDias: 60, espacamento: "20 cm", profundidade: "0,5 cm", sol: "Meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Montiaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 15–20°C", colheita: "inverno–primavera", amigas: "Couves, alface, ervilha", inimigas: "—", problemas: "Detesta calor: para de crescer no verão.", dicas: "A salada de inverno por excelência: folhas redondas crocantes no frio rigoroso." },
  { nome: "Hablitzia", cientifico: "Hablitzia tamnoides", categoria: "Folha", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "60 cm", profundidade: "2 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Amaranthaceae", tipoCiclo: "Perene", germinacao: "difícil; usa divisão/estacas", colheita: "contínua (folhas)", amigas: "Couves, cebola, batata", inimigas: "—", problemas: "Rara no comércio português — pede-se em viveiros especializados.", dicas: "O espinafre trepador perene do Cáucaso: cobre muros e dá folhas o ano quase inteiro." },
  { nome: "Espinafre-de-ceilão", cientifico: "Basella alba", categoria: "Folha", icone: "🍃", epoca: "abr–mai (direta)", cicloDias: 60, espacamento: "40 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Fácil", familia: "Basellaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "14–21 dias a 20–25°C", colheita: "contínua no verão", amigas: "Milho, feijão, pepino (suportes)", inimigas: "—", problemas: "Para com o frio; mucilagem das folhas é normal.", dicas: "Espinafre tropical que adora calor quando o europeu espiga; folhas grossas para sopas." },
  { nome: "Ulluco", cientifico: "Ullucus tuberosus", categoria: "Raiz", icone: "🥔", epoca: "primavera (tubérculos)", cicloDias: 180, espacamento: "40 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Basellaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "tubérculos com gemas", colheita: "out–nov", amigas: "Batata, milho, feijão", inimigas: "—", problemas: "Ciclo longo; cores nos tubérculos variam.", dicas: "O melloco andino: tubérculos joia coloridos, crocantes crus em salada ou cozidos." },
  { nome: "Oca", cientifico: "Oxalis tuberosa", categoria: "Raiz", icone: "🥔", epoca: "primavera (tubérculos)", cicloDias: 200, espacamento: "40 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Oxalidaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "tubérculos", colheita: "inverno (após folhas secarem)", amigas: "Batata, milho, ervilha", inimigas: "—", problemas: "Precisa de dias curtos para tuberizar bem.", dicas: "Doces ao sol após colher: a oca é a batata-doce dos Andes de sabor a limão." },
  { nome: "Mashua", cientifico: "Tropaeolum tuberosum", categoria: "Raiz", icone: "🫚", epoca: "primavera (tubérculos)", cicloDias: 200, espacamento: "50 cm", profundidade: "8 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Tropaeolaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "tubérculos", colheita: "inverno", amigas: "Milho, feijão, batata", inimigas: "—", problemas: "Trepadeira vigorosa: precisa de suporte.", dicas: "Primo da capuchinha com tubérculos picantes tipo rabanete gigante andino." },
  { nome: "Arracacha", cientifico: "Arracacia xanthorrhiza", categoria: "Raiz", icone: "🥕", epoca: "primavera (rebentos)", cicloDias: 300, espacamento: "40 cm", profundidade: "5 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Difícil", familia: "Apiaceae", tipoCiclo: "Perene", germinacao: "rebentos de coroa (não semear)", colheita: "10–12 meses após plantar", amigas: "Cenoura, salsa, cebola", inimigas: "Batata em excesso", problemas: "Ciclo lentíssimo; geadas queimam a folhagem.", dicas: "A mandioquinha brasileira: raízes amarelas e aromáticas para sopas e purés." },
  { nome: "Chufa", cientifico: "Cyperus esculentus", categoria: "Raiz", icone: "🌰", epoca: "abr–mai (direta)", cicloDias: 120, espacamento: "20 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Média", familia: "Cyperaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "out–nov (tubérculos)", amigas: "Arroz, milho, hortícolas de rega", inimigas: "—", problemas: "Espalha-se por estolões se lhe deres água à vontade.", dicas: "A chufa da horchata valenciana: tubérculos doces de terra arenosa e rega generosa." },
  { nome: "Feijão-alado", cientifico: "Psophocarpus tetragonolobus", categoria: "Leguminosa", icone: "🫛", epoca: "abr–mai (direta)", cicloDias: 100, espacamento: "40 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Fabaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "10–20 dias a 20–25°C", colheita: "verão–outono (vagens jovens)", amigas: "Milho, girassol (suporte)", inimigas: "Alho, cebola", problemas: "Exige calor e suporte alto para trepar.", dicas: "Tudo se come: vagens aladas, folhas, flores e raízes proteicas. A leguminosa total." },
  { nome: "Feijão-porco", cientifico: "Canavalia ensiformis", categoria: "Leguminosa", icone: "🫘", epoca: "mai–jun (direta)", cicloDias: 100, espacamento: "40 cm", profundidade: "4 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 20–25°C", colheita: "verão–outono (grão seco)", amigas: "Milho, mandioca, abóbora", inimigas: "Alho, cebola", problemas: "Grão cru é tóxico: demolha e coa prolongadas obrigatórias.", dicas: "O 'feijão-de-porco' do Brasil: adubo verde vigoroso e grão para farinhas após preparo." },
  { nome: "Manjerona", cientifico: "Origanum majorana", categoria: "Aromática", icone: "🌿", epoca: "primavera (viveiro)", cicloDias: 70, espacamento: "30 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "10–20 dias a 18–22°C", colheita: "antes da floração", amigas: "Tomate, pimento, couves", inimigas: "—", problemas: "Geadas matam-na: protege ou renova todos os anos.", dicas: "Prima doce do orégão, mais delicada: folhas para carnes, ovos e molhos mediterrânicos." },
  { nome: "Segurelha-de-inverno", cientifico: "Satureja montana", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "35 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "contínua", amigas: "Feijão, cebola, couves", inimigas: "—", problemas: "Quase nenhuns: é a segurelha mais rústica das duas.", dicas: "A 'savorée' dos feijões portugueses: subarbusto perene que dura anos no canteiro." },
  { nome: "Hissopo", cientifico: "Hyssopus officinalis", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C", colheita: "primavera–verão (folhas/flores)", amigas: "Couves, vinha, fruteiras", inimigas: "—", problemas: "Evita doses grandes na gravidez (óleo essencial).", dicas: "Erva bíblica de limpeza: flores azuis em espiga que as abelhas adoram." },
  { nome: "Santolina", cientifico: "Santolina chamaecyparissus", categoria: "Aromática", icone: "🌼", epoca: "primavera (estacas)", cicloDias: 0, espacamento: "50 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "difícil; usa estacas", colheita: "primavera–verão (ramos)", amigas: "Lavanda, alecrim, tomilho", inimigas: "—", problemas: "Apodrece em solos argilosos e húmidos.", dicas: "Bolas cinzento-prateadas de pousio mediterrânico: bordaduras e repelente de traças." },
  { nome: "Nepeta", cientifico: "Nepeta mussinii", categoria: "Flor", icone: "🪻", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "primavera–verão (flores)", amigas: "Rosas, lavanda, couves", inimigas: "—", problemas: "Gatos excitam-se com ela (catnip primo).", dicas: "Manchas azuis lavanda que só param quando o frio chega: bordadura imbatível." },
  { nome: "Verbena", cientifico: "Verbena bonariensis", categoria: "Flor", icone: "🌺", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Verbenaceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 18–22°C", colheita: "verão–outono (flores)", amigas: "Rosas, gramíneas ornamentais", inimigas: "—", problemas: "Ressemeia-se com entusiasmo.", dicas: "Candelabros roxos altos que flutuam sobre o canteiro e enchem-se de borboletas." },
  { nome: "Sálvia-azul", cientifico: "Salvia farinacea", categoria: "Flor", icone: "🪻", epoca: "fev–abr (viveiro)", cicloDias: 90, espacamento: "35 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Anual (cultivado)", germinacao: "14–21 dias a 20–22°C", colheita: "verão–outono (flores)", amigas: "Rosas, couves, tomate", inimigas: "—", problemas: "Geadas cortam-na; oídio em tempo húmido.", dicas: "Espigas azuis de farinha prateada: cor consistente até às primeiras geadas." },
  { nome: "Agastache", cientifico: "Agastache foeniculum", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "45 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "verão (folhas/flores)", amigas: "Couves, fruteiras, lavanda", inimigas: "—", problemas: "Vida curta (2–3 anos): deixa auto-sementeira.", dicas: "Hissopo-anis com espigas lilás: chá delicioso e festa para abelhas até ao outono." },
  { nome: "Monarda", cientifico: "Monarda didyma", categoria: "Flor", icone: "🌺", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "45 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C", colheita: "verão (flores/folhas)", amigas: "Tomate, couves, bergamota de chá", inimigas: "—", problemas: "Oídio quase garantido com humidade — areja bem.", dicas: "A bergamota de Oswego: cabeças vermelhas de fogos e chá com sabor a Earl Grey." },
  { nome: "Alisso-marítimo", cientifico: "Lobularia maritima", categoria: "Flor", icone: "🌼", epoca: "fev–mai e set", cicloDias: 60, espacamento: "25 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "7–14 dias a 18–22°C (precisa de luz)", colheita: "primavera–outono (flores)", amigas: "Couves, tomate, fruteiras jovens", inimigas: "—", problemas: "Quase nenhuns; floresce até ao frio.", dicas: "Manchas brancas de mel nas bordas dos canteiros: atrai hoverflies que comem pulgões." },
];

/* Nona remessa — 33 típicas de Portugal (brassicas, leguminosas, silvestres e fruteiras). */
const PLANTAS_WIKI_LOTE9 = [
  { nome: "Rúcula-brava", cientifico: "Diplotaxis tenuifolia", categoria: "Folha", icone: "🍃", epoca: "fev–set", cicloDias: 40, espacamento: "20 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Perene", germinacao: "5–10 dias a 18–22°C", colheita: "contínua", amigas: "Cenoura, cebola, ervilha", inimigas: "Morango", problemas: "Altica em tempo seco; picante demais se colhida tarde.", dicas: "Prima selvagem da rúcula, mais picante e perene: bordas de canteiro com sabor forte." },
  { nome: "Agrião-de-terra", cientifico: "Barbarea verna", categoria: "Folha", icone: "🌿", epoca: "fev–mai e ago–set", cicloDias: 50, espacamento: "15 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "contínua (folhas jovens)", amigas: "Alface, cenoura, cebola", inimigas: "Morango", problemas: "Espiga depressa com calor.", dicas: "O 'agrião de jardim' de inverno, parente do agrião de água mas sem precisar de charco." },
  { nome: "Masturço", cientifico: "Lepidium sativum", categoria: "Folha", icone: "🌱", epoca: "todo o ano (escalonado)", cicloDias: 15, espacamento: "5 cm", profundidade: "0,3 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "3–7 dias a 18–22°C", colheita: "1–2 semanas após semear", amigas: "Quase todas (cresce em qualquer canto)", inimigas: "—", problemas: "Quase nenhuns: é dos verdes mais rápidos que há.", dicas: "Microgreens clássicos de tabuleiro de janela: corta com tesoura aos 10 dias, sabor a mostarda." },
  { nome: "Tomatillo", cientifico: "Physalis philadelphica", categoria: "Fruto", icone: "🍈", epoca: "fev–abr (viveiro)", cicloDias: 90, espacamento: "60 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "14–21 dias a 20–25°C", colheita: "verão–outono (frutos no cálice)", amigas: "Tomate, pimento, manjericão", inimigas: "Ervilha, funcho", problemas: "Besouro-da-batata também o adora; polinização cruzada ajuda.", dicas: "O tomate verde mexicano da salsa verde: colhe quando o cálice estala e fica castanho." },
  { nome: "Lulo", cientifico: "Solanum quitoense", categoria: "Fruta", icone: "🍊", epoca: "primavera (viveiro)", cicloDias: 0, espacamento: "150 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Difícil", familia: "Solanaceae", tipoCiclo: "Perene", germinacao: "20–40 dias a 20–25°C", colheita: "a partir do 2.º ano", amigas: "Maracujá, tamarilho", inimigas: "Tomate, batata (mesma família)", problemas: "Geadas matam-no; em Portugal continental só em estufa.", dicas: "A laranja-de-quito dos Andes: sumo lendário, curiosidade para estufas da Madeira." },
  { nome: "Pepino-japonês", cientifico: "Cucumis sativus var. japonicus", categoria: "Fruto", icone: "🥒", epoca: "abr–mai (direta)", cicloDias: 65, espacamento: "50 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Fácil", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 20–25°C", colheita: "verão", amigas: "Milho, ervilha, feijão-verde, girassol", inimigas: "Batata, ervas aromáticas fortes", problemas: "Oídio no fim do verão; amarga sem água regular.", dicas: "Longo, fino e quase sem sementes: o pepino de sushi, colhe-se com 20–25 cm." },
  { nome: "Cidra", cientifico: "Citrullus lanatus var. citroides", categoria: "Fruto", icone: "🍈", epoca: "abr–mai (direta)", cicloDias: 100, espacamento: "120 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 22–28°C", colheita: "outono (frutos duros)", amigas: "Milho, feijão-verde, girassol", inimigas: "Batata", problemas: "Polpa aguada e dura: não se come crua.", dicas: "A melancia-de-doce alentejana: o fruto da cidra-doce de fio, patrimônio de outono." },
  { nome: "Melão-de-inverno", cientifico: "Benincasa hispida", categoria: "Fruto", icone: "🍈", epoca: "abr–mai (direta)", cicloDias: 110, espacamento: "100 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Cucurbitaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 20–25°C", colheita: "outono (casca cerosa dura)", amigas: "Milho, feijão-verde", inimigas: "Batata", problemas: "Precisa de calor longo para amadurecer em Portugal.", dicas: "A cabaça-de-cera asiática que aguenta o inverno inteiro na despensa, quase um ano." },
  { nome: "Tremoço-amarelo", cientifico: "Lupinus luteus", categoria: "Leguminosa", icone: "🌼", epoca: "out–nov e fev–mar", cicloDias: 100, espacamento: "20 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 15–20°C", colheita: "primavera–verão (grão seco)", amigas: "Batata, cereais, couves", inimigas: "Alho, cebola", problemas: "Grão amargo/toxico sem demolha prolongada.", dicas: "Adubo verde amarelo-florido dos solos pobres do sul: semeia denso e corta à floração." },
  { nome: "Serradela", cientifico: "Ornithopus sativus", categoria: "Leguminosa", icone: "🌿", epoca: "primavera e outono", cicloDias: 80, espacamento: "10 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 15–20°C", colheita: "corta à floração (adubo verde)", amigas: "Batata, centeio, aveia", inimigas: "—", problemas: "Quase nenhuns em solos ácidos e pobres.", dicas: "A leguminosa tapete dos solos arenosos portugueses: fixa azoto onde pouco mais vinga." },
  { nome: "Cornichão", cientifico: "Lotus corniculatus", categoria: "Folha", icone: "🌼", epoca: "primavera", cicloDias: 0, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "contínua (folhas novas)", amigas: "Quase todas (cobertura viva)", inimigas: "—", problemas: "Alastra lentamente em solos húmidos.", dicas: "Pé-de-galinha das pastagens: tapete rasteiro que fixa azoto e atrai abelhas o verão todo." },
  { nome: "Trevo-branco", cientifico: "Trifolium repens", categoria: "Folha", icone: "☘️", epoca: "primavera e outono", cicloDias: 0, espacamento: "20 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Perene", germinacao: "7–14 dias a 18–22°C", colheita: "contínua (cobertura)", amigas: "Gramíneas, hortícolas (mulch vivo)", inimigas: "—", problemas: "Pode competir por água em verões secos extremos.", dicas: "O relvado que se semeia sozinho: flores comestíveis em saladas e azoto grátis nas entrelinhas." },
  { nome: "Alexandre", cientifico: "Smyrnium olusatrum", categoria: "Folha", icone: "🌿", epoca: "set–out e primavera", cicloDias: 0, espacamento: "50 cm", profundidade: "1 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Apiaceae", tipoCiclo: "Perene", germinacao: "lenta e irregular (estratificar)", colheita: "primavera–verão (folhas/talos)", amigas: "Couves, cebola, beterraba", inimigas: "—", problemas: "Germinação difícil; dispensa-se por divisão.", dicas: "O 'salsão dos romanos' medieval: talos de aipo e folhas de salsa num só pé perene." },
  { nome: "Levístico", cientifico: "Levisticum officinale", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "60 cm", profundidade: "1 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Apiaceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 18–22°C", colheita: "contínua (folhas)", amigas: "Tomate, couves, feijão", inimigas: "—", problemas: "Planta grande: sombreia vizinhas baixas.", dicas: "Sabor a aipo concentrado num canto do jardim: a erva secreta de muitos ensopados." },
  { nome: "Angélica", cientifico: "Angelica archangelica", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "80 cm", profundidade: "0,5 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Média", familia: "Apiaceae", tipoCiclo: "Bianual", germinacao: "20–30 dias a 15–20°C (sementes frescas)", colheita: "primavera–verão (talos/raízes 2.º ano)", amigas: "Ruibarbo, hortelã, fruteiras", inimigas: "—", problemas: "Morrer após florir no 2.º ano (monocárpica).", dicas: "Talos cristalizados são iguaria antiga: planta grande e húmida junto a tanques." },
  { nome: "Aspérula", cientifico: "Galium odoratum", categoria: "Aromática", icone: "🌼", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Rubiaceae", tipoCiclo: "Perene", germinacao: "estratificação fria; divisão melhor", colheita: "primavera (partes aéreas)", amigas: "Fruteiras da floresta, sombra de árvores", inimigas: "—", problemas: "Quase nenhuns em sombra fresca.", dicas: "A erva do Maibowle alemão: seca cheira a feno novo e baunilha, cobertura de sombra linda." },
  { nome: "Calaminta", cientifico: "Clinopodium nepeta", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 18–22°C", colheita: "contínua", amigas: "Tomilho, lavanda, couves", inimigas: "—", problemas: "Auto-semeia com alegria em solos secos.", dicas: "Menta-pimenta dos pobres mediterrânicos: flores em nuvem apreciada pelas abelhas." },
  { nome: "Hortelã-aquática", cientifico: "Mentha aquatica", categoria: "Aromática", icone: "🍃", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "50 cm", profundidade: "2 cm (rasa)", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "divisão de estolões", colheita: "contínua", amigas: "Couves, tomate junto a água", inimigas: "Salsa (tradição)", problemas: "Alastra em solos húmidos: contém em vaso enterrado.", dicas: "A mentha dos ribeiros portugueses: chá fresco junto a qualquer ponto de água da horta." },
  { nome: "Sálvia-ornamental", cientifico: "Salvia nemorosa", categoria: "Flor", icone: "🪻", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C", colheita: "verão–outono (flores)", amigas: "Rosas, lavanda, couves", inimigas: "—", problemas: "Oídio com humidade no verão.", dicas: "Espigas roxas de longa duração massacradas de abelhas: corta a 1/3 após flora para repetir." },
  { nome: "Salva-esclarea", cientifico: "Salvia sclarea", categoria: "Aromática", icone: "🌸", epoca: "primavera", cicloDias: 0, espacamento: "50 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Bianual", germinacao: "14–21 dias a 18–22°C", colheita: "verão (folhas/flores)", amigas: "Tomate, couves, fruteiras", inimigas: "—", problemas: "Vida curta (2 anos): deixa ressemear para renovar.", dicas: "Óleo essencial de salva com nota de noz-moscada para vinhos e perfumes caseiros." },
  { nome: "Consolda", cientifico: "Symphytum officinale", categoria: "Aromática", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "60 cm", profundidade: "5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Boraginaceae", tipoCiclo: "Perene", germinacao: "divisão de raízes", colheita: "contínua (folhas para adubo/chá externo)", amigas: "Quase todas (mulch e adubo líquido)", inimigas: "—", problemas: "Ingestão prolongada desaconselhada; usa como adubo verde.", dicas: "A 'knitbone' dos hortelões: folhas no balde viram o melhor fertilizante orgânica caseiro." },
  { nome: "Abrunheiro", cientifico: "Prunus spinosa", categoria: "Fruta", icone: "🫐", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "250 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "estratificação longa; usa mudas", colheita: "outono (após geada, mais doces)", amigas: "Espinhal, sabugueiro", inimigas: "Couves em excesso (pulgões)", problemas: "Espinhos agressivos na poda: luvas grossas.", dicas: "As abrunhas do pacharan e das compotas antigas: sebes vivas e fruta de outono." },
  { nome: "Espinheiro-alvar", cientifico: "Crataegus monogyna", categoria: "Fruta", icone: "🍒", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "300 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "estratificação muito longa; usa mudas", colheita: "outono (bagas vermelhas)", amigas: "Sabugueiro, roseira-brava", inimigas: "—", problemas: "Espinhos fortes; crescimento lento inicial.", dicas: "O pilriteiro das sebes portuguesas: geleia de bagas e coração protegido pela tradição." },
  { nome: "Roseira-brava", cientifico: "Rosa canina", categoria: "Fruta", icone: "🌺", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "200 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "muito lenta; usa mudas", colheita: "outono (cinorrodões)", amigas: "Espinheiro-alvar, sabugueiro", inimigas: "—", problemas: "Espinhos; flores só uma vez por ano.", dicas: "Bagos de vitamina C para compotas de inverno: a rosa silvestre dos baldios." },
  { nome: "Sorveira", cientifico: "Sorbus domestica", categoria: "Fruta", icone: "🍐", epoca: "primavera (enxertia)", cicloDias: 0, espacamento: "500 cm", profundidade: "5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "não semear fiel; usa enxertia", colheita: "outono (bletted/fermentados)", amigas: "Macieira, pereia, marmeleiro", inimigas: "—", problemas: "Produção só após 8–15 anos; árvore para netos.", dicas: "Árvore lendária dos pomares antigos: frutos comiam-se 'podres' (sobremaduros) no palheiro." },
  { nome: "Tramazeira", cientifico: "Sorbus aucuparia", categoria: "Fruta", icone: "🔴", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "350 cm", profundidade: "3 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "estratificação; usa mudas", colheita: "outono (bagas cozidas)", amigas: "Freixo, bétula, vacínio", inimigas: "—", problemas: "Bagas cruas são adstringentes: cozinhar sempre.", dicas: "Cachos vermelhos de outono nas serras do norte: geleia ácida e pão de sorveira tradicional." },
  { nome: "Cabeludinha", cientifico: "Myrciaria glazioviana", categoria: "Fruta", icone: "🍒", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "250 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Myrtaceae", tipoCiclo: "Perene", germinacao: "sementes frescas", colheita: "primavera–verão", amigas: "Pitanga, jabuticaba, araçá", inimigas: "—", problemas: "Frutos frágeis: colhe e come no dia.", dicas: "Cerejinha peluda brasileira cada vez mais comum nos quintais do sul de Portugal." },
  { nome: "Cambucá", cientifico: "Plinia edulis", categoria: "Fruta", icone: "🫐", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "300 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Myrtaceae", tipoCiclo: "Perene", germinacao: "sementes frescas", colheita: "inverno–primavera", amigas: "Jabuticaba, grumixama, pitanga", inimigas: "—", problemas: "Crescimento inicial lento; geadas jovens.", dicas: "Prima gorda da jabuticaba: bagas negras e doces direto do tronco." },
  { nome: "Queiró", cientifico: "Erica arborea", categoria: "Flor", icone: "🌸", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "150 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Ericaceae", tipoCiclo: "Perene", germinacao: "difícil; usa mudas", colheita: "inverno–primavera (flores/mel)", amigas: "Urze, vacínio, mirtilo", inimigas: "—", problemas: "Solos calcários demais amarelam-no.", dicas: "A urze-arbórea dos matos portugueses: mel de queiró e raiz para cachimbos antigos." },
  { nome: "Urze", cientifico: "Calluna vulgaris", categoria: "Flor", icone: "🟣", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "40 cm", profundidade: "0,2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Ericaceae", tipoCiclo: "Perene", germinacao: "difícil; usa mudas/divisão", colheita: "fim verão–outono (flores)", amigas: "Queiró, vacínio, mirtilo", inimigas: "—", problemas: "Solos ácidos/pobres são o seu forte; adubo a mais prejudica.", dicas: "Tapete roxo dos baldios em agosto: mel de urze e cobertura viva para solos difíceis." },
  { nome: "Murta", cientifico: "Myrtus communis", categoria: "Fruta", icone: "🫐", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "200 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Myrtaceae", tipoCiclo: "Perene", germinacao: "difícil; usa mudas/estacas", colheita: "outono (bagas)", amigas: "Louro, alecrim, oliveira", inimigas: "—", problemas: "Crescimento inicial lento.", dicas: "Arbusto mediterrânico de bagas para licores e tempero de carnes há 2 mil anos." },
  { nome: "Aroeira", cientifico: "Pistacia lentiscus", categoria: "Aromática", icone: "🌿", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "250 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Anacardiaceae", tipoCiclo: "Perene", germinacao: "difícil; usa mudas", colheita: "contínua (folhas/resina)", amigas: "Oliveira, amendoeira, alecrim", inimigas: "—", problemas: "Seiva pode irritar peles sensíveis.", dicas: "O lentisco dos matos do sul: resina de mástique e sebe sempre-verde resistente à seca." },
  { nome: "Tomilho-bravo", cientifico: "Thymus serpyllum", categoria: "Aromática", icone: "🌿", epoca: "primavera", cicloDias: 0, espacamento: "30 cm", profundidade: "0,2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C (precisa de luz)", colheita: "contínua", amigas: "Couves, morango, tomate (tapete vivo)", inimigas: "—", problemas: "Apodrece em solos encharcados no inverno.", dicas: "Tapete de tomilho rastejante entre pedras e canteiros: cheiro a cada passo no jardim seco." },
];

/* Décima remessa — 33 novas (asiáticas, PANC costeiras, aromáticas e flores de varanda). */
const PLANTAS_WIKI_LOTE10 = [
  { nome: "Rúcula-brava", cientifico: "Diplotaxis tenuifolia", categoria: "Folha", icone: "🍃", epoca: "fev–set", cicloDias: 40, espacamento: "20 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Perene", germinacao: "5–10 dias a 18–22°C", colheita: "contínua", amigas: "Cenoura, cebola, ervilha", inimigas: "Morango", problemas: "Altica em tempo seco; espiga com calor.", dicas: "Prima selvagem e perene da rúcula, picante a sério: corta as folhas e ela volta." },
  { nome: "Agrião-de-terra", cientifico: "Barbarea verna", categoria: "Folha", icone: "🌿", epoca: "fev–mai e ago–set", cicloDias: 50, espacamento: "15 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "outono–primavera", amigas: "Alface, cenoura, cebola", inimigas: "Morango", problemas: "Espiga depressa com calor.", dicas: "O agrião de jardim que não precisa de água corrente: sabor a agrião de ribeiro, sem o charco." },
  { nome: "Masturço", cientifico: "Lepidium sativum", categoria: "Folha", icone: "🌱", epoca: "todo o ano (escalonado)", cicloDias: 15, espacamento: "5 cm", profundidade: "0,3 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "3–7 dias a 18–22°C", colheita: "1–2 semanas após semear", amigas: "Quase todas (microgreens de janela)", inimigas: "—", problemas: "Bolores em tabuleiros sem ventilação; semeia fino.", dicas: "Microgreens clássicos de tabuleiro: corta aos 10 dias, picante de mostarda instantâneo." },
  { nome: "Choy sum", cientifico: "Brassica rapa subsp. parachinensis", categoria: "Folha", icone: "🥬", epoca: "mar–ago", cicloDias: 50, espacamento: "20 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Alta", dificuldade: "Fácil", familia: "Brassicaceae", tipoCiclo: "Anual", germinacao: "5–10 dias a 18–22°C", colheita: "contínua (hastes florais)", amigas: "Cenoura, cebola, ervilha", inimigas: "Morango, tomate", problemas: "Altica e pulgões em tempo seco.", dicas: "A flor-de-couve chinesa dos salteados: colhe os rebentos florais tenros como o gai lan." },
  { nome: "Chicória-de-Bruxelas", cientifico: "Cichorium intybus var. foliosum", categoria: "Folha", icone: "🥗", epoca: "mai–jun (raízes)", cicloDias: 0, espacamento: "10 cm", profundidade: "1 cm", sol: "Sol pleno (forçada no escuro)", agua: "Moderada", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Bianual", germinacao: "7–14 dias a 18–22°C", colheita: "inverno (chicons forçados)", amigas: "Cenoura, cebola, ervilha", inimigas: "—", problemas: "A luz verdeia e amarga os chicons.", dicas: "Cresce primeiro as raízes no verão e força-as no escuro, no inverno, em caixas com areia." },
  { nome: "Ervilha-de-quebrar", cientifico: "Pisum sativum", categoria: "Leguminosa", icone: "🫛", epoca: "fev–mar e out", cicloDias: 70, espacamento: "8 cm", profundidade: "3 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Fabaceae", tipoCiclo: "Anual", germinacao: "7–14 dias a 15–20°C", colheita: "primavera (grão debulhado)", amigas: "Cenoura, rabanete, pepino", inimigas: "Alho, cebola, cebolinho", problemas: "Pulgões e oídio na primavera.", dicas: "A ervilha clássica de debulhar à mão: vagens cheias de manhã cedo, bem doces." },
  { nome: "Pimento-padrón", cientifico: "Capsicum annuum 'Padrón'", categoria: "Fruto", icone: "🫑", epoca: "fev–abr (viveiro)", cicloDias: 75, espacamento: "45 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Solanaceae", tipoCiclo: "Anual", germinacao: "14–21 dias a 20–25°C", colheita: "verão (pequenos e verdes)", amigas: "Tomate, manjericão, cebola", inimigas: "Ervilha, funcho", problemas: "Alguns frutos picam por surpresa — é a regra do Padrón!", dicas: "Os pimientos de Padrón da Galiza, a 20 km de Portugal: fritos em azeite, finíssimos." },
  { nome: "Mitsuba", cientifico: "Cryptotaenia japonica", categoria: "Aromática", icone: "☘️", epoca: "mar–mai e ago–set", cicloDias: 60, espacamento: "20 cm", profundidade: "0,5 cm", sol: "Sombra / meia-sombra", agua: "Alta", dificuldade: "Média", familia: "Apiaceae", tipoCiclo: "Perene", germinacao: "difícil e irregular; estratificar no frio", colheita: "contínua (folhas)", amigas: "Couves, cebolinho, hortelã", inimigas: "—", problemas: "Detesta sol forte e calor seco.", dicas: "A salsa japonesa de sombra fresca: trifoliadas delicadas para sopas e guarnições." },
  { nome: "Udo", cientifico: "Aralia cordata", categoria: "Folha", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "80 cm", profundidade: "3 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Média", familia: "Araliaceae", tipoCiclo: "Perene", germinacao: "muito lenta; usa divisão de raízes", colheita: "primavera (rebentos branqueados)", amigas: "Samambaias de sombra, hortelã", inimigas: "—", problemas: "Demora 2–3 anos a estabelecer-se bem.", dicas: "Espargo gigante japonês: rebentos crocantes forçados no escuro como a chicória de Bruxelas." },
  { nome: "Fuki", cientifico: "Petasites japonicus", categoria: "Folha", icone: "🍃", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "80 cm", profundidade: "5 cm", sol: "Meia-sombra", agua: "Alta", dificuldade: "Média", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "principalmente vegetativa", colheita: "primavera (talos e folhas novas jovens)", amigas: "Hortelã, ruibarbo, consolda (zonas húmidas)", inimigas: "—", problemas: "Folhas grandes podem sombrear vizinhas baixas.", dicas: "O ruibarbo japonês gigante para charcos e cantos húmidos: talos azedinhos em salteado." },
  { nome: "Seri", cientifico: "Oenanthe javanica", categoria: "Folha", icone: "☘️", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "30 cm", profundidade: "2 cm", sol: "Sol / meia-sombra", agua: "Alta (vive na água)", dificuldade: "Fácil", familia: "Apiaceae", tipoCiclo: "Perene", germinacao: "estacas enraizadas", colheita: "contínua (talos e folhas)", amigas: "Arroz, agrião, hortelã-aquática", inimigas: "—", problemas: "Alastra em águas paradas; contém no tanque.", dicas: "O agrião-pimenta asiático: crocante e apimentado para salteados e sushi." },
  { nome: "Roscano", cientifico: "Salsola soda", categoria: "Folha", icone: "🌱", epoca: "abr–mai (direta)", cicloDias: 60, espacamento: "20 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada (salina tolera)", dificuldade: "Média", familia: "Amaranthaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 18–22°C", colheita: "verão (pontas tenras)", amigas: "Tomate, cenoura, cebola", inimigas: "—", problemas: "Precisa de solo drenado; salinidade moderada ajuda.", dicas: "O agretti italiano dos solos salgados: rebentos finos verdes para salteados com alho." },
  { nome: "Planta-ostra", cientifico: "Mertensia maritima", categoria: "Folha", icone: "🦪", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Média", familia: "Boraginaceae", tipoCiclo: "Perene", germinacao: "difícil e lenta; usa mudas", colheita: "contínua (folhas)", amigas: "Couve-do-mar, salicórnia", inimigas: "—", problemas: "Detesta solos pesados e encharcados no inverno.", dicas: "Folhas azul-prateadas da costa atlântica com sabor literal a ostra fresca." },
  { nome: "Aster-marítimo", cientifico: "Tripolium pannonicum", categoria: "Folha", icone: "🪻", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm", sol: "Sol pleno", agua: "Moderada (salina tolera)", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "contínua (folhas novas)", amigas: "Salicórnia, funcho-marinho, couve-do-mar", inimigas: "—", problemas: "Quase nenhuns em solos drenados e salgados.", dicas: "A salicórnia com flores: folhas carnudas salgadas para pickles e guarnições costeiras." },
  { nome: "Menta-corsicana", cientifico: "Mentha requienii", categoria: "Aromática", icone: "🍃", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Alta", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "divisão/estolões", colheita: "contínua", amigas: "Couves, chá e sobremesas", inimigas: "Salsa (tradição)", problemas: "Desaparece com geadas fortes.", dicas: "Tapete miniatura que perfuma a cada passo: a menta dos chuveiros de jardim mediterrânico." },
  { nome: "Hortelã-maçã", cientifico: "Mentha suaveolens", categoria: "Aromática", icone: "🍎", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "50 cm", profundidade: "2 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "divisão (semente estéril)", colheita: "contínua", amigas: "Couves, tomate, alecrim", inimigas: "Salsa (tradição)", problemas: "Alastra por estolões: contém em vaso ou com barreiras.", dicas: "A hortelã frutada dos gelados antigos: folhas macias com notas de maçã e abacaxi." },
  { nome: "Erva-dos-gatos", cientifico: "Nepeta cataria", categoria: "Aromática", icone: "🐱", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Lamiaceae", tipoCiclo: "Perene", germinacao: "10–20 dias a 18–22°C", colheita: "contínua (folhas)", amigas: "Couves, tomate, lavanda", inimigas: "—", problemas: "Os gatos locais vão tratá-la como brinquedo.", dicas: "Catnip de verdade: seca as folhas para saquinhos de brincar dos gatos da horta." },
  { nome: "Cerfólio", cientifico: "Anthriscus cerefolium", categoria: "Aromática", icone: "🌿", epoca: "mar–set (escalonado)", cicloDias: 40, espacamento: "15 cm", profundidade: "0,5 cm", sol: "Meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Apiaceae", tipoCiclo: "Anual", germinacao: "10–20 dias a 15–20°C", colheita: "contínua (3–6 semanas)", amigas: "Alface, rabanete, cenoura", inimigas: "Funcho (confusão com cicuta!)", problemas: "Espiga depressa com calor; semeia escalonado.", dicas: "A erva fina francesa das fines herbes: sabor delicado a anis para saladas e frango." },
  { nome: "Mirra-doce", cientifico: "Myrrhis odorata", categoria: "Aromática", icone: "🌸", epoca: "outono (sementes)", cicloDias: 0, espacamento: "60 cm", profundidade: "1 cm", sol: "Meia-sombra", agua: "Moderada", dificuldade: "Média", familia: "Apiaceae", tipoCiclo: "Perene", germinacao: "precisa de estratificação fria", colheita: "primavera–verão (folhas/sementes)", amigas: "Hortelã, erva-cidreira (zonas frescas)", inimigas: "—", problemas: "Detesta calor seco e sul com sol forte todo o dia.", dicas: "Cicely doce dos jardins do norte: sementes com sabor a alcaçuz para licores caseiros." },
  { nome: "Abrotano", cientifico: "Artemisia abrotanum", categoria: "Aromática", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "60 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "difícil; usa estacas/divisão", colheita: "primavera–verão (ramos jovens)", amigas: "Couves, fruteiras, lavanda", inimigas: "—", problemas: "Solos encharcados matam-no no inverno.", dicas: "A 'southernwood' dos jardins antigos: cheiro a limão e cânfora, repelente tradicional." },
  { nome: "Milefólio", cientifico: "Achillea millefolium", categoria: "Flor", icone: "🌼", epoca: "primavera", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm (precisa de luz)", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C", colheita: "verão (sumidades floridas)", amigas: "Quase todas (planta companheira clássica)", inimigas: "—", problemas: "Alastra em solos ricos; em solos pobres fica compacto.", dicas: "A erva-das-feridas dos romanos: chá tradicional e cobertura florida que atrai predadores de pragas." },
  { nome: "Dedaleira", cientifico: "Digitalis purpurea", categoria: "Flor", icone: "🌺", epoca: "primavera (viveiro)", cicloDias: 0, espacamento: "40 cm", profundidade: "0,3 cm (precisa de luz)", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Plantaginaceae", tipoCiclo: "Bianual", germinacao: "14–21 dias a 18–22°C", colheita: "primavera–verão (flores, 2.º ano)", amigas: "Couves, fruteiras", inimigas: "— (não ingerir: tóxica)", problemas: "TODAS as partes são tóxicas (digoxina) — planta só ornamental, longe de saladas.", dicas: "Espirals rosadas dos bosques do norte: medicinal histórica, nunca comer." },
  { nome: "Aquilégia", cientifico: "Aquilegia vulgaris", categoria: "Flor", icone: "🌸", epoca: "primavera e outono", cicloDias: 0, espacamento: "35 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Ranunculaceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 18–22°C", colheita: "primavera–verão (flores)", amigas: "Couves, morango, fruteiras", inimigas: "—", problemas: "Ressemeia-se e hibridiza com alegria.", dicas: "Colombinas de esporões recurvados dos jardins portugueses antigos, adoradas por beija-flores." },
  { nome: "Delfínio", cientifico: "Delphinium elatum", categoria: "Flor", icone: "🪻", epoca: "primavera (viveiro)", cicloDias: 0, espacamento: "50 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Média", familia: "Ranunculaceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 18–22°C (frio ajuda)", colheita: "início verão (espigas)", amigas: "Rosas, couves, peónias", inimigas: "—", problemas: "Pulgões e oídio em tempo húmido; tutorar as espigas altas.", dicas: "Espigas azuis de 1,5 m de corte: a estrela vertical dos canteiros de verão do norte." },
  { nome: "Flox", cientifico: "Phlox paniculata", categoria: "Flor", icone: "🌸", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "45 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Polemoniaceae", tipoCiclo: "Perene", germinacao: "divisão de touceiras", colheita: "verão–outono (flores)", amigas: "Rosas, delfínio, equinácea", inimigas: "—", problemas: "Oídio branco quase todos os anos no fim do verão.", dicas: "Panículas perfumadas de verão: corta as flores secas e ela volta a florir." },
  { nome: "Rudbéquia", cientifico: "Rudbeckia fulgida", categoria: "Flor", icone: "🌼", epoca: "primavera", cicloDias: 0, espacamento: "45 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Perene", germinacao: "14–21 dias a 18–22°C", colheita: "verão–outono (flores)", amigas: "Equinácea, delfínio, sálvia-ornamental", inimigas: "—", problemas: "Quase nenhuns: das flores mais fáceis do jardim.", dicas: "Olhos-negros de ouro que as abelhas disputam: floresce meses a fio com pouca água." },
  { nome: "Campânula", cientifico: "Campanula medium", categoria: "Flor", icone: "🔔", epoca: "primavera (viveiro)", cicloDias: 0, espacamento: "35 cm", profundidade: "0,3 cm (precisa de luz)", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Campanulaceae", tipoCiclo: "Bianual", germinacao: "14–21 dias a 18–22°C", colheita: "primavera–verão do 2.º ano", amigas: "Rosas, delfínio, flox", inimigas: "—", problemas: "Lesmas adoram as mudas novas.", dicas: "Sinos azuis/rosas pendentes dos jardins da avó: semeia um ano, admira no seguinte." },
  { nome: "Cravina", cientifico: "Dianthus barbatus", categoria: "Flor", icone: "🌸", epoca: "primavera (viveiro)", cicloDias: 0, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Caryophyllaceae", tipoCiclo: "Bianual", germinacao: "10–20 dias a 18–22°C", colheita: "primavera–verão do 2.º ano", amigas: "Rosas, tomate, couves", inimigas: "—", problemas: "Ferrugem nas folhas em tempo húmido.", dicas: "O sweet-william dos ramalhetes caseiros: bolas de flores perfumadas em maio–junho." },
  { nome: "Sardinheira", cientifico: "Pelargonium zonale", categoria: "Flor", icone: "🌺", epoca: "primavera (estacas)", cicloDias: 0, espacamento: "35 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Geraniaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "estacas; semente lenta", colheita: "primavera–outono (flores)", amigas: "Tomate, vinha, rosas", inimigas: "—", problemas: "Geadas matam-na: invernar em vaso protegido.", dicas: "A rainha das varandas portuguesas: a sua presença companion ajuda a afastar lagartas do tomate." },
  { nome: "Begónia", cientifico: "Begonia × semperflorens", categoria: "Flor", icone: "🌸", epoca: "janeiro–mar (viveiro)", cicloDias: 100, espacamento: "25 cm", profundidade: "0,2 cm (precisa de luz)", sol: "Meia-sombra", agua: "Moderada", dificuldade: "Média", familia: "Begoniaceae", tipoCiclo: "Perene (anual cultivado)", germinacao: "14–28 dias a 20–22°C, à luz", colheita: "primavera–outono (flores)", amigas: "Impatiens (beijo), petúnia (sombra)", inimigas: "—", problemas: "Podridão do colo com rega nas folhas.", dicas: "Canteiros de sombra sempre floridos: beliscar pontas para plantas mais cheias." },
  { nome: "Beijo", cientifico: "Impatiens walleriana", categoria: "Flor", icone: "🌺", epoca: "fev–abr (viveiro)", cicloDias: 80, espacamento: "25 cm", profundidade: "0,3 cm (precisa de luz)", sol: "Sombra / meia-sombra", agua: "Alta", dificuldade: "Fácil", familia: "Balsaminaceae", tipoCiclo: "Anual", germinacao: "14–21 dias a 20–22°C, sem cobrir a semente", colheita: "primavera–outono (flores)", amigas: "Begónia, petúnia (canteiros de sombra)", inimigas: "—", problemas: "Míldio devastador em algumas regiões/anos (Impatiens downy mildew).", dicas: "O 'beijo' que se espalha à sombra como nenhum: cor contínua onde o sol não bate." },
  { nome: "Amelanchier", cientifico: "Amelanchier alnifolia", categoria: "Fruta", icone: "🫐", epoca: "inverno (mudas)", cicloDias: 0, espacamento: "250 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "estratificação longa; usa mudas", colheita: "início verão (bagas doces)", amigas: "Mirtilo, groselha, framboesa", inimigas: "—", problemas: "Pássaros vorazes nas bagas maduras: rede obrigatória.", dicas: "O saskatoon de sabor a amêndoa/baunilha: arbusto rústico de flores brancas precoces." },
  { nome: "Goumi", cientifico: "Elaeagnus multiflora", categoria: "Fruta", icone: "🍊", epoca: "primavera (mudas)", cicloDias: 0, espacamento: "250 cm", profundidade: "2 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Elaeagnaceae", tipoCiclo: "Perene", germinacao: "estratificação; usa mudas", colheita: "fim primavera (bagas vermelhas)", amigas: "Espinheiro-marítimo, groselha", inimigas: "—", problemas: "Bagas muito azedas cruas: ótimas em geleias.", dicas: "Cerejinha japonesa que fixa azoto como o espinheiro: fruta precoce e arbusto ornamental." },
];

/* Correção: 3 plantas novas que substituem nomes repetidos entre lotes anteriores. */
const PLANTAS_WIKI_LOTE11 = [
  { nome: "Barba-de-bode", cientifico: "Tragopogon pratensis", categoria: "Folha", icone: "🌼", epoca: "fev–mai (direta) e outono", cicloDias: 70, espacamento: "15 cm", profundidade: "1 cm", sol: "Sol pleno", agua: "Moderada", dificuldade: "Fácil", familia: "Asteraceae", tipoCiclo: "Bianual", germinacao: "10–20 dias a 18–22°C", colheita: "primavera (folhas e botões jovens)", amigas: "Cenoura, cebola, alface", inimigas: "—", problemas: "Quase nenhuns; flores de manhã cedo, fecham à tarde.", dicas: "A prima silvestre do salsifi-branco: raízes com sabor a ostra e rebentos para saltear." },
  { nome: "Pimpinela", cientifico: "Sanguisorba minor", categoria: "Folha", icone: "🍃", epoca: "primavera e outono", cicloDias: 0, espacamento: "30 cm", profundidade: "0,5 cm", sol: "Sol pleno", agua: "Baixa", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "14–28 dias a 18–22°C", colheita: "contínua (folhas jovens)", amigas: "Couves, cenoura, cebola, tomate", inimigas: "—", problemas: "Perde sabor com calor extremo pelo verão.", dicas: "Sabor a pepino e erva fresca dos prados europeus: rosetas perenes para saladas de inverno." },
  { nome: "Agrimónia", cientifico: "Agrimonia eupatoria", categoria: "Aromática", icone: "🌿", epoca: "primavera (divisão)", cicloDias: 0, espacamento: "40 cm", profundidade: "0,5 cm", sol: "Sol / meia-sombra", agua: "Moderada", dificuldade: "Fácil", familia: "Rosaceae", tipoCiclo: "Perene", germinacao: "difícil; usa divisão", colheita: "primavera–verão (sumidades floridas)", amigas: "Hortelã, erva-cidreira, fruteiras", inimigas: "—", problemas: "Quase nenhuns em solos drenados.", dicas: "Erva medicinal dos prados portugueses (té para garganta): espigas amarelas no verão." },
];

/* Informação agronómica extra (colheita/consorciação/problemas) da 1.ª remessa. */
const PLANTAS_INFO_EXTRA2 = {
  "Tomate": { colheita: "jun–out", amigas: "Manjericão, cenoura, cebola, salsa", inimigas: "Ervilha, funcho, batata", problemas: "Míldio e oídio em tempo húmido; traça do tomateiro." },
  "Pimento": { colheita: "jul–out", amigas: "Tomate, manjericão, cebola", inimigas: "Ervilha, funcho", problemas: "Pulgões, lagartas e oídio." },
  "Beringela": { colheita: "jul–out", amigas: "Pimento, feijão-verde", inimigas: "Ervilha", problemas: "Pulgões e aranhiço vermelho com calor seco." },
  "Pepino": { colheita: "jun–set", amigas: "Milho, ervilha, feijão-verde, girassol", inimigas: "Batata", problemas: "Oídio (pó branco nas folhas) e afídeos." },
  "Curgete": { colheita: "jun–set", amigas: "Milho, feijão-verde, capuchinha", inimigas: "Batata", problemas: "Oídio no fim do verão; lesmas nos frutos junto ao solo." },
  "Abóbora": { colheita: "set–nov", amigas: "Milho, feijão-verde", inimigas: "Batata", problemas: "Oídio e lesmas nos frutos em contacto com o solo." },
  "Melão": { colheita: "jul–set", amigas: "Milho, girassol, rabanete", inimigas: "Batata", problemas: "Oídio e afídeos; apodrece se ficar sobre solo húmido." },
  "Melancia": { colheita: "jul–set", amigas: "Milho, capuchinha", inimigas: "Batata", problemas: "Oídio, afídeos e fusariose em solos pesados." },
  "Feijão-verde": { colheita: "jun–out", amigas: "Milho, cenoura, segurelha", inimigas: "Alho, cebola, funcho", problemas: "Pulgões e antracnose em tempo húmido." },
  "Ervilha": { colheita: "abr–jun", amigas: "Cenoura, rabanete, pepino", inimigas: "Alho, cebola, cebolinho", problemas: "Pulgões e oídio na primavera." },
  "Fava": { colheita: "abr–jun", amigas: "Milho, batata, couves", inimigas: "Alho, cebola", problemas: "Pulgão-preto nas pontas dos caules (belisca-as!)." },
  "Alface": { colheita: "contínua", amigas: "Cenoura, rabanete, cebola", inimigas: "Salsa (tradição)", problemas: "Lesmas e míldio em tempo húmido." },
  "Espinafre": { colheita: "out–primavera", amigas: "Ervilha, feijão-verde, morango", inimigas: "—", problemas: "Míldio e lesmas; espiga depressa com calor." },
  "Couve": { colheita: "out–inverno", amigas: "Cebola, beterraba, hortelã", inimigas: "Morango, tomate, feijão-verde", problemas: "Lagarta-da-couve e pulgões." },
  "Couve-flor": { colheita: "out–inverno", amigas: "Beterraba, cebola, feijão-verde", inimigas: "Morango, tomate, feijão-verde", problemas: "Lagarta e hérnia das couves em solos ácidos." },
  "Brócolo": { colheita: "out–primavera", amigas: "Beterraba, cebola, alecrim", inimigas: "Morango, tomate, feijão-verde", problemas: "Lagarta-da-couve e pulgões; floresce se faltar água." },
  "Repolho": { colheita: "out–inverno", amigas: "Beterraba, cebola, hortelã", inimigas: "Morango, tomate, feijão-verde", problemas: "Lagarta e hérnia das couves." },
  "Acelga": { colheita: "contínua", amigas: "Cebola, couves, feijão-verde", inimigas: "—", problemas: "Lesmas e cercosporiose (manchas nas folhas)." },
  "Cenoura": { colheita: "verão–outono", amigas: "Cebola, alface, tomate", inimigas: "Endro", problemas: "Mosca-da-cenoura (usa rede ou consociação com cebola)." },
  "Beterraba": { colheita: "verão–outono", amigas: "Cebola, couves, alface", inimigas: "Feijão-verde", problemas: "Cercosporiose (manchas circulares nas folhas)." },
  "Rabanete": { colheita: "contínua (escalonado)", amigas: "Ervilha, alface, cenoura", inimigas: "—", problemas: "Altica (furinhos nas folhas) em tempo seco." },
  "Nabo": { colheita: "out–inverno", amigas: "Ervilha, hortelã", inimigas: "—", problemas: "Hérnia das couves em solos ácidos e húmidos." },
  "Cebola": { colheita: "jun–jul", amigas: "Cenoura, beterraba, alface", inimigas: "Ervilha, feijão-verde, fava", problemas: "Míldio em tempo húmido e mosca-da-cebola." },
  "Alho": { colheita: "jun–jul", amigas: "Morango, tomate, cenoura", inimigas: "Ervilha, feijão-verde, fava", problemas: "Ferrugem nas folhas e podridão branca (grave)." },
  "Batata": { colheita: "jun–ago", amigas: "Feijão-verde, milho, couves", inimigas: "Tomate, pepino, abóbora", problemas: "Míldio (fatal em tempo húmido — rega ao pé, não nas folhas) e escaravelho." },
  "Batata-doce": { colheita: "out–nov", amigas: "Milho, feijão-verde", inimigas: "—", problemas: "Gorgulho-da-batata-doce em solos secos." },
  "Salsa": { colheita: "contínua", amigas: "Tomate, cenoura, espargo", inimigas: "Alface (tradição)", problemas: "Septoriose (manchas claras nas folhas) com humidade." },
  "Coentros": { colheita: "contínua (folhas) / verão (sementes)", amigas: "Ervilha, espinafre, batata", inimigas: "Funcho", problemas: "Pulgões; floresce depressa com calor." },
  "Manjericão": { colheita: "verão (contínua)", amigas: "Tomate, pimento, alface", inimigas: "Rúcula, arruda", problemas: "Míldio em tempo húmido e frio; não tolera geada." },
  "Hortelã": { colheita: "contínua", amigas: "Couves, tomate", inimigas: "Salsa (tradição)", problemas: "Ferrugem (folhas com pontos laranja) e pulgões." },
  "Alecrim": { colheita: "contínua", amigas: "Couves, cenoura, sálvia", inimigas: "Funcho, hortelã", problemas: "Podridão das raízes em solo encharcado." },
  "Tomilho": { colheita: "contínua", amigas: "Couves, morango, alecrim", inimigas: "—", problemas: "Apodrece com excesso de água no inverno." },
  "Morango": { colheita: "mai–jun (e outono nas remontantes)", amigas: "Alface, feijão-verde, espinafre, borragem", inimigas: "Couves, tomate", problemas: "Botrytis (bolor cinzento nos frutos) em tempo húmido." },
  "Piri-piri": { colheita: "ago–out", amigas: "Tomate, manjericão, cebola", inimigas: "Ervilha, funcho", problemas: "Pulgões e oídio; podridão apical por rega irregular." },
  "Milho": { colheita: "jul–set", amigas: "Feijão-verde, abóbora (Três Irmãs), pepino", inimigas: "Tomate", problemas: "Lagarta-do-milho e afídeos; praganas competem por água." },
  "Girassol": { colheita: "ago–set (sementes)", amigas: "Pepino, milho, abóbora", inimigas: "Batata", problemas: "Pássaros nas sementes maduras; oídio tardio." },
};

const RepositorioPlantas = {
  listar: () => IDBWrapper.getAll(STORE_PLANTAS, "nome"),
  obter: (id) => IDBWrapper.getById(STORE_PLANTAS, Number(id)),
  criar: (planta) =>
    IDBWrapper.add(STORE_PLANTAS, {
      ...planta,
      cicloDias: Number(planta.cicloDias) || 0,
      topicoId: planta.topicoId ? Number(planta.topicoId) : null,
      categoriaId: planta.categoriaId ? Number(planta.categoriaId) : null,
      origem: planta.origem || "utilizador",
      criadoEm: agora(),
      atualizadoEm: agora(),
    }),
  atualizar: (id, dados) =>
    IDBWrapper.put(STORE_PLANTAS, { ...dados, id: Number(id), atualizadoEm: agora() }),
  eliminar: (id) => IDBWrapper.delete(STORE_PLANTAS, Number(id)),
};

/* Insere as plantas do catálogo que ainda não existam (por nome). */
async function semearPlantasEmFalta(lista) {
  const existentes = await RepositorioPlantas.listar();
  const nomes = new Set(existentes.map((p) => p.nome));
  let inseridas = 0;
  for (const planta of lista) {
    if (!nomes.has(planta.nome)) {
      await RepositorioPlantas.criar({ ...planta, origem: planta.origem || "base" });
      inseridas++;
    }
  }
  return inseridas;
}

/* Preenche os campos agronómicos em falta nas plantas base já guardadas
   (sem nunca sobrescrever valores existentes, ex.: edições do utilizador). */
async function atualizarInfoBaseEmFalta() {
  const mapa = new Map();
  for (const [nome, extra] of Object.entries(PLANTAS_INFO_EXTRA)) mapa.set(nome, { ...extra });
  for (const [nome, extra] of Object.entries(PLANTAS_INFO_EXTRA2)) {
    mapa.set(nome, { ...(mapa.get(nome) || {}), ...extra });
  }
  for (const p of PLANTAS_WIKI_LOTE2) {
    mapa.set(p.nome, {
      familia: p.familia,
      tipoCiclo: p.tipoCiclo,
      germinacao: p.germinacao,
      colheita: p.colheita,
      amigas: p.amigas,
      inimigas: p.inimigas,
      problemas: p.problemas,
    });
  }
  for (const p of PLANTAS_WIKI_LOTE3) {
    mapa.set(p.nome, {
      familia: p.familia,
      tipoCiclo: p.tipoCiclo,
      germinacao: p.germinacao,
      colheita: p.colheita,
      amigas: p.amigas,
      inimigas: p.inimigas,
      problemas: p.problemas,
    });
  }
  for (const p of PLANTAS_WIKI_LOTE4) {
    mapa.set(p.nome, {
      familia: p.familia,
      tipoCiclo: p.tipoCiclo,
      germinacao: p.germinacao,
      colheita: p.colheita,
      amigas: p.amigas,
      inimigas: p.inimigas,
      problemas: p.problemas,
    });
  }
  for (const p of PLANTAS_WIKI_LOTE5) {
    mapa.set(p.nome, {
      familia: p.familia,
      tipoCiclo: p.tipoCiclo,
      germinacao: p.germinacao,
      colheita: p.colheita,
      amigas: p.amigas,
      inimigas: p.inimigas,
      problemas: p.problemas,
    });
  }
  for (const p of PLANTAS_WIKI_LOTE6) {
    mapa.set(p.nome, {
      familia: p.familia,
      tipoCiclo: p.tipoCiclo,
      germinacao: p.germinacao,
      colheita: p.colheita,
      amigas: p.amigas,
      inimigas: p.inimigas,
      problemas: p.problemas,
    });
  }
  for (const p of PLANTAS_WIKI_LOTE7) {
    mapa.set(p.nome, {
      familia: p.familia,
      tipoCiclo: p.tipoCiclo,
      germinacao: p.germinacao,
      colheita: p.colheita,
      amigas: p.amigas,
      inimigas: p.inimigas,
      problemas: p.problemas,
    });
  }
  for (const p of PLANTAS_WIKI_LOTE8) {
    mapa.set(p.nome, {
      familia: p.familia,
      tipoCiclo: p.tipoCiclo,
      germinacao: p.germinacao,
      colheita: p.colheita,
      amigas: p.amigas,
      inimigas: p.inimigas,
      problemas: p.problemas,
    });
  }
  for (const p of PLANTAS_WIKI_LOTE9) {
    mapa.set(p.nome, {
      familia: p.familia,
      tipoCiclo: p.tipoCiclo,
      germinacao: p.germinacao,
      colheita: p.colheita,
      amigas: p.amigas,
      inimigas: p.inimigas,
      problemas: p.problemas,
    });
  }
  for (const p of PLANTAS_WIKI_LOTE10) {
    mapa.set(p.nome, {
      familia: p.familia,
      tipoCiclo: p.tipoCiclo,
      germinacao: p.germinacao,
      colheita: p.colheita,
      amigas: p.amigas,
      inimigas: p.inimigas,
      problemas: p.problemas,
    });
  }
  for (const p of PLANTAS_WIKI_LOTE11) {
    mapa.set(p.nome, {
      familia: p.familia,
      tipoCiclo: p.tipoCiclo,
      germinacao: p.germinacao,
      colheita: p.colheita,
      amigas: p.amigas,
      inimigas: p.inimigas,
      problemas: p.problemas,
    });
  }

  const campos = ["familia", "tipoCiclo", "germinacao", "colheita", "amigas", "inimigas", "problemas"];
  const plantas = await RepositorioPlantas.listar();
  for (const planta of plantas) {
    if (planta.origem !== "base") continue;
    const extra = mapa.get(planta.nome);
    if (!extra) continue;
    const correcao = {};
    for (const campo of campos) {
      if (!planta[campo] && extra[campo]) correcao[campo] = extra[campo];
    }
    if (Object.keys(correcao).length) {
      await RepositorioPlantas.atualizar(planta.id, { ...planta, ...correcao });
    }
  }
}

/* Semeia o catálogo base uma única vez por lote (marca na meta para não
   repôr plantas que apagues); reutiliza a meta do último backup. */
async function garantirPlantasBase() {
  const meta = (await IDBWrapper.getMeta()) || {};
  if (!meta.plantasSemeadas) {
    await semearPlantasEmFalta(PLANTAS_WIKI);
  }
  if (!meta.wikiLote2Semeado) {
    await semearPlantasEmFalta(PLANTAS_WIKI_LOTE2);
  }
  if (!meta.wikiLote3Semeado) {
    await semearPlantasEmFalta(PLANTAS_WIKI_LOTE3);
  }
  if (!meta.wikiLote4Semeado) {
    await semearPlantasEmFalta(PLANTAS_WIKI_LOTE4);
  }
  if (!meta.wikiLote5Semeado) {
    await semearPlantasEmFalta(PLANTAS_WIKI_LOTE5);
  }
  if (!meta.wikiLote6Semeado) {
    await semearPlantasEmFalta(PLANTAS_WIKI_LOTE6);
  }
  if (!meta.wikiLote7Semeado) {
    await semearPlantasEmFalta(PLANTAS_WIKI_LOTE7);
  }
  if (!meta.wikiLote8Semeado) {
    await semearPlantasEmFalta(PLANTAS_WIKI_LOTE8);
  }
  if (!meta.wikiLote9Semeado) {
    await semearPlantasEmFalta(PLANTAS_WIKI_LOTE9);
  }
  if (!meta.wikiLote10Semeado) {
    await semearPlantasEmFalta(PLANTAS_WIKI_LOTE10);
  }
  if (!meta.wikiLote11Semeado) {
    await semearPlantasEmFalta(PLANTAS_WIKI_LOTE11);
  }
  await atualizarInfoBaseEmFalta();
  const metaAtual = (await IDBWrapper.getMeta()) || {};
  await IDBWrapper.setMeta({
    ...metaAtual,
    plantasSemeadas: true,
    wikiLote2Semeado: true,
    wikiLote3Semeado: true,
    wikiLote4Semeado: true,
    wikiLote5Semeado: true,
    wikiLote6Semeado: true,
    wikiLote7Semeado: true,
    wikiLote8Semeado: true,
    wikiLote9Semeado: true,
    wikiLote10Semeado: true,
    wikiLote11Semeado: true,
  });
}

// Datas locais (YYYY-MM-DD) para tarefas/portal
function hojeISO() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function adicionarDias(iso, dias) {
  const [ano, mes, dia] = iso.split("-").map(Number);
  const d = new Date(ano, mes - 1, dia + dias);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function adicionarMeses(iso, meses) {
  const [ano, mes, dia] = iso.split("-").map(Number);
  const alvo = new Date(ano, mes - 1 + meses, 1);
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  const dd = String(Math.min(dia, ultimoDia)).padStart(2, "0");
  const mm = String(alvo.getMonth() + 1).padStart(2, "0");
  return `${alvo.getFullYear()}-${mm}-${dd}`;
}

function proximaDataTarefa(iso, frequencia) {
  if (!iso) return hojeISO();
  if (frequencia === "diaria") return adicionarDias(iso, 1);
  if (frequencia === "semanal") return adicionarDias(iso, 7);
  if (frequencia === "mensal") return adicionarMeses(iso, 1);
  return hojeISO();
}

/* Marca/desmarca uma tarefa. Ao concluir uma tarefa recorrente, cria a
   próxima ocorrência; ao reabrir, apaga a ocorrência criada se ainda estiver pendente. */
async function definirTarefaConcluida(id, concluida) {
  const tarefa = await RepositorioTarefas.obter(id);
  if (!tarefa) return;

  if (concluida && !tarefa.concluida) {
    await atualizarTarefaParcial(id, { concluida: true, concluidaEm: agora() });
    if (tarefa.frequencia && tarefa.frequencia !== "nenhuma") {
      const atualizada = await RepositorioTarefas.obter(id);
      const novoId = await RepositorioTarefas.criar({
        titulo: tarefa.titulo,
        descricao: tarefa.descricao || "",
        tipo: tarefa.tipo,
        categoriaId: tarefa.categoriaId,
        topicoId: tarefa.topicoId || null,
        data: proximaDataTarefa(tarefa.data || hojeISO(), tarefa.frequencia),
        hora: tarefa.hora || "",
        frequencia: tarefa.frequencia,
        prioridade: tarefa.prioridade || "normal",
      });
      const depois = await RepositorioTarefas.obter(id);
      await atualizarTarefaParcial(id, { proximaTarefaId: Number(novoId) });
      return depois;
    }
  } else if (!concluida && tarefa.concluida) {
    if (tarefa.proximaTarefaId) {
      const proxima = await RepositorioTarefas.obter(tarefa.proximaTarefaId);
      if (proxima && !proxima.concluida) {
        await RepositorioTarefas.eliminar(proxima.id);
      }
    }
    await atualizarTarefaParcial(id, { concluida: false, concluidaEm: null, proximaTarefaId: null });
  }
}

// ---------------------------------------------------------------------------
// 4. ESTADO DA APLICAÇÃO
// ---------------------------------------------------------------------------

const estado = {
  vistaAtual: "portal",
  filtroTarefa: "todas",
  calendarioOffsetMeses: 0,
  filtroWikiCategoria: "todas",
  filtroWikiAgua: "todas",
  filtroWikiDificuldade: "todas",
  filtroWikiOrdem: "nome",
  wikiPagina: 1,
  categoriaAtivaId: null,
  topicoAtivoId: null,
  pesquisa: "",
  filtro: "todos",
  filtroCategoriaId: null,
  filtroEstado: "todos",
  tagSelecionada: null,
  vistaAntesPesquisa: null,
  tipoModal: null,
};

// Referências aos elementos do DOM (buscadas com segurança)
function $ (id) {
  return document.getElementById(id);
}

const els = {
  vistaCategorias: $("vistaCategorias"),
  vistaTopicos: $("vistaTopicos"),
  vistaTopico: $("vistaTopico"),
  vistaBackup: $("vistaBackup"),
  vistaPesquisa: $("vistaPesquisa"),
  vistaPortal: $("vistaPortal"),
  vistaTarefas: $("vistaTarefas"),
  vistaWiki: $("vistaWiki"),
  listaCategorias: $("listaCategorias"),
  listaTopicos: $("listaTopicos"),
  listaRespostas: $("listaRespostas"),
  conteudoTopico: $("conteudoTopico"),
  inputPesquisa: $("inputPesquisa"),
  tituloCategoria: $("tituloCategoria"),
  tituloTopico: $("tituloTopico"),
  metaTopico: $("metaTopico"),
  selectFiltroCategoria: $("selectFiltroCategoria"),
  selectFiltroEstado: $("selectFiltroEstado"),
  divSelectCategoria: document.querySelector(".select-categoria"),
  divSelectEstado: document.querySelector(".select-estado"),
  filtroBotões: document.querySelectorAll(".filtro"),
  navItens: document.querySelectorAll(".nav-item"),
};

// ---------------------------------------------------------------------------
// 5. FORMATADORES DE DATA
// ---------------------------------------------------------------------------

function formatarData(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  return d.toLocaleString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* Ex.: "29 de Dezembro de 2026, 22:38" (formato estilo SMF) */
function formatarDataLonga(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  const data = d.toLocaleDateString("pt-PT", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const hora = d.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
  // pt-PT devolve "29 de dezembro de 2026" — capitaliza o mês como no SMF
  const partes = data.split(" de ");
  if (partes.length === 3) {
    partes[1] = partes[1].charAt(0).toUpperCase() + partes[1].slice(1);
  }
  return `${partes.join(" de ")}, ${hora}`;
}

/* "29/12/2026" a partir de YYYY-MM-DD (com hora opcional) */
function formatarDataCurta(iso, hora) {
  if (!iso) return hora || "";
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}` + (hora ? ` ${hora}` : "");
}

/* Rótulo relativo: Hoje / Amanhã / Ontem / há X dias / em X dias */
function rotuloDataRelativo(iso) {
  if (!iso) return "Sem data";
  const hoje = hojeISO();
  if (iso === hoje) return "Hoje";
  if (iso === adicionarDias(hoje, 1)) return "Amanhã";
  if (iso === adicionarDias(hoje, -1)) return "Ontem";
  const diff = Math.round(
    (new Date(iso + "T00:00:00") - new Date(hoje + "T00:00:00")) / (1000 * 60 * 60 * 24)
  );
  return diff < 0 ? `há ${-diff} dias` : `em ${diff} dias`;
}

function atualizarDataHoraAtual() {
  const el = $("dataHoraAtual");
  if (el) el.textContent = formatarDataLonga(new Date().toISOString());
}

/* Fica só com o primeiro emoji/grafema (respeita ZWJ e variation selectors). */
function extrairPrimeiroEmoji(texto) {
  const limpo = (texto || "").trim();
  if (!limpo) return "";
  try {
    const iterador = new Intl.Segmenter("pt", { granularity: "grapheme" }).segment(limpo)[Symbol.iterator]();
    const primeiro = iterador.next();
    return primeiro.done ? "" : primeiro.value.segment;
  } catch {
    return [...limpo][0] || "";
  }
}

function atualizarPreviewEmoji() {
  const preview = $("previewEmoji");
  if (!preview) return;
  const valor = campoEmoji ? extrairPrimeiroEmoji(campoEmoji.value) : "";
  preview.textContent = valor || "💬";
}

// ---------------------------------------------------------------------------
// 6. MARKDOWN SEGURO
// ---------------------------------------------------------------------------

function escapeHtml(texto) {
  if (typeof texto !== "string") return "";
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML;
}

function validarUrl(url) {
  try {
    const u = new URL(url, window.location.href);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return /^\/[\s\S]*$/.test(url.trim());
  }
}

function processarListas(html) {
  const lines = html.split("\n");
  const result = [];
  let inList = false;
  let listType = "";
  let currentIndent = "";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const unorderedMatch = line.match(/^([\t ]*)[-*]\s+(.+)$/);
    const orderedMatch = line.match(/^([\t ]*)\d+\.\s+(.+)$/);

    if (unorderedMatch || orderedMatch) {
      const type = unorderedMatch ? "ul" : "ol";
      const content = unorderedMatch ? unorderedMatch[2] : orderedMatch[2];
      const indent = unorderedMatch ? unorderedMatch[1] : orderedMatch[1];

      if (!inList || listType !== type || indent !== currentIndent) {
        if (inList) result.push(`</${listType}>`);
        result.push(`<${type}>`);
        inList = true;
        listType = type;
        currentIndent = indent;
      }
      result.push(`<li>${content}</li>`);
    } else {
      if (inList) {
        result.push(`</${listType}>`);
        inList = false;
      }
      result.push(line);
    }
  }
  if (inList) result.push(`</${listType}>`);

  return result.join("\n");
}

function renderMarkdown(texto) {
  if (typeof texto !== "string") return "";

  // Evita vãos enormes: remove espaços das extremidades e colapsa
  // sequências longas de linhas vazias em no máximo uma linha em branco.
  texto = texto.trim().replace(/\n{3,}/g, "\n\n");
  if (!texto) return "";

  let html = escapeHtml(texto);

  html = html.replace(/```([\s\S]*?)```/g, (_match, code) => {
    return `<pre><code>${escapeHtml(code.trim())}</code></pre>`;
  });
  html = html.replace(/~~~([\s\S]*?)~~~/g, (_match, code) => {
    return `<pre><code>${escapeHtml(code.trim())}</code></pre>`;
  });

  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, textoLink, url) => {
    if (!validarUrl(url)) return _match;
    return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(textoLink)}</a>`;
  });

  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__([^_]+)__/g, "<strong>$1</strong>");

  html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  html = html.replace(/_([^_]+)_/g, "<em>$1</em>");

  html = processarListas(html);

  html = html.replace(/\n/g, "<br>");

  return `<div class="markdown">${html}</div>`;
}

// ---------------------------------------------------------------------------
// 7. RENDERIZAÇÃO – VISTA DE CATEGORIAS (boards)
// ---------------------------------------------------------------------------

async function renderizarCategorias() {
  let categorias;
  try {
    categorias = await RepositorioCategorias.listar();
  } catch (err) {
    console.error("Erro ao listar categorias:", err);
    els.listaCategorias.innerHTML = `<div class="estado-vazio"><p>Erro ao carregar categorias.</p></div>`;
    return;
  }

  const container = els.listaCategorias;
  container.innerHTML = "";

  const contador = $("contadorQuadros");
  if (contador) {
    contador.textContent = categorias.length
      ? `${categorias.length} categoria${categorias.length !== 1 ? "s" : ""}`
      : "";
  }

  if (categorias.length === 0) {
    container.innerHTML = `
      <div class="estado-vazio">
        <p>Nenhum quadro ainda.</p>
        <button id="btnCriarCategoriaVazia" class="btn btn-primary">+ Criar primeiro quadro</button>
      </div>
    `;
    const btn = $("btnCriarCategoriaVazia");
    if (btn) btn.addEventListener("click", () => abrirModalCategoria());
    return;
  }

  // Árvore de categorias: as principais são linhas; as subcategorias
  // aparecem como links por baixo e as estatísticas incluem a subárvore.
  const idsCategorias = new Set(categorias.map((c) => c.id));
  const filhosPorPai = new Map();
  for (const c of categorias) {
    const paiId = c.categoriaPaiId && idsCategorias.has(c.categoriaPaiId) ? c.categoriaPaiId : null;
    if (!filhosPorPai.has(paiId)) filhosPorPai.set(paiId, []);
    filhosPorPai.get(paiId).push(c);
  }
  const categoriasPrincipais = filhosPorPai.get(null) || [];

  const topicosPorCategoria = new Map();
  async function topicosDe(catId) {
    if (!topicosPorCategoria.has(catId)) {
      let lista = [];
      try {
        lista = await RepositorioTopicos.listarPorCategoria(catId);
      } catch (err) {
        console.error("Erro ao listar tópicos da categoria", catId, err);
      }
      topicosPorCategoria.set(catId, lista);
    }
    return topicosPorCategoria.get(catId);
  }

  async function estatisticasArvore(raizId) {
    const ids = [];
    const pilha = [raizId];
    while (pilha.length) {
      const atual = pilha.pop();
      ids.push(atual);
      for (const filho of filhosPorPai.get(atual) || []) pilha.push(filho.id);
    }

    let totalTopicos = 0;
    let totalRespostas = 0;
    let ultimaAtividade = null;
    for (const catId of ids) {
      const topicos = await topicosDe(catId);
      totalTopicos += topicos.length;
      for (const topico of topicos) {
        let respostas = [];
        try {
          respostas = await RepositorioRespostas.listarPorTopico(topico.id);
        } catch (err) {
          console.error("Erro ao listar respostas do tópico", topico.id, err);
        }
        totalRespostas += respostas.length;
        const candidatos = [topico.atualizadoEm, topico.criadoEm];
        for (const r of respostas) candidatos.push(r.atualizadoEm, r.criadoEm);
        for (const c of candidatos) {
          if (c && (!ultimaAtividade || new Date(c) > new Date(ultimaAtividade.data))) {
            ultimaAtividade = { data: c, titulo: topico.titulo || "" };
          }
        }
      }
    }
    return { totalTopicos, totalMensagens: totalTopicos + totalRespostas, ultimaAtividade };
  }

  for (const categoria of categoriasPrincipais) {
    const { totalTopicos, totalMensagens, ultimaAtividade } = await estatisticasArvore(categoria.id);
    const filhos = filhosPorPai.get(categoria.id) || [];

    const card = document.createElement("article");
    card.className = "quadro-linha";
    card.innerHTML = `
      <div class="quadro-icone" aria-hidden="true">${categoria.emoji || "💬"}</div>
      <div class="quadro-info">
        <div class="quadro-nome">${escapeHtml(categoria.nome)}</div>
        ${categoria.descricao
          ? `<div class="quadro-descricao">${escapeHtml(categoria.descricao)}</div>`
          : ""}
        ${filhos.length
          ? `<div class="quadro-subs"><strong>Sub-quadros:</strong> ${filhos
              .map((f) => `<button type="button" class="sub-link" data-subcategoria="${f.id}">${escapeHtml(f.nome)}</button>`)
              .join(", ")}</div>`
          : ""}
      </div>
      <div class="quadro-estatisticas">
        <span>Mensagens: ${totalMensagens}</span>
        <span>Tópicos: ${totalTopicos}</span>
      </div>
      <div class="quadro-ultima">
        ${ultimaAtividade
          ? `<span><strong class="quadro-ultima-data">Última mensagem:</strong> ${formatarDataLonga(ultimaAtividade.data)}</span>
             <span class="quadro-ultima-titulo" title="${escapeHtml(ultimaAtividade.titulo)}">${escapeHtml(ultimaAtividade.titulo)}</span>`
          : `<span>Sem mensagens ainda</span>`}
      </div>
    `;

    card.addEventListener("click", (e) => {
      if (e.target.closest(".categoria-acoes") || e.target.closest(".quadro-subs")) return;
      estado.categoriaAtivaId = categoria.id;
      estado.vistaAtual = "topicos";
      navegar();
    });

    card.querySelectorAll("[data-subcategoria]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        estado.categoriaAtivaId = Number(btn.dataset.subcategoria);
        estado.vistaAtual = "topicos";
        navegar();
      });
    });

    injectCategoriaActions(card, categoria);
    container.appendChild(card);
  }
}

function injectCategoriaActions(cardEl, categoria) {
  const existentes = cardEl.querySelector(".categoria-acoes");
  if (existentes) existentes.remove();
  const div = document.createElement("div");
  div.className = "categoria-acoes";
  div.style.marginTop = "auto";
  div.style.display = "flex";
  div.style.gap = "var(--espacamento-xs)";
  div.innerHTML = `
    <button type="button" class="btn-acao-quadro" data-acao="editar-categoria" data-id="${categoria.id}" title="Editar quadro">✎ Editar</button>
    <button type="button" class="btn-acao-quadro btn-acao-apagar" data-acao="apagar-categoria" data-id="${categoria.id}" title="Apagar quadro">🗑 Apagar</button>
  `;
  // No layout de quadros as ações ficam dentro da coluna de info
  const destino = cardEl.querySelector(".quadro-info") || cardEl;
  destino.appendChild(div);

  div.addEventListener("click", (e) => {
    e.stopPropagation();
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.acao === "editar-categoria") abrirModalCategoria(categoria);
    if (btn.dataset.acao === "apagar-categoria") confirmarApagarCategoria(Number(btn.dataset.id));
  });
}

// ---------------------------------------------------------------------------
// 8. RENDERIZAÇÃO – VISTA DE TÓPICOS
// ---------------------------------------------------------------------------

function badgeEstado(estadoValor) {
  const info = ESTADOS_TOPICO.find((e) => e.valor === estadoValor) || ESTADOS_TOPICO[0];
  return `<span class="badge badge-${info.valor}">${info.label}</span>`;
}

function pesoPrioridade(prioridade) {
  return prioridade === "alta" ? 0 : prioridade === "baixa" ? 2 : 1;
}

function badgePrioridade(prioridade) {
  if (prioridade === "alta") return '<span class="badge badge-prioridade-alta">🔺 Alta</span>';
  if (prioridade === "baixa") return '<span class="badge badge-prioridade-baixa">🔻 Baixa</span>';
  return "";
}

/* Preenche o seletor de categoria pai (exclui a própria categoria e
   as suas subcategorias, para não criar ciclos na árvore). */
async function preencherSelectCategoriaPai(selecionadoId, excluirId) {
  const select = $("campoCategoriaPai");
  if (!select) return;
  try {
    const categorias = await RepositorioCategorias.listar();
    const filhosPorPai = new Map();
    for (const c of categorias) {
      const pai = c.categoriaPaiId || null;
      if (!filhosPorPai.has(pai)) filhosPorPai.set(pai, []);
      filhosPorPai.get(pai).push(c);
    }
    const excluir = new Set();
    if (excluirId) {
      const pilha = [Number(excluirId)];
      while (pilha.length) {
        const atual = pilha.pop();
        if (excluir.has(atual)) continue;
        excluir.add(atual);
        for (const filho of filhosPorPai.get(atual) || []) pilha.push(filho.id);
      }
    }
    select.innerHTML =
      `<option value="">— Nenhuma (categoria principal) —</option>` +
      categorias
        .filter((c) => !excluir.has(c.id))
        .map((c) => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`)
        .join("");
    select.value = selecionadoId ? String(selecionadoId) : "";
  } catch (err) {
    console.error("Erro ao preencher categorias pai:", err);
  }
}

/* Preenche o seletor de quadros do formulário de tópico. */
async function preencherSelectQuadrosTopico(selecionadoId) {
  const select = $("campoCategoriaTopico");
  if (!select) return;
  try {
    const categorias = await RepositorioCategorias.listar();
    select.innerHTML = categorias
      .map((c) => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`)
      .join("");
    const pendente = select.dataset.valorPendente;
    const alvo = pendente || (selecionadoId !== null && selecionadoId !== undefined ? String(selecionadoId) : "");
    if (alvo && [...select.options].some((o) => o.value === alvo)) {
      select.value = alvo;
    }
    delete select.dataset.valorPendente;
  } catch (err) {
    console.error("Erro ao preencher quadros:", err);
  }
}

/* Sugestões de tags já usadas noutros tópicos (clique adiciona ao campo). */
async function preencherSugestoesTags() {
  const container = $("tagsSugestoes");
  if (!container) return;
  try {
    const topicos = await RepositorioTopicos.listarTudo();
    const contagem = new Map();
    for (const t of topicos) {
      for (const tag of t.tags || []) contagem.set(tag, (contagem.get(tag) || 0) + 1);
    }
    const sugestões = [...contagem.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([tag]) => tag);
    container.innerHTML = "";
    for (const tag of sugestões) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "tag-sugestao";
      chip.textContent = tag;
      chip.addEventListener("click", () => {
        if (!campoTags) return;
        const atuais = campoTags.value.split(",").map((t) => t.trim()).filter(Boolean);
        if (!atuais.includes(tag)) atuais.push(tag);
        campoTags.value = atuais.join(", ");
        campoTags.dispatchEvent(new Event("input", { bubbles: true }));
        campoTags.focus();
      });
      container.appendChild(chip);
    }
  } catch (err) {
    console.error("Erro ao carregar sugestões de tags:", err);
  }
}

/* Linha de informação no topo do modal ao editar (datas + nº de respostas). */
async function preencherInfoTopicoModal(topico) {
  const info = $("infoTopicoModal");
  if (!info || !topico) return;
  let totalRespostas = 0;
  try {
    totalRespostas = (await RepositorioRespostas.listarPorTopico(topico.id)).length;
  } catch (err) {
    console.error("Erro ao contar respostas:", err);
  }
  info.textContent = `📅 Criado ${formatarDataLonga(topico.criadoEm)} • ✎ Editado ${formatarDataLonga(topico.atualizadoEm)} • 💬 ${totalRespostas} resposta${totalRespostas !== 1 ? "s" : ""}`;
  info.hidden = false;
}

/* Atualiza apenas parte de um tópico, preservando os restantes campos. */
async function atualizarTopicoParcial(id, alteracao) {
  const topico = await RepositorioTopicos.obter(id);
  if (!topico) return null;
  return RepositorioTopicos.atualizar(id, { ...topico, ...alteracao });
}

/* Duplica um tópico (sem respostas, sem fixar) com sufixo "(cópia)". */
async function duplicarTopico(id) {
  const topico = await RepositorioTopicos.obter(id);
  if (!topico) return;
  await RepositorioTopicos.criar({
    categoriaId: topico.categoriaId,
    titulo: `${topico.titulo || "Tópico"} (cópia)`,
    conteudo: topico.conteudo || "",
    tags: [...(topico.tags || [])],
    sticky: false,
    fechado: false,
    estado: topico.estado || "aberto",
  });
}

async function renderizarTopicos() {
  let categoria;
  try {
    categoria = await RepositorioCategorias.obter(estado.categoriaAtivaId);
  } catch (err) {
    console.error("Erro ao obter categoria:", err);
    return;
  }
  if (!categoria) return;

  els.tituloCategoria.textContent = categoria.nome;
  {
    const bc = $("breadcrumb");
    if (bc) bc.textContent = `Raiz Digital › ${categoria.nome}`;
  }

  const subWrap = $("subcategoriasTopico");
  if (subWrap) {
    try {
      const todasCategorias = await RepositorioCategorias.listar();
      const filhos = todasCategorias.filter((c) => c.categoriaPaiId === categoria.id);
      subWrap.innerHTML = filhos.length
        ? `<span class="subcategorias-rotulo">Subcategorias:</span>` +
          filhos
            .map((f) => `<button type="button" class="btn btn-outline btn-pequeno sub-chip" data-subcategoria-topicos="${f.id}">📁 ${escapeHtml(f.nome)}</button>`)
            .join("")
        : "";
      subWrap.querySelectorAll("[data-subcategoria-topicos]").forEach((btn) => {
        btn.addEventListener("click", () => {
          estado.categoriaAtivaId = Number(btn.dataset.subcategoriaTopicos);
          navegar();
        });
      });
    } catch (err) {
      console.error("Erro ao listar subcategorias:", err);
      subWrap.innerHTML = "";
    }
  }
  let topicos;
  try {
    topicos = await RepositorioTopicos.listarPorCategoria(categoria.id);
  } catch (err) {
    console.error("Erro ao listar tópicos:", err);
    topicos = [];
  }

  if (estado.filtro === "fixados") {
    topicos = topicos.filter((t) => t.sticky);
  }

  if (estado.filtroEstado && estado.filtroEstado !== "todos") {
    topicos = topicos.filter((t) => t.estado === estado.filtroEstado);
  }

  const termo = estado.pesquisa.toLowerCase().trim();
  if (termo) {
    topicos = topicos.filter((t) => {
      const haystack =
        (t.titulo || "") + " " + (t.conteudo || "") + " " + (t.tags || []).join(" ");
      return haystack.toLowerCase().includes(termo);
    });
  }

  topicos.sort((a, b) => {
    if (a.sticky && !b.sticky) return -1;
    if (!a.sticky && b.sticky) return 1;
    const porPrioridade = pesoPrioridade(a.prioridade) - pesoPrioridade(b.prioridade);
    if (porPrioridade !== 0) return porPrioridade;
    return new Date(b.atualizadoEm) - new Date(a.atualizadoEm);
  });

  const contadorTopicos = $("contadorTopicos");
  if (contadorTopicos) contadorTopicos.textContent = topicos.length;

  const container = els.listaTopicos;
  container.innerHTML = "";

  if (topicos.length === 0) {
    container.innerHTML = `<div class="estado-vazio"><p>Nenhum tópico encontrado nesta categoria.</p></div>`;
    return;
  }

  for (const topico of topicos) {
    let respostas;
    try {
      respostas = await RepositorioRespostas.listarPorTopico(topico.id);
    } catch (err) {
      console.error("Erro ao listar respostas:", err);
      respostas = [];
    }
    const item = document.createElement("article");
    item.className = `topico-item ${topico.sticky ? "topico-fixado" : ""} ${
      topico.fechado ? "topico-fechado" : ""
    }`;
    item.innerHTML = `
      <span class="topico-icone" aria-hidden="true">${categoria.emoji || "📁"}</span>
      <div class="topico-info">
        <div class="topico-titulo-linha">
          <span class="topico-titulo ${topico.fechado ? "topico-fechado" : ""}">${escapeHtml(topico.titulo)}</span>
          ${badgeEstado(topico.estado || "aberto")}
          ${badgePrioridade(topico.prioridade)}
          ${topico.sticky ? '<span class="topico-sticky">📌 Fixado</span>' : ""}
          ${topico.fechado ? '<span class="topico-sticky" style="color:var(--cor-perigo)">🔒 Fechado</span>' : ""}
          ${(topico.tags || []).map((tag) => `<span class="topico-tag">${escapeHtml(tag)}</span>`).join("")}
        </div>
        <div class="topico-conteudo-resumo">${escapeHtml(topico.conteudo || "")}</div>
      </div>
      <div class="topico-meta-resumo">
        <div class="topico-contador">
          <strong>${respostas.length}</strong>
          <span>respostas</span>
        </div>
        <div class="topico-data">
          <span class="topico-data-rotulo">Atualizado</span>
          ${formatarData(topico.atualizadoEm)}
        </div>
      </div>
      <div class="topico-acoes-lista">
        <button type="button" class="btn-acao-topico" data-acao="editar-topico" data-id="${topico.id}" title="Editar tópico" aria-label="Editar tópico">✎</button>
        <button type="button" class="btn-acao-topico" data-acao="fixar-topico" data-id="${topico.id}" title="${topico.sticky ? "Desafixar tópico" : "Fixar tópico"}" aria-label="Fixar/desafixar tópico">📌</button>
        <button type="button" class="btn-acao-topico" data-acao="duplicar-topico" data-id="${topico.id}" title="Duplicar tópico" aria-label="Duplicar tópico">⧉</button>
        <button type="button" class="btn-acao-topico btn-acao-apagar" data-acao="apagar-topico" data-id="${topico.id}" title="Apagar tópico e respostas" aria-label="Apagar tópico">🗑</button>
        <label class="topico-estado-rapido"><span class="visual-oculto">Estado</span>
          <select data-estado-topico="${topico.id}" aria-label="Mudar o estado do tópico" title="Estado do tópico">
            ${ESTADOS_TOPICO.map(
              (e) => `<option value="${e.valor}"${(topico.estado || "aberto") === e.valor ? " selected" : ""}>${e.label}</option>`
            ).join("")}
          </select>
        </label>
      </div>
    `;
    item.addEventListener("click", (e) => {
      if (e.target.closest(".topico-acoes-lista")) return;
      estado.topicoAtivoId = topico.id;
      estado.vistaAtual = "topico";
      navegar();
    });
    container.appendChild(item);
  }

  // Ações rápidas da lista (delegação, ligada uma única vez)
  if (!container.dataset.listenerLigado) {
    container.dataset.listenerLigado = "1";

    container.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-acao]");
      if (!btn || !container.contains(btn)) return;
      const id = Number(btn.dataset.id);
      const acao = btn.dataset.acao;
      try {
        if (acao === "editar-topico") {
          const topico = await RepositorioTopicos.obter(id);
          if (topico) abrirModalTopico(topico);
        } else if (acao === "fixar-topico") {
          const topico = await RepositorioTopicos.obter(id);
          if (topico) await atualizarTopicoParcial(id, { sticky: !topico.sticky });
          navegar();
        } else if (acao === "duplicar-topico") {
          await duplicarTopico(id);
          navegar();
        } else if (acao === "apagar-topico") {
          confirmarApagarTopico(id);
        }
      } catch (err) {
        console.error("Erro na ação do tópico:", err);
        alert("Erro ao executar a ação: " + err.message);
      }
    });

    container.addEventListener("change", async (e) => {
      const select = e.target.closest("[data-estado-topico]");
      if (!select) return;
      const id = Number(select.dataset.estadoTopico);
      try {
        await atualizarTopicoParcial(id, { estado: select.value });
        navegar();
      } catch (err) {
        console.error("Erro ao mudar o estado do tópico:", err);
        alert("Erro ao mudar o estado: " + err.message);
      }
    });
  }
}

// ---------------------------------------------------------------------------
// 9. RENDERIZAÇÃO – VISTA DE TÓPICO INDIVIDUAL
// ---------------------------------------------------------------------------

function fotosHtmlPost(fotos) {
  if (!fotos || !fotos.length) return "";
  return `
    <div class="post-fotos">
      ${fotos
        .map(
          (f) => `
        <button type="button" class="galeria-item" data-foto="${f.id}" title="${escapeHtml(f.nome || "Foto")}">
          <img src="${f.dataUrl}" alt="${escapeHtml(f.nome || "Foto da publicação")}" loading="lazy" />
        </button>`
        )
        .join("")}
    </div>`;
}

async function renderizarTopico() {
  let topico;
  try {
    topico = await RepositorioTopicos.obter(estado.topicoAtivoId);
  } catch (err) {
    console.error("Erro ao obter tópico:", err);
    return;
  }
  if (!topico) return;

  let categoria;
  try {
    categoria = await RepositorioCategorias.obter(topico.categoriaId);
  } catch (err) {
    console.error("Erro ao obter categoria do tópico:", err);
    categoria = null;
  }
  let respostas;
  try {
    respostas = await RepositorioRespostas.listarPorTopico(topico.id);
  } catch (err) {
    console.error("Erro ao listar respostas:", err);
    respostas = [];
  }

  let fotosTodas = [];
  try {
    fotosTodas = await RepositorioFotos.listarPorTopico(topico.id);
  } catch (err) {
    console.error("Erro ao listar fotos do tópico:", err);
  }
  const fotosDoTopico = fotosTodas.filter((f) => !f.respostaId);

  els.tituloTopico.textContent = topico.titulo;
  {
    const bc = $("breadcrumb");
    if (bc) bc.textContent = `Raiz Digital › ${categoria ? categoria.nome : ""} › ${topico.titulo}`;
  }
  els.metaTopico.innerHTML = `
    ${badgeEstado(topico.estado || "aberto")}
    ${badgePrioridade(topico.prioridade)}
    <span>${categoria ? escapeHtml(categoria.emoji || "") : ""} ${escapeHtml(categoria ? categoria.nome : "")}</span>
    <span class="meta-separador">•</span>
    <span>📅 Criado ${formatarDataLonga(topico.criadoEm)}</span>
    ${topico.atualizadoEm !== topico.criadoEm
      ? `<span class="meta-separador">•</span><span>✎ Editado ${formatarDataLonga(topico.atualizadoEm)}</span>`
      : ""}
  `;

  const tagsEl = $("tagsTopico");
  if (tagsEl) {
    tagsEl.innerHTML =
      topico.tags && topico.tags.length
        ? topico.tags.map((t) => `<span class="topico-tag">${escapeHtml(t)}</span>`).join("")
        : "";
  }

  const tituloRespostas = $("tituloRespostas");
  if (tituloRespostas) {
    tituloRespostas.innerHTML =
      `Respostas <span class="contador-respostas">${respostas.length}</span>`;
  }

  const avatarEmoji = categoria && categoria.emoji ? categoria.emoji : "💬";
  const autorHtml = `
    <aside class="post-autor">
      <div class="post-avatar" aria-hidden="true">${escapeHtml(avatarEmoji)}</div>
      <div class="post-autor-nome">Eu</div>
      <div class="post-autor-tipo">Autor do fórum</div>
    </aside>
  `;

  // Mensagem original (post #1)
  els.conteudoTopico.innerHTML = `
    <article class="post post-op">
      <div class="post-cabecalho">
        <span>📝 <strong>Mensagem original</strong> · ${formatarDataLonga(topico.criadoEm)}</span>
        <span class="post-numero">#1</span>
      </div>
      <div class="post-corpo">
        ${autorHtml}
        <div class="post-conteudo">${renderMarkdown(topico.conteudo || "")}${fotosHtmlPost(fotosDoTopico)}</div>
      </div>
      ${topico.atualizadoEm !== topico.criadoEm
        ? `<div class="post-rodape"><span>Editado ${formatarDataLonga(topico.atualizadoEm)}</span><span></span></div>`
        : ""}
    </article>
  `;

  const container = els.listaRespostas;
  container.innerHTML = "";

  if (respostas.length === 0) {
    container.innerHTML = `
      <div class="respostas-vazio painel">
        <div class="respostas-vazio-icone" aria-hidden="true">💬</div>
        <p><strong>Sem respostas ainda.</strong></p>
        <p class="respostas-vazio-texto">Sê o primeiro a responder a este tópico.</p>
        <button type="button" id="btnResponderVazio" class="btn btn-primary btn-pequeno">+ Responder</button>
      </div>
    `;
    const btnVazio = $("btnResponderVazio");
    if (btnVazio) {
      btnVazio.addEventListener("click", () => {
        const btn = $("btnResponder");
        if (btn) btn.click();
      });
    }
  } else {
    respostas.forEach((resposta, indice) => {
      const respostaEl = document.createElement("article");
      respostaEl.className = "post";
      respostaEl.innerHTML = `
        <div class="post-cabecalho">
          <span>↩ <strong>Resposta</strong> · ${formatarDataLonga(resposta.criadoEm)}</span>
          <span class="post-numero">#${indice + 2}</span>
        </div>
        <div class="post-corpo">
          ${autorHtml}
          <div class="post-conteudo">${renderMarkdown(resposta.conteudo || "")}${fotosHtmlPost(fotosTodas.filter((f) => f.respostaId === resposta.id))}</div>
        </div>
        <div class="post-rodape">
          <span>${resposta.atualizadoEm !== resposta.criadoEm
            ? `Editado ${formatarDataLonga(resposta.atualizadoEm)}`
            : ""}</span>
          <span class="resposta-acoes">
            <button class="btn-resposta" data-acao="editar-resposta" data-id="${resposta.id}">✎ Editar</button>
            <button class="btn-resposta" data-acao="apagar-resposta" data-id="${resposta.id}">🗑 Apagar</button>
          </span>
        </div>
      `;
      container.appendChild(respostaEl);
    });
  }

  // Delegação de cliques — ligada uma única vez (evita listeners duplicados)
  if (!container.dataset.listenerLigado) {
    container.dataset.listenerLigado = "1";
    container.addEventListener("click", (e) => {
      const btn = e.target.closest(".btn-resposta");
      if (!btn) return;
      const acao = btn.dataset.acao;
      const id = Number(btn.dataset.id);
      if (acao === "editar-resposta") abrirModalResposta(id);
      if (acao === "apagar-resposta") confirmarApagarResposta(id);
    });
  }
}

// ---------------------------------------------------------------------------
// 9d. WIKI DE PLANTAS — consulta, detalhe e CRUD de entradas
// ---------------------------------------------------------------------------

const PLANTAS_POR_PAGINA = 20;

function atualizarPaginacaoWiki(totalPaginas) {
  const info = $("infoPaginasWiki");
  if (info) info.textContent = `Página ${estado.wikiPagina} de ${totalPaginas}`;

  const btnAnterior = $("btnPaginaAnterior");
  if (btnAnterior) btnAnterior.disabled = estado.wikiPagina <= 1;
  const btnSeguinte = $("btnPaginaSeguinte");
  if (btnSeguinte) btnSeguinte.disabled = estado.wikiPagina >= totalPaginas;

  const numeros = $("numerosPaginas");
  if (!numeros) return;
  if (totalPaginas <= 1) {
    numeros.innerHTML = "";
    return;
  }

  const janela = 2;
  const inicioJanela = Math.max(1, Math.min(estado.wikiPagina - janela, totalPaginas - janela * 2));
  const fimJanela = Math.min(totalPaginas, inicioJanela + janela * 2);
  const botaoPagina = (n) =>
    `<button type="button" class="wiki-pag-num ${n === estado.wikiPagina ? "ativa" : ""}" data-pagina="${n}">${n}</button>`;

  let html = "";
  if (inicioJanela > 1) html += botaoPagina(1) + `<span class="wiki-pag-elipse">…</span>`;
  for (let n = inicioJanela; n <= fimJanela; n++) html += botaoPagina(n);
  if (fimJanela < totalPaginas) html += `<span class="wiki-pag-elipse">…</span>` + botaoPagina(totalPaginas);
  numeros.innerHTML = html;
}

async function renderizarWiki() {
  const container = $("listaWiki");
  if (!container) return;

  let plantas = [];
  try {
    plantas = await RepositorioPlantas.listar();
  } catch (err) {
    console.error("Erro ao listar plantas da Wiki:", err);
  }

  const termo = (($("pesquisaWiki") || {}).value || "").trim().toLowerCase();
  const categoria = estado.filtroWikiCategoria || "todas";

  const agua = estado.filtroWikiAgua || "todas";
  const dificuldade = estado.filtroWikiDificuldade || "todas";

  const filtradas = plantas.filter((p) => {
    if (categoria !== "todas" && p.categoria !== categoria) return false;
    if (agua !== "todas" && p.agua !== agua) return false;
    if (dificuldade !== "todas" && p.dificuldade !== dificuldade) return false;
    if (!termo) return true;
    const texto = `${p.nome || ""} ${p.cientifico || ""} ${p.categoria || ""} ${p.familia || ""} ${p.dicas || ""} ${p.amigas || ""}`.toLowerCase();
    return texto.includes(termo);
  });

  const ordem = estado.filtroWikiOrdem || "nome";
  if (ordem === "cicloAsc") {
    filtradas.sort((a, b) => (a.cicloDias || 9999) - (b.cicloDias || 9999));
  } else if (ordem === "cicloDesc") {
    filtradas.sort((a, b) => (b.cicloDias || 0) - (a.cicloDias || 0));
  } else {
    filtradas.sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt"));
  }

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / PLANTAS_POR_PAGINA));
  if (estado.wikiPagina > totalPaginas) estado.wikiPagina = totalPaginas;
  if (estado.wikiPagina < 1) estado.wikiPagina = 1;
  const inicioPagina = (estado.wikiPagina - 1) * PLANTAS_POR_PAGINA;
  const paginaItens = filtradas.slice(inicioPagina, inicioPagina + PLANTAS_POR_PAGINA);
  atualizarPaginacaoWiki(totalPaginas);

  const contador = $("contadorWiki");
  if (contador) contador.textContent = filtradas.length;

  if (!filtradas.length) {
    container.innerHTML = `<div class="estado-vazio wiki-vazio"><p>Nenhuma planta encontrada${termo ? ` para “${escapeHtml(termo)}”` : ""}.</p><p>Experimenta outra pesquisa ou adiciona a tua própria planta.</p></div>`;
    return;
  }

  container.innerHTML = paginaItens
    .map((p) => {
      const slugCategoria = (p.categoria || "planta")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      return `
      <button type="button" class="wiki-card painel" data-planta="${p.id}" title="Ver ficha de ${escapeHtml(p.nome)}">
        <span class="wiki-cab-cartao">
          <span class="wiki-icone wiki-icone-${slugCategoria}" aria-hidden="true">${escapeHtml(p.icone || "🌱")}</span>
          <span class="wiki-titulos-cartao">
            <span class="wiki-nome">${escapeHtml(p.nome)}</span>
            ${p.cientifico ? `<span class="wiki-cientifico">${escapeHtml(p.cientifico)}</span>` : ""}
          </span>
        </span>
        <span class="wiki-badges">
          <span class="topico-tag">${escapeHtml(p.categoria || "Planta")}</span>
          <span class="topico-tag">☀️ ${escapeHtml(p.sol || "—")}</span>
          <span class="topico-tag">💧 ${escapeHtml(p.agua || "—")}</span>
          <span class="topico-tag">⏱ ${p.cicloDias ? `${p.cicloDias} dias` : "Perene"}</span>
        </span>
        <span class="wiki-info-linhas">
          ${p.epoca ? `<span>🗓️ <em>Sementeira:</em> ${escapeHtml(p.epoca)}</span>` : ""}
          ${p.colheita ? `<span>🧺 <em>Colheita:</em> ${escapeHtml(p.colheita)}</span>` : ""}
          ${p.espacamento ? `<span>📏 <em>Espaço:</em> ${escapeHtml(p.espacamento)}</span>` : ""}
        </span>
        <span class="wiki-ver">Ver ficha →</span>
      </button>`;
    })
    .join("");
}

let plantaDetalheAtualId = null;

async function abrirDetalhePlanta(id) {
  let planta = null;
  try {
    planta = await RepositorioPlantas.obter(id);
  } catch (err) {
    console.error("Erro ao obter planta:", err);
    return;
  }
  if (!planta) return;
  plantaDetalheAtualId = planta.id;

  const definir = (idEl, texto) => {
    const el = $(idEl);
    if (el) el.textContent = texto;
  };
  definir("detalheIcone", planta.icone || "🌱");
  definir("detalheNome", planta.nome || "Planta");
  definir("detalheCientifico", planta.cientifico || "");

  const badges = $("detalheBadges");
  if (badges) {
    badges.innerHTML =
      `<span class="topico-tag">${escapeHtml(planta.categoria || "Planta")}</span>` +
      `<span class="topico-tag">☀️ ${escapeHtml(planta.sol || "—")}</span>` +
      `<span class="topico-tag">💧 ${escapeHtml(planta.agua || "—")}</span>` +
      `<span class="topico-tag">⏱ ${planta.cicloDias ? `${planta.cicloDias} dias` : "Perene"}</span>`;
  }

  const camposDetalhe = [
    ["Família", planta.familia],
    ["Categoria", planta.categoria],
    ["Tipo de ciclo", planta.tipoCiclo],
    ["Época de sementeira", planta.epoca],
    ["Germinação", planta.germinacao],
    ["Ciclo", planta.cicloDias ? `${planta.cicloDias} dias` : "Perene"],
    ["Época de colheita", planta.colheita],
    ["Espaçamento", planta.espacamento],
    ["Profundidade", planta.profundidade],
    ["Sol", planta.sol],
    ["Água", planta.agua],
    ["Dificuldade", planta.dificuldade],
  ].filter(([, valor]) => valor);
  const grid = $("detalheGrid");
  if (grid) {
    grid.innerHTML = camposDetalhe
      .map(([rotulo, valor]) => `<div><dt>${rotulo}</dt><dd>${escapeHtml(valor || "—")}</dd></div>`)
      .join("");
  }

  definir("detalheDica", planta.dicas ? `🌱 ${planta.dicas}` : "Sem dicas registadas para esta planta.");

  const companheiras = $("detalheCompanheiras");
  if (companheiras) {
    if (planta.amigas || planta.inimigas) {
      companheiras.hidden = false;
      companheiras.innerHTML =
        (planta.amigas ? `<div><h4>🤝 Plantas amigas</h4><p>${escapeHtml(planta.amigas)}</p></div>` : "") +
        (planta.inimigas && planta.inimigas !== "—"
          ? `<div><h4>🚫 Plantas a evitar</h4><p>${escapeHtml(planta.inimigas)}</p></div>`
          : "");
    } else {
      companheiras.hidden = true;
      companheiras.innerHTML = "";
    }
  }

  const problemasEl = $("detalheProblemas");
  if (problemasEl) {
    if (planta.problemas) {
      problemasEl.hidden = false;
      problemasEl.innerHTML = `<strong>⚠️ Pragas/doenças:</strong> ${escapeHtml(planta.problemas)}`;
    } else {
      problemasEl.hidden = true;
      problemasEl.innerHTML = "";
    }
  }

  const fotosWrap = $("detalheFotos");
  if (fotosWrap) {
    let fotosPlanta = [];
    if (planta.topicoId) {
      try {
        fotosPlanta = await RepositorioFotos.listarPorTopico(planta.topicoId);
      } catch (err) {
        console.error("Erro ao listar fotos da planta:", err);
      }
    }
    if (fotosPlanta.length) {
      fotosWrap.hidden = false;
      fotosWrap.innerHTML =
        `<h4>📸 Fotos do cultivo (${fotosPlanta.length})</h4>` +
        `<div class="galeria-grid galeria-grid-pequena">` +
        fotosPlanta
          .map(
            (f) => `
            <button type="button" class="galeria-item" data-foto="${f.id}" title="${escapeHtml(f.nome || "Foto")}">
              <img src="${f.dataUrl}" alt="${escapeHtml(f.nome || "Foto do cultivo")}" loading="lazy" />
            </button>`
          )
          .join("") +
        `</div>`;
    } else {
      fotosWrap.hidden = true;
      fotosWrap.innerHTML = "";
    }
  }

  const btnTopico = $("btnAbrirTopicoPlanta");
  if (btnTopico) btnTopico.hidden = !planta.topicoId;

  const modalDetalhe = $("modalPlantaDetalhe");
  if (modalDetalhe) modalDetalhe.removeAttribute("hidden");
}

function fecharDetalhePlanta() {
  const modalDetalhe = $("modalPlantaDetalhe");
  if (modalDetalhe) modalDetalhe.setAttribute("hidden", "");
  plantaDetalheAtualId = null;
}

async function preencherSelectTopicoPlanta(selecionadoId) {
  const select = $("plantaTopico");
  if (!select) return;
  try {
    const categorias = await RepositorioCategorias.listar();
    const topicos = await RepositorioTopicos.listarTudo();
    const porCategoria = new Map();
    for (const t of topicos) {
      if (!porCategoria.has(t.categoriaId)) porCategoria.set(t.categoriaId, []);
      porCategoria.get(t.categoriaId).push(t);
    }
    let html = `<option value="">Sem tópico associado</option>`;
    for (const c of categorias) {
      const lista = porCategoria.get(c.id) || [];
      if (!lista.length) continue;
      html += `<optgroup label="${escapeHtml(c.nome)}">` +
        lista.map((t) => `<option value="${t.id}" data-categoria-id="${c.id}">${escapeHtml(t.titulo)}</option>`).join("") +
        `</optgroup>`;
      porCategoria.delete(c.id);
    }
    for (const [catId, lista] of porCategoria.entries()) {
      if (!lista.length) continue;
      html += `<optgroup label="Outros">` +
        lista.map((t) => `<option value="${t.id}" data-categoria-id="${catId}">${escapeHtml(t.titulo)}</option>`).join("") +
        `</optgroup>`;
    }
    select.innerHTML = html;
    if (selecionadoId) select.value = String(selecionadoId);
  } catch (err) {
    console.error("Erro ao preencher tópicos da planta:", err);
  }
}

function fecharModalPlanta() {
  const modalEl = $("modalPlantaForm");
  if (modalEl) modalEl.setAttribute("hidden", "");
  const form = $("formPlanta");
  if (form) form.reset();
  const idEl = $("plantaId");
  if (idEl) idEl.value = "";
}

function abrirModalPlanta(planta = null) {
  const modalEl = $("modalPlantaForm");
  if (!modalEl) return;
  const tituloModal = $("tituloModalPlanta");
  if (tituloModal) tituloModal.textContent = planta ? "Editar Planta" : "Nova Planta";

  const definir = (idEl, valor) => {
    const el = $(idEl);
    if (el) el.value = valor;
  };
  definir("plantaId", planta ? planta.id : "");
  definir("plantaNome", planta ? planta.nome || "" : "");
  definir("plantaCientifico", planta ? planta.cientifico || "" : "");
  definir("plantaCategoria", planta ? planta.categoria || "Fruto" : "Fruto");
  definir("plantaIcone", planta ? planta.icone || "" : "");
  definir("plantaEpoca", planta ? planta.epoca || "" : "");
  definir("plantaCiclo", planta ? planta.cicloDias || "" : "");
  definir("plantaEspacamento", planta ? planta.espacamento || "" : "");
  definir("plantaProfundidade", planta ? planta.profundidade || "" : "");
  definir("plantaSol", planta ? planta.sol || "Sol pleno" : "Sol pleno");
  definir("plantaAgua", planta ? planta.agua || "Moderada" : "Moderada");
  definir("plantaDificuldade", planta ? planta.dificuldade || "Fácil" : "Fácil");
  definir("plantaDicas", planta ? planta.dicas || "" : "");
  definir("plantaFamilia", planta ? planta.familia || "" : "");
  definir("plantaCicloTipo", planta ? planta.tipoCiclo || "Anual" : "Anual");
  definir("plantaGerminacao", planta ? planta.germinacao || "" : "");
  definir("plantaColheita", planta ? planta.colheita || "" : "");
  definir("plantaAmigas", planta ? planta.amigas || "" : "");
  definir("plantaInimigas", planta ? planta.inimigas || "" : "");
  definir("plantaProblemas", planta ? planta.problemas || "" : "");

  const preview = $("previewIconePlanta");
  if (preview) preview.textContent = extrairPrimeiroEmoji(planta ? planta.icone || "" : "") || "🌱";

  preencherSelectTopicoPlanta(planta ? planta.topicoId || "" : "");

  modalEl.removeAttribute("hidden");
  const nomeEl = $("plantaNome");
  if (nomeEl) nomeEl.focus();
}

// ---------------------------------------------------------------------------
// 9c. PORTAL DA HORTA + TAREFAS/REGA
// ---------------------------------------------------------------------------

function badgeTipoTarefa(tipo) {
  const info = TIPOS_TAREFA.find((t) => t.valor === tipo) || TIPOS_TAREFA[TIPOS_TAREFA.length - 1];
  return `<span class="badge badge-tipo badge-tipo-${info.valor}">${info.icone} ${info.label}</span>`;
}

function rotuloFrequencia(freq) {
  const info = FREQUENCIAS_TAREFA.find((f) => f.valor === freq);
  return info && info.valor !== "nenhuma" ? `🔁 ${info.label}` : "";
}

function linhaTarefaHtml(tarefa, mapaTopicos, mapaCategorias) {
  const hoje = hojeISO();
  const atrasada = !tarefa.concluida && tarefa.data && tarefa.data < hoje;
  const topico = tarefa.topicoId && mapaTopicos ? mapaTopicos.get(tarefa.topicoId) : null;
  const categoria = topico && mapaCategorias
    ? mapaCategorias.get(topico.categoriaId)
    : tarefa.categoriaId && mapaCategorias
      ? mapaCategorias.get(tarefa.categoriaId)
      : null;
  const rotuloVinculo = topico
    ? `<span class="topico-tag">📝 ${escapeHtml(topico.titulo)}</span>`
    : categoria
      ? `<span class="topico-tag">📁 ${escapeHtml(categoria.nome)}</span>`
      : "";
  return `
    <div class="tarefa-linha ${tarefa.concluida ? "tarefa-concluida" : ""} ${atrasada ? "tarefa-atrasada" : ""}">
      <input type="checkbox" class="tarefa-check" data-concluir="${tarefa.id}" ${tarefa.concluida ? "checked" : ""} aria-label="Marcar como concluída" />
      <div class="tarefa-info">
        <div class="tarefa-titulo-linha">
          <span class="tarefa-titulo">${escapeHtml(tarefa.titulo)}</span>
          ${badgeTipoTarefa(tarefa.tipo)}
          ${badgePrioridade(tarefa.prioridade)}
          ${rotuloVinculo}
        </div>
        <div class="tarefa-meta">
          <span>📅 ${tarefa.data ? `${formatarDataCurta(tarefa.data, tarefa.hora)} (${rotuloDataRelativo(tarefa.data)})` : "Sem data"}</span>
          ${rotuloFrequencia(tarefa.frequencia) ? `<span>•</span><span>${rotuloFrequencia(tarefa.frequencia)}</span>` : ""}
          ${tarefa.concluida && tarefa.concluidaEm ? `<span>•</span><span>✅ ${formatarData(tarefa.concluidaEm)}</span>` : ""}
        </div>
        ${tarefa.descricao ? `<div class="tarefa-descricao">${escapeHtml(tarefa.descricao)}</div>` : ""}
      </div>
      <div class="tarefa-acoes">
        <button type="button" class="btn-acao-topico" data-acao-tarefa="editar" data-id="${tarefa.id}" title="Editar tarefa" aria-label="Editar tarefa">✎</button>
        <button type="button" class="btn-acao-topico btn-acao-apagar" data-acao-tarefa="apagar" data-id="${tarefa.id}" title="Apagar tarefa" aria-label="Apagar tarefa">🗑</button>
      </div>
    </div>
  `;
}

function ordenarTarefasPendentes(lista) {
  return [...lista].sort((a, b) => {
    const dataA = a.data || "9999-12-31";
    const dataB = b.data || "9999-12-31";
    if (dataA !== dataB) return dataA < dataB ? -1 : 1;
    const porPrioridade = pesoPrioridade(a.prioridade) - pesoPrioridade(b.prioridade);
    if (porPrioridade !== 0) return porPrioridade;
    return new Date(a.criadoEm) - new Date(b.criadoEm);
  });
}

function ordenarTarefasConcluidas(lista) {
  return [...lista].sort((a, b) => new Date(b.concluidaEm || 0) - new Date(a.concluidaEm || 0));
}

function preencherListaTarefas(containerId, tarefas, mapaTopicos, mapaCategorias, mensagemVazio) {
  const container = $(containerId);
  if (!container) return;
  if (!tarefas.length) {
    container.innerHTML = `<div class="estado-vazio tarefas-vazio"><p>${mensagemVazio}</p></div>`;
    return;
  }
  container.innerHTML = tarefas.map((t) => linhaTarefaHtml(t, mapaTopicos, mapaCategorias)).join("");
}

/* Lua: ciclo sinódico ~29,53 dias; referência de Lua Nova conhecida. */
const SINODICO = 29.530588853;
const REFERENCIA_LUA_NOVA = Date.UTC(2000, 0, 6, 18, 14);
const FASES_LUA = [
  { nome: "Lua Nova", emoji: "🌑", dica: "Período de repouso: preparar canteiros, compostar e planear as próximas sementeiras." },
  { nome: "Lua Crescente", emoji: "🌒", dica: "Seiva a subir: segundo a tradição, semear legumes de fruto e flores." },
  { nome: "Quarto Crescente", emoji: "🌓", dica: "Bom para transplantes e sementeiras de plantas de fruto." },
  { nome: "Gibosa Crescente", emoji: "🌔", dica: "Crescimento forte: manter rega e adubação regulares." },
  { nome: "Lua Cheia", emoji: "🌕", dica: "Plantas no pico de energia: colher, regar bem e fazer manutenção." },
  { nome: "Gibosa Minguante", emoji: "🌖", dica: "Energia a baixar: colher hortícolas e guardar sementes maduras." },
  { nome: "Quarto Minguante", emoji: "🌗", dica: "Bom para podar, transplantar e semear hortícolas de raiz (cenouras, beterrabas)." },
  { nome: "Lua Minguante", emoji: "🌘", dica: "Preparar e descansar o solo para o ciclo seguinte." },
];

function idadeDaLua(data) {
  const diffDias = (data.getTime() - REFERENCIA_LUA_NOVA) / 86400000;
  return ((diffDias % SINODICO) + SINODICO) % SINODICO;
}

function indiceFaseLua(idade) {
  return Math.floor(((idade / SINODICO + 1 / 16) % 1) * 8);
}

function luaSvg(idade) {
  const p = idade / SINODICO;
  const r = 38, cx = 50, cy = 50;
  const pontos = [];
  if (p < 0.5) {
    for (let a = -90; a <= 90; a += 5) {
      const rad = (a * Math.PI) / 180;
      pontos.push([cx + r * Math.cos(rad), cy + r * Math.sin(rad)]);
    }
  } else {
    for (let a = 270; a >= 90; a -= 5) {
      const rad = (a * Math.PI) / 180;
      pontos.push([cx + r * Math.cos(rad), cy + r * Math.sin(rad)]);
    }
  }
  for (let i = 0; i <= 36; i++) {
    const phi = Math.PI - (i / 36) * Math.PI;
    pontos.push([cx + r * Math.cos(2 * Math.PI * p) * Math.sin(phi), cy - r * Math.cos(phi)]);
  }
  const pts = pontos.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 100 100" class="lua-svg" role="img" aria-label="Fase da lua"><circle cx="50" cy="50" r="38" fill="#141a24" stroke="#3a4556" stroke-width="1.5"/><polygon points="${pts}" fill="#e9e2c0"/><circle cx="50" cy="50" r="38" fill="none" stroke="#3a4556" stroke-width="1.5"/></svg>`;
}

function proximaFaseLua(fracaoAlvo) {
  const p = idadeDaLua(new Date()) / SINODICO;
  const deltaDias = (((fracaoAlvo - p) % 1) + 1) % 1 * SINODICO;
  const deslocamento = deltaDias < 0.5 ? 0 : Math.ceil(deltaDias);
  return { iso: adicionarDias(hojeISO(), deslocamento), dias: Math.round(deltaDias) };
}

function renderizarCalendarioLunar(tarefas) {
  const agora = new Date();
  const idade = idadeDaLua(agora);
  const p = idade / SINODICO;
  const iluminacao = (1 - Math.cos(2 * Math.PI * p)) / 2;
  const fase = FASES_LUA[indiceFaseLua(idade)];

  const svgEl = $("luaSvg");
  if (svgEl) svgEl.innerHTML = luaSvg(idade);
  const nomeEl = $("luaFaseNome");
  if (nomeEl) nomeEl.textContent = `${fase.emoji} ${fase.nome}`;
  const detalhesEl = $("luaDetalhes");
  if (detalhesEl) {
    detalhesEl.textContent = `${idade.toFixed(1).replace(".", ",")} dias • ${p < 0.5 ? "🌔 a crescer" : "🌖 a minguar"}`;
  }
  const fillEl = $("luaBarraFill");
  if (fillEl) fillEl.style.width = `${Math.round(iluminacao * 100)}%`;
  const iluminacaoEl = $("luaIluminacao");
  if (iluminacaoEl) iluminacaoEl.textContent = `${Math.round(iluminacao * 100)}% iluminada`;

  const listaProximas = $("luaProximas");
  if (listaProximas) {
    const cheia = proximaFaseLua(0.5);
    const nova = proximaFaseLua(0);
    listaProximas.innerHTML =
      `<li>🌕 Cheia: <strong>${formatarDataCurta(cheia.iso)}</strong> (${rotuloDataRelativo(cheia.iso)})</li>` +
      `<li>🌑 Nova: <strong>${formatarDataCurta(nova.iso)}</strong> (${rotuloDataRelativo(nova.iso)})</li>`;
  }

  const dicaEl = $("luaDica");
  if (dicaEl) dicaEl.textContent = `🌱 Na tradição da horta: ${fase.dica}`;

  // Calendário do mês (offset navegado pelas setas)
  const base = new Date(agora.getFullYear(), agora.getMonth() + estado.calendarioOffsetMeses, 1);
  const ano = base.getFullYear();
  const mes = base.getMonth();
  const tituloEl = $("calendarioTitulo");
  if (tituloEl) {
    const titulo = base.toLocaleDateString("pt-PT", { month: "long", year: "numeric" });
    tituloEl.textContent = titulo.charAt(0).toUpperCase() + titulo.slice(1);
  }

  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const primeiroDiaSemana = (new Date(ano, mes, 1).getDay() + 6) % 7; // segunda = 0
  const hoje = hojeISO();
  const tarefasPorData = new Map();
  for (const t of tarefas || []) {
    if (t.data && !t.concluida) tarefasPorData.set(t.data, (tarefasPorData.get(t.data) || 0) + 1);
  }

  const diasEl = $("calendarioDias");
  if (diasEl) {
    let html = "";
    for (let i = 0; i < primeiroDiaSemana; i++) html += `<span class="cal-vazio"></span>`;
    const mudancasFase = [];
    let indiceAnterior = null;
    for (let dia = 1; dia <= diasNoMes; dia++) {
      const iso = `${ano}-${String(mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
      const idadeDia = idadeDaLua(new Date(ano, mes, dia, 12));
      const idx = indiceFaseLua(idadeDia);
      if (indiceAnterior !== null && idx !== indiceAnterior) {
        mudancasFase.push({ iso, fase: FASES_LUA[idx] });
      }
      indiceAnterior = idx;
      const faseDia = FASES_LUA[idx];
      const nTarefas = tarefasPorData.get(iso) || 0;
      html += `
        <button type="button" class="cal-dia ${iso === hoje ? "cal-hoje" : ""}" data-data="${iso}" title="${iso} — ${faseDia.nome}${nTarefas ? ` (${nTarefas} tarefa(s))` : ""}. Toca para criar uma tarefa.">
          <span class="cal-num">${dia}</span>
          <span class="cal-lua" aria-hidden="true">${faseDia.emoji}</span>
          ${nTarefas ? `<span class="cal-ponto" aria-hidden="true"></span>` : ""}
        </button>`;
    }
    diasEl.innerHTML = html;

    const listaFasesMes = $("luaFasesMes");
    if (listaFasesMes) {
      listaFasesMes.innerHTML = mudancasFase.length
        ? mudancasFase
            .map(
              (m) =>
                `<li><span>${m.fase.emoji} ${m.fase.nome}</span><strong>${formatarDataCurta(m.iso)}</strong></li>`
            )
            .join("")
        : `<li>Sem mudança de fase neste mês.</li>`;
    }
  }
}

async function renderizarPortal() {
  const dataEl = $("portalData");
  if (dataEl) dataEl.textContent = formatarDataLonga(new Date().toISOString());

  let tarefas = [];
  let categorias = [];
  let topicos = [];
  try {
    tarefas = await RepositorioTarefas.listarTudo();
    categorias = await RepositorioCategorias.listar();
    topicos = await RepositorioTopicos.listarTudo();
  } catch (err) {
    console.error("Erro ao carregar o portal:", err);
  }

  const catPorId = new Map(categorias.map((c) => [c.id, c]));
  const topPorId = new Map(topicos.map((t) => [t.id, t]));
  const hoje = hojeISO();
  const em7Dias = adicionarDias(hoje, 7);
  const inicioSemana = adicionarDias(hoje, -6);

  const pendentes = tarefas.filter((t) => !t.concluida);
  const concluidas = tarefas.filter((t) => t.concluida);
  const paraFazer = ordenarTarefasPendentes(
    pendentes.filter((t) => !t.data || t.data <= hoje)
  );
  const proximas = ordenarTarefasPendentes(
    pendentes.filter((t) => t.data && t.data > hoje && t.data <= em7Dias)
  );
  const concluidasRecentes = ordenarTarefasConcluidas(concluidas).slice(0, 5);
  const concluidasSemana = concluidas.filter(
    (t) => t.concluidaEm && t.concluidaEm.slice(0, 10) >= inicioSemana
  ).length;

  const definirStat = (id, valor) => {
    const el = $(id);
    if (el) el.textContent = valor;
  };
  definirStat("statPortalHoje", pendentes.filter((t) => t.data === hoje).length);
  definirStat("statPortalAtrasadas", pendentes.filter((t) => t.data && t.data < hoje).length);
  definirStat("statPortalRegas", pendentes.filter((t) => t.tipo === "rega" && t.data && t.data <= hoje).length);
  definirStat("statPortalConcluidas", concluidasSemana);

  preencherListaTarefas("listaPortalHoje", paraFazer, topPorId, catPorId, "Nada para fazer hoje. Bom descanso! 🌱");
  preencherListaTarefas("listaPortalProximas", proximas, topPorId, catPorId, "Nada agendado para os próximos 7 dias.");
  preencherListaTarefas("listaPortalConcluidas", concluidasRecentes, topPorId, catPorId, "Ainda não concluíste nenhuma tarefa.");
  renderizarCalendarioLunar(tarefas);

  // Widgets do fórum: tópicos recentes (com contagem) e respostas recentes
  const itemForumHtml = (titulo, meta, topicoId, categoriaId) => `
    <button type="button" class="portal-forum-item" data-topico-forum="${topicoId}" data-categoria-forum="${categoriaId}">
      <span class="portal-forum-titulo">${escapeHtml(titulo)}</span>
      <span class="portal-forum-meta">${meta}</span>
    </button>`;

  const listaForum = $("listaPortalForum");
  if (listaForum) {
    const recentes = [...topicos]
      .sort((a, b) => new Date(b.atualizadoEm) - new Date(a.atualizadoEm))
      .slice(0, 5);

    if (!recentes.length) {
      listaForum.innerHTML = `<div class="estado-vazio tarefas-vazio"><p>Ainda não há tópicos no fórum.</p></div>`;
    } else {
      const partes = [];
      for (const t of recentes) {
        const cat = catPorId.get(t.categoriaId);
        let totalRespostas = 0;
        try {
          totalRespostas = (await RepositorioRespostas.listarPorTopico(t.id)).length;
        } catch (err) {
          console.error("Erro ao contar respostas:", err);
        }
        const meta =
          `${cat ? `📁 ${escapeHtml(cat.nome)} • ` : ""}` +
          `💬 ${totalRespostas} resposta${totalRespostas !== 1 ? "s" : ""} • ${formatarData(t.atualizadoEm)}`;
        partes.push(itemForumHtml(t.titulo, meta, t.id, t.categoriaId));
      }
      listaForum.innerHTML = partes.join("");
    }
  }

  const listaRespostasRecentes = $("listaPortalRespostas");
  if (listaRespostasRecentes) {
    let ultimas = [];
    try {
      const todasRespostas = await IDBWrapper.getAll(STORE_RESPOSTAS, "criadoEm", "prev");
      ultimas = todasRespostas
        .filter((r) => topPorId.has(r.topicoId))
        .slice(0, 5);
    } catch (err) {
      console.error("Erro ao carregar respostas recentes:", err);
    }

    if (!ultimas.length) {
      listaRespostasRecentes.innerHTML = `<div class="estado-vazio tarefas-vazio"><p>Ainda não há respostas.</p></div>`;
    } else {
      listaRespostasRecentes.innerHTML = ultimas
        .map((r) => {
          const topico = topPorId.get(r.topicoId);
          const cat = topico ? catPorId.get(topico.categoriaId) : null;
          const trecho = (r.conteudo || "").replace(/\s+/g, " ").trim().slice(0, 70);
          const meta =
            `${cat ? `📁 ${escapeHtml(cat.nome)} • ` : ""}` +
            `${formatarData(r.criadoEm)}${trecho ? ` • “${escapeHtml(trecho)}”` : ""}`;
          return itemForumHtml(topico.titulo, meta, topico.id, topico.categoriaId);
        })
        .join("");
    }
  }
}

async function renderizarTarefas() {
  let tarefas = [];
  let categorias = [];
  let topicos = [];
  try {
    tarefas = await RepositorioTarefas.listarTudo();
    categorias = await RepositorioCategorias.listar();
    topicos = await RepositorioTopicos.listarTudo();
  } catch (err) {
    console.error("Erro ao listar tarefas:", err);
  }

  const catPorId = new Map(categorias.map((c) => [c.id, c]));
  const topPorId = new Map(topicos.map((t) => [t.id, t]));
  const hoje = hojeISO();
  const em7Dias = adicionarDias(hoje, 7);
  const pendentes = tarefas.filter((t) => !t.concluida);
  const concluidas = tarefas.filter((t) => t.concluida);

  const filtro = estado.filtroTarefa || "todas";
  let filtradas;
  let mensagemVazio = "Sem tarefas aqui.";
  if (filtro === "hoje") {
    filtradas = ordenarTarefasPendentes(pendentes.filter((t) => t.data === hoje));
    mensagemVazio = "Nada para hoje.";
  } else if (filtro === "atrasadas") {
    filtradas = ordenarTarefasPendentes(pendentes.filter((t) => t.data && t.data < hoje));
    mensagemVazio = "Nenhuma tarefa atrasada. 🎉";
  } else if (filtro === "proximas") {
    filtradas = ordenarTarefasPendentes(pendentes.filter((t) => t.data && t.data > hoje && t.data <= em7Dias));
    mensagemVazio = "Nada agendado para os próximos 7 dias.";
  } else if (filtro === "concluidas") {
    filtradas = ordenarTarefasConcluidas(concluidas);
    mensagemVazio = "Ainda não concluíste tarefas.";
  } else {
    filtradas = [
      ...ordenarTarefasPendentes(pendentes),
      ...ordenarTarefasConcluidas(concluidas),
    ];
    mensagemVazio = "Sem tarefas registadas. Cria a primeira com “+ Nova Tarefa”.";
  }

  const contador = $("contadorTarefas");
  if (contador) contador.textContent = filtradas.length;

  preencherListaTarefas("listaTarefasPagina", filtradas, topPorId, catPorId, mensagemVazio);
}

// ---------------------------------------------------------------------------
// 9b. RENDERIZAÇÃO – RESULTADOS DA PESQUISA GLOBAL
// ---------------------------------------------------------------------------

async function renderizarPesquisa() {
  const container = $("listaResultados");
  if (!container) return;
  const contador = $("contadorResultados");
  const termo = estado.pesquisa.trim().toLowerCase();

  if (!termo) {
    container.innerHTML = `<div class="estado-vazio"><p>Escreve na barra de pesquisa para procurar em todos os quadros.</p></div>`;
    if (contador) contador.textContent = "0";
    return;
  }

  let topicos = [];
  let categorias = [];
  try {
    categorias = await RepositorioCategorias.listar();
    topicos = await RepositorioTopicos.listarTudo();
  } catch (err) {
    console.error("Erro na pesquisa:", err);
  }

  // Se entretanto o utilizador mudou o texto, descarta este resultado
  if (estado.pesquisa.trim().toLowerCase() !== termo) return;

  const catPorId = new Map(categorias.map((c) => [c.id, c]));
  const resultados = [];

  for (const topico of topicos) {
    if (estado.filtro === "fixados" && !topico.sticky) continue;
    if (estado.filtroEstado && estado.filtroEstado !== "todos" && topico.estado !== estado.filtroEstado) continue;

    const categoria = catPorId.get(topico.categoriaId);
    let respostas = [];
    try {
      respostas = await RepositorioRespostas.listarPorTopico(topico.id);
    } catch (err) {
      console.error("Erro ao listar respostas na pesquisa:", err);
    }

    const textoTopico = `${topico.titulo || ""} ${topico.conteudo || ""} ${(topico.tags || []).join(" ")} ${categoria ? categoria.nome : ""}`.toLowerCase();
    const textoRespostas = respostas.map((r) => r.conteudo || "").join(" ").toLowerCase();

    if (textoTopico.includes(termo) || textoRespostas.includes(termo)) {
      resultados.push({ topico, respostas, categoria });
    }
  }

  if (estado.pesquisa.trim().toLowerCase() !== termo) return;

  resultados.sort((a, b) => {
    if (a.topico.sticky && !b.topico.sticky) return -1;
    if (!a.topico.sticky && b.topico.sticky) return 1;
    const porPrioridade = pesoPrioridade(a.topico.prioridade) - pesoPrioridade(b.topico.prioridade);
    if (porPrioridade !== 0) return porPrioridade;
    return new Date(b.topico.atualizadoEm) - new Date(a.topico.atualizadoEm);
  });

  if (contador) contador.textContent = resultados.length;
  container.innerHTML = "";

  if (resultados.length === 0) {
    container.innerHTML = `
      <div class="estado-vazio">
        <p>Nenhum resultado para “${escapeHtml(estado.pesquisa.trim())}”.</p>
        <p>Experimenta outra palavra (título, conteúdo, tag ou texto de uma resposta).</p>
      </div>
    `;
    return;
  }

  for (const { topico, respostas, categoria } of resultados) {
    const item = document.createElement("article");
    item.className = `topico-item ${topico.sticky ? "topico-fixado" : ""} ${topico.fechado ? "topico-fechado" : ""}`;
    item.innerHTML = `
      <span class="topico-icone" aria-hidden="true">${categoria && categoria.emoji ? categoria.emoji : "📁"}</span>
      <div class="topico-info">
        <div class="topico-titulo-linha">
          <span class="topico-titulo ${topico.fechado ? "topico-fechado" : ""}">${escapeHtml(topico.titulo)}</span>
          ${badgeEstado(topico.estado || "aberto")}
          ${badgePrioridade(topico.prioridade)}
          ${topico.sticky ? '<span class="topico-sticky">📌 Fixado</span>' : ""}
          ${categoria ? `<span class="topico-tag">📁 ${escapeHtml(categoria.nome)}</span>` : ""}
          ${(topico.tags || []).map((tag) => `<span class="topico-tag">${escapeHtml(tag)}</span>`).join("")}
        </div>
        <div class="topico-conteudo-resumo">${escapeHtml(topico.conteudo || "")}</div>
      </div>
      <div class="topico-meta-resumo">
        <div class="topico-contador">
          <strong>${respostas.length}</strong>
          <span>respostas</span>
        </div>
        <div class="topico-data">
          <span class="topico-data-rotulo">Atualizado</span>
          ${formatarData(topico.atualizadoEm)}
        </div>
      </div>
      <span></span>
    `;
    item.addEventListener("click", () => {
      estado.categoriaAtivaId = topico.categoriaId;
      estado.topicoAtivoId = topico.id;
      estado.vistaAtual = "topico";
      navegar();
    });
    container.appendChild(item);
  }
}

// ---------------------------------------------------------------------------
// 10. NAVEGAÇÃO ENTRE VISTAS
// ---------------------------------------------------------------------------

function navegar() {
  [els.vistaPortal, els.vistaCategorias, els.vistaTopicos, els.vistaTopico, els.vistaPesquisa, els.vistaTarefas, els.vistaWiki, els.vistaBackup].forEach((v) => {
    if (!v) return;
    v.classList.remove("vista-ativa");
    v.setAttribute("hidden", "");
  });

  const nomeVista =
    estado.vistaAtual.charAt(0).toUpperCase() + estado.vistaAtual.slice(1);
  const vistaAtiva = $(`vista${nomeVista}`);
  if (vistaAtiva) {
    vistaAtiva.classList.add("vista-ativa");
    vistaAtiva.removeAttribute("hidden");
  }

  els.navItens.forEach((item) => {
    item.classList.toggle("nav-item-ativo", item.dataset.vista === estado.vistaAtual);
  });

  // Tabs superiores (estilo SMF)
  document.querySelectorAll(".tab").forEach((tab) => {
    const ativa =
      (tab.dataset.tab === "portal" && estado.vistaAtual === "portal") ||
      (tab.dataset.tab === "forum" &&
        ["categorias", "topicos", "topico", "pesquisa"].includes(estado.vistaAtual)) ||
      (tab.dataset.tab === "tarefas" && estado.vistaAtual === "tarefas") ||
      (tab.dataset.tab === "wiki" && estado.vistaAtual === "wiki") ||
      (tab.dataset.tab === "backup" && estado.vistaAtual === "backup");
    tab.classList.toggle("tab-ativa", ativa);
  });

  // Breadcrumb
  const breadcrumb = $("breadcrumb");
  if (breadcrumb) {
    if (estado.vistaAtual === "categorias") {
      breadcrumb.textContent = "Raiz Digital";
    } else if (estado.vistaAtual === "topicos") {
      breadcrumb.textContent = `Raiz Digital › ${els.tituloCategoria ? els.tituloCategoria.textContent : "Tópicos"}`;
    } else if (estado.vistaAtual === "topico") {
      breadcrumb.textContent = `Raiz Digital › ${els.tituloCategoria ? els.tituloCategoria.textContent : ""} › ${els.tituloTopico ? els.tituloTopico.textContent : "Tópico"}`;
    } else if (estado.vistaAtual === "backup") {
      breadcrumb.textContent = "Raiz Digital › Definições & Backup";
    }
  }

  const emTopicos = estado.vistaAtual === "topicos";
  if (els.divSelectCategoria) {
    els.divSelectCategoria.hidden = !emTopicos || estado.filtro !== "categoria";
  }
  if (els.divSelectEstado) {
    els.divSelectEstado.hidden = !(emTopicos || estado.vistaAtual === "pesquisa");
  }

  // Barra de pesquisa do Fórum: visível em todas as vistas do Fórum
  // (fica sempre montada, para escrever não perder o foco ao pesquisar)
  const barraPesquisaForum = $("barraPesquisaForum");
  if (barraPesquisaForum) {
    barraPesquisaForum.hidden = !["categorias", "topicos", "topico", "pesquisa"].includes(
      estado.vistaAtual
    );
  }

  switch (estado.vistaAtual) {
    case "categorias":
      renderizarCategorias();
      break;
    case "topicos":
      renderizarTopicos();
      break;
    case "topico":
      renderizarTopico();
      break;
    case "pesquisa":
      renderizarPesquisa();
      break;
    case "portal":
      renderizarPortal();
      break;
    case "tarefas":
      renderizarTarefas();
      break;
    case "wiki":
      renderizarWiki();
      break;
    case "backup":
      renderizarDefinicoes();
      break;
  }
}

// ---------------------------------------------------------------------------
// 11. DEFINIÇÕES / ESTATÍSTICAS / ÚLTIMO BACKUP
// ---------------------------------------------------------------------------

async function renderizarDefinicoes() {
  let categorias, topicos, respostas, tarefas = [], plantas = [], fotos = [];
  try {
    categorias = await RepositorioCategorias.listar();
    topicos = await RepositorioTopicos.listarTudo();
    respostas = await IDBWrapper.getAll(STORE_RESPOSTAS, "criadoEm", "prev");
    tarefas = await RepositorioTarefas.listarTudo();
    plantas = await RepositorioPlantas.listar();
  } catch (err) {
    console.error("Erro ao carregar estatísticas:", err);
    return;
  }

  const statCategorias = $("statCategorias");
  const statTopicos = $("statTopicos");
  const statRespostas = $("statRespostas");
  const statTarefas = $("statTarefas");
  const statPlantas = $("statPlantas");
  const statEspaco = $("statEspaco");

  if (statCategorias) statCategorias.textContent = categorias.length;
  if (statTopicos) statTopicos.textContent = topicos.length;
  if (statRespostas) statRespostas.textContent = respostas.length;
  if (statTarefas) statTarefas.textContent = tarefas.length;
  if (statPlantas) statPlantas.textContent = plantas.length;

  try {
    const estimativa = await navigator.storage.estimate();
    const bytes = estimativa.usage || 0;
    if (statEspaco) statEspaco.textContent = formatarBytes(bytes);
  } catch {
    if (statEspaco) statEspaco.textContent = "—";
  }

  const textoBackup = $("textoUltimoBackup");
  const lembrete = $("lembreteBackup");

  try {
    const meta = await IDBWrapper.getMeta();
    const ultimo = meta && meta.ultimoBackupEm ? new Date(meta.ultimoBackupEm) : null;

    if (textoBackup) {
      textoBackup.textContent = ultimo
        ? `Último backup: ${formatarData(ultimo.toISOString())}`
        : "Aguardando primeiro export JSON…";
    }
    if (lembrete) {
      if (!ultimo) {
        lembrete.hidden = true;
      } else {
        const dias = (Date.now() - ultimo.getTime()) / (1000 * 60 * 60 * 24);
        lembrete.hidden = dias <= 7;
      }
    }
  } catch (err) {
    console.error("Erro ao ler meta de backup:", err);
  }
}

function formatarBytes(bytes) {
  if (!bytes) return "0 B";
  const k = 1024;
  const tamanhos = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + tamanhos[i];
}

// ---------------------------------------------------------------------------
// 12. MODAIS – CRIAR / EDITAR CATEGORIA
// ---------------------------------------------------------------------------

const modal = $("modal");
const modalFundo = $("modalFundo");
const modalConteudo = $("modalConteudo");
const modalTitulo = $("modalTitulo");
const formModal = $("formModal");
const campoId = $("campoId");
const campoTipo = $("campoTipo");
const campoNome = $("campoNome");
const campoDescricao = $("campoDescricao");
const campoEmoji = $("campoEmoji");
const campoTags = $("campoTags");
const campoEstado = $("campoEstado");
const campoEstadoContainer = $("campoEstadoContainer");
const campoCategoriaTopico = $("campoCategoriaTopico");
const campoCategoriaPai = $("campoCategoriaPai");
const campoPrioridade = $("campoPrioridade");
const campoSticky = $("campoSticky");
const btnFecharModal = $("btnFecharModal");
const btnCancelarModal = $("btnCancelarModal");

let autoSaveTimeout = null;
/* Rascunho associado ao formulário atualmente aberto (para descartar ao cancelar). */
let rascunhoModalAtual = null;

/* Fotos do formulário (novas por anexar + já guardadas ao editar). */
let fotosPendentes = [];
let fotosExistentes = [];
let fotosRemovidasIds = new Set();

function limparFotosFormulario() {
  fotosPendentes = [];
  fotosExistentes = [];
  fotosRemovidasIds = new Set();
  renderizarPreviasFotosFormulario();
}

function renderizarPreviasFotosFormulario() {
  const container = $("previasFotosFormulario");
  if (!container) return;
  const existentesHtml = fotosExistentes
    .map(
      (f) => `
      <span class="foto-pendente" title="${escapeHtml(f.nome || "Foto")}">
        <img src="${f.dataUrl}" alt="${escapeHtml(f.nome || "Foto anexada")}" />
        <button type="button" class="foto-remover" data-remover="${f.id}" aria-label="Remover foto">×</button>
      </span>`
    )
    .join("");
  const pendentesHtml = fotosPendentes
    .map(
      (f, indice) => `
      <span class="foto-pendente foto-pendente-nova" title="${escapeHtml(f.nome || "Foto nova")}">
        <img src="${f.dataUrl}" alt="${escapeHtml(f.nome || "Foto nova")}" />
        <button type="button" class="foto-remover" data-remover="pendente" data-indice="${indice}" aria-label="Remover foto nova">×</button>
      </span>`
    )
    .join("");
  container.innerHTML = existentesHtml + pendentesHtml;
}

/* Ajusta rótulos, largura e sidebar do modal consoante o tipo. */
function definirRotulosModal(tipo) {
  const ehTopico = tipo === "topico";
  if (modalConteudo) modalConteudo.classList.toggle("modal-largo", ehTopico);

  const sidebar = $("sidebarTopico");
  if (sidebar) sidebar.style.display = ehTopico ? "block" : "none";

  const grade = $("gradeTopicoForm");
  if (grade) grade.classList.toggle("coluna-unica", !ehTopico);

  const campoFotosContainer = $("campoFotosContainer");
  if (campoFotosContainer) {
    campoFotosContainer.style.display = tipo === "categoria" ? "none" : "block";
  }

  const campoCategoriaPaiContainer = $("campoCategoriaPaiContainer");
  if (campoCategoriaPaiContainer) {
    campoCategoriaPaiContainer.style.display = tipo === "categoria" ? "block" : "none";
  }

  const labelNome = $("labelNome");
  if (labelNome) {
    labelNome.textContent =
      tipo === "categoria" ? "Nome do quadro" : tipo === "topico" ? "Título do tópico" : "Nome / Título";
  }

  const labelDescricao = $("labelDescricao");
  if (labelDescricao) {
    labelDescricao.textContent =
      tipo === "categoria"
        ? "Descrição do quadro"
        : tipo === "topico"
          ? "Conteúdo do tópico"
          : tipo === "resposta"
            ? "A tua resposta"
            : "Descrição / Conteúdo";
  }

  if (!ehTopico) {
    const info = $("infoTopicoModal");
    if (info) info.hidden = true;
    const btnApagarModal = $("btnApagarNoModal");
    if (btnApagarModal) btnApagarModal.hidden = true;
    const btnDuplicarModal = $("btnDuplicarNoModal");
    if (btnDuplicarModal) btnDuplicarModal.hidden = true;
  }
}

/* Pré-visualização Markdown em direto (render segura, sem HTML externo). */
function atualizarPreviewMd() {
  const preview = $("previewMd");
  if (!preview || preview.hidden || !campoDescricao) return;
  const valor = campoDescricao.value.trim();
  preview.innerHTML = valor
    ? renderMarkdown(valor)
    : '<span class="preview-vazio">Nada para pré-visualizar…</span>';
}

/* Insere formatação Markdown à volta da seleção (ou do texto de exemplo). */
function inserirFormatoMarkdown(antes, depois, exemplo = "texto") {
  const ta = campoDescricao;
  if (!ta) return;
  const inicio = ta.selectionStart !== null ? ta.selectionStart : ta.value.length;
  const fim = ta.selectionEnd !== null ? ta.selectionEnd : inicio;
  const selecao = ta.value.slice(inicio, fim) || exemplo;
  ta.value = ta.value.slice(0, inicio) + antes + selecao + depois + ta.value.slice(fim);
  ta.focus();
  ta.setSelectionRange(inicio + antes.length, inicio + antes.length + selecao.length);
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

function fecharModal() {
  if (!modal) return;
  modal.setAttribute("hidden", "");
  if (formModal) formModal.reset();
  if (campoId) campoId.value = "";
  if (campoTipo) campoTipo.value = "";
  if (campoSticky) campoSticky.checked = false;
  if (campoEstado) campoEstado.value = "aberto";

  const campoNomeEl = $("campoNome");
  const campoEmojiEl = $("campoEmoji");
  const campoTagsEl = $("campoTags");
  const campoStickyEl = $("campoSticky");
  if (campoNomeEl && campoNomeEl.closest(".modal-campo")) campoNomeEl.closest(".modal-campo").style.display = "block";
  if (campoNomeEl) campoNomeEl.required = false;
  if (campoEmojiEl && campoEmojiEl.closest(".modal-campo")) campoEmojiEl.closest(".modal-campo").style.display = "block";
  if (campoTagsEl && campoTagsEl.closest(".modal-campo")) campoTagsEl.closest(".modal-campo").style.display = "block";
  if (campoStickyEl && campoStickyEl.closest(".modal-opcoes")) campoStickyEl.closest(".modal-opcoes").style.display = "block";
  if (campoEstadoContainer) campoEstadoContainer.style.display = "block";

  if (modalConteudo) modalConteudo.classList.remove("modal-largo");
  const sidebarTopico = $("sidebarTopico");
  if (sidebarTopico) sidebarTopico.style.display = "block";
  const infoTopicoModal = $("infoTopicoModal");
  if (infoTopicoModal) infoTopicoModal.hidden = true;
  const btnApagarModal = $("btnApagarNoModal");
  if (btnApagarModal) btnApagarModal.hidden = true;
  const btnDuplicarModal = $("btnDuplicarNoModal");
  if (btnDuplicarModal) btnDuplicarModal.hidden = true;
  const previewMd = $("previewMd");
  if (previewMd) previewMd.hidden = true;
  const btnPreviewMd = $("btnPreviewMd");
  if (btnPreviewMd) btnPreviewMd.setAttribute("aria-pressed", "false");

  limparFotosFormulario();

  const autoSaveIndicator = $("autoSaveIndicator");
  const autoSaveStatus = $("autoSaveStatus");
  if (autoSaveIndicator) autoSaveIndicator.hidden = true;
  if (autoSaveStatus) autoSaveStatus.hidden = true;
  if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
  rascunhoModalAtual = null;
}

/* Cancelar (✕, Cancelar, Esc ou clicar fora) descarta o rascunho guardado,
   para o texto antigo não reaparecer na próxima vez. */
async function descartarRascunhoEFecharModal() {
  if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
  const atual = rascunhoModalAtual;
  if (atual) {
    try {
      await RepositorioRascunhos.limpar(atual.tipo, atual.alvoId);
    } catch (err) {
      console.error("Erro ao descartar rascunho:", err);
    }
  }
  fecharModal();
}

if (btnFecharModal) btnFecharModal.addEventListener("click", descartarRascunhoEFecharModal);
if (btnCancelarModal) btnCancelarModal.addEventListener("click", descartarRascunhoEFecharModal);
if (modalFundo) modalFundo.addEventListener("click", descartarRascunhoEFecharModal);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modal && !modal.hasAttribute("hidden")) descartarRascunhoEFecharModal();
});

function mostrarAutoSave(status) {
  const indicator = $("autoSaveIndicator");
  const statusEl = $("autoSaveStatus");
  if (indicator) indicator.hidden = true;
  if (statusEl) statusEl.hidden = true;
  if (status === "saving" && indicator) indicator.hidden = false;
  else if (status === "saved" && statusEl) {
    statusEl.hidden = false;
    setTimeout(() => { statusEl.hidden = true; }, 1500);
  }
}

function debounceAutoSave(tipo, alvoId, campos) {
  if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
  mostrarAutoSave("saving");
  autoSaveTimeout = setTimeout(async () => {
    try {
      await RepositorioRascunhos.salvar(tipo, alvoId, campos);
      mostrarAutoSave("saved");
    } catch (err) {
      console.error("Erro no auto-save:", err);
    }
  }, 800);
}

function abrirModalCategoria(categoria = null) {
  if (modalTitulo) modalTitulo.textContent = categoria ? "Editar Categoria" : "Nova Categoria";
  if (campoTipo) campoTipo.value = "categoria";
  definirRotulosModal("categoria");
  if (campoId) campoId.value = categoria ? categoria.id : "";

  if (campoNome) campoNome.value = categoria ? categoria.nome : "";
  if (campoDescricao) campoDescricao.value = categoria ? (categoria.descricao || "") : "";
  if (campoEmoji) campoEmoji.value = categoria ? (categoria.emoji || "") : "";
  atualizarPreviewEmoji();
  preencherSelectCategoriaPai(categoria ? categoria.categoriaPaiId || "" : "", categoria ? categoria.id : null);
  if (campoTags) campoTags.value = "";
  if (campoSticky) campoSticky.checked = false;
  if (campoEstadoContainer) campoEstadoContainer.style.display = "none";

  const campoTagsEl = $("campoTags");
  const campoStickyEl = $("campoSticky");
  if (campoTagsEl && campoTagsEl.closest(".modal-campo")) campoTagsEl.closest(".modal-campo").style.display = "none";
  if (campoStickyEl && campoStickyEl.closest(".modal-opcoes")) campoStickyEl.closest(".modal-opcoes").style.display = "none";

  if (modal) modal.removeAttribute("hidden");
  if (campoNome) campoNome.focus();

  configurarAutoSaveModal("categoria", categoria ? categoria.id : "nova");
}

formModal.addEventListener("submit", async (e) => {
  e.preventDefault();
  const tipo = campoTipo ? campoTipo.value : "";

  // Validação manual (o formulário usa novalidate porque alguns campos
  // ficam escondidos consoante o tipo — ex.: Nome/Título na Resposta)
  if (!campoDescricao || !campoDescricao.value.trim()) {
    alert("Escreva o conteúdo antes de guardar.");
    if (campoDescricao) campoDescricao.focus();
    return;
  }
  if ((tipo === "categoria" || tipo === "topico") && campoNome && !campoNome.value.trim()) {
    alert("Preencha o nome/título antes de guardar.");
    campoNome.focus();
    return;
  }

  let novoIdTopico = null;
  let novoIdResposta = null;

  try {
    if (tipo === "categoria") {
      const categoria = {
        nome: campoNome ? campoNome.value.trim() : "",
        descricao: campoDescricao ? campoDescricao.value.trim() : "",
        emoji: campoEmoji ? extrairPrimeiroEmoji(campoEmoji.value) : "",
        categoriaPaiId:
          campoCategoriaPai && campoCategoriaPai.value ? Number(campoCategoriaPai.value) : null,
        ordem: Date.now(),
      };
      if (campoId && campoId.value) {
        await RepositorioCategorias.atualizar(campoId.value, categoria);
      } else {
        await RepositorioCategorias.criar(categoria);
      }
      if (campoId && campoId.value) await RepositorioRascunhos.limpar("categoria", campoId.value);
      else await RepositorioRascunhos.limpar("categoria", "nova");
    } else if (tipo === "topico") {
      // Ao editar, preserva o estado "fechado" já guardado
      let fechadoExistente = false;
      if (campoId && campoId.value) {
        const existente = await RepositorioTopicos.obter(campoId.value);
        if (existente) fechadoExistente = !!existente.fechado;
      }
      const categoriaId =
        campoCategoriaTopico && campoCategoriaTopico.value
          ? Number(campoCategoriaTopico.value)
          : estado.categoriaAtivaId;
      const topico = {
        categoriaId: Number(categoriaId),
        titulo: campoNome ? campoNome.value.trim() : "",
        conteudo: campoDescricao ? campoDescricao.value.trim() : "",
        tags: campoTags ? campoTags.value.split(",").map((t) => t.trim()).filter(Boolean) : [],
        sticky: campoSticky ? campoSticky.checked : false,
        fechado: fechadoExistente,
        estado: campoEstado ? campoEstado.value : "aberto",
        prioridade: campoPrioridade ? campoPrioridade.value : "normal",
      };
      if (campoId && campoId.value) {
        await RepositorioTopicos.atualizar(campoId.value, topico);
      } else {
        novoIdTopico = await RepositorioTopicos.criar(topico);
      }
      // Se mudou de quadro ao editar, a vista atual passa a ser o novo quadro
      if (campoId && campoId.value && Number(categoriaId) !== Number(estado.categoriaAtivaId)) {
        estado.categoriaAtivaId = Number(categoriaId);
      }
      await RepositorioRascunhos.limpar("topico", categoriaId);
    } else if (tipo === "resposta") {
      const resposta = {
        topicoId: Number(estado.topicoAtivoId),
        conteudo: campoDescricao ? campoDescricao.value.trim() : "",
      };
      if (campoId && campoId.value) {
        await RepositorioRespostas.atualizar(campoId.value, resposta);
      } else {
        novoIdResposta = await RepositorioRespostas.criar(resposta);
      }
      await RepositorioRascunhos.limpar("resposta", estado.topicoAtivoId);
    }
  } catch (err) {
    alert("Erro ao guardar: " + err.message);
    return;
  }

  // Fotos anexadas ao tópico ou à resposta (novas + remoções da edição)
  try {
    const alvoFotoId =
      tipo === "topico"
        ? Number(novoIdTopico || (campoId ? campoId.value : ""))
        : tipo === "resposta"
          ? Number(novoIdResposta || (campoId ? campoId.value : ""))
          : null;
    if (alvoFotoId) {
      for (const removidaId of fotosRemovidasIds) {
        await RepositorioFotos.eliminar(removidaId);
      }
      for (const pendente of fotosPendentes) {
        await RepositorioFotos.criar({
          topicoId: tipo === "topico" ? alvoFotoId : estado.topicoAtivoId,
          respostaId: tipo === "resposta" ? alvoFotoId : null,
          nome: pendente.nome,
          dataUrl: pendente.dataUrl,
        });
      }
    }
  } catch (err) {
    console.error("Erro ao guardar fotos:", err);
  }

  // Limpeza final do rascunho deste formulário (inclui edições)
  try {
    if (rascunhoModalAtual) {
      await RepositorioRascunhos.limpar(rascunhoModalAtual.tipo, rascunhoModalAtual.alvoId);
    }
  } catch (err) {
    console.error("Erro ao limpar rascunho após guardar:", err);
  }

  fecharModal();
  navegar();
});

function configurarAutoSaveModal(tipo, alvoId) {
  rascunhoModalAtual = { tipo, alvoId };
  // Liga os listeners uma única vez; o tipo/alvo são lidos no momento
  // de cada edição (evita listeners duplicados e rascunhos trocados).
  if (campoDescricao && campoDescricao.dataset.autoSaveLigado) return;
  if (campoDescricao) campoDescricao.dataset.autoSaveLigado = "1";

  const disparar = () => {
    const tipoAtual = campoTipo ? campoTipo.value : tipo;
    if (!tipoAtual) return;
    let alvoAtual = alvoId;
    if (tipoAtual === "resposta") {
      alvoAtual = (campoId && campoId.value) || estado.topicoAtivoId;
    } else if (tipoAtual === "topico") {
      alvoAtual = (campoId && campoId.value) || estado.categoriaAtivaId;
    } else if (tipoAtual === "categoria") {
      alvoAtual = (campoId && campoId.value) || "nova";
    }
    if (alvoAtual === null || alvoAtual === undefined || alvoAtual === "") return;

    const campos = {
      nome: campoNome ? campoNome.value : "",
      descricao: campoDescricao ? campoDescricao.value : "",
      tags: campoTags ? campoTags.value : "",
      estado: campoEstado ? campoEstado.value : "",
      sticky: campoSticky ? campoSticky.checked : false,
      prioridade: campoPrioridade ? campoPrioridade.value : "",
      categoriaTopico: campoCategoriaTopico ? campoCategoriaTopico.value : "",
    };
    debounceAutoSave(tipoAtual, alvoAtual, campos);
  };

  if (campoNome) campoNome.addEventListener("input", disparar);
  if (campoDescricao) campoDescricao.addEventListener("input", disparar);
  if (campoTags) campoTags.addEventListener("input", disparar);
  if (campoEstado) campoEstado.addEventListener("change", disparar);
  if (campoSticky) campoSticky.addEventListener("change", disparar);
}

// ---------------------------------------------------------------------------
// 13. MODAIS – CRIAR / EDITAR TÓPICO
// ---------------------------------------------------------------------------

const btnNovoTopico = $("btnNovoTopico");
if (btnNovoTopico) {
  btnNovoTopico.addEventListener("click", () => {
    if (campoTipo) campoTipo.value = "topico";
    definirRotulosModal("topico");
    limparFotosFormulario();
    if (campoPrioridade) campoPrioridade.value = "normal";
    preencherSelectQuadrosTopico(estado.categoriaAtivaId);
    preencherSugestoesTags();
    if (modalTitulo) modalTitulo.textContent = "Novo Tópico";
    if (campoId) campoId.value = "";
    if (campoNome) campoNome.value = "";
    if (campoDescricao) campoDescricao.value = "";
    if (campoTags) campoTags.value = "";
    if (campoEmoji) campoEmoji.value = "";
    if (campoSticky) campoSticky.checked = false;
    if (campoEstado) campoEstado.value = "aberto";

    const campoEmojiEl = $("campoEmoji");
    const campoTagsEl = $("campoTags");
    const campoStickyEl = $("campoSticky");
    if (campoEmojiEl && campoEmojiEl.closest(".modal-campo")) campoEmojiEl.closest(".modal-campo").style.display = "none";
    if (campoTagsEl && campoTagsEl.closest(".modal-campo")) campoTagsEl.closest(".modal-campo").style.display = "block";
    if (campoStickyEl && campoStickyEl.closest(".modal-opcoes")) campoStickyEl.closest(".modal-opcoes").style.display = "block";
    if (campoEstadoContainer) campoEstadoContainer.style.display = "block";

    if (modal) modal.removeAttribute("hidden");
    if (campoNome) campoNome.focus();

    const alvoId = estado.categoriaAtivaId;
    RepositorioRascunhos.obter("topico", alvoId).then((rascunho) => {
      // Nunca sobrepor texto que o utilizador já começou a escrever
      if (rascunho && campoNome && campoDescricao && !campoNome.value.trim() && !campoDescricao.value.trim()) {
        if (campoNome) campoNome.value = rascunho.nome || "";
        if (campoDescricao) campoDescricao.value = rascunho.descricao || "";
        if (campoTags) campoTags.value = rascunho.tags || "";
        if (rascunho.estado && campoEstado) campoEstado.value = rascunho.estado;
        if (campoSticky) campoSticky.checked = !!rascunho.sticky;
        if (campoPrioridade && rascunho.prioridade) campoPrioridade.value = rascunho.prioridade;
        if (campoCategoriaTopico && rascunho.categoriaTopico) {
          campoCategoriaTopico.dataset.valorPendente = rascunho.categoriaTopico;
          campoCategoriaTopico.value = rascunho.categoriaTopico;
        }
      }
    });

    configurarAutoSaveModal("topico", alvoId);
  });
}

/* Abre o modal de edição de um tópico (usado pela vista do tópico e pela lista). */
function abrirModalTopico(topico) {
  if (!topico) return;

  if (campoTipo) campoTipo.value = "topico";
  definirRotulosModal("topico");
  if (modalTitulo) modalTitulo.textContent = "Editar Tópico";
  if (campoId) campoId.value = topico.id;
  if (campoNome) campoNome.value = topico.titulo || "";
  if (campoDescricao) campoDescricao.value = topico.conteudo || "";
  if (campoTags) campoTags.value = (topico.tags || []).join(", ");
  if (campoEstado) campoEstado.value = topico.estado || "aberto";
  if (campoSticky) campoSticky.checked = !!topico.sticky;
  if (campoPrioridade) campoPrioridade.value = topico.prioridade || "normal";

  const btnApagarModal = $("btnApagarNoModal");
  if (btnApagarModal) btnApagarModal.hidden = false;
  const btnDuplicarModal = $("btnDuplicarNoModal");
  if (btnDuplicarModal) btnDuplicarModal.hidden = false;
  preencherSelectQuadrosTopico(topico.categoriaId);
  preencherSugestoesTags();
  preencherInfoTopicoModal(topico);
  fotosPendentes = [];
  fotosRemovidasIds = new Set();
  RepositorioFotos.listarPorTopico(topico.id)
    .then((lista) => {
      fotosExistentes = lista.filter((f) => !f.respostaId);
      renderizarPreviasFotosFormulario();
    })
    .catch(() => {
      fotosExistentes = [];
    });

  const campoNomeEl = $("campoNome");
  const campoEmojiEl = $("campoEmoji");
  const campoTagsEl = $("campoTags");
  const campoStickyEl = $("campoSticky");
  if (campoNomeEl && campoNomeEl.closest(".modal-campo")) campoNomeEl.closest(".modal-campo").style.display = "block";
  if (campoEmojiEl && campoEmojiEl.closest(".modal-campo")) campoEmojiEl.closest(".modal-campo").style.display = "none";
  if (campoTagsEl && campoTagsEl.closest(".modal-campo")) campoTagsEl.closest(".modal-campo").style.display = "block";
  if (campoStickyEl && campoStickyEl.closest(".modal-opcoes")) campoStickyEl.closest(".modal-opcoes").style.display = "block";
  if (campoEstadoContainer) campoEstadoContainer.style.display = "block";

  if (modal) modal.removeAttribute("hidden");
  if (campoNome) campoNome.focus();

  configurarAutoSaveModal("topico", topico.id);
}

const btnEditarTopico = $("btnEditarTopico");
if (btnEditarTopico) {
  btnEditarTopico.addEventListener("click", async () => {
    try {
      const topico = await RepositorioTopicos.obter(estado.topicoAtivoId);
      abrirModalTopico(topico);
    } catch (err) {
      console.error("Erro ao obter tópico para editar:", err);
    }
  });
}

const btnApagarTopico = $("btnApagarTopico");
if (btnApagarTopico) {
  btnApagarTopico.addEventListener("click", () => {
    if (estado.topicoAtivoId) confirmarApagarTopico(estado.topicoAtivoId);
  });
}

// ---------------------------------------------------------------------------
// 13b. MODAL DE TAREFA (criar/editar) + ações globais das listas de tarefas
// ---------------------------------------------------------------------------

const modalTarefaEl = $("modalTarefa");
const formTarefaEl = $("formTarefa");
const tarefaIdEl = $("tarefaId");
const tarefaTituloEl = $("tarefaTitulo");
const tarefaTipoEl = $("tarefaTipo");
const tarefaPrioridadeEl = $("tarefaPrioridade");
const tarefaFrequenciaEl = $("tarefaFrequencia");
const tarefaTopicoEl = $("tarefaTopico");
const tarefaDataEl = $("tarefaData");
const tarefaHoraEl = $("tarefaHora");
const tarefaDescricaoEl = $("tarefaDescricao");

/* Seletor de tópicos/cultivos, agrupados por quadro. */
async function preencherSelectTopicoTarefa(selecionadoId) {
  if (!tarefaTopicoEl) return;
  try {
    const categorias = await RepositorioCategorias.listar();
    const topicos = await RepositorioTopicos.listarTudo();
    const porCategoria = new Map();
    for (const t of topicos) {
      if (!porCategoria.has(t.categoriaId)) porCategoria.set(t.categoriaId, []);
      porCategoria.get(t.categoriaId).push(t);
    }

    let html = `<option value="">Sem tópico associado</option>`;
    for (const c of categorias) {
      const lista = porCategoria.get(c.id) || [];
      if (!lista.length) continue;
      html += `<optgroup label="${escapeHtml(c.nome)}">` +
        lista.map((t) => `<option value="${t.id}" data-categoria-id="${c.id}">${escapeHtml(t.titulo)}</option>`).join("") +
        `</optgroup>`;
      porCategoria.delete(c.id);
    }
    // Tópicos cujo quadro já não existe
    for (const [catId, lista] of porCategoria.entries()) {
      if (!lista.length) continue;
      html += `<optgroup label="Outros">` +
        lista.map((t) => `<option value="${t.id}" data-categoria-id="${catId}">${escapeHtml(t.titulo)}</option>`).join("") +
        `</optgroup>`;
    }

    tarefaTopicoEl.innerHTML = html;
    if (selecionadoId) tarefaTopicoEl.value = String(selecionadoId);
  } catch (err) {
    console.error("Erro ao preencher tópicos da tarefa:", err);
  }
}

function fecharModalTarefa() {
  if (!modalTarefaEl) return;
  modalTarefaEl.setAttribute("hidden", "");
  if (formTarefaEl) formTarefaEl.reset();
  if (tarefaIdEl) tarefaIdEl.value = "";
  const btnApagar = $("btnApagarTarefaModal");
  if (btnApagar) btnApagar.hidden = true;
}

function abrirModalTarefa(tarefa = null, dadosIniciais = {}) {
  if (!modalTarefaEl) return;
  const tituloModal = $("tituloModalTarefa");
  if (tituloModal) tituloModal.textContent = tarefa ? "Editar Tarefa" : "Nova Tarefa";

  if (tarefaIdEl) tarefaIdEl.value = tarefa ? tarefa.id : "";
  if (tarefaTituloEl) tarefaTituloEl.value = tarefa ? tarefa.titulo || "" : "";
  if (tarefaTipoEl) tarefaTipoEl.value = tarefa ? tarefa.tipo || "outra" : "rega";
  if (tarefaPrioridadeEl) tarefaPrioridadeEl.value = tarefa ? tarefa.prioridade || "normal" : "normal";
  if (tarefaFrequenciaEl) tarefaFrequenciaEl.value = tarefa ? tarefa.frequencia || "nenhuma" : "nenhuma";
  if (tarefaDataEl) tarefaDataEl.value = tarefa ? tarefa.data || hojeISO() : dadosIniciais.data || hojeISO();
  if (tarefaHoraEl) tarefaHoraEl.value = tarefa ? tarefa.hora || "" : "";
  if (tarefaDescricaoEl) tarefaDescricaoEl.value = tarefa ? tarefa.descricao || "" : "";

  const btnApagar = $("btnApagarTarefaModal");
  if (btnApagar) btnApagar.hidden = !tarefa;

  preencherSelectTopicoTarefa(tarefa ? tarefa.topicoId || "" : "");

  modalTarefaEl.removeAttribute("hidden");
  if (tarefaTituloEl) tarefaTituloEl.focus();
}

if (formTarefaEl) {
  formTarefaEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    const titulo = tarefaTituloEl ? tarefaTituloEl.value.trim() : "";
    if (!titulo) {
      alert("Dá um título à tarefa antes de guardar.");
      if (tarefaTituloEl) tarefaTituloEl.focus();
      return;
    }

    const topicoId =
      tarefaTopicoEl && tarefaTopicoEl.value ? Number(tarefaTopicoEl.value) : null;
    let categoriaId = null;
    const opcaoTopico =
      tarefaTopicoEl && tarefaTopicoEl.selectedOptions.length ? tarefaTopicoEl.selectedOptions[0] : null;
    if (opcaoTopico && opcaoTopico.dataset.categoriaId) {
      categoriaId = Number(opcaoTopico.dataset.categoriaId);
    } else if (topicoId) {
      const topico = await RepositorioTopicos.obter(topicoId);
      categoriaId = topico ? Number(topico.categoriaId) : null;
    }

    const dados = {
      titulo,
      tipo: tarefaTipoEl ? tarefaTipoEl.value : "outra",
      prioridade: tarefaPrioridadeEl ? tarefaPrioridadeEl.value : "normal",
      frequencia: tarefaFrequenciaEl ? tarefaFrequenciaEl.value : "nenhuma",
      topicoId,
      categoriaId,
      data: tarefaDataEl ? tarefaDataEl.value : hojeISO(),
      hora: tarefaHoraEl ? tarefaHoraEl.value : "",
      descricao: tarefaDescricaoEl ? tarefaDescricaoEl.value.trim() : "",
    };

    try {
      let tarefaGuardada = null;
      if (tarefaIdEl && tarefaIdEl.value) {
        const existente = await RepositorioTarefas.obter(tarefaIdEl.value);
        await RepositorioTarefas.atualizar(tarefaIdEl.value, { ...(existente || {}), ...dados });
        tarefaGuardada = await RepositorioTarefas.obter(tarefaIdEl.value);
      } else {
        const novoId = await RepositorioTarefas.criar(dados);
        tarefaGuardada = await RepositorioTarefas.obter(Number(novoId));
      }
      // A nota da tarefa vai automaticamente para o tópico associado
      if (tarefaGuardada) await publicarNotaDaTarefa(tarefaGuardada);
    } catch (err) {
      alert("Erro ao guardar a tarefa: " + err.message);
      return;
    }

    fecharModalTarefa();
    navegar();
  });
}

const btnFecharTarefaEl = $("btnFecharModalTarefa");
if (btnFecharTarefaEl) btnFecharTarefaEl.addEventListener("click", fecharModalTarefa);
const btnCancelarTarefaEl = $("btnCancelarTarefa");
if (btnCancelarTarefaEl) btnCancelarTarefaEl.addEventListener("click", fecharModalTarefa);
const modalFundoTarefaEl = $("modalFundoTarefa");
if (modalFundoTarefaEl) modalFundoTarefaEl.addEventListener("click", fecharModalTarefa);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modalTarefaEl && !modalTarefaEl.hasAttribute("hidden")) {
    fecharModalTarefa();
  }
});

const btnApagarTarefaModalEl = $("btnApagarTarefaModal");
if (btnApagarTarefaModalEl) {
  btnApagarTarefaModalEl.addEventListener("click", () => {
    const id = tarefaIdEl && tarefaIdEl.value ? Number(tarefaIdEl.value) : null;
    fecharModalTarefa();
    if (id) confirmarApagarTarefa(id);
  });
}

document.querySelectorAll(".btn-nova-tarefa").forEach((btn) => {
  btn.addEventListener("click", () => abrirModalTarefa());
});

document.querySelectorAll(".filtro-tarefa").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filtro-tarefa").forEach((b) => b.classList.remove("filtro-ativo"));
    btn.classList.add("filtro-ativo");
    estado.filtroTarefa = btn.dataset.filtrotarefa;
    renderizarTarefas();
  });
});

const btnMesAnterior = $("btnMesAnterior");
if (btnMesAnterior) {
  btnMesAnterior.addEventListener("click", () => {
    estado.calendarioOffsetMeses--;
    renderizarPortal();
  });
}

const btnMesSeguinte = $("btnMesSeguinte");
if (btnMesSeguinte) {
  btnMesSeguinte.addEventListener("click", () => {
    estado.calendarioOffsetMeses++;
    renderizarPortal();
  });
}

const calendarioDiasEl = $("calendarioDias");
if (calendarioDiasEl) {
  calendarioDiasEl.addEventListener("click", (e) => {
    const celula = e.target.closest("[data-data]");
    if (celula) abrirModalTarefa(null, { data: celula.dataset.data });
  });
}

const btnVerTodasTarefas = $("btnVerTodasTarefas");
if (btnVerTodasTarefas) {
  btnVerTodasTarefas.addEventListener("click", () => {
    estado.vistaAtual = "tarefas";
    navegar();
  });
}

// Concluir/desmarcar e ações rápidas (delegação global)
document.addEventListener("change", async (e) => {
  const check = e.target.closest("[data-concluir]");
  if (!check) return;
  try {
    await definirTarefaConcluida(Number(check.dataset.concluir), check.checked);
    navegar();
  } catch (err) {
    console.error("Erro ao concluir tarefa:", err);
    alert("Erro ao atualizar a tarefa: " + err.message);
  }
});

document.addEventListener("click", async (e) => {
  const btnTarefa = e.target.closest("[data-acao-tarefa]");
  if (btnTarefa) {
    const id = Number(btnTarefa.dataset.id);
    const acao = btnTarefa.dataset.acaoTarefa;
    try {
      if (acao === "editar") {
        abrirModalTarefa(await RepositorioTarefas.obter(id));
      } else if (acao === "apagar") {
        confirmarApagarTarefa(id);
      }
    } catch (err) {
      console.error("Erro na ação da tarefa:", err);
    }
    return;
  }

  const btnForum = e.target.closest("[data-topico-forum]");
  if (btnForum) {
    estado.categoriaAtivaId = Number(btnForum.dataset.categoriaForum);
    estado.topicoAtivoId = Number(btnForum.dataset.topicoForum);
    estado.vistaAtual = "topico";
    navegar();
  }
});

// ---------------------------------------------------------------------------
// 14. MODAIS – CRIAR / EDITAR RESPOSTA
// ---------------------------------------------------------------------------

const btnResponder = $("btnResponder");
if (btnResponder) {
  btnResponder.addEventListener("click", () => {
    if (campoTipo) campoTipo.value = "resposta";
    definirRotulosModal("resposta");
    limparFotosFormulario();
    if (modalTitulo) modalTitulo.textContent = "Nova Resposta";
    if (campoId) campoId.value = "";
    if (campoNome) campoNome.value = "";
    if (campoDescricao) campoDescricao.value = "";
    if (campoEmoji) campoEmoji.value = "";
    if (campoTags) campoTags.value = "";
    if (campoSticky) campoSticky.checked = false;

    const campoNomeEl = $("campoNome");
    const campoEmojiEl = $("campoEmoji");
    const campoTagsEl = $("campoTags");
    const campoStickyEl = $("campoSticky");
    if (campoNomeEl && campoNomeEl.closest(".modal-campo")) campoNomeEl.closest(".modal-campo").style.display = "none";
    if (campoEmojiEl && campoEmojiEl.closest(".modal-campo")) campoEmojiEl.closest(".modal-campo").style.display = "none";
    if (campoTagsEl && campoTagsEl.closest(".modal-campo")) campoTagsEl.closest(".modal-campo").style.display = "none";
    if (campoStickyEl && campoStickyEl.closest(".modal-opcoes")) campoStickyEl.closest(".modal-opcoes").style.display = "none";
    if (campoEstadoContainer) campoEstadoContainer.style.display = "none";

    if (modal) modal.removeAttribute("hidden");
    if (campoDescricao) campoDescricao.focus();

    const alvoId = estado.topicoAtivoId;
    RepositorioRascunhos.obter("resposta", alvoId).then((rascunho) => {
      // Nunca sobrepor texto que o utilizador já começou a escrever
      if (rascunho && rascunho.descricao && campoDescricao && !campoDescricao.value.trim()) {
        campoDescricao.value = rascunho.descricao;
      }
    });

    configurarAutoSaveModal("resposta", alvoId);
  });
}

function abrirModalResposta(id) {
  RepositorioRespostas.obter(id).then((resposta) => {
    if (!resposta) return;
    if (campoTipo) campoTipo.value = "resposta";
    definirRotulosModal("resposta");
    if (modalTitulo) modalTitulo.textContent = "Editar Resposta";
    if (campoId) campoId.value = resposta.id;
    if (campoNome) campoNome.value = "";
    if (campoDescricao) campoDescricao.value = resposta.conteudo || "";
    limparFotosFormulario();
    RepositorioFotos.listarPorTopico(resposta.topicoId)
      .then((lista) => {
        fotosExistentes = lista.filter((f) => f.respostaId === resposta.id);
        renderizarPreviasFotosFormulario();
      })
      .catch(() => {
        fotosExistentes = [];
      });

    const campoNomeEl = $("campoNome");
    const campoEmojiEl = $("campoEmoji");
    const campoTagsEl = $("campoTags");
    const campoStickyEl = $("campoSticky");
    if (campoNomeEl && campoNomeEl.closest(".modal-campo")) campoNomeEl.closest(".modal-campo").style.display = "none";
    if (campoEmojiEl && campoEmojiEl.closest(".modal-campo")) campoEmojiEl.closest(".modal-campo").style.display = "none";
    if (campoTagsEl && campoTagsEl.closest(".modal-campo")) campoTagsEl.closest(".modal-campo").style.display = "none";
    if (campoStickyEl && campoStickyEl.closest(".modal-opcoes")) campoStickyEl.closest(".modal-opcoes").style.display = "none";
    if (campoEstadoContainer) campoEstadoContainer.style.display = "none";

    if (modal) modal.removeAttribute("hidden");
    if (campoDescricao) campoDescricao.focus();

    configurarAutoSaveModal("resposta", resposta.id);
  });
}

// ---------------------------------------------------------------------------
// 15. ELIMINAÇÕES (com confirmação)
// ---------------------------------------------------------------------------

const modalConfirmar = $("modalConfirmar");
const modalFundoConfirmar = $("modalFundoConfirmar");
const confirmarTitulo = $("confirmarTitulo");
const confirmarMensagem = $("confirmarMensagem");
const btnCancelarConfirmar = $("btnCancelarConfirmar");
const btnConfirmarEliminar = $("btnConfirmarEliminar");

let acaoPendente = null;

function fecharConfirmar() {
  if (modalConfirmar) modalConfirmar.setAttribute("hidden", "");
  acaoPendente = null;
}

if (btnCancelarConfirmar) btnCancelarConfirmar.addEventListener("click", fecharConfirmar);
if (modalFundoConfirmar) modalFundoConfirmar.addEventListener("click", fecharConfirmar);

if (btnConfirmarEliminar) {
  btnConfirmarEliminar.addEventListener("click", async () => {
    if (!acaoPendente) return;
    const { tipo, id } = acaoPendente;
    try {
      if (tipo === "categoria") {
        // Recolhe toda a subárvore (subcategorias incluídas)
        const todasCats = await RepositorioCategorias.listar();
        const idsCats = new Set(todasCats.map((c) => c.id));
        const filhosPorPai = new Map();
        for (const c of todasCats) {
          const pai = c.categoriaPaiId && idsCats.has(c.categoriaPaiId) ? c.categoriaPaiId : null;
          if (!filhosPorPai.has(pai)) filhosPorPai.set(pai, []);
          filhosPorPai.get(pai).push(c);
        }
        const arvore = [];
        const pilha = [id];
        while (pilha.length) {
          const atual = pilha.pop();
          arvore.push(atual);
          for (const filho of filhosPorPai.get(atual) || []) pilha.push(filho.id);
        }

        const topicoIdsArvore = new Set();
        for (const catId of arvore) {
          const topicos = await RepositorioTopicos.listarPorCategoria(catId);
          for (const t of topicos) {
            topicoIdsArvore.add(t.id);
            const fotos = await RepositorioFotos.listarPorTopico(t.id);
            for (const f of fotos) await RepositorioFotos.eliminar(f.id);
            const respostas = await RepositorioRespostas.listarPorTopico(t.id);
            for (const r of respostas) await RepositorioRespostas.eliminar(r.id);
            await RepositorioTopicos.eliminar(t.id);
          }
        }

        // Tarefas associadas apenas são desvinculadas (não apagadas)
        const arvoreSet = new Set(arvore);
        const tarefasTodas = await RepositorioTarefas.listarTudo();
        for (const tf of tarefasTodas) {
          if (arvoreSet.has(tf.categoriaId) || topicoIdsArvore.has(tf.topicoId)) {
            await atualizarTarefaParcial(tf.id, { categoriaId: null, topicoId: null });
          }
        }

        for (const catId of arvore) {
          await RepositorioCategorias.eliminar(catId);
        }
        estado.categoriaAtivaId = null;
        estado.vistaAtual = "categorias";
      } else if (tipo === "topico") {
        const respostas = await RepositorioRespostas.listarPorTopico(id);
        for (const r of respostas) await RepositorioRespostas.eliminar(r.id);
        await RepositorioTopicos.eliminar(id);
        estado.topicoAtivoId = null;
        estado.vistaAtual = "topicos";
      } else if (tipo === "resposta") {
        await RepositorioRespostas.eliminar(id);
      } else if (tipo === "tarefa") {
        await RepositorioTarefas.eliminar(id);
      } else if (tipo === "planta") {
        await RepositorioPlantas.eliminar(id);
      } else if (tipo === "foto") {
        await RepositorioFotos.eliminar(id);
        fecharLightboxFoto();
        if (plantaDetalheAtualId) await abrirDetalhePlanta(plantaDetalheAtualId);
      }
    } catch (err) {
      alert("Erro ao eliminar: " + err.message);
    }
    fecharConfirmar();
    navegar();
  });
}

function confirmarApagarCategoria(id) {
  if (confirmarTitulo) confirmarTitulo.textContent = "Eliminar categoria?";
  if (confirmarMensagem) confirmarMensagem.textContent =
    "Esta ação apagará também as suas subcategorias, com todos os tópicos, respostas e fotos. As tarefas associadas apenas ficam sem categoria. Não pode ser desfeita.";
  acaoPendente = { tipo: "categoria", id };
  if (modalConfirmar) modalConfirmar.removeAttribute("hidden");
}

function confirmarApagarTopico(id) {
  if (confirmarTitulo) confirmarTitulo.textContent = "Eliminar tópico?";
  if (confirmarMensagem) confirmarMensagem.textContent =
    "Esta ação apagará também todas as respostas deste tópico. Não pode ser desfeita.";
  acaoPendente = { tipo: "topico", id };
  if (modalConfirmar) modalConfirmar.removeAttribute("hidden");
}

function confirmarApagarTarefa(id) {
  if (confirmarTitulo) confirmarTitulo.textContent = "Eliminar tarefa?";
  if (confirmarMensagem) confirmarMensagem.textContent = "Tem a certeza que deseja apagar esta tarefa? Esta ação não pode ser desfeita.";
  acaoPendente = { tipo: "tarefa", id };
  if (modalConfirmar) modalConfirmar.removeAttribute("hidden");
}

function confirmarApagarPlanta(id) {
  if (confirmarTitulo) confirmarTitulo.textContent = "Eliminar planta?";
  if (confirmarMensagem) confirmarMensagem.textContent = "Tem a certeza que deseja apagar esta planta da Wiki? Esta ação não pode ser desfeita.";
  acaoPendente = { tipo: "planta", id };
  if (modalConfirmar) modalConfirmar.removeAttribute("hidden");
}

function confirmarApagarFoto(id) {
  if (confirmarTitulo) confirmarTitulo.textContent = "Eliminar foto?";
  if (confirmarMensagem) confirmarMensagem.textContent = "Tem a certeza que deseja apagar esta foto? Esta ação não pode ser desfeita.";
  acaoPendente = { tipo: "foto", id };
  if (modalConfirmar) modalConfirmar.removeAttribute("hidden");
}

function confirmarApagarResposta(id) {
  if (confirmarTitulo) confirmarTitulo.textContent = "Eliminar resposta?";
  if (confirmarMensagem) confirmarMensagem.textContent = "Tem a certeza que deseja apagar esta resposta?";
  acaoPendente = { tipo: "resposta", id };
  if (modalConfirmar) modalConfirmar.removeAttribute("hidden");
}

// ---------------------------------------------------------------------------
// 16. PESQUISA E FILTROS
// ---------------------------------------------------------------------------

if (els.inputPesquisa) {
  els.inputPesquisa.addEventListener("input", (e) => {
    estado.pesquisa = e.target.value;
    const posicaoCursor = e.target.selectionStart;

    // Debounce: só navega/renderiza quando paras de escrever por instantes
    clearTimeout(estado.pesquisaDebounce);
    estado.pesquisaDebounce = setTimeout(() => {
      const termo = estado.pesquisa.trim();

      if (termo) {
        if (estado.vistaAtual !== "pesquisa") {
          estado.vistaAntesPesquisa = estado.vistaAtual;
          estado.vistaAtual = "pesquisa";
        }
        navegar();
      } else if (estado.vistaAtual === "pesquisa") {
        // Limpou a pesquisa: volta à vista anterior
        estado.vistaAtual =
          estado.vistaAntesPesquisa && estado.vistaAntesPesquisa !== "pesquisa"
            ? estado.vistaAntesPesquisa
            : "categorias";
        navegar();
      }

      // Segurança: se a navegação tirou o foco, repõe com o cursor no sítio
      const input = els.inputPesquisa;
      if (input && document.activeElement !== input) {
        input.focus({ preventScroll: true });
        try {
          const pos = Math.min(posicaoCursor ?? input.value.length, input.value.length);
          input.setSelectionRange(pos, pos);
        } catch {
          /* campo temporariamente sem foco/seleção */
        }
      }
    }, 180);
  });

  els.inputPesquisa.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && els.inputPesquisa.value) {
      els.inputPesquisa.value = "";
      els.inputPesquisa.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
}

const btnVoltarPesquisa = $("btnVoltarPesquisa");
if (btnVoltarPesquisa) {
  btnVoltarPesquisa.addEventListener("click", () => {
    estado.pesquisa = "";
    if (els.inputPesquisa) els.inputPesquisa.value = "";
    estado.vistaAtual =
      estado.vistaAntesPesquisa && estado.vistaAntesPesquisa !== "pesquisa"
        ? estado.vistaAntesPesquisa
        : "categorias";
    navegar();
  });
}

els.filtroBotões.forEach((btn) => {
  btn.addEventListener("click", () => {
    els.filtroBotões.forEach((b) => b.classList.remove("filtro-ativo"));
    btn.classList.add("filtro-ativo");
    estado.filtro = btn.dataset.filtro;

    if (estado.filtro === "categoria") {
      if (els.divSelectCategoria) els.divSelectCategoria.removeAttribute("hidden");
      preencherSelectCategorias();
    } else {
      if (els.divSelectCategoria) els.divSelectCategoria.setAttribute("hidden", "");
      estado.filtroCategoriaId = null;
    }
    if (estado.vistaAtual === "topicos" || estado.vistaAtual === "pesquisa") navegar();
  });
});

if (els.selectFiltroCategoria) {
  els.selectFiltroCategoria.addEventListener("change", (e) => {
    const id = e.target.value ? Number(e.target.value) : null;
    if (id) {
      estado.categoriaAtivaId = id;
      estado.vistaAtual = "topicos";
      navegar();
    }
  });
}

if (els.selectFiltroEstado) {
  els.selectFiltroEstado.addEventListener("change", (e) => {
    estado.filtroEstado = e.target.value;
    navegar();
  });
}

async function preencherSelectCategorias() {
  const categorias = await RepositorioCategorias.listar();
  const select = els.selectFiltroCategoria;
  if (!select) return;
  select.innerHTML = '<option value="">Todas as categorias</option>';
  for (const c of categorias) {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = c.nome;
    select.appendChild(opt);
  }
}

// ---------------------------------------------------------------------------
// 17. BACKUP – EXPORTAR / IMPORTAR JSON
// ---------------------------------------------------------------------------

async function exportarDados() {
  let categorias, topicos, respostas, tarefas = [], plantas = [], fotos = [];
  try {
    categorias = await RepositorioCategorias.listar();
    topicos = await RepositorioTopicos.listarTudo();
    respostas = await IDBWrapper.getAll(STORE_RESPOSTAS, "criadoEm", "prev");
    tarefas = await RepositorioTarefas.listarTudo();
    plantas = await RepositorioPlantas.listar();
    fotos = await IDBWrapper.getAll(STORE_FOTOS, "criadoEm", "prev");
  } catch (err) {
    console.error("Erro ao exportar:", err);
    alert("Erro ao exportar dados.");
    return;
  }

  const dados = {
    exportadoEm: new Date().toISOString(),
    versao: 4,
    categorias,
    topicos,
    respostas,
    tarefas,
    plantas,
    fotos,
  };

  const json = JSON.stringify(dados, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `forum-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  try {
    await IDBWrapper.setMeta({ ultimoBackupEm: new Date().toISOString() });
  } catch (err) {
    console.error("Erro ao guardar meta de backup:", err);
  }

  mostrarResultadoBackup("Exportação concluída com sucesso!");
  renderizarDefinicoes();
}

async function importarDados(arquivo, modo = "substituir") {
  const texto = await arquivo.text();
  let dados;
  try {
    dados = JSON.parse(texto);
  } catch (err) {
    mostrarResultadoBackup("JSON inválido: " + err.message, "erro");
    return;
  }

  if (!dados || !Array.isArray(dados.categorias) || !Array.isArray(dados.topicos) || !Array.isArray(dados.respostas)) {
    mostrarResultadoBackup("Estrutura de JSON inválida para este fórum.", "erro");
    return;
  }

  // Backups antigos não têm "tarefas" — tratar como lista vazia
  const tarefasImport = Array.isArray(dados.tarefas) ? dados.tarefas : [];
  const plantasImport = Array.isArray(dados.plantas) ? dados.plantas : [];
  const fotosImport = Array.isArray(dados.fotos) ? dados.fotos : [];

  if (modo === "substituir") {
    await IDBWrapper.clear(STORE_CATEGORIAS);
    await IDBWrapper.clear(STORE_TOPICOS);
    await IDBWrapper.clear(STORE_RESPOSTAS);
    await IDBWrapper.clear(STORE_TAREFAS);
    await IDBWrapper.clear(STORE_PLANTAS);
    await IDBWrapper.clear(STORE_FOTOS);
  }

  const mapaCategorias = {};
  const pendentesPai = [];
  for (const c of dados.categorias) {
    const { id, ...resto } = c;
    const novoId = await RepositorioCategorias.criar(resto);
    if (id !== undefined && id !== null) mapaCategorias[id] = Number(novoId);
    if (resto.categoriaPaiId) pendentesPai.push({ novoId: Number(novoId), paiAntigo: resto.categoriaPaiId });
  }

  // Liga as subcategorias aos pais já remapeados (modo substituir)
  if (modo === "substituir") {
    for (const pendente of pendentesPai) {
      const novoPaiId = mapaCategorias[pendente.paiAntigo];
      if (novoPaiId !== undefined) {
        const categoriaImportada = await RepositorioCategorias.obter(pendente.novoId);
        if (categoriaImportada) {
          await RepositorioCategorias.atualizar(pendente.novoId, {
            ...categoriaImportada,
            categoriaPaiId: novoPaiId,
          });
        }
      }
    }
  }

  const mapaTopicos = {};
  for (const t of dados.topicos) {
    const { id, ...resto } = t;
    if (modo === "substituir" && resto.categoriaId && mapaCategorias[resto.categoriaId] !== undefined) {
      resto.categoriaId = mapaCategorias[resto.categoriaId];
    }
    const novoId = await RepositorioTopicos.criar(resto);
    mapaTopicos[id] = novoId;
  }

  for (const r of dados.respostas) {
    const { id, topicoId, ...resto } = r;
    const novoTopicoId = modo === "substituir" ? (mapaTopicos[topicoId] || topicoId) : topicoId;
    await RepositorioRespostas.criar({ ...resto, topicoId: novoTopicoId });
  }

  for (const tf of tarefasImport) {
    const { id, ...resto } = tf;
    if (modo === "substituir" && resto.categoriaId && mapaCategorias[resto.categoriaId] !== undefined) {
      resto.categoriaId = mapaCategorias[resto.categoriaId];
    }
    if (modo === "substituir" && resto.topicoId && mapaTopicos[resto.topicoId] !== undefined) {
      resto.topicoId = mapaTopicos[resto.topicoId];
    }
    // Inserção direta para preservar estado concluído/datas do backup
    await IDBWrapper.add(STORE_TAREFAS, {
      titulo: resto.titulo || "Tarefa",
      descricao: resto.descricao || "",
      tipo: resto.tipo || "outra",
      categoriaId: resto.categoriaId ? Number(resto.categoriaId) : null,
      topicoId: resto.topicoId ? Number(resto.topicoId) : null,
      data: resto.data || "",
      hora: resto.hora || "",
      frequencia: resto.frequencia || "nenhuma",
      prioridade: resto.prioridade || "normal",
      concluida: !!resto.concluida,
      concluidaEm: resto.concluidaEm || null,
      proximaTarefaId: null,
      criadoEm: resto.criadoEm || agora(),
      atualizadoEm: resto.atualizadoEm || agora(),
    });
  }

  const mapaPlantas = {};
  for (const p of plantasImport) {
    const { id, ...resto } = p;
    if (modo === "substituir" && resto.categoriaId && mapaCategorias[resto.categoriaId] !== undefined) {
      resto.categoriaId = mapaCategorias[resto.categoriaId];
    }
    if (modo === "substituir" && resto.topicoId && mapaTopicos[resto.topicoId] !== undefined) {
      resto.topicoId = mapaTopicos[resto.topicoId];
    }
    const novoIdPlanta = await IDBWrapper.add(STORE_PLANTAS, {
      nome: resto.nome || "Planta",
      cientifico: resto.cientifico || "",
      categoria: resto.categoria || "Fruto",
      icone: resto.icone || "",
      epoca: resto.epoca || "",
      cicloDias: Number(resto.cicloDias) || 0,
      espacamento: resto.espacamento || "",
      profundidade: resto.profundidade || "",
      sol: resto.sol || "Sol pleno",
      agua: resto.agua || "Moderada",
      dificuldade: resto.dificuldade || "Fácil",
      dicas: resto.dicas || "",
      familia: resto.familia || "",
      tipoCiclo: resto.tipoCiclo || "",
      germinacao: resto.germinacao || "",
      colheita: resto.colheita || "",
      amigas: resto.amigas || "",
      inimigas: resto.inimigas || "",
      problemas: resto.problemas || "",
      topicoId: resto.topicoId ? Number(resto.topicoId) : null,
      categoriaId: resto.categoriaId ? Number(resto.categoriaId) : null,
      origem: resto.origem || "importada",
      criadoEm: resto.criadoEm || agora(),
      atualizadoEm: resto.atualizadoEm || agora(),
    });
    if (id !== undefined && id !== null) mapaPlantas[id] = Number(novoIdPlanta);
  }

  for (const f of fotosImport) {
    const { id, ...resto } = f;
    if (modo === "substituir" && resto.topicoId && mapaTopicos[resto.topicoId] !== undefined) {
      resto.topicoId = mapaTopicos[resto.topicoId];
    }
    if (modo === "substituir" && resto.plantaId && mapaPlantas[resto.plantaId] !== undefined) {
      resto.plantaId = mapaPlantas[resto.plantaId];
    }
    await IDBWrapper.add(STORE_FOTOS, {
      topicoId: resto.topicoId ? Number(resto.topicoId) : null,
      plantaId: resto.plantaId ? Number(resto.plantaId) : null,
      nome: resto.nome || "Foto",
      dataUrl: resto.dataUrl || "",
      criadoEm: resto.criadoEm || agora(),
    });
  }

  mostrarResultadoBackup(
    modo === "substituir" ? "Importação concluída (dados substituídos)." : "Importação concluída (dados mesclados)."
  );
  navegar();
}

function mostrarResultadoBackup(mensagem, tipo = "sucesso") {
  const el = $("resultadoBackup");
  if (!el) return;
  el.textContent = mensagem;
  el.style.color = tipo === "erro" ? "var(--cor-perigo)" : "var(--cor-sucesso)";
}

const btnExport = $("btnExport");
if (btnExport) btnExport.addEventListener("click", exportarDados);

const btnImport = $("btnImport");
if (btnImport) {
  btnImport.addEventListener("click", () => {
    const fileImport = $("fileImport");
    if (fileImport) fileImport.click();
  });
}

const fileImport = $("fileImport");
if (fileImport) {
  fileImport.addEventListener("change", (e) => {
    if (e.target.files.length) {
      const substituir = confirm("Importar JSON?\nOK = Substituir todos os dados locais\nCancelar = Mesclar com os existentes");
      importarDados(e.target.files[0], substituir ? "substituir" : "mesclar");
      e.target.value = "";
    }
  });
}

const btnExportBackup = $("btnExportBackup");
if (btnExportBackup) btnExportBackup.addEventListener("click", exportarDados);

const btnImportBackup = $("btnImportBackup");
if (btnImportBackup) {
  btnImportBackup.addEventListener("click", () => {
    const fileImportBackup = $("fileImportBackup");
    if (fileImportBackup) fileImportBackup.click();
  });
}

const fileImportBackup = $("fileImportBackup");
if (fileImportBackup) {
  fileImportBackup.addEventListener("change", (e) => {
    if (e.target.files.length) {
      const substituir = confirm("Substituir todos os dados locais?\nOK = Substituir\nCancelar = Mesclar");
      importarDados(e.target.files[0], substituir ? "substituir" : "mesclar");
      e.target.value = "";
    }
  });
}

// ---------------------------------------------------------------------------
// 18. NAVEGAÇÃO INFERIOR (mobile) E VOLTAR
// ---------------------------------------------------------------------------

const btnVoltarCategorias = $("btnVoltarCategorias");
if (btnVoltarCategorias) {
  btnVoltarCategorias.addEventListener("click", async () => {
    let paiId = null;
    if (estado.categoriaAtivaId) {
      try {
        const categoriaAtual = await RepositorioCategorias.obter(estado.categoriaAtivaId);
        paiId = categoriaAtual && categoriaAtual.categoriaPaiId ? Number(categoriaAtual.categoriaPaiId) : null;
      } catch (err) {
        console.error("Erro ao obter categoria pai:", err);
      }
    }
    if (paiId) {
      estado.categoriaAtivaId = paiId;
      estado.vistaAtual = "topicos";
    } else {
      estado.categoriaAtivaId = null;
      estado.vistaAtual = "categorias";
    }
    navegar();
  });
}

const btnVoltarTopicos = $("btnVoltarTopicos");
if (btnVoltarTopicos) {
  btnVoltarTopicos.addEventListener("click", () => {
    estado.topicoAtivoId = null;
    estado.vistaAtual = "topicos";
    navegar();
  });
}

const btnVoltarDefinicoes = $("btnVoltarDefinicoes");
if (btnVoltarDefinicoes) {
  btnVoltarDefinicoes.addEventListener("click", () => {
    estado.vistaAtual = "categorias";
    navegar();
  });
}

els.navItens.forEach((item) => {
  item.addEventListener("click", () => {
    if (item.dataset.vista === "pesquisa") {
      if (estado.vistaAtual !== "pesquisa") {
        estado.vistaAntesPesquisa = estado.vistaAtual;
        estado.vistaAtual = "pesquisa";
        navegar();
      }
      if (els.inputPesquisa) els.inputPesquisa.focus();
      return;
    }
    estado.vistaAtual = item.dataset.vista;
    if (estado.vistaAtual === "categorias") estado.categoriaAtivaId = null;
    if (estado.vistaAtual === "topicos") estado.topicoAtivoId = null;
    navegar();
  });
});

// ---------------------------------------------------------------------------
// 19. ATALHOS DE TECLADO GLOBAIS
// ---------------------------------------------------------------------------

document.addEventListener("keydown", (e) => {
  // Não roubar a tecla "/" quando já se está a escrever num campo
  const alvo = e.target;
  if (e.key === "/" && alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.isContentEditable)) {
    return;
  }
  if (e.key === "/" || (e.ctrlKey && e.key.toLowerCase() === "k")) {
    e.preventDefault();
    if (!["categorias", "topicos", "topico", "pesquisa"].includes(estado.vistaAtual)) {
      estado.vistaAtual = "categorias";
      navegar();
    }
    if (els.inputPesquisa) els.inputPesquisa.focus();
    return;
  }

  if (e.ctrlKey && e.key === "Enter") {
    if (modal && !modal.hasAttribute("hidden") && formModal && formModal.checkValidity()) {
      e.preventDefault();
      formModal.requestSubmit();
    }
    return;
  }
});

// ---------------------------------------------------------------------------
// 20. INICIALIZAÇÃO
// ---------------------------------------------------------------------------

// Tabs superiores (estilo SMF), colapsar quadros e data atual
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    if (tab.dataset.tab === "portal") {
      estado.vistaAtual = "portal";
      navegar();
    } else if (tab.dataset.tab === "tarefas") {
      estado.vistaAtual = "tarefas";
      navegar();
    } else if (tab.dataset.tab === "wiki") {
      estado.vistaAtual = "wiki";
      navegar();
    } else if (tab.dataset.tab === "forum") {
      estado.vistaAtual = "categorias";
      estado.categoriaAtivaId = null;
      estado.topicoAtivoId = null;
      navegar();
    } else if (tab.dataset.tab === "pesquisa") {
      if (els.inputPesquisa) {
        els.inputPesquisa.focus();
        els.inputPesquisa.scrollIntoView({ block: "nearest" });
      }
    } else if (tab.dataset.tab === "backup") {
      estado.vistaAtual = "backup";
      navegar();
    }
  });
});

const btnColapsarQuadros = $("btnColapsarQuadros");
if (btnColapsarQuadros) {
  btnColapsarQuadros.addEventListener("click", () => {
    const corpo = $("corpoQuadros");
    if (!corpo) return;
    const colapsado = corpo.hasAttribute("hidden");
    if (colapsado) {
      corpo.removeAttribute("hidden");
      btnColapsarQuadros.textContent = "–";
      btnColapsarQuadros.setAttribute("aria-expanded", "true");
    } else {
      corpo.setAttribute("hidden", "");
      btnColapsarQuadros.textContent = "+";
      btnColapsarQuadros.setAttribute("aria-expanded", "false");
    }
  });
}

atualizarDataHoraAtual();
setInterval(atualizarDataHoraAtual, 30000);

// Botão "Instalar app" (PWA): prompt nativo quando disponível; no iOS,
// mostra as instruções de "Adicionar ao ecrã principal".
// Ligações da Wiki (pesquisa, filtros, detalhe, formulário)
(function ligarWiki() {
  const pesquisaWikiEl = $("pesquisaWiki");
  if (pesquisaWikiEl) {
    pesquisaWikiEl.addEventListener("input", () => {
      estado.wikiPagina = 1;
      renderizarWiki();
    });
  }

  const filtroWikiEl = $("filtroWikiCategoria");
  if (filtroWikiEl) {
    filtroWikiEl.addEventListener("change", () => {
      estado.filtroWikiCategoria = filtroWikiEl.value;
      estado.wikiPagina = 1;
      renderizarWiki();
    });
  }

  const filtroAguaEl = $("filtroWikiAgua");
  if (filtroAguaEl) {
    filtroAguaEl.addEventListener("change", () => {
      estado.filtroWikiAgua = filtroAguaEl.value;
      estado.wikiPagina = 1;
      renderizarWiki();
    });
  }

  const filtroDificuldadeEl = $("filtroWikiDificuldade");
  if (filtroDificuldadeEl) {
    filtroDificuldadeEl.addEventListener("change", () => {
      estado.filtroWikiDificuldade = filtroDificuldadeEl.value;
      estado.wikiPagina = 1;
      renderizarWiki();
    });
  }

  const filtroOrdemEl = $("filtroWikiOrdem");
  if (filtroOrdemEl) {
    filtroOrdemEl.addEventListener("change", () => {
      estado.filtroWikiOrdem = filtroOrdemEl.value;
      estado.wikiPagina = 1;
      renderizarWiki();
    });
  }

  const btnDuplicarPlanta = $("btnDuplicarPlantaDetalhe");
  if (btnDuplicarPlanta) {
    btnDuplicarPlanta.addEventListener("click", async () => {
      if (!plantaDetalheAtualId) return;
      try {
        const planta = await RepositorioPlantas.obter(plantaDetalheAtualId);
        if (!planta) return;
        const { id: _ignorar, ...resto } = planta;
        const novoId = await RepositorioPlantas.criar({
          ...resto,
          nome: `${planta.nome} (cópia)`,
          origem: "utilizador",
        });
        renderizarWiki();
        await abrirDetalhePlanta(Number(novoId));
      } catch (err) {
        alert("Erro ao duplicar a planta: " + err.message);
      }
    });
  }

  const btnPaginaAnterior = $("btnPaginaAnterior");
  if (btnPaginaAnterior) {
    btnPaginaAnterior.addEventListener("click", () => {
      if (estado.wikiPagina > 1) {
        estado.wikiPagina--;
        renderizarWiki();
      }
    });
  }

  const btnPaginaSeguinte = $("btnPaginaSeguinte");
  if (btnPaginaSeguinte) {
    btnPaginaSeguinte.addEventListener("click", () => {
      estado.wikiPagina++;
      renderizarWiki();
    });
  }

  const numerosPaginasEl = $("numerosPaginas");
  if (numerosPaginasEl) {
    numerosPaginasEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pagina]");
      if (!btn) return;
      estado.wikiPagina = Number(btn.dataset.pagina);
      renderizarWiki();
    });
  }

  const btnNovaPlanta = $("btnNovaPlanta");
  if (btnNovaPlanta) {
    btnNovaPlanta.addEventListener("click", () => abrirModalPlanta());
  }

  const listaWikiEl = $("listaWiki");
  if (listaWikiEl) {
    listaWikiEl.addEventListener("click", (e) => {
      const card = e.target.closest("[data-planta]");
      if (card) abrirDetalhePlanta(Number(card.dataset.planta));
    });
  }

  const fecharDetalhe = () => fecharDetalhePlanta();
  ["btnFecharDetalhePlanta", "btnFecharDetalhePlanta2", "modalFundoPlantaDetalhe"].forEach((id) => {
    const el = $(id);
    if (el) el.addEventListener("click", fecharDetalhe);
  });

  const btnEditarPlanta = $("btnEditarPlantaDetalhe");
  if (btnEditarPlanta) {
    btnEditarPlanta.addEventListener("click", async () => {
      if (!plantaDetalheAtualId) return;
      const planta = await RepositorioPlantas.obter(plantaDetalheAtualId);
      fecharDetalhePlanta();
      if (planta) abrirModalPlanta(planta);
    });
  }

  const btnApagarPlanta = $("btnApagarPlantaDetalhe");
  if (btnApagarPlanta) {
    btnApagarPlanta.addEventListener("click", () => {
      const id = plantaDetalheAtualId;
      fecharDetalhePlanta();
      if (id) confirmarApagarPlanta(id);
    });
  }

  const btnTopicoPlanta = $("btnAbrirTopicoPlanta");
  if (btnTopicoPlanta) {
    btnTopicoPlanta.addEventListener("click", async () => {
      if (!plantaDetalheAtualId) return;
      const planta = await RepositorioPlantas.obter(plantaDetalheAtualId);
      if (!planta || !planta.topicoId) return;
      const topico = await RepositorioTopicos.obter(planta.topicoId);
      if (!topico) {
        alert("Este tópico de cultivo já não existe. Edita a planta para remover a associação.");
        return;
      }
      fecharDetalhePlanta();
      estado.categoriaAtivaId = topico.categoriaId;
      estado.topicoAtivoId = topico.id;
      estado.vistaAtual = "topico";
      navegar();
    });
  }

  const btnFecharPlanta = $("btnFecharModalPlanta");
  if (btnFecharPlanta) btnFecharPlanta.addEventListener("click", fecharModalPlanta);
  const btnCancelarPlanta = $("btnCancelarPlanta");
  if (btnCancelarPlanta) btnCancelarPlanta.addEventListener("click", fecharModalPlanta);
  const fundoPlanta = $("modalFundoPlantaForm");
  if (fundoPlanta) fundoPlanta.addEventListener("click", fecharModalPlanta);

  const iconePlantaEl = $("plantaIcone");
  if (iconePlantaEl) {
    iconePlantaEl.addEventListener("input", () => {
      const preview = $("previewIconePlanta");
      if (preview) preview.textContent = extrairPrimeiroEmoji(iconePlantaEl.value) || "🌱";
    });
    iconePlantaEl.addEventListener("focus", () => iconePlantaEl.select());
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const modalDetalhe = $("modalPlantaDetalhe");
    if (modalDetalhe && !modalDetalhe.hasAttribute("hidden")) fecharDetalhePlanta();
    const modalForm = $("modalPlantaForm");
    if (modalForm && !modalForm.hasAttribute("hidden")) fecharModalPlanta();
  });

  const formPlanta = $("formPlanta");
  if (formPlanta) {
    formPlanta.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nomeEl = $("plantaNome");
      const nome = nomeEl ? nomeEl.value.trim() : "";
      if (!nome) {
        alert("Dá um nome à planta antes de guardar.");
        if (nomeEl) nomeEl.focus();
        return;
      }

      const selectTopico = $("plantaTopico");
      const topicoId = selectTopico && selectTopico.value ? Number(selectTopico.value) : null;
      let categoriaId = null;
      const opcao = selectTopico && selectTopico.selectedOptions.length ? selectTopico.selectedOptions[0] : null;
      if (opcao && opcao.dataset.categoriaId) {
        categoriaId = Number(opcao.dataset.categoriaId);
      } else if (topicoId) {
        const topico = await RepositorioTopicos.obter(topicoId);
        categoriaId = topico ? Number(topico.categoriaId) : null;
      }

      const valorDe = (id) => {
        const el = $(id);
        return el ? el.value.trim() : "";
      };
      const dados = {
        nome,
        cientifico: valorDe("plantaCientifico"),
        categoria: valorDe("plantaCategoria") || "Fruto",
        icone: extrairPrimeiroEmoji(valorDe("plantaIcone")),
        epoca: valorDe("plantaEpoca"),
        cicloDias: Number(valorDe("plantaCiclo")) || 0,
        espacamento: valorDe("plantaEspacamento"),
        profundidade: valorDe("plantaProfundidade"),
        sol: valorDe("plantaSol") || "Sol pleno",
        agua: valorDe("plantaAgua") || "Moderada",
        dificuldade: valorDe("plantaDificuldade") || "Fácil",
        dicas: valorDe("plantaDicas"),
        familia: valorDe("plantaFamilia"),
        tipoCiclo: valorDe("plantaCicloTipo") || "Anual",
        germinacao: valorDe("plantaGerminacao"),
        colheita: valorDe("plantaColheita"),
        amigas: valorDe("plantaAmigas"),
        inimigas: valorDe("plantaInimigas"),
        problemas: valorDe("plantaProblemas"),
        topicoId,
        categoriaId,
      };

      const idEl = $("plantaId");
      try {
        if (idEl && idEl.value) {
          const existente = await RepositorioPlantas.obter(idEl.value);
          await RepositorioPlantas.atualizar(idEl.value, { ...(existente || {}), ...dados });
        } else {
          await RepositorioPlantas.criar({ ...dados, origem: "utilizador" });
        }
      } catch (err) {
        alert("Erro ao guardar a planta: " + err.message);
        return;
      }

      fecharModalPlanta();
      navegar();
    });
  }
})();

// Fotos dos tópicos: envio (com compressão), lightbox e apagar
let fotoAtualId = null;

function fecharLightboxFoto() {
  const modalFoto = $("modalFoto");
  if (modalFoto) modalFoto.setAttribute("hidden", "");
  fotoAtualId = null;
}

(function ligarFotos() {
  const inputFotosFormulario = $("inputFotosFormulario");
  if (inputFotosFormulario) {
    inputFotosFormulario.addEventListener("change", async (e) => {
      const ficheiros = [...e.target.files];
      e.target.value = "";
      for (const ficheiro of ficheiros) {
        const dataUrl = await comprimirImagem(ficheiro);
        if (dataUrl) fotosPendentes.push({ dataUrl, nome: ficheiro.name || "Foto" });
      }
      renderizarPreviasFotosFormulario();
    });
  }

  const previasFotos = $("previasFotosFormulario");
  if (previasFotos) {
    previasFotos.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-remover]");
      if (!btn) return;
      if (btn.dataset.remover === "pendente") {
        fotosPendentes.splice(Number(btn.dataset.indice), 1);
      } else {
        const id = Number(btn.dataset.remover);
        fotosExistentes = fotosExistentes.filter((f) => f.id !== id);
        fotosRemovidasIds.add(id);
      }
      renderizarPreviasFotosFormulario();
    });
  }

  document.addEventListener("click", async (e) => {
    const item = e.target.closest("[data-foto]");
    if (!item) return;
    try {
      const foto = await RepositorioFotos.obter(Number(item.dataset.foto));
      if (!foto) return;
      fotoAtualId = foto.id;
      const img = $("imgFotoGrande");
      if (img) img.src = foto.dataUrl;
      const legenda = $("nomeFotoGrande");
      if (legenda) legenda.textContent = `${foto.nome || "Foto"} • ${formatarData(foto.criadoEm)}`;
      const modalFoto = $("modalFoto");
      if (modalFoto) modalFoto.removeAttribute("hidden");
    } catch (err) {
      console.error("Erro ao abrir foto:", err);
    }
  });

  ["btnFecharFoto", "btnFecharFoto2", "modalFundoFoto"].forEach((id) => {
    const el = $(id);
    if (el) el.addEventListener("click", fecharLightboxFoto);
  });

  const btnApagarFoto = $("btnApagarFoto");
  if (btnApagarFoto) {
    btnApagarFoto.addEventListener("click", () => {
      if (fotoAtualId) confirmarApagarFoto(fotoAtualId);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const modalFoto = $("modalFoto");
    if (modalFoto && !modalFoto.hasAttribute("hidden")) fecharLightboxFoto();
  });
})();

let promptInstalacao = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  promptInstalacao = e;
  const btnInstalar = $("btnInstalarApp");
  if (btnInstalar) btnInstalar.hidden = false;
});

(function prepararBotaoInstalar() {
  const btnInstalar = $("btnInstalarApp");
  if (!btnInstalar) return;

  const jaInstalada =
    window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  if (jaInstalada) return;

  const ehIOS =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ehIOS) btnInstalar.hidden = false;

  btnInstalar.addEventListener("click", async () => {
    if (promptInstalacao) {
      promptInstalacao.prompt();
      try {
        await promptInstalacao.userChoice;
      } catch {
        /* utilizador fechou o diálogo */
      }
      promptInstalacao = null;
      btnInstalar.hidden = true;
      return;
    }
    if (ehIOS) {
      alert("No iPhone/iPad: toca em Partilhar (⬆️) e depois em “Adicionar ao ecrã principal”.\nA Raiz Digital fica instalada como uma app normal.");
    } else {
      alert("Para instalar: abre o menu (⋮) do navegador e escolhe “Instalar aplicação” ou “Adicionar ao ecrã principal”.\nNota: a instalação requer abrir a app por http(s) ou localhost (não por ficheiro).");
    }
  });
})();

// Barra de ferramentas Markdown + pré-visualização + ações do modal de tópico
(function ligarFerramentasTopico() {
  const barra = $("barraMarkdown");
  if (barra) {
    barra.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;

      if (btn.id === "btnPreviewMd") {
        const preview = $("previewMd");
        if (!preview) return;
        preview.hidden = !preview.hidden;
        btn.setAttribute("aria-pressed", String(!preview.hidden));
        atualizarPreviewMd();
        return;
      }

      const formato = btn.dataset.md;
      if (formato === "negrito") inserirFormatoMarkdown("**", "**");
      else if (formato === "italico") inserirFormatoMarkdown("*", "*");
      else if (formato === "codigo") inserirFormatoMarkdown("`", "`");
      else if (formato === "bloco") inserirFormatoMarkdown("```\n", "\n```", "código");
      else if (formato === "link") inserirFormatoMarkdown("[", "](https://)", "texto do link");
      else if (formato === "lista") {
        const ta = campoDescricao;
        if (!ta) return;
        const inicio = ta.selectionStart !== null ? ta.selectionStart : ta.value.length;
        const fim = ta.selectionEnd !== null ? ta.selectionEnd : inicio;
        const selecao = (ta.value.slice(inicio, fim) || "item da lista")
          .split("\n")
          .map((linha) => `- ${linha}`)
          .join("\n");
        ta.value = ta.value.slice(0, inicio) + selecao + ta.value.slice(fim);
        ta.focus();
        ta.setSelectionRange(inicio, inicio + selecao.length);
        ta.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
  }

  if (campoDescricao) campoDescricao.addEventListener("input", atualizarPreviewMd);

  const btnApagarModal = $("btnApagarNoModal");
  if (btnApagarModal) {
    btnApagarModal.addEventListener("click", () => {
      const id = campoId && campoId.value ? Number(campoId.value) : null;
      fecharModal();
      if (id) confirmarApagarTopico(id);
    });
  }

  const btnDuplicarModal = $("btnDuplicarNoModal");
  if (btnDuplicarModal) {
    btnDuplicarModal.addEventListener("click", async () => {
      const id = campoId && campoId.value ? Number(campoId.value) : null;
      if (!id) return;
      try {
        await duplicarTopico(id);
        fecharModal();
        navegar();
      } catch (err) {
        alert("Erro ao duplicar: " + err.message);
      }
    });
  }
})();

// Ícones rápidos do seletor de emoji (criar/editar quadro)
(function preencherEmojisRapidos() {
  const container = $("emojiRapido");
  if (!container || !campoEmoji) return;

  const opcoes = ["📁", "💬", "💡", "📝", "🌱", "🌾", "🚜", "💻", "🏠", "📌", "⭐", "🔧", "📚", "🛠️", "❤️", "🌿"];
  for (const emoji of opcoes) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "emoji-opcao";
    btn.textContent = emoji;
    btn.title = `Usar ${emoji}`;
    btn.setAttribute("aria-label", `Usar ícone ${emoji}`);
    btn.addEventListener("click", () => {
      campoEmoji.value = emoji;
      atualizarPreviewEmoji();
      campoEmoji.focus();
    });
    container.appendChild(btn);
  }

  campoEmoji.addEventListener("input", atualizarPreviewEmoji);
  campoEmoji.addEventListener("focus", () => campoEmoji.select());
  atualizarPreviewEmoji();
})();

const btnNovaCategoria = $("btnNovaCategoria");
if (btnNovaCategoria) {
  btnNovaCategoria.addEventListener("click", () => {
    abrirModalCategoria();
  });
}

IDBWrapper.abrir()
  .then(async (db) => {
    db.close();
    console.log("IndexedDB aberto com sucesso");
    try {
      await garantirPlantasBase();
    } catch (err) {
      console.error("Erro ao semear a Wiki:", err);
    }
    // Atalhos do ecrã principal da PWA (?vista=portal|tarefas|categorias)
    const vistaDoAtalho = new URLSearchParams(window.location.search).get("vista");
    estado.vistaAtual = ["portal", "tarefas", "categorias", "wiki"].includes(vistaDoAtalho)
      ? vistaDoAtalho
      : "portal";
    navegar();
  })
  .catch((err) => {
    console.error("Erro ao abrir IndexedDB:", err);
    alert("Erro ao iniciar a base de dados local. Tente abrir no Chrome ou Edge.");
  });
