// dashboard.js - Perfil do Prestador

const API_BASE_URL = "https://nexo-backend-9yyb.onrender.com";
const API_URL = `${API_BASE_URL}/prestador/me`;
const UPDATE_URL = `${API_BASE_URL}/prestador/update`;
const AGENDAMENTO_BASE_URL = `${API_BASE_URL}/agendamento`;

// Endpoints de disponibilidade
const ROTA_CADASTRAR_DISPONIBILIDADE = `${API_BASE_URL}/agendamento/disponibilidade`;
const ROTA_LISTAR_DISPONIBILIDADES = `${API_BASE_URL}/agendamento/disponibilidades`;

// Tela de detalhes do agendamento (recebe ?id=<id do agendamento>)
const PAGINA_DETALHES_AGENDAMENTO = "agendamento-detalhes.html";

// Regras da foto de perfil (validação no front; o backend/multer valida de novo)
const TIPOS_IMAGEM_PERMITIDOS = ["image/jpeg", "image/png", "image/webp"];
const TAMANHO_MAX_IMAGEM = 5 * 1024 * 1024; // 5 MB

let prestadorAtual = null; // perfil carregado, usado pra preencher o modal
let fotoSelecionada = null; // File escolhido no modal (null = não trocar a foto)
let urlPreviewAtual = null; // blob: do preview, pra liberar memória depois

const statusLabels = {
    marcado: "Aguardando confirmação",
    confirmado: "Confirmado",
    concluido: "Concluído",
    cancelado: "Cancelado"
};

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
    ativarBotoesDeAcao(); // listeners únicos, delegados no document
    carregarPerfilPrestador();
    carregarDisponibilidades();
});

// ---------- Utilitários ----------

