// agendamento-detalhes.js - Detalhes de um agendamento (visão do prestador)

const API_URL = `${API_BASE_URL}/prestador/me`;
const AGENDAMENTO_BASE_URL = `${API_BASE_URL}/agendamento`;

const statusLabels = {
    marcado: "Aguardando confirmação",
    confirmado: "Confirmado",
    concluido: "Concluído",
    cancelado: "Cancelado"
};

// Id do agendamento vem da URL: agendamento-detalhes.html?id=12
const agendamentoId = new URLSearchParams(window.location.search).get("id");

let agendamentoAtual = null;

document.addEventListener("DOMContentLoaded", () => {
    if (!agendamentoId) {
        mostrarAviso("Agendamento não informado.", "erro");
        document.getElementById("detalhes").innerHTML =
            `<p class="empty-state">Volte ao painel e clique em um agendamento.</p>`;
        return;
    }

    carregarAgendamento();
});

// ---------- Utilitários (cópia enxuta dos do dashboard.js) ----------

function escaparHtml(valor) {
    return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Usa só ano-mês-dia pra evitar o bug do dia "voltar" por causa do fuso
function parseDataLocal(dataISO) {
    if (dataISO instanceof Date) return dataISO;

    const m = String(dataISO ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));

    return new Date(dataISO);
}

function formatarData(dataISO) {
    const data = parseDataLocal(dataISO);
    if (isNaN(data)) return "Data inválida";

    // Ex.: "quinta-feira, 05/11/2026"
    const diaSemana = data.toLocaleDateString("pt-BR", { weekday: "long" });
    return `${diaSemana}, ${data.toLocaleDateString("pt-BR")}`;
}

