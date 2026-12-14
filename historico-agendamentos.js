

const token = localStorage.getItem("token");

// Lista completa de agendamentos da empresa (os filtros trabalham em cima dela)
let agendamentos = [];

// Aba selecionada no momento
let statusAtivo = "TODOS";

const ROTULOS_STATUS = {
  MARCADO: "Aguardando confirmação",
  CONFIRMADO: "Confirmado",
  CONCLUIDO: "Concluído",
  CANCELADO: "Cancelado",
};

// Ordem e nomes das abas
const ABAS = [
  { valor: "TODOS", rotulo: "Todos" },
  { valor: "MARCADO", rotulo: "Aguardando" },
  { valor: "CONFIRMADO", rotulo: "Confirmados" },
  { valor: "CONCLUIDO", rotulo: "Concluídos" },
  { valor: "CANCELADO", rotulo: "Cancelados" },
];

// =========================
// FUNÇÕES AUXILIARES
// =========================
function sair() {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.href = "login.html";
}

// Escapa texto vindo do banco antes de colocar no HTML
function escapar(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Remove acentos e deixa minúsculo, para a busca ignorar "é" x "e"
function normalizarTexto(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

// A data vem do banco em UTC; exibimos em UTC para não "voltar um dia"
function formatarData(dataISO) {
  const data = new Date(dataISO);
  return {
    dia: data.toLocaleDateString("pt-BR", { day: "2-digit", timeZone: "UTC" }),
    mes: data
      .toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" })
      .replace(".", ""),
    completa: data.toLocaleDateString("pt-BR", { timeZone: "UTC" }),
  };
}

function mensagemDeErro(dados, padrao) {
  return dados?.erro || dados?.message || padrao;
}

// Só empresas acessam esta página
function protegerPagina() {
  if (!token) {
    window.location.href = "login.html";
    return false;
  }

  try {
    const usuario = JSON.parse(localStorage.getItem("usuario"));
    if (usuario?.role && usuario.role !== "EMPRESA") {
      window.location.href =
        usuario.role === "PRESTADOR" ? "dashboard.html" : "user-dashboard.html";
      return false;
    }
  } catch (erro) {
    console.error("Erro ao ler usuário salvo:", erro);
  }

  return true;
}

// AJUSTE: confira o nome do campo de título no seu model Servico
function tituloDoServico(ag) {
  return ag.servico?.titulo || ag.servico?.nome || "Serviço";
}

function prestadorDoServico(ag) {
  return ag.servico?.prestador?.user?.nome || "Prestador";
}

// Data + horário como número, para ordenar corretamente
function chaveDeOrdem(ag) {
  return `${new Date(ag.data).toISOString().slice(0, 10)} ${ag.horario}`;
}

// =========================
// FILTRAR E ORDENAR
// =========================
function obterAgendamentosFiltrados() {
  const termo = normalizarTexto(document.getElementById("campoBusca").value.trim());
  const ordem = document.getElementById("campoOrdem").value;

  const resultado = agendamentos.filter((ag) => {
    if (statusAtivo !== "TODOS" && ag.status !== statusAtivo) return false;

    if (termo) {
      const alvo = normalizarTexto(`${tituloDoServico(ag)} ${prestadorDoServico(ag)}`);
      if (!alvo.includes(termo)) return false;
    }

    return true;
  });

  resultado.sort((a, b) => {
    const comparacao = chaveDeOrdem(a).localeCompare(chaveDeOrdem(b));
    return ordem === "antigos" ? comparacao : -comparacao;
  });

  return resultado;
}

// =========================
// RENDERIZAÇÃO
// =========================
function renderizarAbas() {
  const nav = document.getElementById("abasStatus");

  nav.innerHTML = ABAS.map((aba) => {
    const quantidade =
      aba.valor === "TODOS"
        ? agendamentos.length
        : agendamentos.filter((ag) => ag.status === aba.valor).length;

    const ativa = aba.valor === statusAtivo ? " ativa" : "";

    return `
      <button type="button" class="aba${ativa}" data-status="${aba.valor}">
        ${aba.rotulo}
        <span class="aba-contagem">${quantidade}</span>
      </button>`;
  }).join("");
}

function renderizarLista() {
  const lista = document.getElementById("listaAgendamentos");
  const contador = document.getElementById("contador");
  const filtrados = obterAgendamentosFiltrados();

  contador.textContent =
    filtrados.length === 1
      ? "1 agendamento encontrado"
      : `${filtrados.length} agendamentos encontrados`;

  if (filtrados.length === 0) {
    lista.innerHTML =
      agendamentos.length === 0
        ? `<p class="vazio">
             Sua empresa ainda não contratou nenhum serviço.
             <a href="pesquisa-servicos.html">Buscar serviços</a>
           </p>`
        : `<p class="vazio">Nenhum agendamento encontrado com esses filtros.</p>`;
    return;
  }

  lista.innerHTML = filtrados
    .map((ag) => {
      const data = formatarData(ag.data);
      const rotulo = ROTULOS_STATUS[ag.status] || ag.status;

      // Quais ações fazem sentido para cada status
      const podeCancelar = ag.status === "MARCADO" || ag.status === "CONFIRMADO";
      const podeConcluir = ag.status === "CONFIRMADO";

      const botaoConcluir = podeConcluir
        ? `<button type="button" class="btn-concluir" data-acao="concluir" data-id="${ag.id}">Concluir</button>`
        : "";

      const botaoCancelar = podeCancelar
        ? `<button type="button" class="btn-cancelar" data-acao="cancelar" data-id="${ag.id}">Cancelar</button>`
        : "";

      const classeCancelado = ag.status === "CANCELADO" ? " item-cancelado" : "";

      return `
        <article class="agendamento-item${classeCancelado}">
          <div class="agendamento-data">
            <strong>${escapar(data.dia)}</strong>
            <span>${escapar(data.mes)}</span>
          </div>

          <div class="agendamento-info">
            <h4>${escapar(tituloDoServico(ag))}</h4>
            <p>${escapar(prestadorDoServico(ag))} • ${escapar(data.completa)} às ${escapar(ag.horario)}</p>
          </div>

          <span class="status ${ag.status.toLowerCase()}">${escapar(rotulo)}</span>

          <div class="agendamento-acoes">
            ${botaoConcluir}
            ${botaoCancelar}
          </div>
        </article>`;
    })
    .join("");
}

function renderizarTudo() {
  renderizarAbas();
  renderizarLista();
}

// =========================
// CARREGAR DADOS
// =========================
async function carregarAgendamentos() {
  const estado = document.getElementById("estadoPagina");
  const conteudo = document.getElementById("conteudo");

  try {
    const resposta = await fetch(`${API_URL}/empresa/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    // Token inválido ou expirado
    if (resposta.status === 401 || resposta.status === 403) {
      sair();
      return;
    }

    const dados = await resposta.json();

    if (!resposta.ok) {
      throw new Error(mensagemDeErro(dados, "Não foi possível carregar os agendamentos."));
    }

    agendamentos = dados.agendamentos || [];

    renderizarTudo();

    estado.hidden = true;
    conteudo.hidden = false;
  } catch (erro) {
    console.error("Erro ao carregar agendamentos:", erro);
    estado.textContent = erro.message;
    estado.classList.add("erro");
  }
}

// =========================
// AÇÕES: CANCELAR E CONCLUIR
// =========================
const ACOES = {
  cancelar: {
    rota: "/agendamento/cancelando",
    confirmacao: "Deseja realmente cancelar este agendamento?",
    carregando: "Cancelando...",
    sucesso: "Agendamento cancelado.",
    erro: "Erro ao cancelar o agendamento.",
  },
  concluir: {
    rota: "/agendamento/concluido",
    confirmacao: "Confirmar que este serviço foi concluído?",
    carregando: "Concluindo...",
    sucesso: "Agendamento concluído.",
    erro: "Erro ao concluir o agendamento.",
  },
};

async function executarAcao(nomeAcao, agendamentoId, botao) {
  const acao = ACOES[nomeAcao];

  if (!confirm(acao.confirmacao)) return;

  const textoOriginal = botao.textContent;
  botao.disabled = true;
  botao.textContent = acao.carregando;

  try {
    const resposta = await fetch(`${API_URL}${acao.rota}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ agendamentoId }),
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
      throw new Error(mensagemDeErro(dados, acao.erro));
    }

    alert(acao.sucesso);
    await carregarAgendamentos(); // atualiza lista, abas e contagens
  } catch (erro) {
    console.error(erro);
    alert(erro.message);
    botao.disabled = false;
    botao.textContent = textoOriginal;
  }
}

