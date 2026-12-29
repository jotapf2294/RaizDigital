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
const DB_VERSION = 3;

const STORE_CATEGORIAS = "categorias";
const STORE_TOPICOS = "topicos";
const STORE_RESPOSTAS = "respostas";
const STORE_RASCUNHOS = "rascunhos";
const STORE_META = "meta";
const STORE_TAREFAS = "tarefas";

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

class IDBWrapper {
  static abrir() {
    return new Promise((resolve, reject) => {
      const requisicao = indexedDB.open(DB_NAME, DB_VERSION);

      requisicao.onupgradeneeded = (event) => {
        const db = event.target.result;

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
      };

      requisicao.onsuccess = () => resolve(requisicao.result);
      requisicao.onerror = () => reject(requisicao.error);
    });
  }

  static async executar(storeName, modo, operacao) {
    const db = await this.abrir();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, modo);
      const store = transaction.objectStore(storeName);
      const resultado = operacao(store);

      transaction.oncomplete = () => resolve(resultado);
      transaction.onerror = () => reject(transaction.error);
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

  for (const categoria of categorias) {
    let topicos;
    try {
      topicos = await RepositorioTopicos.listarPorCategoria(categoria.id);
    } catch (err) {
      console.error("Erro ao listar tópicos da categoria", categoria.id, err);
      topicos = [];
    }

    // Estatísticas + última atividade (tópico mais recente / última resposta)
    let totalRespostas = 0;
    let ultimaAtividade = null; // { data, titulo }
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
    const totalMensagens = topicos.length + totalRespostas;

    const card = document.createElement("article");
    card.className = "quadro-linha";
    card.innerHTML = `
      <div class="quadro-icone" aria-hidden="true">${categoria.emoji || "💬"}</div>
      <div class="quadro-info">
        <div class="quadro-nome">${escapeHtml(categoria.nome)}</div>
        ${categoria.descricao
          ? `<div class="quadro-descricao">${escapeHtml(categoria.descricao)}</div>`
          : ""}
      </div>
      <div class="quadro-estatisticas">
        <span>Mensagens: ${totalMensagens}</span>
        <span>Tópicos: ${topicos.length}</span>
      </div>
      <div class="quadro-ultima">
        ${ultimaAtividade
          ? `<span><strong class="quadro-ultima-data">Última mensagem:</strong> ${formatarDataLonga(ultimaAtividade.data)}</span>
             <span class="quadro-ultima-titulo" title="${escapeHtml(ultimaAtividade.titulo)}">${escapeHtml(ultimaAtividade.titulo)}</span>`
          : `<span>Sem mensagens ainda</span>`}
      </div>
    `;

    card.addEventListener("click", (e) => {
      if (e.target.closest(".categoria-acoes")) return;
      estado.categoriaAtivaId = categoria.id;
      estado.vistaAtual = "topicos";
      navegar();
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
        <div class="post-conteudo">${renderMarkdown(topico.conteudo || "")}</div>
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
          <div class="post-conteudo">${renderMarkdown(resposta.conteudo || "")}</div>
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

  // Atividade recente no fórum (3 tópicos mais recentes por atualização)
  const listaForum = $("listaPortalForum");
  if (listaForum) {
    const recentes = [...topicos]
      .sort((a, b) => new Date(b.atualizadoEm) - new Date(a.atualizadoEm))
      .slice(0, 3);
    if (!recentes.length) {
      listaForum.innerHTML = `<div class="estado-vazio tarefas-vazio"><p>Ainda não há tópicos no fórum.</p></div>`;
    } else {
      listaForum.innerHTML = recentes
        .map((t) => {
          const cat = catPorId.get(t.categoriaId);
          return `
            <button type="button" class="portal-forum-item" data-topico-forum="${t.id}" data-categoria-forum="${t.categoriaId}">
              <span class="portal-forum-titulo">${escapeHtml(t.titulo)}</span>
              <span class="portal-forum-meta">${cat ? `📁 ${escapeHtml(cat.nome)} • ` : ""}${formatarData(t.atualizadoEm)}</span>
            </button>`;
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
  [els.vistaPortal, els.vistaCategorias, els.vistaTopicos, els.vistaTopico, els.vistaPesquisa, els.vistaTarefas, els.vistaBackup].forEach((v) => {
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
    case "backup":
      renderizarDefinicoes();
      break;
  }
}

// ---------------------------------------------------------------------------
// 11. DEFINIÇÕES / ESTATÍSTICAS / ÚLTIMO BACKUP
// ---------------------------------------------------------------------------

async function renderizarDefinicoes() {
  let categorias, topicos, respostas, tarefas = [];
  try {
    categorias = await RepositorioCategorias.listar();
    topicos = await RepositorioTopicos.listarTudo();
    respostas = await IDBWrapper.getAll(STORE_RESPOSTAS, "criadoEm", "prev");
    tarefas = await RepositorioTarefas.listarTudo();
  } catch (err) {
    console.error("Erro ao carregar estatísticas:", err);
    return;
  }

  const statCategorias = $("statCategorias");
  const statTopicos = $("statTopicos");
  const statRespostas = $("statRespostas");
  const statTarefas = $("statTarefas");
  const statEspaco = $("statEspaco");

  if (statCategorias) statCategorias.textContent = categorias.length;
  if (statTopicos) statTopicos.textContent = topicos.length;
  if (statRespostas) statRespostas.textContent = respostas.length;
  if (statTarefas) statTarefas.textContent = tarefas.length;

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
const campoPrioridade = $("campoPrioridade");
const campoSticky = $("campoSticky");
const btnFecharModal = $("btnFecharModal");
const btnCancelarModal = $("btnCancelarModal");

let autoSaveTimeout = null;

/* Ajusta rótulos, largura e sidebar do modal consoante o tipo. */
function definirRotulosModal(tipo) {
  const ehTopico = tipo === "topico";
  if (modalConteudo) modalConteudo.classList.toggle("modal-largo", ehTopico);

  const sidebar = $("sidebarTopico");
  if (sidebar) sidebar.style.display = ehTopico ? "block" : "none";

  const grade = $("gradeTopicoForm");
  if (grade) grade.classList.toggle("coluna-unica", !ehTopico);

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

  const autoSaveIndicator = $("autoSaveIndicator");
  const autoSaveStatus = $("autoSaveStatus");
  if (autoSaveIndicator) autoSaveIndicator.hidden = true;
  if (autoSaveStatus) autoSaveStatus.hidden = true;
  if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
}

if (btnFecharModal) btnFecharModal.addEventListener("click", fecharModal);
if (btnCancelarModal) btnCancelarModal.addEventListener("click", fecharModal);
if (modalFundo) modalFundo.addEventListener("click", fecharModal);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modal && !modal.hasAttribute("hidden")) fecharModal();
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

  try {
    if (tipo === "categoria") {
      const categoria = {
        nome: campoNome ? campoNome.value.trim() : "",
        descricao: campoDescricao ? campoDescricao.value.trim() : "",
        emoji: campoEmoji ? extrairPrimeiroEmoji(campoEmoji.value) : "",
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
        await RepositorioTopicos.criar(topico);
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
        await RepositorioRespostas.criar(resposta);
      }
      await RepositorioRascunhos.limpar("resposta", estado.topicoAtivoId);
    }
  } catch (err) {
    alert("Erro ao guardar: " + err.message);
    return;
  }

  fecharModal();
  navegar();
});

function configurarAutoSaveModal(tipo, alvoId) {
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

function abrirModalTarefa(tarefa = null) {
  if (!modalTarefaEl) return;
  const tituloModal = $("tituloModalTarefa");
  if (tituloModal) tituloModal.textContent = tarefa ? "Editar Tarefa" : "Nova Tarefa";

  if (tarefaIdEl) tarefaIdEl.value = tarefa ? tarefa.id : "";
  if (tarefaTituloEl) tarefaTituloEl.value = tarefa ? tarefa.titulo || "" : "";
  if (tarefaTipoEl) tarefaTipoEl.value = tarefa ? tarefa.tipo || "outra" : "rega";
  if (tarefaPrioridadeEl) tarefaPrioridadeEl.value = tarefa ? tarefa.prioridade || "normal" : "normal";
  if (tarefaFrequenciaEl) tarefaFrequenciaEl.value = tarefa ? tarefa.frequencia || "nenhuma" : "nenhuma";
  if (tarefaDataEl) tarefaDataEl.value = tarefa ? tarefa.data || hojeISO() : hojeISO();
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
      if (tarefaIdEl && tarefaIdEl.value) {
        const existente = await RepositorioTarefas.obter(tarefaIdEl.value);
        await RepositorioTarefas.atualizar(tarefaIdEl.value, { ...(existente || {}), ...dados });
      } else {
        await RepositorioTarefas.criar(dados);
      }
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
        const topicos = await RepositorioTopicos.listarPorCategoria(id);
        for (const t of topicos) {
          const respostas = await RepositorioRespostas.listarPorTopico(t.id);
          for (const r of respostas) await RepositorioRespostas.eliminar(r.id);
          await RepositorioTopicos.eliminar(t.id);
        }
        await RepositorioCategorias.eliminar(id);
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
    "Esta ação apagará também todos os tópicos e respostas desta categoria. Não pode ser desfeita.";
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
    const termo = estado.pesquisa.trim();

    if (termo) {
      // Procura em todos os quadros, a partir de qualquer vista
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
  let categorias, topicos, respostas, tarefas = [];
  try {
    categorias = await RepositorioCategorias.listar();
    topicos = await RepositorioTopicos.listarTudo();
    respostas = await IDBWrapper.getAll(STORE_RESPOSTAS, "criadoEm", "prev");
    tarefas = await RepositorioTarefas.listarTudo();
  } catch (err) {
    console.error("Erro ao exportar:", err);
    alert("Erro ao exportar dados.");
    return;
  }

  const dados = {
    exportadoEm: new Date().toISOString(),
    versao: 2,
    categorias,
    topicos,
    respostas,
    tarefas,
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

  if (modo === "substituir") {
    await IDBWrapper.clear(STORE_CATEGORIAS);
    await IDBWrapper.clear(STORE_TOPICOS);
    await IDBWrapper.clear(STORE_RESPOSTAS);
    await IDBWrapper.clear(STORE_TAREFAS);
  }

  const mapaCategorias = {};
  for (const c of dados.categorias) {
    const { id, ...resto } = c;
    const novoId = await RepositorioCategorias.criar(resto);
    if (id !== undefined && id !== null) mapaCategorias[id] = Number(novoId);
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
  btnVoltarCategorias.addEventListener("click", () => {
    estado.categoriaAtivaId = null;
    estado.vistaAtual = "categorias";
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
  .then(() => {
    console.log("IndexedDB aberto com sucesso");
    estado.vistaAtual = "portal";
    navegar();
  })
  .catch((err) => {
    console.error("Erro ao abrir IndexedDB:", err);
    alert("Erro ao iniciar a base de dados local. Tente abrir no Chrome ou Edge.");
  });
