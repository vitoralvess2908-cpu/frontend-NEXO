// ==========================================================
// pesquisa-servicos.js — pesquisa de serviços para EMPRESA
// Mesma lógica da pesquisa do cliente + proteção de role e botão Sair.
// ==========================================================
const API_BASE_URL = "https://nexo-backend-9yyb.onrender.com";
const FOTO_PADRAO = "./img/perfil-padrao.png";

const form = document.getElementById("form-filtros");
const btnLimpar = document.getElementById("btn-limpar");
const btnSair = document.getElementById("btnSair");

const resultadosEl = document.getElementById("resultados");
const estadoCarregando = document.getElementById("estado-carregando");
const estadoVazio = document.getElementById("estado-vazio");
const estadoErro = document.getElementById("estado-erro");

// ==========================================================
// SESSÃO
// ==========================================================

function sair() {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.href = "login.html";
}

// Só empresas acessam esta página
function protegerPagina() {
  if (!localStorage.getItem("token")) {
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

function getAuthHeaders() {
  const token = localStorage.getItem("token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

// ==========================================================
// INICIALIZAÇÃO
// ==========================================================

document.addEventListener("DOMContentLoaded", () => {
  if (!protegerPagina()) return;

  btnSair?.addEventListener("click", sair);

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    buscarServicos(montarFiltros());
  });

  btnLimpar?.addEventListener("click", () => {
    form.reset();
    buscarServicos({});
  });

  // Link com ?busca=termo já preenche o título
  const buscaInicial = new URLSearchParams(window.location.search).get("busca");
  const campoTitulo = document.getElementById("filtro-titulo");
  if (buscaInicial && campoTitulo) campoTitulo.value = buscaInicial;

  buscarServicos(buscaInicial ? { titulo: buscaInicial } : {});
});

// ==========================================================
// FILTROS
// ==========================================================

function montarFiltros() {
  const titulo = document.getElementById("filtro-titulo").value.trim();
  const categoria = document.getElementById("filtro-categoria").value.trim();
  const id = document.getElementById("filtro-id").value.trim();

  const filtros = {};
  if (titulo) filtros.titulo = titulo;
  if (categoria) filtros.categoria = categoria;
  if (id) filtros.id = id;
  return filtros;
}

// ==========================================================
// BUSCA
// ==========================================================

async function buscarServicos(filtros) {
  mostrarEstado("carregando");

  try {
    let servicos;

    if (filtros.id) {
      const servico = await fetchServicoPorId(filtros.id);
      servicos = servico ? [servico] : [];
    } else if (filtros.titulo || filtros.categoria) {
      servicos = await fetchServicosBusca(filtros);
    } else {
      servicos = await fetchTodosServicos();
    }

    if (!Array.isArray(servicos)) {
      servicos = Array.isArray(servicos?.servicos)
        ? servicos.servicos
        : servicos
        ? [servicos]
        : [];
    }

    renderizarResultados(servicos);
  } catch (error) {
    console.error("Erro ao buscar serviços:", error);
    mostrarEstado("erro");
  }
}

// Token inválido/expirado: volta para o login
function checarSessao(response) {
  if (response.status === 401 || response.status === 403) {
    sair();
    throw new Error("Sessão expirada.");
  }
}

async function fetchTodosServicos() {
  const response = await fetch(`${API_BASE_URL}/servico`, {
    method: "GET",
    headers: getAuthHeaders(),
  });
  checarSessao(response);
  if (!response.ok) throw new Error(`Erro ao buscar serviços: ${response.status}`);
  return response.json();
}

async function fetchServicoPorId(id) {
  const response = await fetch(`${API_BASE_URL}/servico/${encodeURIComponent(id)}`, {
    method: "GET",
    headers: getAuthHeaders(),
  });
  if (response.status === 404) return null;
  checarSessao(response);
  if (!response.ok) throw new Error(`Erro ao buscar serviço: ${response.status}`);
  return response.json();
}

async function fetchServicosBusca({ titulo, categoria }) {
  const params = {};
  if (titulo) params.titulo = titulo;
  if (categoria) params.categoria = categoria;

  const response = await fetch(
    `${API_BASE_URL}/servico/buscar?${new URLSearchParams(params).toString()}`,
    { method: "GET", headers: getAuthHeaders() }
  );
  checarSessao(response);
  if (!response.ok) throw new Error(`Erro na pesquisa: ${response.status}`);
  return response.json();
}

// ==========================================================
// DADOS DO PRESTADOR
// ==========================================================

function obterPrestador(servico) {
  return servico.prestador ?? {};
}

function obterUsuarioPrestador(servico) {
  const prestador = obterPrestador(servico);
  return prestador.user ?? prestador.usuario ?? {};
}

function obterNomePrestador(servico) {
  return obterUsuarioPrestador(servico).nome ?? obterPrestador(servico).nome ?? "Prestador";
}

function obterFotoPrestador(servico) {
  const prestador = obterPrestador(servico);
  const usuario = obterUsuarioPrestador(servico);

  return (
    usuario.fotoPerfil ??
    usuario.foto ??
    usuario.imagem ??
    usuario.avatar ??
    prestador.fotoPerfil ??
    prestador.foto ??
    prestador.imagem ??
    FOTO_PADRAO
  );
}

// ==========================================================
// RENDERIZAÇÃO
// ==========================================================

function renderizarResultados(servicos) {
  resultadosEl.innerHTML = "";

  if (!servicos || servicos.length === 0) {
    mostrarEstado("vazio");
    return;
  }

  mostrarEstado("resultados");

  servicos.forEach((servico) => {
    const foto = obterFotoPrestador(servico);
    const nome = obterNomePrestador(servico);

    const card = document.createElement("article");
    card.className = "servico-card";

    const id = document.createElement("span");
    id.className = "servico-id";
    id.textContent = `#${servico.id}`;

    const titulo = document.createElement("h3");
    titulo.textContent = servico.titulo ?? "Serviço sem título";

    const categoria = document.createElement("span");
    categoria.className = "servico-categoria";
    categoria.textContent = servico.categoria ?? "Sem categoria";

    const descricao = document.createElement("p");
    descricao.className = "servico-descricao";
    descricao.textContent = servico.descricao ?? "";

    const areaPrestador = document.createElement("div");
    areaPrestador.className = "prestador-info";

    const imagem = document.createElement("img");
    imagem.className = "prestador-foto";
    imagem.src = foto;
    imagem.alt = `Foto de perfil de ${nome}`;
    imagem.onerror = () => {
      imagem.onerror = null;
      imagem.src = FOTO_PADRAO;
    };

    const nomeElemento = document.createElement("span");
    nomeElemento.className = "prestador-nome";
    nomeElemento.textContent = nome;

    areaPrestador.append(imagem, nomeElemento);

    const botao = document.createElement("a");
    botao.href = `agendamento.html?servicoId=${encodeURIComponent(servico.id)}`;
    botao.className = "btn-agendar";
    botao.textContent = "Agendar";

    card.append(id, areaPrestador, titulo, categoria, descricao);

    if (servico.preco != null) {
      const preco = document.createElement("span");
      preco.className = "servico-preco";
      preco.textContent = `R$ ${Number(servico.preco).toFixed(2).replace(".", ",")}`;
      card.appendChild(preco);
    }

    card.appendChild(botao);
    resultadosEl.appendChild(card);
  });
}

function mostrarEstado(estado) {
  estadoCarregando.hidden = estado !== "carregando";
  estadoVazio.hidden = estado !== "vazio";
  estadoErro.hidden = estado !== "erro";
  resultadosEl.style.display = estado === "resultados" ? "grid" : "none";
}