// user-dashboard.js - Perfil do Usuário logado

const API_URL = "https://nexo-backend-9yyb.onrender.com/user/me";
const AGENDAMENTO_BASE_URL = "https://nexo-backend-9yyb.onrender.com/agendamento"; // ajuste o prefixo se seu agendamentoRouter estiver montado em outro path

const statusLabels = {
    marcado: "Aguardando confirmação",
    confirmado: "Confirmado",
    concluido: "Concluído",
    cancelado: "Cancelado"
};

// Status em que o cliente ainda pode cancelar
const statusCancelaveis = ["marcado", "confirmado"];

const NOMES_MESES = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

const NOMES_DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// Estado do calendário (mantido no módulo pra não precisar refetch a cada clique)
let agendamentosAtuais = [];
let dataCalendarioAtual = new Date(); // mês/ano exibidos no calendário
let chaveDiaSelecionado = null;       // dia clicado, no formato "ano-mes-dia"

document.addEventListener("DOMContentLoaded", () => {
    carregarPerfilUsuario();
});

async function carregarPerfilUsuario() {
    const token = localStorage.getItem("token");

    if (!token) {
        window.location.href = "login.html";
        return;
    }

    try {
        const response = await fetch(API_URL, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            }
        });

        if (response.status === 401 || response.status === 403) {
            localStorage.removeItem("token");
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error(`Erro ao buscar perfil: ${response.status}`);
        }

        const usuario = await response.json();
        preencherPerfil(usuario);

    } catch (erro) {
        console.error("Erro ao carregar perfil do usuário:", erro);
        document.getElementById("nomeUsuario").textContent = "Erro ao carregar perfil";
        document.getElementById("emailUsuario").textContent = "";
    }
}

function preencherPerfil(usuario) {
    const { nome, email, createdAt, agendamentos } = usuario;

    document.getElementById("nomeUsuario").textContent = nome;
    document.getElementById("emailUsuario").textContent = email;
    document.getElementById("membroDesde").textContent =
        `📅 Membro desde ${formatarMesAno(createdAt)}`;

    document.getElementById("qtdAgendamentos").textContent = agendamentos.length;

    agendamentosAtuais = agendamentos;

    renderizarAgendamentos(agendamentos);
    renderizarCalendario();
}

// ---------- Lista de agendamentos (cards) ----------

// Monta o HTML de UM card de agendamento. Usado tanto na lista completa
// quanto na lista filtrada por dia do calendário, pra não duplicar o template.
function montarHtmlAgendamento(agendamento) {
    const statusKey = agendamento.status.toLowerCase();
    const statusLabel = statusLabels[statusKey] || agendamento.status;

    const nomeServico = agendamento.servico?.titulo ?? "Serviço";
    const nomePrestador = agendamento.servico?.prestador?.user?.nome;

    const podeCancelar = statusCancelaveis.includes(statusKey);
    const botaoCancelar = podeCancelar
        ? `<button class="btn-agendamento btn-cancelar" data-id="${agendamento.id}">Cancelar</button>`
        : "";

    // Chat disponível em todos os status, menos cancelado.
    // É um link (<a>), sem a classe .btn-cancelar, então não interfere
    // no listener de cancelamento (ativarBotaoCancelar).
    const botaoChat = statusKey !== "cancelado"
        ? `<a class="btn-chat" href="chat.html?agendamento=${agendamento.id}">💬 Chat</a>`
        : "";

    return `
        <div class="agendamento-info">
            <p class="agendamento-servico">${nomeServico}</p>
            ${nomePrestador ? `<p class="agendamento-prestador">com ${nomePrestador}</p>` : ""}
            <p class="agendamento-data-hora">📅 ${formatarData(agendamento.data)} às ${agendamento.horario}</p>
        </div>
        <div class="agendamento-lado-direito">
            <span class="status ${statusKey}">${statusLabel}</span>
            ${botaoChat}
            ${botaoCancelar}
        </div>
    `;
}