// Escapa texto vindo da API antes de colocar em innerHTML (evita XSS e HTML quebrado)
function escaparHtml(valor) {
    return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Converte a data da API em Date LOCAL.
// Se vier "2026-11-05" ou "2026-11-05T00:00:00.000Z", usa só ano-mês-dia,
// evitando o bug de o dia "voltar" um dia por causa do fuso (UTC-3 no Brasil).
function parseDataLocal(dataISO) {
    if (dataISO instanceof Date) return dataISO;

    const texto = String(dataISO ?? "");
    const m = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (m) {
        return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    }

    return new Date(dataISO);
}

function formatarMoeda(valor) {
    const numero = Number(valor);
    return (Number.isFinite(numero) ? numero : 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function formatarMesAno(dataISO) {
    const data = new Date(dataISO);
    if (isNaN(data)) return "";
    return data.toLocaleDateString("pt-BR", {
        month: "long",
        year: "numeric"
    });
}

function formatarData(dataISO) {
    const data = parseDataLocal(dataISO);
    if (isNaN(data)) return "Data inválida";
    return data.toLocaleDateString("pt-BR");
}

// ---------- Carregamento do perfil ----------

async function carregarPerfilPrestador() {
    const token = localStorage.getItem("token");

    if (!token) {
        window.location.href = "login.html";
        return;
    }

    let prestador;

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

        prestador = await response.json();

    } catch (erro) {
        console.error("Erro ao carregar perfil do prestador:", erro);
        document.getElementById("nomePrestador").textContent = "Erro ao carregar perfil";
        document.getElementById("emailPrestador").textContent = "";
        return;
    }

    // Fora do try da requisição: um erro de renderização não deve mais
    // mostrar "Erro ao carregar perfil" com o perfil já carregado.
    try {
        preencherPerfil(prestador);
    } catch (erro) {
        console.error("Erro ao exibir o perfil do prestador:", erro);
    }
}

// Descobre a URL da foto no objeto retornado pela API.
// AJUSTE aqui o nome do campo se no seu schema for diferente (imagem, foto, fotoPerfil...).
function obterUrlFoto(prestador) {
    return (
        prestador.imagem ||
        prestador.foto ||
        prestador.user?.imagem ||
        prestador.user?.foto ||
        null
    );
}

// Mostra a foto no avatar; sem foto, esconde a <img> e o gradiente do .avatar aparece
function atualizarAvatar(url) {
    const img = document.getElementById("fotoPrestador");
    if (!img) return;

    if (url) {
        img.src = url;
        img.style.display = "";
    } else {
        img.removeAttribute("src");
        img.style.display = "none";
    }
}

function preencherPerfil(prestador) {
    const user = prestador.user || {};
    const servicos = Array.isArray(prestador.servicos) ? prestador.servicos : [];
    const { precoHora, experiencia, descricao } = prestador;

    prestadorAtual = prestador;

    // Cabeçalho
    atualizarAvatar(obterUrlFoto(prestador));
    document.getElementById("nomePrestador").textContent = user.nome || "Prestador";
    document.getElementById("emailPrestador").textContent = user.email || "";
    document.getElementById("membroDesde").textContent = user.createdAt
        ? `📅 Membro desde ${formatarMesAno(user.createdAt)}`
        : "📅 Membro";

    // Cards de info
    const anos = Number(experiencia) || 0;
    document.getElementById("qtdServicos").textContent = servicos.length;
    document.getElementById("precoHora").textContent = formatarMoeda(precoHora);
    document.getElementById("experienciaPrestador").textContent =
        `${anos} ${anos === 1 ? "ano" : "anos"}`;

    // Descrição
    document.getElementById("descricaoPrestador").textContent =
        descricao && descricao.trim() !== "" ? descricao : "Nenhuma descrição cadastrada.";

    // Lista de serviços
    renderizarServicos(servicos);

    // Achata os agendamentos de todos os serviços numa lista só,
    // guardando o título do serviço em cada item pra exibir
    agendamentosAtuais = servicos.flatMap((servico) =>
        (servico.agendamentos || []).map((ag) => ({
            ...ag,
            servicoTitulo: servico.titulo
        }))
    );

    renderizarAgendamentos(agendamentosAtuais);
    renderizarCalendario();
}

function renderizarServicos(servicos) {
    const container = document.getElementById("listaServicos");
    container.innerHTML = "";

    if (!servicos || servicos.length === 0) {
        container.innerHTML = "<p class=\"empty-state\">Nenhum serviço cadastrado ainda.</p>";
        return;
    }

    servicos.forEach((servico) => {
        const card = document.createElement("div");
        card.className = "servico-item";

        const imagemSrc = servico.imagem
            ? servico.imagem
            : "https://via.placeholder.com/150x100?text=Sem+imagem";

        card.innerHTML = `
            <img src="${escaparHtml(imagemSrc)}" alt="${escaparHtml(servico.titulo)}" class="servico-imagem">
            <div class="servico-info">
                <p class="servico-titulo">${escaparHtml(servico.titulo)}</p>
                <span class="servico-categoria">${escaparHtml(servico.categoria)}</span>
                <strong class="servico-preco">${formatarMoeda(servico.preco)}</strong>
            </div>
        `;

        container.appendChild(card);
    });
}

// ---------- Lista de agendamentos (cards) ----------

// Monta o HTML de UM card de agendamento. Usado tanto na lista completa
// quanto na lista filtrada por dia do calendário, pra não duplicar o template.
function montarHtmlAgendamento(ag) {
    const statusKey = String(ag.status || "").toLowerCase();
    const statusLabel = statusLabels[statusKey] || ag.status || "Sem status";

    // O cliente pode vir null (usuário removido ou relação não incluída pela API)
    const nomeCliente = ag.cliente?.nome ?? "Cliente não encontrado";
    const emailCliente = ag.cliente?.email ?? "e-mail indisponível";

    // MARCADO -> pode confirmar ou cancelar
    // CONFIRMADO -> pode concluir ou cancelar
    // CONCLUIDO / CANCELADO -> nenhuma ação disponível (estado final)
    const botoes = [];

    if (statusKey === "marcado") {
        botoes.push(`<button class="btn-agendamento btn-confirmar" data-id="${escaparHtml(ag.id)}">Confirmar</button>`);
    }

    if (statusKey === "confirmado") {
        botoes.push(`<button class="btn-agendamento btn-concluir" data-id="${escaparHtml(ag.id)}">Concluir</button>`);
    }

    if (statusKey === "marcado" || statusKey === "confirmado") {
        botoes.push(`<button class="btn-agendamento btn-cancelar" data-id="${escaparHtml(ag.id)}">Cancelar</button>`);
    }

    // Chat disponível em todos os status, menos cancelado
    if (statusKey !== "cancelado") {
        botoes.push(`<a class="btn-chat" href="chat.html?agendamento=${escaparHtml(ag.id)}">💬 Chat</a>`);
    }

    // Classes "status <chave>" combinam com o CSS (.status.marcado, .status.confirmado...)
    // NOVO: data-agendamento-id marca o card como clicável (abre a tela de detalhes)
    return `
        <div class="agendamento-detalhes" data-agendamento-id="${escaparHtml(ag.id)}">
            <h4>${escaparHtml(ag.servicoTitulo)}</h4>
            <p>👤 ${escaparHtml(nomeCliente)} (${escaparHtml(emailCliente)})</p>
            <p>📅 ${formatarData(ag.data)} às ${escaparHtml(ag.horario)}</p>
            <span class="status ${escaparHtml(statusKey)}">${escaparHtml(statusLabel)}</span>
            <div class="agendamento-acoes">${botoes.join("")}</div>
        </div>
    `;
}

function renderizarAgendamentos(agendamentos) {
    const container = document.getElementById("listaAgendamentos");

    if (!container) {
        console.warn("Elemento #listaAgendamentos não encontrado no HTML.");
        return;
    }

    container.innerHTML = "";

    if (!agendamentos || agendamentos.length === 0) {
        container.innerHTML = "<p class=\"empty-state\">Nenhum agendamento recebido ainda.</p>";
        return;
    }

    agendamentos.forEach((ag) => {
        const card = document.createElement("div");
        card.className = "agendamento-item";
        card.innerHTML = montarHtmlAgendamento(ag);
        container.appendChild(card);
    });
}

// Liga UMA vez os cliques (delegação no document):
// 1) clique no card -> abre a tela de detalhes
// 2) clique nos botões confirmar/concluir/cancelar -> muda o status
function ativarBotoesDeAcao() {
    // NOVO: clicar no card (fora dos botões e do link do chat) abre os detalhes
    document.addEventListener("click", (event) => {
        // Se o clique foi em um botão ou link, deixa a ação normal acontecer
        if (event.target.closest("button, a")) return;

        const card = event.target.closest(".agendamento-detalhes[data-agendamento-id]");
        if (!card) return;

        window.location.href =
            `${PAGINA_DETALHES_AGENDAMENTO}?id=${encodeURIComponent(card.dataset.agendamentoId)}`;
    });

    // Botões de mudança de status
    document.addEventListener("click", (event) => {
        const botao = event.target.closest(".btn-agendamento");
        if (!botao) return;

        const agendamentoId = botao.dataset.id;

        if (botao.classList.contains("btn-confirmar")) {
            atualizarStatusAgendamento(agendamentoId, "confirmando", botao, "Confirmando...");
        } else if (botao.classList.contains("btn-concluir")) {
            atualizarStatusAgendamento(agendamentoId, "concluido", botao, "Concluindo...");
        } else if (botao.classList.contains("btn-cancelar")) {
            if (confirm("Tem certeza que deseja cancelar este agendamento?")) {
                atualizarStatusAgendamento(agendamentoId, "cancelando", botao, "Cancelando...");
            }
        }
    });
}

// Função genérica pra chamar qualquer uma das rotas de mudança de status
async function atualizarStatusAgendamento(agendamentoId, endpoint, botao, textoCarregando) {
    const token = localStorage.getItem("token");

    if (!token) {
        window.location.href = "login.html";
        return;
    }

    const textoOriginal = botao.textContent;
    botao.disabled = true;
    botao.textContent = textoCarregando;

    try {
        const response = await fetch(`${AGENDAMENTO_BASE_URL}/${endpoint}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({ agendamentoId })
        });

        if (response.status === 401 || response.status === 403) {
            localStorage.removeItem("token");
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error(`Erro ao atualizar agendamento (${endpoint}): ${response.status}`);
        }

        // Recarrega o perfil inteiro pra atualizar status, calendário e botões na tela
        await carregarPerfilPrestador();

    } catch (erro) {
        console.error(`Erro ao atualizar agendamento (${endpoint}):`, erro);
        alert("Não foi possível concluir a ação. Tente novamente.");
        botao.disabled = false;
        botao.textContent = textoOriginal;
    }
}

// ---------- Calendário ----------

// Chave única "ano-mes-dia" com componentes locais
function chaveDia(date) {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function agruparAgendamentosPorDia(agendamentos) {
    const mapa = {};

    agendamentos.forEach((ag) => {
        const data = parseDataLocal(ag.data);
        if (isNaN(data)) return;

        const chave = chaveDia(data);

        if (!mapa[chave]) {
            mapa[chave] = [];
        }
        mapa[chave].push(ag);
    });

    return mapa;
}

function renderizarCalendario() {
    const container = document.getElementById("calendarioAgendamentos");

    if (!container) {
        console.warn("Elemento #calendarioAgendamentos não encontrado no HTML.");
        return;
    }

    const ano = dataCalendarioAtual.getFullYear();
    const mes = dataCalendarioAtual.getMonth();

    const agendamentosPorDia = agruparAgendamentosPorDia(agendamentosAtuais);

    const primeiroDiaSemana = new Date(ano, mes, 1).getDay(); // 0 = domingo
    const diasNoMes = new Date(ano, mes + 1, 0).getDate();

    let celulasHtml = "";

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
        container.innerHTML = `<p class="calendario-dica">Nenhum agendamento neste dia.</p>`;
        return;
    }

    container.innerHTML = agendamentosDoDia
        .map((ag) => `<div class="agendamento-item">${montarHtmlAgendamento(ag)}</div>`)
        .join("");
}

// Botão de cadastrar serviço
document.getElementById("btnCadastrarServico")?.addEventListener("click", () => {
    window.location.href = "servico.html";
});

// ---------- Edição do perfil do prestador (inclui foto de perfil) ----------

const modalEditar = document.getElementById("modalEditarPerfil");
const inputDescricao = document.getElementById("editDescricao");
const inputPrecoHora = document.getElementById("editPrecoHora");
const inputExperiencia = document.getElementById("editExperiencia");
const inputFoto = document.getElementById("editFoto");
const previewFoto = document.getElementById("editFotoPreview");
const btnSalvarEdicao = document.getElementById("btnSalvarEdicao");

// Libera o blob: do preview anterior, se existir
function limparPreviewFoto() {
    if (urlPreviewAtual) {
        URL.revokeObjectURL(urlPreviewAtual);
        urlPreviewAtual = null;
    }
}

// Mostra a imagem no preview do modal (ou esconde se não houver)
function mostrarPreviewFoto(url) {
    if (!previewFoto) return;

    if (url) {
        previewFoto.src = url;
        previewFoto.style.display = "block";
    } else {
        previewFoto.removeAttribute("src");
        previewFoto.style.display = "none";
    }
}

function abrirModalEdicao() {
    if (!prestadorAtual) return; // perfil ainda não carregou

    // preenche o formulário com os valores atuais
    inputDescricao.value = prestadorAtual.descricao || "";
    inputPrecoHora.value = prestadorAtual.precoHora ?? "";
    inputExperiencia.value = prestadorAtual.experiencia ?? "";

    // foto: começa mostrando a atual, sem nenhum arquivo novo selecionado
    fotoSelecionada = null;
    limparPreviewFoto();
    if (inputFoto) inputFoto.value = "";
    mostrarPreviewFoto(obterUrlFoto(prestadorAtual));

    modalEditar.style.display = "flex";
}

function fecharModalEdicao() {
    modalEditar.style.display = "none";
    fotoSelecionada = null;
    limparPreviewFoto();
    if (inputFoto) inputFoto.value = "";
}

// Quando o usuário escolhe um arquivo: valida e mostra o preview
function aoSelecionarFoto() {
    const arquivo = inputFoto.files[0];

    if (!arquivo) {
        // cancelou o seletor: volta pra foto atual
        fotoSelecionada = null;
        limparPreviewFoto();
        mostrarPreviewFoto(prestadorAtual ? obterUrlFoto(prestadorAtual) : null);
        return;
    }

    if (!TIPOS_IMAGEM_PERMITIDOS.includes(arquivo.type)) {
        alert("Formato inválido. Use JPG, PNG ou WEBP.");
        inputFoto.value = "";
        return;
    }

    if (arquivo.size > TAMANHO_MAX_IMAGEM) {
        alert("A imagem deve ter no máximo 5 MB.");
        inputFoto.value = "";
        return;
    }

    fotoSelecionada = arquivo;
    limparPreviewFoto();
    urlPreviewAtual = URL.createObjectURL(arquivo);
    mostrarPreviewFoto(urlPreviewAtual);
}

async function salvarEdicaoPerfil() {
    const descricao = inputDescricao.value.trim();
    const precoHora = parseFloat(String(inputPrecoHora.value).replace(",", "."));
    const experiencia = parseInt(inputExperiencia.value, 10);

    if (isNaN(precoHora) || precoHora < 0) {
        alert("Informe um preço por hora válido.");
        return;
    }

    if (isNaN(experiencia) || experiencia < 0) {
        alert("Informe um tempo de experiência válido.");
        return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
        window.location.href = "login.html";
        return;
    }

    // multipart/form-data: a rota /prestador/update usa multer (campo "imagem").
    // Os campos de texto chegam como string em req.body, então o controller
    // precisa converter precoHora e experiencia (parseFloat / parseInt).
    const formData = new FormData();
    formData.append("descricao", descricao);
    formData.append("precoHora", precoHora);
    formData.append("experiencia", experiencia);

    if (fotoSelecionada) {
        formData.append("imagem", fotoSelecionada); // só envia se escolheu uma nova
    }

    btnSalvarEdicao.disabled = true;
    btnSalvarEdicao.textContent = "Salvando...";

    try {
        const response = await fetch(UPDATE_URL, {
            method: "POST",
            headers: {
                // NÃO definir Content-Type aqui: o navegador coloca
                // "multipart/form-data; boundary=..." sozinho.
                "Authorization": `Bearer ${token}`
            },
            body: formData
        });

        if (response.status === 401 || response.status === 403) {
            localStorage.removeItem("token");
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            const erroApi = await response.json().catch(() => ({}));
            throw new Error(
                erroApi.message || erroApi.erro || `Erro ao atualizar perfil: ${response.status}`
            );
        }

        fecharModalEdicao();
        await carregarPerfilPrestador(); // recarrega pra mostrar os dados novos (e a foto)
        alert("Perfil atualizado com sucesso!");

    } catch (erro) {
        console.error("Erro ao atualizar perfil:", erro);
        alert(erro.message || "Não foi possível atualizar o perfil. Tente novamente.");
    } finally {
        btnSalvarEdicao.disabled = false;
        btnSalvarEdicao.textContent = "Salvar";
    }
}

document.getElementById("btnEditarPerfil")?.addEventListener("click", abrirModalEdicao);
document.getElementById("btnCancelarEdicao")?.addEventListener("click", fecharModalEdicao);
btnSalvarEdicao?.addEventListener("click", salvarEdicaoPerfil);
if (inputFoto) inputFoto.addEventListener("change", aoSelecionarFoto);

// fecha ao clicar fora do modal
modalEditar?.addEventListener("click", (event) => {
    if (event.target === modalEditar) fecharModalEdicao();
});

// ---------- Disponibilidades ----------

// Elementos do HTML
const form = document.getElementById("form-disponibilidade");
const btnSalvar = document.getElementById("btn-salvar");
const btnAtualizar = document.getElementById("btn-atualizar");
const mensagem = document.getElementById("mensagem");
const lista = document.getElementById("lista-disponibilidades");

const diasSemana = [
    "Domingo",
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sábado"
];

function mostrarMensagem(texto, tipo = "") {
    if (!mensagem) return;

    mensagem.textContent = texto;
    mensagem.className = `message ${tipo}`;
}

function limparMensagem() {
    if (!mensagem) return;

    mensagem.textContent = "";
    mensagem.className = "message";
}

function obterToken() {
    return localStorage.getItem("token");
}

function mostrarListaVazia(texto) {
    if (!lista) return;

    lista.replaceChildren();

    const span = document.createElement("span");
    span.className = "lista-vazio";
    span.textContent = texto;

    lista.appendChild(span);
}

function formatarDia(dia) {
    if (typeof dia === "number" && dia >= 0 && dia <= 6) {
        return diasSemana[dia];
    }

    if (typeof dia === "string" && /^[0-6]$/.test(dia.trim())) {
        return diasSemana[Number(dia)];
    }

    return dia ?? "Dia não informado";
}

// Formata horários para HH:mm quando chegam com segundos
function formatarHorario(horario) {
    if (!horario) return "--:--";

    const texto = String(horario);
    const correspondencia = texto.match(/(\d{2}:\d{2})(?::\d{2})?/);

    return correspondencia ? correspondencia[1] : texto;
}

function renderizarDisponibilidades(disponibilidades) {
    if (!lista) return;

    lista.replaceChildren();

    if (!Array.isArray(disponibilidades)) {
        mostrarListaVazia("A API retornou um formato inesperado. Confira o controller.");
        return;
    }

    if (disponibilidades.length === 0) {
        mostrarListaVazia("Nenhuma disponibilidade cadastrada.");
        return;
    }

    disponibilidades.forEach((disponibilidade) => {
        const item = document.createElement("div");
        item.className = "lista-item";

        const dia = document.createElement("span");
        dia.className = "dia";
        dia.textContent = formatarDia(disponibilidade.diaSemana);

        const horario = document.createElement("span");

        const inicio = formatarHorario(
            disponibilidade.horaInicio ?? disponibilidade.horarioInicio
        );

        const fim = formatarHorario(
            disponibilidade.horaFim ?? disponibilidade.horarioFim
        );

        horario.textContent = `${inicio} - ${fim}`;

        item.append(dia, horario);
        lista.appendChild(item);
    });
}

// Busca somente as disponibilidades do usuário autenticado
async function carregarDisponibilidades() {
    const token = obterToken();

    if (!token) {
        mostrarListaVazia("Faça login para consultar suas disponibilidades.");
        mostrarMensagem(
            "Sua sessão não foi encontrada. Entre novamente na sua conta.",
            "error"
        );
        return;
    }

    if (btnAtualizar) {
        btnAtualizar.disabled = true;
        btnAtualizar.textContent = "Carregando...";
    }

    mostrarListaVazia("Buscando disponibilidades...");
    limparMensagem();

    try {
        const response = await fetch(ROTA_LISTAR_DISPONIBILIDADES, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json"
            }
        });

        if (response.status === 401 || response.status === 403) {
            throw new Error("Sessão inválida ou sem permissão. Faça login novamente.");
        }

        if (!response.ok) {
            throw new Error(`Erro ao consultar disponibilidades (HTTP ${response.status}).`);
        }

        const resultado = await response.json();

        const disponibilidades = Array.isArray(resultado)
            ? resultado
            : resultado?.disponibilidades;

        renderizarDisponibilidades(disponibilidades);

    } catch (error) {
        console.error("Erro ao carregar disponibilidades:", error);

        mostrarListaVazia(error.message || "Não foi possível conectar ao servidor.");
    } finally {
        if (btnAtualizar) {
            btnAtualizar.disabled = false;
            btnAtualizar.textContent = "Atualizar lista";
        }
    }
}

// Cadastra uma nova disponibilidade
if (form) {
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        limparMensagem();

        const campoDia = document.getElementById("diaSemana");
        const campoInicio = document.getElementById("horaInicio");
        const campoFim = document.getElementById("horaFim");

        if (!campoDia || !campoInicio || !campoFim) {
            mostrarMensagem("Não foi possível encontrar todos os campos do formulário.", "error");
            return;
        }

        const diaSemana = campoDia.value;
        const horaInicio = campoInicio.value;
        const horaFim = campoFim.value;

        if (!diaSemana || !horaInicio || !horaFim) {
            mostrarMensagem("Preencha todos os campos da disponibilidade.", "error");
            return;
        }

        if (horaFim <= horaInicio) {
            mostrarMensagem("A hora de fim deve ser posterior à hora de início.", "error");
            return;
        }

        const token = obterToken();

        if (!token) {
            mostrarMensagem("Sua sessão expirou. Faça login novamente.", "error");
            return;
        }

        if (btnSalvar) {
            btnSalvar.disabled = true;
            btnSalvar.textContent = "Salvando...";
        }

        try {
            const response = await fetch(ROTA_CADASTRAR_DISPONIBILIDADE, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                    Accept: "application/json"
                },
                body: JSON.stringify({ diaSemana, horaInicio, horaFim })
            });

            const resultado = await response.json().catch(() => ({}));

            if (response.status === 401 || response.status === 403) {
                throw new Error("Sessão inválida ou sem permissão. Faça login novamente.");
            }

            if (!response.ok) {
                throw new Error(
                    resultado.message ||
                    resultado.erro ||
                    `Erro ao cadastrar disponibilidade (HTTP ${response.status}).`
                );
            }

            form.reset();

            // Atualiza a lista com os dados reais do banco
            await carregarDisponibilidades();

            // Mostra a mensagem depois da atualização, pois a lista limpa as mensagens
            mostrarMensagem("Disponibilidade cadastrada com sucesso!", "success");

        } catch (error) {
            console.error("Erro ao cadastrar disponibilidade:", error);

            mostrarMensagem(error.message || "Erro ao conectar com o servidor.", "error");
        } finally {
            if (btnSalvar) {
                btnSalvar.disabled = false;
                btnSalvar.textContent = "Salvar disponibilidade";
            }
        }
    });
}

if (btnAtualizar) {
    btnAtualizar.addEventListener("click", carregarDisponibilidades);
}