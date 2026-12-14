// buscar-servicos.js - Busca e listagem de serviços disponíveis

const SERVICO_URL = `${API_BASE}/servico`;              // findAll
const SERVICO_SEARCH_URL = `${API_BASE}/servico/search`; // search (?titulo=&categoria=)

document.addEventListener("DOMContentLoaded", () => {
    const token = localStorage.getItem("token");
    if (!token) {
        window.location.href = "login.html";
        return;
    }

    carregarTodosServicos();

    document
        .getElementById("formBusca")
        .addEventListener("submit", (evento) => {
            evento.preventDefault();
            buscarServicos();
        });

    document
        .getElementById("btnLimpar")
        .addEventListener("click", () => {
            document.getElementById("buscaTitulo").value = "";
            document.getElementById("buscaCategoria").value = "";
            carregarTodosServicos();
        });
});

async function carregarTodosServicos() {
    await buscarNoBackend(SERVICO_URL);
}

async function buscarServicos() {
    const titulo = document.getElementById("buscaTitulo").value.trim();
    const categoria = document.getElementById("buscaCategoria").value.trim();

    const params = new URLSearchParams();
    if (titulo) params.append("titulo", titulo);
    if (categoria) params.append("categoria", categoria);

    // Sem nenhum filtro preenchido, mostra a listagem completa
    if (!titulo && !categoria) {
        return carregarTodosServicos();
    }

    await buscarNoBackend(`${SERVICO_SEARCH_URL}?${params.toString()}`);
}

async function buscarNoBackend(url) {
    const token = localStorage.getItem("token");
    const grid = document.getElementById("gridServicos");
    grid.innerHTML = `<p class="estado-carregando">Carregando serviços...</p>`;

    try {
        const response = await fetch(url, {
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
            throw new Error(`Erro ao buscar serviços: ${response.status}`);
        }

        const servicos = await response.json();
        renderizarServicos(servicos);

    } catch (erro) {
        console.error("Erro ao buscar serviços:", erro);
        grid.innerHTML = `<p class="estado-erro">Não foi possível carregar os serviços.</p>`;
    }
}

function renderizarServicos(servicos) {
    const grid = document.getElementById("gridServicos");

    if (!servicos || servicos.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <p>Nenhum serviço encontrado para essa busca.</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = servicos.map(servico => `
        <div class="service-card">
            ${servico.imagem
                ? `<img class="service-card-img" src="${API_BASE}/${servico.imagem}" alt="${servico.titulo}">`
                : `<div class="service-card-img service-card-img-placeholder">🛠️</div>`}
            <div class="service-card-body">
                ${servico.categoria ? `<span class="categoria-badge">${servico.categoria}</span>` : ""}
                <h3>${servico.titulo}</h3>
                <p class="service-card-desc">${servico.descricao || ""}</p>
            </div>
            <div class="service-card-footer">
                ${servico.preco ? `<span class="preco-servico">R$ ${Number(servico.preco).toFixed(2)}</span>` : "<span></span>"}
                <button class="btn-primario btn-agendar" data-id="${servico.id}">Agendar</button>
            </div>
        </div>
    `).join("");

    grid.querySelectorAll(".btn-agendar").forEach(botao => {
        botao.addEventListener("click", () => {
            const servicoId = botao.dataset.id;
            window.location.href = `agendamento-criar.html?servicoId=${servicoId}`;
        });
    });
}