function renderizarAgendamentos(agendamentos) {
    const container = document.getElementById("listaAgendamentos");
    container.innerHTML = "";

    if (!agendamentos || agendamentos.length === 0) {
        // Estado vazio: convida a agir em vez de só informar que está vazio
        container.innerHTML = `
            <div class="empty-state">
                <p>Você ainda não tem nenhum agendamento.</p>
                <button class="btn-secundario" onclick="irParaNovoAgendamento()">
                    Solicitar meu primeiro serviço
                </button>
            </div>
        `;
        return;
    }

    // Mais recentes primeiro
    const agendamentosOrdenados = [...agendamentos].sort(
        (a, b) => new Date(b.data) - new Date(a.data)
    );

    agendamentosOrdenados.forEach((agendamento) => {
        const card = document.createElement("div");
        card.className = "servico-item";
        card.innerHTML = montarHtmlAgendamento(agendamento);
        container.appendChild(card);
    });

    ativarBotaoCancelar(container);
}

// Liga o clique do botão de cancelar (delegação de evento no container inteiro,
// reaproveitado tanto pela lista completa quanto pela lista do dia selecionado)
function ativarBotaoCancelar(container) {
    // CORREÇÃO EXTRA: o container "listaAgendamentos" é reaproveitado a cada
    // recarga do perfil. Sem essa trava, cada recarga adicionava OUTRO listener,
    // e depois de cancelar uma vez o confirm() passava a aparecer duplicado.
    if (container.dataset.cancelarAtivo === "true") return;
    container.dataset.cancelarAtivo = "true";

    container.addEventListener("click", (event) => {
        const botao = event.target.closest(".btn-cancelar");
        if (!botao) return;

        if (confirm("Tem certeza que deseja cancelar este agendamento?")) {
            cancelarAgendamento(botao.dataset.id, botao);
        }
    });
}

async function cancelarAgendamento(agendamentoId, botao) {
    const token = localStorage.getItem("token");

    if (!token) {
        window.location.href = "login.html";
        return;
    }

    botao.disabled = true;
    botao.textContent = "Cancelando...";

    try {
        const response = await fetch(`${AGENDAMENTO_BASE_URL}/cancelando`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({ agendamentoId }) // ajuste o nome do campo se seu controller espera outro (ex: id)
        });

        if (response.status === 401 || response.status === 403) {
            localStorage.removeItem("token");
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error(`Erro ao cancelar agendamento: ${response.status}`);
        }

        // Recarrega o perfil inteiro pra atualizar status, calendário e botões na tela
        await carregarPerfilUsuario();

    } catch (erro) {
        console.error("Erro ao cancelar agendamento:", erro);
        alert("Não foi possível cancelar o agendamento. Tente novamente.");
        botao.disabled = false;
        botao.textContent = "Cancelar";
    }
}

// ---------- Calendário ----------

// Gera uma chave única "ano-mes-dia" a partir da data de um AGENDAMENTO.
//
// CORREÇÃO DE FUSO: a data do agendamento é salva como meia-noite UTC
// (ex: 2026-10-06T00:00:00.000Z). Se lermos com getFullYear/getMonth/getDate
// (horário local, UTC-3 no Brasil), o dia volta para 05/10 às 21h.
// Por isso usamos os métodos getUTC..., que leem o dia exatamente como foi salvo.
//
// Obs: essa função só deve receber datas de agendamento. As células do calendário
// montam a chave na mão (ano-mes-dia), então não são afetadas.
function chaveDia(date) {
    return `${date.getUTCFullYear()}-${date.getUTCMonth()}-${date.getUTCDate()}`;
}

// Agrupa os agendamentos atuais por dia, pra saber rapidamente quais dias marcar
function agruparAgendamentosPorDia(agendamentos) {
    const mapa = {};

    agendamentos.forEach((agendamento) => {
        const data = new Date(agendamento.data);
        const chave = chaveDia(data);

        if (!mapa[chave]) {
            mapa[chave] = [];
        }
        mapa[chave].push(agendamento);
    });

    return mapa;
}

