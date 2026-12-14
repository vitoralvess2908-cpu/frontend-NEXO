

const token = localStorage.getItem("token");

// =========================
// FUNÇÕES AUXILIARES
// =========================

// Limpa a sessão e volta para o login
function sair() {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.href = "login.html";
}

// Evita que textos vindos do banco sejam interpretados como HTML
function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML;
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

const ROTULOS_STATUS = {
  MARCADO: "Aguardando confirmação",
  CONFIRMADO: "Confirmado",
  CONCLUIDO: "Concluído",
  CANCELADO: "Cancelado",
};

function mensagemDeErro(dados, padrao) {
  return dados?.erro || dados?.message || padrao;
}

// =========================
// PROTEÇÃO DA PÁGINA
// =========================
function protegerPagina() {
  if (!token) {
    window.location.href = "login.html";
    return false;
  }

  // Só empresas acessam este painel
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

// =========================
// RENDERIZAÇÃO
// =========================
function renderizarPerfil(empresa) {
  const nome = empresa.nomeFantasia || "Empresa";

  document.getElementById("nomeFantasia").textContent = nome;
  document.getElementById("razaoSocial").textContent = empresa.razaoSocial || "";
  document.getElementById("avatarEmpresa").textContent = nome
    .charAt(0)
    .toUpperCase();
}

function renderizarEstatisticas(agendamentos) {
  const contar = (status) =>
    agendamentos.filter((ag) => ag.status === status).length;

  document.getElementById("statTotal").textContent = agendamentos.length;
  document.getElementById("statAguardando").textContent = contar("MARCADO");
  document.getElementById("statConfirmados").textContent = contar("CONFIRMADO");
  document.getElementById("statConcluidos").textContent = contar("CONCLUIDO");
}

function renderizarProximos(agendamentos) {
  const lista = document.getElementById("listaAgendamentos");

  // Só os que ainda estão em andamento, do mais próximo para o mais distante
  const proximos = agendamentos
    .filter((ag) => ag.status === "MARCADO" || ag.status === "CONFIRMADO")
    .sort((a, b) => {
      const diferenca = new Date(a.data) - new Date(b.data);
      return diferenca !== 0 ? diferenca : a.horario.localeCompare(b.horario);
    })
    .slice(0, 5);

  if (proximos.length === 0) {
    lista.innerHTML = `
      <p class="vazio">
        Nenhum agendamento em andamento.
        <a href="pesquisa-servicos.html">Buscar serviços</a>
      </p>`;
    return;
  }

  lista.innerHTML = proximos
    .map((ag) => {
      const data = formatarData(ag.data);

      // AJUSTE: confira o nome do campo de título no seu model Servico
      // (usei "titulo" e, se não existir, "nome")
      const tituloServico = ag.servico?.titulo || ag.servico?.nome || "Serviço";
      const prestador = ag.servico?.prestador?.user?.nome || "Prestador";
      const rotulo = ROTULOS_STATUS[ag.status] || ag.status;

      return `
        <article class="agendamento-item">
          <div class="agendamento-data">
            <strong>${escapar(data.dia)}</strong>
            <span>${escapar(data.mes)}</span>
          </div>

          <div class="agendamento-info">
            <h4>${escapar(tituloServico)}</h4>
            <p>${escapar(prestador)} • ${escapar(ag.horario)}</p>
          </div>

          <span class="status ${ag.status.toLowerCase()}">${escapar(rotulo)}</span>
                    <span class="status ${ag.status.toLowerCase()}">${escapar(rotulo)}</span>

          <a class="btn-chat" href="chat.html?agendamento=${ag.id}">💬 Chat</a>

          <button type="button" class="btn-cancelar" data-id="${ag.id}">
            Cancelar
          </button>
          <button type="button" class="btn-cancelar" data-id="${ag.id}">
            Cancelar
          </button>
        </article>`;
    })
    .join("");
}

// =========================
// CARREGAR DADOS
// =========================
async function carregarPainel() {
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
      throw new Error(mensagemDeErro(dados, "Não foi possível carregar o painel."));
    }

    const agendamentos = dados.agendamentos || [];

    renderizarPerfil(dados);
    renderizarEstatisticas(agendamentos);
    renderizarProximos(agendamentos);

    estado.hidden = true;
    conteudo.hidden = false;
  } catch (erro) {
    console.error("Erro ao carregar painel:", erro);
    estado.textContent = erro.message;
    estado.classList.add("erro");
  }
}

// =========================
// CANCELAR AGENDAMENTO
// =========================
async function cancelarAgendamento(agendamentoId, botao) {
  if (!confirm("Deseja realmente cancelar este agendamento?")) return;

  botao.disabled = true;
  botao.textContent = "Cancelando...";

  try {
    const resposta = await fetch(`${API_URL}/agendamento/cancelando`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ agendamentoId }),
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
      throw new Error(mensagemDeErro(dados, "Erro ao cancelar o agendamento."));
    }

    alert("Agendamento cancelado.");
    await carregarPainel(); // atualiza lista e estatísticas
  } catch (erro) {
    console.error(erro);
    alert(erro.message);
    botao.disabled = false;
    botao.textContent = "Cancelar";
  }
}

// =========================
// INICIALIZAÇÃO
// =========================
document.addEventListener("DOMContentLoaded", () => {
  if (!protegerPagina()) return;

  document.getElementById("btnSair").addEventListener("click", sair);

  // Um único listener para todos os botões "Cancelar" da lista
  document
    .getElementById("listaAgendamentos")
    .addEventListener("click", (e) => {
      const botao = e.target.closest(".btn-cancelar");
      if (botao) cancelarAgendamento(Number(botao.dataset.id), botao);
    });

  carregarPainel();
});