function formatarMoeda(valor) {
    const numero = Number(valor);
    if (!Number.isFinite(numero)) return null;
    return numero.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function mostrarAviso(texto, tipo = "erro") {
    const aviso = document.getElementById("aviso");
    aviso.textContent = texto;
    aviso.className = `aviso ${tipo}`;
    aviso.hidden = false;
}

function limparAviso() {
    const aviso = document.getElementById("aviso");
    aviso.hidden = true;
    aviso.textContent = "";
}

function irParaLogin() {
    localStorage.removeItem("token");
    window.location.href = "login.html";
}

// ---------- Carregamento ----------

// Reaproveita GET /prestador/me (já traz serviços -> agendamentos -> cliente)
// e procura o agendamento pelo id. Não precisa de rota nova no backend.
async function carregarAgendamento() {
    const token = localStorage.getItem("token");
    if (!token) return irParaLogin();

    try {
        const response = await fetch(API_URL, {
            headers: { "Authorization": `Bearer ${token}` }
        });

        if (response.status === 401 || response.status === 403) return irParaLogin();
        if (!response.ok) throw new Error(`Erro ao buscar dados: ${response.status}`);

        const prestador = await response.json();
        const servicos = Array.isArray(prestador.servicos) ? prestador.servicos : [];

        // Achata e guarda o serviço inteiro em cada agendamento
        const todos = servicos.flatMap((servico) =>
            (servico.agendamentos || []).map((ag) => ({ ...ag, servico }))
        );

        // String() nos dois lados: o id da URL é texto, o da API é número
        agendamentoAtual = todos.find((ag) => String(ag.id) === String(agendamentoId));

        if (!agendamentoAtual) {
            document.getElementById("detalhes").innerHTML =
                `<p class="empty-state">Agendamento não encontrado.</p>`;
            return;
        }

        // Ajuda a descobrir quais campos a API realmente devolve
        console.log("Agendamento carregado:", agendamentoAtual);

        renderizarDetalhes(agendamentoAtual);

    } catch (erro) {
        console.error("Erro ao carregar agendamento:", erro);
        mostrarAviso("Não foi possível carregar o agendamento. Tente novamente.", "erro");
        document.getElementById("detalhes").innerHTML = "";
    }
}

// ---------- Renderização ----------

// Monta um bloco "ícone + rótulo + valor". Se valor vazio, não desenha o bloco.
function bloco(icone, rotulo, valorHtml, largo = false) {
    if (!valorHtml) return "";
    return `
        <div class="det-bloco ${largo ? "det-bloco-largo" : ""}">
            <span class="det-icone"><i class="ti ${icone}"></i></span>
            <div class="det-conteudo">
                <div class="det-rotulo">${escaparHtml(rotulo)}</div>
                <p class="det-valor">${valorHtml}</p>
            </div>
        </div>
    `;
}

// Barra de progresso: Solicitado -> Confirmado -> Concluído
// Se cancelado, mostra um aviso no lugar.
function montarProgresso(statusKey) {
    if (statusKey === "cancelado") {
        return `<div class="det-cancelado"><i class="ti ti-circle-x"></i> Este agendamento foi cancelado.</div>`;
    }

    const etapas = [
        ["marcado", "Solicitado"],
        ["confirmado", "Confirmado"],
        ["concluido", "Concluído"]
    ];
    const atual = etapas.findIndex(([chave]) => chave === statusKey);

    return `<ol class="det-progresso">${etapas.map(([, nome], i) => {
        const classe = i < atual ? "feito" : i === atual ? "atual" : "";
        const conteudo = i < atual ? `<i class="ti ti-check"></i>` : i + 1;
        return `<li class="${classe}"><span class="det-passo">${conteudo}</span><span>${nome}</span></li>`;
    }).join("")}</ol>`;
}

// Endereço pode vir como texto único ou como objeto (rua, numero, bairro...)
// AJUSTE aqui se o seu schema tiver outros nomes de campo.
function montarEndereco(ag) {
    const e = ag.endereco;
    if (!e) return "";
    if (typeof e === "string") return e;

    const linha1 = [e.rua || e.logradouro, e.numero].filter(Boolean).join(", ");
    const linha2 = [e.bairro, e.cidade, e.estado].filter(Boolean).join(" - ");
    return [linha1, linha2, e.cep].filter(Boolean).join(" • ");
}

function renderizarDetalhes(ag) {
    const container = document.getElementById("detalhes");
    const servico = ag.servico || {};

    const statusKey = String(ag.status || "").toLowerCase();
    const statusLabel = statusLabels[statusKey] || ag.status || "Sem status";

    // Quem contratou: cliente OU empresa (agendamento pertence a só um deles)
    const contratante = ag.cliente || ag.empresa || null;
    const rotuloContratante = ag.empresa && !ag.cliente ? "Empresa" : "Cliente";
    const nomeContratante =
        contratante?.nome || contratante?.nomeFantasia || contratante?.razaoSocial || "Não encontrado";
    const emailContratante = contratante?.email || "";
    const telefoneContratante = contratante?.telefone || "";

    const contatoHtml = `
        <strong>${escaparHtml(nomeContratante)}</strong>
        ${emailContratante ? `<small>${escaparHtml(emailContratante)}</small>` : ""}
        ${telefoneContratante ? `<small>${escaparHtml(telefoneContratante)}</small>` : ""}
    `;

    const preco = formatarMoeda(servico.preco);
    const servicoHtml = `
        <strong>${escaparHtml(servico.titulo || "Serviço")}</strong>
        ${servico.categoria ? `<small>${escaparHtml(servico.categoria)}</small>` : ""}
        ${preco ? `<small>${escaparHtml(preco)}</small>` : ""}
    `;

    const dataHtml = `
        <strong>${escaparHtml(formatarData(ag.data))}</strong>
        <small>às ${escaparHtml(ag.horario || "--:--")}</small>
    `;

    const endereco = montarEndereco(ag);
    const observacoes = ag.observacoes || ag.observacao || "";

    container.innerHTML = `
        <div class="det-topo">
            <div>
                <h1>${escaparHtml(servico.titulo || "Agendamento")}</h1>
                <p class="det-subtitulo">Agendamento #${escaparHtml(ag.id)}</p>
            </div>
            <span class="status ${escaparHtml(statusKey)}">${escaparHtml(statusLabel)}</span>
        </div>

        ${montarProgresso(statusKey)}

        <div class="det-grid">
            ${bloco("ti-user", rotuloContratante, contatoHtml)}
            ${bloco("ti-calendar", "Data e horário", dataHtml)}
            ${bloco("ti-briefcase", "Serviço", servicoHtml)}
            ${bloco("ti-map-pin", "Endereço do atendimento", escaparHtml(endereco), true)}
            ${bloco("ti-notes", "Observações", escaparHtml(observacoes), true)}
        </div>

        <div class="det-acoes">${montarBotoes(ag, statusKey)}</div>
    `;
}

// Mesmas regras do dashboard:
// MARCADO -> confirmar / cancelar | CONFIRMADO -> concluir / cancelar | resto -> sem ação
function montarBotoes(ag, statusKey) {
    const botoes = [];

    if (statusKey === "marcado") {
        botoes.push(`<button type="button" class="btn-agendamento btn-confirmar" data-endpoint="confirmando" data-carregando="Confirmando..."><i class="ti ti-check"></i> Confirmar</button>`);
    }

    if (statusKey === "confirmado") {
        botoes.push(`<button type="button" class="btn-agendamento btn-concluir" data-endpoint="concluido" data-carregando="Concluindo..."><i class="ti ti-circle-check"></i> Concluir</button>`);
    }

    if (statusKey === "marcado" || statusKey === "confirmado") {
        botoes.push(`<button type="button" class="btn-agendamento btn-cancelar" data-endpoint="cancelando" data-carregando="Cancelando..."><i class="ti ti-x"></i> Cancelar</button>`);
    }

    if (statusKey !== "cancelado") {
        botoes.push(`<a class="btn-chat" href="chat.html?agendamento=${escaparHtml(ag.id)}"><i class="ti ti-message-circle"></i> Chat</a>`);
    }

    return botoes.join("");
}

// ---------- Ações ----------

// Listener único, delegado (os botões são recriados a cada render)
document.addEventListener("click", (event) => {
    const botao = event.target.closest(".btn-agendamento");
    if (!botao) return;

    const endpoint = botao.dataset.endpoint;

    if (endpoint === "cancelando" &&
        !confirm("Tem certeza que deseja cancelar este agendamento?")) {
        return;
    }

    atualizarStatus(endpoint, botao);
});

async function atualizarStatus(endpoint, botao) {
    const token = localStorage.getItem("token");
    if (!token) return irParaLogin();

    // Guarda o HTML (ícone + texto) pra restaurar se der erro
    const htmlOriginal = botao.innerHTML;
    botao.disabled = true;
    botao.textContent = botao.dataset.carregando || "Aguarde...";
    limparAviso();

    try {
        const response = await fetch(`${AGENDAMENTO_BASE_URL}/${endpoint}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({ agendamentoId: Number(agendamentoId) })
        });

        if (response.status === 401 || response.status === 403) return irParaLogin();

        if (!response.ok) {
            const erroApi = await response.json().catch(() => ({}));
            throw new Error(erroApi.erro || erroApi.message || `Erro (${response.status})`);
        }

        // Recarrega do servidor pra mostrar o novo status e os botões certos
        await carregarAgendamento();
        mostrarAviso("Agendamento atualizado com sucesso!", "sucesso");

    } catch (erro) {
        console.error(`Erro ao atualizar agendamento (${endpoint}):`, erro);
        mostrarAviso(erro.message || "Não foi possível concluir a ação.", "erro");
        botao.disabled = false;
        botao.innerHTML = htmlOriginal;
    }
}