function renderizarCalendario() {
    const container = document.getElementById("calendarioAgendamentos");

    if (!container) {
        console.warn('Elemento #calendarioAgendamentos não encontrado no HTML.');
        return;
    }

    const ano = dataCalendarioAtual.getFullYear();
    const mes = dataCalendarioAtual.getMonth();

    const agendamentosPorDia = agruparAgendamentosPorDia(agendamentosAtuais);

    // Aqui o fuso local está correto: são datas criadas por nós (new Date(ano, mes, 1))
    // para montar a grade do calendário, não datas vindas do banco.
    const primeiroDiaSemana = new Date(ano, mes, 1).getDay(); // 0 = domingo
    const diasNoMes = new Date(ano, mes + 1, 0).getDate();

    let celulasHtml = "";

    // Células vazias antes do dia 1, pra alinhar com o dia da semana correto
    for (let i = 0; i < primeiroDiaSemana; i++) {
        celulasHtml += `<div class="dia-calendario dia-vazio"></div>`;
    }

    for (let dia = 1; dia <= diasNoMes; dia++) {
        const chave = `${ano}-${mes}-${dia}`;
        const agendamentosDoDia = agendamentosPorDia[chave] || [];
        const temAgendamento = agendamentosDoDia.length > 0;
        const estaSelecionado = chave === chaveDiaSelecionado;

        const classes = [
            "dia-calendario",
            temAgendamento ? "dia-com-agendamento" : "",
            estaSelecionado ? "dia-selecionado" : ""
        ].filter(Boolean).join(" ");

        celulasHtml += `
            <div class="${classes}" data-chave="${chave}">
                <span class="dia-numero">${dia}</span>
                ${temAgendamento ? `<span class="dia-badge">${agendamentosDoDia.length}</span>` : ""}
            </div>
        `;
    }

    container.innerHTML = `
        <div class="calendario-header">
            <button id="mesAnterior" type="button">◀</button>
            <h3>${NOMES_MESES[mes]} ${ano}</h3>
            <button id="mesSeguinte" type="button">▶</button>
        </div>
        <div class="calendario-dias-semana">
            ${NOMES_DIAS_SEMANA.map((d) => `<div class="dia-semana-label">${d}</div>`).join("")}
        </div>
        <div class="calendario-grid">
            ${celulasHtml}
        </div>
        <div id="detalhesDiaSelecionado" class="calendario-detalhes"></div>
    `;

    document.getElementById("mesAnterior").addEventListener("click", () => mudarMes(-1));
    document.getElementById("mesSeguinte").addEventListener("click", () => mudarMes(1));

    container.querySelector(".calendario-grid").addEventListener("click", (event) => {
        const celula = event.target.closest(".dia-calendario:not(.dia-vazio)");
        if (!celula) return;

        chaveDiaSelecionado = celula.dataset.chave;
        renderizarCalendario(); // re-renderiza pra destacar o dia selecionado
    });

    renderizarDetalhesDoDia(agendamentosPorDia);
}

function mudarMes(delta) {
    dataCalendarioAtual = new Date(
        dataCalendarioAtual.getFullYear(),
        dataCalendarioAtual.getMonth() + delta,
        1
    );
    chaveDiaSelecionado = null; // limpa seleção ao trocar de mês
    renderizarCalendario();
}

function renderizarDetalhesDoDia(agendamentosPorDia) {
    const container = document.getElementById("detalhesDiaSelecionado");
    if (!container) return;

    if (!chaveDiaSelecionado) {
        container.innerHTML = `<p class="calendario-dica">Clique em um dia marcado pra ver os agendamentos.</p>`;
        return;
    }

    const agendamentosDoDia = agendamentosPorDia[chaveDiaSelecionado] || [];

    if (agendamentosDoDia.length === 0) {
        container.innerHTML = `<p>Nenhum agendamento neste dia.</p>`;
        return;
    }

    container.innerHTML = agendamentosDoDia
        .map((agendamento) => `<div class="servico-item">${montarHtmlAgendamento(agendamento)}</div>`)
        .join("");

    ativarBotaoCancelar(container);
}

// "Membro desde": aqui é um timestamp real de criação (createdAt),
// então converter para o horário local do usuário está correto.
function formatarMesAno(dataISO) {
    const data = new Date(dataISO);
    return data.toLocaleDateString("pt-BR", {
        month: "long",
        year: "numeric"
    });
}

// CORREÇÃO DE FUSO: a data do agendamento é meia-noite UTC.
// Com timeZone: "UTC" o dia é mostrado exatamente como foi salvo
// (06/10/2026), em vez de voltar para 05/10 por causa do UTC-3.
function formatarData(dataISO) {
    const data = new Date(dataISO);
    return data.toLocaleDateString("pt-BR", {
        timeZone: "UTC"
    });
}

// Redireciona para a tela de criação de agendamento
function irParaNovoAgendamento() {
    window.location.href = "pesquisa.html";
}