// =========================
// INICIALIZAÇÃO
// =========================
document.addEventListener("DOMContentLoaded", () => {
  if (!protegerPagina()) return;

  document.getElementById("btnSair").addEventListener("click", sair);

  // Trocar de aba
  document.getElementById("abasStatus").addEventListener("click", (e) => {
    const aba = e.target.closest(".aba");
    if (!aba) return;

    statusAtivo = aba.dataset.status;
    renderizarTudo();
  });

  // Busca: espera o usuário parar de digitar
  let temporizador;
  document.getElementById("campoBusca").addEventListener("input", () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(renderizarLista, 250);
  });

  document.getElementById("campoOrdem").addEventListener("change", renderizarLista);

  // Um único listener para todos os botões de ação da lista
  document.getElementById("listaAgendamentos").addEventListener("click", (e) => {
    const botao = e.target.closest("button[data-acao]");
    if (botao) executarAcao(botao.dataset.acao, Number(botao.dataset.id), botao);
  });

  // Permite abrir já filtrado, ex.: historico-agendamentos.html?status=CONFIRMADO
  const statusInicial = new URLSearchParams(window.location.search).get("status");
  if (statusInicial && ABAS.some((aba) => aba.valor === statusInicial)) {
    statusAtivo = statusInicial;
  }

  carregarAgendamentos();
});