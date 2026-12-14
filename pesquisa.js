
// ==========================================================
// pesquisa-servicos.js
// Pesquisa de serviços — NEXO
// Exibe informações do serviço e foto do prestador
// ==========================================================
const API_BASE_URL = "https://nexo-backend-9yyb.onrender.com";
// Imagem padrão caso o prestador não tenha foto
const FOTO_PADRAO = "./img/perfil-padrao.png";

const form = document.getElementById("form-filtros");
const btnLimpar = document.getElementById("btn-limpar");

const resultadosEl = document.getElementById("resultados");
const estadoCarregando = document.getElementById("estado-carregando");
const estadoVazio = document.getElementById("estado-vazio");
const estadoErro = document.getElementById("estado-erro");

// ==========================================================
// INICIALIZAÇÃO
// ==========================================================

document.addEventListener("DOMContentLoaded", () => {
  buscarServicos({});
});

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const filtros = montarFiltros();
  buscarServicos(filtros);
});

btnLimpar.addEventListener("click", () => {
  form.reset();
  buscarServicos({});
});

// ==========================================================
// AUTENTICAÇÃO
// ==========================================================

function getAuthHeaders() {
  const token = localStorage.getItem("token");

  return {
    "Content-Type": "application/json",
    ...(token
      ? { Authorization: `Bearer ${token}` }
      : {}),
  };
}

// ==========================================================
// FILTROS
// ==========================================================

function montarFiltros() {
  const titulo = document
    .getElementById("filtro-titulo").value.trim();

  const categoria = document
    .getElementById("filtro-categoria").value.trim();

  const id = document
    .getElementById("filtro-id").value.trim();

  const filtros = {};

  if (titulo) filtros.titulo = titulo;
  if (categoria) filtros.categoria = categoria;
  if (id) filtros.id = id;

  return filtros;
}

// ==========================================================
// BUSCA DE SERVIÇOS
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

    // Garante que o retorno seja um array
    if (!Array.isArray(servicos)) {
      servicos = servicos ? [servicos] : [];
    }

    renderizarResultados(servicos);

  } catch (error) {
    console.error("Erro ao buscar serviços:", error);
    mostrarEstado("erro");
  }
}

// ==========================================================
// REQUISIÇÕES À API
// ==========================================================

async function fetchTodosServicos() {
  const response = await fetch(`${API_BASE_URL}/servico`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error(`Erro ao buscar serviços: ${response.status}`);
  }

  return response.json();
}

async function fetchServicoPorId(id) {
  const response = await fetch(
    `${API_BASE_URL}/servico/${encodeURIComponent(id)}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );

  if (response.status === 404) return null;

  if (!response.ok) {
    throw new Error(`Erro ao buscar serviço: ${response.status}`);
  }

  return response.json();
}

async function fetchServicosBusca({ titulo, categoria }) {
  const params = {};

  if (titulo) params.titulo = titulo;
  if (categoria) params.categoria = categoria;

  const queryString = new URLSearchParams(params).toString();

  const response = await fetch(
    `${API_BASE_URL}/servico/buscar?${queryString}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );

  if (!response.ok) {
    throw new Error(`Erro na pesquisa: ${response.status}`);
  }

  return response.json();
}

// ==========================================================
// EXTRAÇÃO DOS DADOS DO PRESTADOR
// ==========================================================

function obterPrestador(servico) {
  return servico.prestador ?? {};
}

function obterUsuarioPrestador(servico) {
  const prestador = obterPrestador(servico);

  return prestador.user ?? prestador.usuario ?? {};
}

function obterNomePrestador(servico) {
  const usuario = obterUsuarioPrestador(servico);

  return (
    usuario.nome ??
    obterPrestador(servico).nome ??
    "Prestador"
  );
}

function obterFotoPrestador(servico) {
  const prestador = obterPrestador(servico);
  const usuario = obterUsuarioPrestador(servico);

  // Ajuste os nomes conforme os campos do seu Prisma.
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
// RENDERIZAÇÃO DOS RESULTADOS
// ==========================================================

function renderizarResultados(servicos) {
  resultadosEl.innerHTML = "";

  if (!servicos || servicos.length === 0) {
    mostrarEstado("vazio");
    return;
  }

  mostrarEstado("resultados");

  servicos.forEach((servico) => {
    const prestador = obterPrestador(servico);
    const foto = obterFotoPrestador(servico);
    const nome = obterNomePrestador(servico);

    const card = document.createElement("article");
    card.className = "servico-card";

    // Informações do serviço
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

    // Informações do prestador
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

    // Preço
    const preco = document.createElement("span");
    preco.className = "servico-preco";

    if (servico.preco != null) {
      preco.textContent =
        `R$ ${Number(servico.preco).toFixed(2).replace(".", ",")}`;
    }

    // Botão de agendamento
    const botao = document.createElement("a");
    botao.href =
      `agendamento.html?servicoId=${encodeURIComponent(servico.id)}`;

    botao.className = "btn-agendar";
    botao.textContent = "Agendar";

    // Montagem do card
    card.append(
      id,
      areaPrestador,
      titulo,
      categoria,
      descricao
    );

    if (servico.preco != null) {
      card.appendChild(preco);
    }

    card.appendChild(botao);

    resultadosEl.appendChild(card);
  });
}

// ==========================================================
// ESTADOS DA TELA
// ==========================================================

function mostrarEstado(estado) {
  estadoCarregando.hidden = estado !== "carregando";
  estadoVazio.hidden = estado !== "vazio";
  estadoErro.hidden = estado !== "erro";

  resultadosEl.style.display =
    estado === "resultados" ? "grid" : "none";
}
