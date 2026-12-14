// ==========================================================
// agendamento.js
// Tela de criação de agendamento — chega aqui a partir da
// pesquisa de serviços, com o servicoId na URL.
// Pode ser usada por CLIENTE (pessoa física) ou EMPRESA.
// Mostra o serviço, o prestador e as disponibilidades dele.
// ==========================================================


// Rota GET /agendamento/disponibilidades (disponibilidadeController.getDispo).
// Sem parâmetro ela devolve as disponibilidades de quem está logado (token).
// Como aqui quem está logado é o CLIENTE ou a EMPRESA, passamos o prestadorId
// do serviço na query string (?prestadorId=...), e o controller busca por esse
// id em vez de usar o req.user.userId.
const rotaDisponibilidadesDoPrestador = (prestadorId) =>
  `${API_BASE_URL}/agendamento/disponibilidades?prestadorId=${encodeURIComponent(prestadorId)}`;

// URL base onde o backend serve as imagens enviadas pelo multer.
// Exige algo como app.use("/uploads", express.static("uploads")) no backend.
const UPLOADS_URL = `${API_BASE_URL}/uploads`;

// Se true, só deixa agendar dentro dos horários cadastrados pelo prestador.
// Coloque false para testar sem essa trava.
const EXIGIR_DISPONIBILIDADE = true;

// Para onde cada tipo de usuário vai depois de agendar com sucesso
const DESTINO_APOS_AGENDAR = {
  CLIENTE: "user-dashboard.html",
  EMPRESA: "historico-agendamentos.html",
};
const DESTINO_PADRAO = "user-dashboard.html";

// Tempo (ms) que a mensagem de sucesso fica visível antes de redirecionar
const ATRASO_REDIRECIONAMENTO = 1500;

const diasSemana = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

const servicoInfoEl = document.getElementById("servico-info");
const servicoCarregandoEl = document.getElementById("servico-carregando");
const servicoErroEl = document.getElementById("servico-erro");

const formEl = document.getElementById("form-agendamento");
const btnConfirmar = document.getElementById("btn-confirmar");

const msgSucessoEl = document.getElementById("msg-sucesso");
const msgErroEl = document.getElementById("msg-erro");

const dispCardEl = document.getElementById("disponibilidades-card");
const dispListaEl = document.getElementById("disponibilidades-lista");

const btnVoltarEl = document.getElementById("btn-voltar");
const contratanteInfoEl = document.getElementById("contratante-info");
const inputDataEl = document.getElementById("input-data");

// Recorrência (só empresas)
const blocoRecorrenciaEl = document.getElementById("bloco-recorrencia");
const recorrenciaEl = document.getElementById("recorrencia");
const campoDataFimEl = document.getElementById("campo-data-fim");
const inputDataFimEl = document.getElementById("data-fim");

let servicoAtual = null;

// Guarda as disponibilidades carregadas para validar na hora de confirmar.
// null = ainda não carregou / falhou ao carregar
let disponibilidadesPrestador = null;

document.addEventListener("DOMContentLoaded", () => {
  if (!protegerPagina()) return;

  configurarBotaoVoltar();
  configurarDataMinima();
  configurarRecorrencia();
  carregarContratante();

  const servicoId = pegarServicoIdDaUrl();

  if (!servicoId) {
    mostrarErroServico("Nenhum serviço foi selecionado.");
    return;
  }

  carregarServico(servicoId);
});

formEl.addEventListener("submit", (event) => {
  event.preventDefault();
  criarAgendamento();
});

// Ao mudar a data, destaca na lista o dia da semana correspondente,
// limpa um erro antigo que não vale mais e ajusta o mínimo de "Repetir até".
inputDataEl?.addEventListener("change", () => {
  destacarDiaEscolhido();
  msgErroEl.hidden = true;

  if (inputDataFimEl) {
    inputDataFimEl.min =
      inputDataEl.value || new Date().toLocaleDateString("en-CA");
  }
});

// ==========================================================
// USUÁRIO LOGADO
// ==========================================================

/**
 * Lê o usuário salvo pelo login.js (pode não existir).
 */
function getUsuario() {
  try {
    return JSON.parse(localStorage.getItem("usuario"));
  } catch (error) {
    return null;
  }
}

function getRole() {
  return getUsuario()?.role ?? null;
}

/**
 * Só CLIENTE e EMPRESA agendam serviços.
 * Sem token vai para o login; prestador volta para o próprio painel.
 * (O backend continua sendo a validação final.)
 */
function protegerPagina() {
  if (!localStorage.getItem("token")) {
    window.location.href = "login.html";
    return false;
  }

  if (getRole() === "PRESTADOR") {
    window.location.href = "dashboard.html";
    return false;
  }

  return true;
}

/**
 * Botão "Voltar": empresa volta para a pesquisa dela,
 * os demais voltam para a página anterior.
 */
function configurarBotaoVoltar() {
  if (!btnVoltarEl) return;

  btnVoltarEl.addEventListener("click", () => {
    if (getRole() === "EMPRESA") {
      window.location.href = "pesquisa-servicos.html";
    } else {
      window.history.back();
    }
  });
}

/**
 * Não deixa escolher uma data que já passou.
 * toLocaleDateString("en-CA") devolve YYYY-MM-DD no fuso do usuário.
 */
function configurarDataMinima() {
  if (!inputDataEl) return;
  const hoje = new Date().toLocaleDateString("en-CA");
  inputDataEl.min = hoje;
  if (inputDataFimEl) inputDataFimEl.min = hoje;
}

// ==========================================================
// RECORRÊNCIA (só para empresas)
// ==========================================================

/**
 * Mostra o bloco "Repetir" apenas para EMPRESA e só pede a
 * data final quando a empresa escolhe repetir.
 */
function configurarRecorrencia() {
  if (!blocoRecorrenciaEl || !recorrenciaEl) return;

  if (getRole() === "EMPRESA") {
    blocoRecorrenciaEl.hidden = false;
  }

  recorrenciaEl.addEventListener("change", () => {
    const repete = recorrenciaEl.value !== "NENHUMA";
    campoDataFimEl.hidden = !repete;
    if (!repete) inputDataFimEl.value = "";
    msgErroEl.hidden = true;
  });
}

/**
 * Para empresas, mostra em nome de quem a contratação será feita.
 * Se a chamada falhar, apenas não mostra o aviso.
 */
async function carregarContratante() {
  if (!contratanteInfoEl || getRole() !== "EMPRESA") return;

  try {
    const response = await fetch(`${API_BASE_URL}/empresa/me`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    if (!response.ok) return;

    const empresa = await response.json();
    if (!empresa?.nomeFantasia) return;

    contratanteInfoEl.textContent = `Contratando em nome de: ${empresa.nomeFantasia}`;
    contratanteInfoEl.hidden = false;
  } catch (error) {
    console.error("Erro ao buscar dados da empresa:", error);
  }
}

// ==========================================================
// SERVIÇO
// ==========================================================

/**
 * Lê o servicoId da query string (?servicoId=5).
 */
function pegarServicoIdDaUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("servicoId");
}

function getAuthHeaders() {
  const token = localStorage.getItem("token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/**
 * Busca os dados do serviço (rota GET /servico/:id) para
 * exibir na tela antes do usuário confirmar o agendamento.
 */
async function carregarServico(servicoId) {
  try {
    const response = await fetch(`${API_BASE_URL}/servico/${servicoId}`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    if (!response.ok) throw new Error(`Erro na requisição: ${response.status}`);

    servicoAtual = await response.json();
    renderizarServico(servicoAtual);

    // Com o serviço carregado, já sabemos quem é o prestador
    carregarDisponibilidades(servicoAtual);
  } catch (error) {
    console.error("Erro ao buscar serviço:", error);
    mostrarErroServico("Não foi possível carregar este serviço.");
  }
}

/**
 * Monta a URL de uma imagem.
 * Aceita URL completa (http...) ou só o nome/caminho do arquivo salvo
 * pelo multer (ex.: "1699999999-foto.png" ou "uploads\\foto.png").
 * Retorna null se não houver imagem.
 */
function montarUrlImagem(servico) {
  // Ajuste a lista se o campo do seu model tiver outro nome
  const valor =
    servico.imagem ?? servico.foto ?? servico.imagemUrl ?? servico.img ?? null;

  if (!valor || typeof valor !== "string") return null;

  if (/^https?:\/\//i.test(valor)) return valor;

  // Normaliza barras do Windows e remove "/" ou "uploads/" do começo
  const arquivo = valor
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/^uploads\//i, "");

  return `${UPLOADS_URL}/${encodeURI(arquivo)}`;
}

function renderizarImagemServico(servico) {
  const imgEl = document.getElementById("info-imagem");
  if (!imgEl) return;

  const url = montarUrlImagem(servico);

  if (!url) {
    imgEl.hidden = true;
    return;
  }

  // Se a imagem falhar ao carregar, esconde em vez de mostrar ícone quebrado
  imgEl.onerror = () => {
    imgEl.hidden = true;
  };

  imgEl.src = url;
  imgEl.alt = `Imagem do serviço ${servico.titulo ?? ""}`.trim();
  imgEl.hidden = false;
}

// ==========================================================
// SLIDER DA APRESENTAÇÃO
// Usa servico.imagens (já ordenadas pelo backend). Com menos de
// 2 imagens, cai para a imagem única (servico.imagem).
// ==========================================================
const sliderEl = document.getElementById("slider");
const sliderFaixaEl = document.getElementById("slider-faixa");
const sliderBolinhasEl = document.getElementById("slider-bolinhas");
const sliderContadorEl = document.getElementById("slider-contador");
const sliderAnteriorEl = document.getElementById("slider-anterior");
const sliderProximoEl = document.getElementById("slider-proximo");

// Tempo (ms) que cada slide fica na tela durante a apresentação automática
const INTERVALO_SLIDES = 5000;

const sliderPausarEl = document.getElementById("slider-pausar");
const sliderProgressoEl = document.getElementById("slider-progresso");
const sliderBarraEl = document.getElementById("slider-progresso-barra");

let sliderIndice = 0;
let sliderTotal = 0;

// Estado da apresentação automática:
// "tocando" é a escolha do usuário (botão pausar); as demais são pausas temporárias.
let sliderTocando = true;
let pausadoPorMouse = false;
let pausadoPorFoco = false;
let pausadoPorToque = false;

/**
 * Monta o slider. Retorna true se ele foi exibido.
 */
function renderizarSlider(servico) {
  if (!sliderEl) return false;

  const lista = Array.isArray(servico.imagens) ? servico.imagens : [];
  const urls = lista
    .map((item) => montarUrlImagem({ imagem: item?.url }))
    .filter(Boolean);

  if (urls.length < 2) {
    sliderEl.hidden = true;
    return false;
  }

  sliderTotal = urls.length;
  sliderIndice = 0;

  sliderFaixaEl.replaceChildren();
  sliderBolinhasEl.replaceChildren();

  urls.forEach((url, i) => {
    const slide = document.createElement("div");
    slide.className = "slider-slide";
    slide.setAttribute("role", "group");
    slide.setAttribute("aria-roledescription", "slide");
    slide.setAttribute("aria-label", `${i + 1} de ${urls.length}`);

    const img = document.createElement("img");
    img.src = url;
    img.alt = `${servico.titulo ?? "Serviço"} - slide ${i + 1} de ${urls.length}`;
    img.loading = i === 0 ? "eager" : "lazy";
    img.draggable = false;

    slide.appendChild(img);
    sliderFaixaEl.appendChild(slide);

    const bolinha = document.createElement("button");
    bolinha.type = "button";
    bolinha.className = "slider-bolinha";
    bolinha.setAttribute("aria-label", `Ir para o slide ${i + 1}`);
    bolinha.addEventListener("click", () => irParaSlide(i));
    sliderBolinhasEl.appendChild(bolinha);
  });

  sliderEl.hidden = false;
  sliderEl.style.setProperty("--slider-duracao", `${INTERVALO_SLIDES}ms`);

  // Quem prefere menos movimento começa com a apresentação pausada
  sliderTocando = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  irParaSlide(0);
  atualizarTemporizador();
  return true;
}

/**
 * Vai para o slide n. Passando do último volta ao primeiro (e vice-versa).
 */
function irParaSlide(n) {
  if (sliderTotal === 0) return;

  sliderIndice = (n + sliderTotal) % sliderTotal;
  sliderFaixaEl.style.transform = `translateX(-${sliderIndice * 100}%)`;

  sliderFaixaEl.querySelectorAll(".slider-slide").forEach((slide, i) => {
    slide.setAttribute("aria-hidden", String(i !== sliderIndice));
  });

  sliderBolinhasEl.querySelectorAll(".slider-bolinha").forEach((bolinha, i) => {
    const ativa = i === sliderIndice;
    bolinha.classList.toggle("ativa", ativa);
    if (ativa) bolinha.setAttribute("aria-current", "true");
    else bolinha.removeAttribute("aria-current");
  });

  sliderContadorEl.textContent = `${sliderIndice + 1} / ${sliderTotal}`;

  // Toda troca (automática ou manual) recomeça a contagem do próximo slide
  reiniciarProgresso();
}

/**
 * Reinicia a animação da barra de progresso. É ela que marca o tempo:
 * quando termina (evento animationend), o slider avança.
 */
function reiniciarProgresso() {
  if (!sliderBarraEl) return;

  sliderBarraEl.style.animation = "none";
  void sliderBarraEl.offsetWidth; // força o navegador a reiniciar a animação
  sliderBarraEl.style.animation = "";
}

/**
 * Pausa ou retoma a barra (e, com ela, a troca automática)
 * conforme o estado atual, e atualiza o botão.
 */
function atualizarTemporizador() {
  if (!sliderProgressoEl) return;

  const rodando =
    sliderTocando &&
    !pausadoPorMouse &&
    !pausadoPorFoco &&
    !pausadoPorToque &&
    !document.hidden;

  sliderProgressoEl.classList.toggle("pausada", !rodando);
  sliderProgressoEl.classList.toggle("parada", !sliderTocando);

  // Durante a troca automática o leitor de tela não deve anunciar cada slide
  sliderContadorEl?.setAttribute("aria-live", sliderTocando ? "off" : "polite");

  if (sliderPausarEl) {
    const icone = sliderPausarEl.querySelector("i");
    if (icone) icone.className = `ti ${sliderTocando ? "ti-player-pause" : "ti-player-play"}`;

    const rotulo = sliderTocando ? "Pausar apresentação" : "Iniciar apresentação";
    sliderPausarEl.setAttribute("aria-label", rotulo);
    sliderPausarEl.title = rotulo;
  }
}

// Quando a barra enche, passa para o próximo slide
sliderBarraEl?.addEventListener("animationend", (e) => {
  if (e.animationName === "sliderProgresso") irParaSlide(sliderIndice + 1);
});

// Botão pausar / iniciar
sliderPausarEl?.addEventListener("click", () => {
  sliderTocando = !sliderTocando;
  atualizarTemporizador();
});

// Pausa enquanto o mouse está em cima (dá tempo de ler o slide)
sliderEl?.addEventListener("mouseenter", () => {
  pausadoPorMouse = true;
  atualizarTemporizador();
});
sliderEl?.addEventListener("mouseleave", () => {
  pausadoPorMouse = false;
  atualizarTemporizador();
});

// Pausa com foco de teclado (clicar com o mouse não conta, senão ficaria pausado)
sliderEl?.addEventListener("focusin", (e) => {
  if (e.target.matches(":focus-visible")) {
    pausadoPorFoco = true;
    atualizarTemporizador();
  }
});
sliderEl?.addEventListener("focusout", () => {
  pausadoPorFoco = false;
  atualizarTemporizador();
});

// Não avança com a aba em segundo plano
document.addEventListener("visibilitychange", atualizarTemporizador);

sliderAnteriorEl?.addEventListener("click", () => irParaSlide(sliderIndice - 1));
sliderProximoEl?.addEventListener("click", () => irParaSlide(sliderIndice + 1));

// Setas do teclado quando o slider está focado
sliderEl?.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    irParaSlide(sliderIndice - 1);
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    irParaSlide(sliderIndice + 1);
  }
});

// Arrastar com o dedo no celular
let toqueInicioX = null;

sliderEl?.addEventListener(
  "touchstart",
  (e) => {
    toqueInicioX = e.touches[0].clientX;
    pausadoPorToque = true;
    atualizarTemporizador();
  },
  { passive: true }
);

sliderEl?.addEventListener("touchcancel", () => {
  toqueInicioX = null;
  pausadoPorToque = false;
  atualizarTemporizador();
});

sliderEl?.addEventListener("touchend", (e) => {
  pausadoPorToque = false;
  atualizarTemporizador();

  if (toqueInicioX === null) return;

  const diferenca = e.changedTouches[0].clientX - toqueInicioX;
  toqueInicioX = null;

  // Ignora toques e arrastos curtos
  if (Math.abs(diferenca) < 40) return;
  irParaSlide(sliderIndice + (diferenca < 0 ? 1 : -1));
});

// ==========================================================
// FORMATADORES DAS INFORMAÇÕES DO SERVIÇO
// Cada um devolve null quando não há dado: nesse caso a
// linha correspondente é escondida em vez de mostrar "undefined".
// ==========================================================

/**
 * Preço conforme o tipo: "R$ 50,00", "R$ 50,00 / hora" ou "A combinar".
 */
function formatarPreco(servico) {
  if (servico.tipoPreco === "A_COMBINAR" || servico.preco == null) {
    return "A combinar";
  }

  const valor = Number(servico.preco).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

  return servico.tipoPreco === "POR_HORA" ? `${valor} / hora` : valor;
}

/**
 * Minutos -> texto legível: 45 -> "45 min", 60 -> "1h", 90 -> "1h30".
 */
function formatarDuracao(minutos) {
  if (!minutos) return null;

  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;

  if (horas === 0) return `${resto} min`;
  if (resto === 0) return `${horas}h`;
  return `${horas}h${String(resto).padStart(2, "0")}`;
}

/**
 * Região a partir do endereço do prestador: "Centro, São Paulo - SP".
 * Só bairro/cidade/UF: rua e número não são exibidos por privacidade.
 */
function formatarRegiao(prestador) {
  if (!prestador) return null;

  const local = [prestador.bairro, prestador.cidade].filter(Boolean).join(", ");
  if (!local) return null;

  return prestador.estado ? `${local} - ${prestador.estado}` : local;
}

function formatarDataPublicacao(dataISO) {
  if (!dataISO) return null;
  return new Date(dataISO).toLocaleDateString("pt-BR");
}

/**
 * Texto do histórico a partir da contagem de agendamentos concluídos.
 */
function formatarConcluidos(quantidade) {
  if (quantidade === 0) return "Ainda sem serviços concluídos";
  if (quantidade === 1) return "1 serviço concluído";
  return `${quantidade} serviços concluídos`;
}

/**
 * Preenche uma linha de detalhe. Sem texto, esconde o <li> inteiro.
 */
function preencherDetalhe(idDoSpan, texto) {
  const span = document.getElementById(idDoSpan);
  if (!span) return;

  span.textContent = texto ?? "";
  span.closest("li").hidden = !texto;
}

/**
 * Mostra um texto recolhido (4 linhas). Se for maior que isso, aparece o
 * botão "Ver mais" / "Ver menos". Precisa rodar com o card JÁ visível,
 * senão não dá para medir a altura do texto.
 * Serve para a descrição do serviço e a do prestador.
 */
function configurarTextoExpansivel(blocoEl, textoEl, botaoEl, texto) {
  if (!blocoEl || !textoEl || !botaoEl) return;

  textoEl.textContent = texto ?? "";
  blocoEl.hidden = !texto;
  botaoEl.hidden = true;
  botaoEl.setAttribute("aria-expanded", "false");
  botaoEl.textContent = "Ver mais";
  textoEl.classList.add("recolhida");

  if (!texto) return;

  // Se o conteúdo é mais alto que a área visível, o texto foi cortado
  const foiCortado = textoEl.scrollHeight > textoEl.clientHeight + 1;
  if (!foiCortado) {
    textoEl.classList.remove("recolhida");
    return;
  }

  botaoEl.hidden = false;

  // onclick (e não addEventListener) para não acumular ouvintes
  botaoEl.onclick = () => {
    const expandir = textoEl.classList.toggle("recolhida") === false;
    botaoEl.textContent = expandir ? "Ver menos" : "Ver mais";
    botaoEl.setAttribute("aria-expanded", String(expandir));
  };
}

// Descrição do serviço
function configurarDescricao(texto) {
  configurarTextoExpansivel(
    document.getElementById("descricao-bloco"),
    document.getElementById("info-descricao"),
    document.getElementById("btn-descricao"),
    texto
  );
}

function renderizarServico(servico) {
  // Slides, se houver; senão, a imagem única de antes
  if (renderizarSlider(servico)) {
    const imgEl = document.getElementById("info-imagem");
    if (imgEl) imgEl.hidden = true;
  } else {
    renderizarImagemServico(servico);
  }

  document.getElementById("info-id").textContent = servico.id;
  document.getElementById("info-titulo").textContent = servico.titulo;
  document.getElementById("info-categoria").textContent =
    servico.categoria ?? "Sem categoria";

  // Detalhes do serviço
  preencherDetalhe("info-duracao", formatarDuracao(servico.duracaoMinutos));
  preencherDetalhe("info-regiao", formatarRegiao(servico.prestador));
  preencherDetalhe("info-publicado", formatarDataPublicacao(servico.createdAt));
  preencherDetalhe(
    "info-concluidos",
    formatarConcluidos(servico._count?.agendamentos ?? 0)
  );

  document.getElementById("info-preco").textContent = formatarPreco(servico);

  servicoCarregandoEl.hidden = true;
  servicoInfoEl.hidden = false;
  formEl.hidden = false;

  // As descrições vão por último, com os cards já visíveis (precisam medir a altura)
  configurarDescricao(servico.descricao);
  renderizarPrestador(servico.prestador);
}

function mostrarErroServico(mensagem) {
  servicoCarregandoEl.hidden = true;
  servicoErroEl.textContent = mensagem;
  servicoErroEl.hidden = false;
}

// ==========================================================
// INFORMAÇÕES DO PRESTADOR
// ==========================================================

/**
 * "Maria da Silva" -> "MS" (primeira e última palavra do nome).
 */
function pegarIniciais(nome) {
  const partes = String(nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0][0].toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

/**
 * Anos de experiência: 0 -> "Menos de 1 ano", 1 -> "1 ano", 5 -> "5 anos".
 */
function formatarExperiencia(anos) {
  if (anos === null || anos === undefined) return null;
  if (anos <= 0) return "Menos de 1 ano";
  return anos === 1 ? "1 ano" : `${anos} anos`;
}

/**
 * Data de cadastro -> "novembro de 2026".
 */
function formatarMesAno(dataISO) {
  if (!dataISO) return null;
  return new Date(dataISO).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
}

/**
 * Foto do prestador (Cloudinary). Começa mostrando as iniciais e só troca
 * pela foto quando ela carrega de fato; se falhar, as iniciais continuam.
 */
function renderizarAvatarPrestador(prestador, nome) {
  const fotoEl = document.getElementById("prestador-foto");
  const iniciaisEl = document.getElementById("prestador-iniciais");

  iniciaisEl.textContent = pegarIniciais(nome);
  iniciaisEl.hidden = false;
  fotoEl.hidden = true;

  const url = montarUrlImagem({ imagem: prestador.imagem });
  if (!url) return;

  fotoEl.onload = () => {
    fotoEl.hidden = false;
    iniciaisEl.hidden = true;
  };
  fotoEl.onerror = () => {
    fotoEl.hidden = true;
    iniciaisEl.hidden = false;
  };

  fotoEl.alt = `Foto de ${nome}`;
  fotoEl.src = url;
}

/**
 * Preenche o card "Sobre o prestador". Sem prestador, o card fica escondido.
 */
function renderizarPrestador(prestador) {
  const cardEl = document.getElementById("prestador-card");
  if (!cardEl) return;

  if (!prestador) {
    cardEl.hidden = true;
    return;
  }

  const nome = prestador.user?.nome ?? "Prestador";
  document.getElementById("prestador-nome").textContent = nome;

  renderizarAvatarPrestador(prestador, nome);

  preencherDetalhe(
    "prestador-experiencia",
    formatarExperiencia(prestador.experiencia)
  );
  preencherDetalhe("prestador-desde", formatarMesAno(prestador.createdAt));

  // O card precisa estar visível ANTES de medir a descrição
  cardEl.hidden = false;

  configurarTextoExpansivel(
    document.getElementById("prestador-descricao-bloco"),
    document.getElementById("prestador-descricao"),
    document.getElementById("prestador-btn-descricao"),
    prestador.descricao
  );
}

// ==========================================================
// DISPONIBILIDADES DO PRESTADOR
// ==========================================================

/**
 * Descobre o id do prestador (tabela Prestador) a partir do serviço.
 * O model Servico guarda esse valor em prestadorId, que é o mesmo
 * campo usado em Disponibilidade.prestadorId.
 */
function pegarPrestadorId(servico) {
  return servico.prestadorId ?? servico.prestador?.id ?? null;
}

/**
 * Busca as disponibilidades do prestador dono do serviço
 * e mostra na tela.
 */
async function carregarDisponibilidades(servico) {
  if (!dispListaEl) return;

  // O card começa escondido e só aparece quando o serviço carregou
  if (dispCardEl) dispCardEl.hidden = false;

  const prestadorId = pegarPrestadorId(servico);

  if (!prestadorId) {
    mostrarDisponibilidadesVazio(
      "Não foi possível identificar o prestador deste serviço."
    );
    return;
  }

  mostrarDisponibilidadesVazio("Carregando horários do prestador...");

  try {
    const response = await fetch(rotaDisponibilidadesDoPrestador(prestadorId), {
      method: "GET",
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      throw new Error(`Erro na requisição: ${response.status}`);
    }

    const resultado = await response.json();

    // Aceita array direto ou objeto { disponibilidades: [...] }
    const lista = Array.isArray(resultado)
      ? resultado
      : resultado?.disponibilidades;

    if (!Array.isArray(lista)) {
      throw new Error("Formato inesperado de resposta.");
    }

    disponibilidadesPrestador = lista;
    renderizarDisponibilidades(lista);
  } catch (error) {
    console.error("Erro ao buscar disponibilidades:", error);
    disponibilidadesPrestador = null;
    mostrarDisponibilidadesVazio(
      "Não foi possível carregar os horários do prestador."
    );
  }
}

function mostrarDisponibilidadesVazio(texto) {
  dispListaEl.replaceChildren();

  const span = document.createElement("span");
  span.className = "lista-vazio";
  span.textContent = texto;

  dispListaEl.appendChild(span);
}

/**
 * Converte o dia (0–6, ou o nome do dia) para número de 0 a 6.
 * O banco guarda diaSemana como Int (0 = domingo ... 6 = sábado).
 */
function normalizarDia(dia) {
  if (typeof dia === "number") return dia;

  if (typeof dia === "string") {
    if (/^[0-6]$/.test(dia.trim())) return Number(dia);

    const indice = diasSemana.indexOf(dia);
    if (indice !== -1) return indice;
  }

  return null;
}

/**
 * Mostra os horários agrupados por dia da semana:
 * cada dia vira uma linha, e cada faixa de horário vira um chip.
 */
function renderizarDisponibilidades(disponibilidades) {
  dispListaEl.replaceChildren();

  if (disponibilidades.length === 0) {
    mostrarDisponibilidadesVazio(
      "Este prestador ainda não cadastrou horários de atendimento."
    );
    return;
  }

  // Ordena por dia da semana e, dentro do dia, por horário de início
  const ordenadas = [...disponibilidades].sort((a, b) => {
    const diaA = normalizarDia(a.diaSemana) ?? 7;
    const diaB = normalizarDia(b.diaSemana) ?? 7;

    if (diaA !== diaB) return diaA - diaB;
    return String(a.horaInicio).localeCompare(String(b.horaInicio));
  });

  // Agrupa as faixas de horário por dia (o Map mantém a ordem de inserção)
  const porDia = new Map();
  ordenadas.forEach((disp) => {
    const dia = normalizarDia(disp.diaSemana);
    if (!porDia.has(dia)) porDia.set(dia, []);
    porDia.get(dia).push(disp);
  });

  porDia.forEach((faixas, dia) => {
    const linha = document.createElement("div");
    linha.className = "disp-dia";
    linha.dataset.dia = dia ?? "";

    const nomeEl = document.createElement("span");
    nomeEl.className = "disp-dia-nome";
    nomeEl.textContent = dia !== null ? diasSemana[dia] : "Dia não informado";

    const faixasEl = document.createElement("div");
    faixasEl.className = "disp-faixas";

    faixas.forEach((disp) => {
      const faixa = document.createElement("span");
      faixa.className = "faixa";
      faixa.textContent = `${disp.horaInicio} - ${disp.horaFim}`;
      faixasEl.appendChild(faixa);
    });

    linha.append(nomeEl, faixasEl);
    dispListaEl.appendChild(linha);
  });

  destacarDiaEscolhido();
}

/**
 * Destaca na lista o dia da semana que corresponde à data
 * escolhida no formulário (se já houver uma).
 */
function destacarDiaEscolhido() {
  if (!dispListaEl) return;

  const valor = inputDataEl?.value;
  // "T00:00:00" evita o bug de fuso horário do new Date("2026-10-27")
  const dia = valor ? new Date(`${valor}T00:00:00`).getDay() : null;

  dispListaEl.querySelectorAll(".disp-dia").forEach((el) => {
    el.classList.toggle(
      "ativo",
      dia !== null && el.dataset.dia === String(dia)
    );
  });
}

/**
 * Confere se a data + horário escolhidos cabem em alguma
 * disponibilidade do prestador.
 * Retorna null se estiver tudo certo, ou o texto do erro.
 */
function validarContraDisponibilidades(data, horario) {
  if (!EXIGIR_DISPONIBILIDADE) return null;

  // Se não conseguimos carregar os horários, não bloqueamos o usuário;
  // o backend continua sendo a validação final.
  if (disponibilidadesPrestador === null) return null;

  if (disponibilidadesPrestador.length === 0) {
    return "Este prestador ainda não cadastrou horários de atendimento.";
  }

  const diaDaData = new Date(`${data}T00:00:00`).getDay();

  const doDia = disponibilidadesPrestador.filter(
    (disp) => normalizarDia(disp.diaSemana) === diaDaData
  );

  if (doDia.length === 0) {
    return `O prestador não atende em ${diasSemana[diaDaData].toLowerCase()}. Confira os horários disponíveis ao lado.`;
  }

  // Comparação de strings "HH:MM" funciona porque o formato é fixo
  const dentroDeAlgumaFaixa = doDia.some(
    (disp) => horario >= disp.horaInicio && horario < disp.horaFim
  );

  if (!dentroDeAlgumaFaixa) {
    return "Este horário está fora do período de atendimento do prestador nesse dia.";
  }

  return null;
}

// ==========================================================
// ENDEREÇO DO ATENDIMENTO
// O cliente (ou empresa) informa onde o serviço será realizado.
// O CEP preenche rua/bairro/cidade/UF sozinho (ViaCEP); número e
// complemento são sempre digitados.
// ==========================================================
const inputCepEl = document.getElementById("input-cep");
const inputRuaEl = document.getElementById("input-rua");
const inputNumeroEl = document.getElementById("input-numero");
const inputComplementoEl = document.getElementById("input-complemento");
const inputBairroEl = document.getElementById("input-bairro");
const inputCidadeEl = document.getElementById("input-cidade");
const inputEstadoEl = document.getElementById("input-estado");
const cepStatusEl = document.getElementById("cep-status");

// Evita que uma resposta antiga do ViaCEP sobrescreva um CEP mais novo
let ultimoCepConsultado = "";

function somenteDigitos(texto) {
  return String(texto ?? "").replace(/\D/g, "");
}

/**
 * "01310100" -> "01310-100"
 */
function formatarCep(valor) {
  const digitos = somenteDigitos(valor).slice(0, 8);
  return digitos.length > 5 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : digitos;
}

function mostrarStatusCep(texto, ehErro = false) {
  if (!cepStatusEl) return;

  cepStatusEl.textContent = texto;
  cepStatusEl.hidden = !texto;
  cepStatusEl.classList.toggle("dica-erro", ehErro);
}

/**
 * Consulta o ViaCEP e preenche os campos de endereço.
 * Se o CEP não existir ou a consulta falhar, o usuário preenche à mão.
 */
async function buscarEnderecoPorCep(cep) {
  ultimoCepConsultado = cep;
  mostrarStatusCep("Buscando endereço...");

  try {
    const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
    if (!response.ok) throw new Error(`ViaCEP respondeu ${response.status}`);

    const dados = await response.json();

    // O usuário já digitou outro CEP enquanto esperava: ignora esta resposta
    if (cep !== ultimoCepConsultado) return;

    if (dados.erro) {
      mostrarStatusCep("CEP não encontrado. Preencha o endereço manualmente.", true);
      return;
    }

    inputRuaEl.value = dados.logradouro ?? "";
    inputBairroEl.value = dados.bairro ?? "";
    inputCidadeEl.value = dados.localidade ?? "";
    inputEstadoEl.value = (dados.uf ?? "").toUpperCase();

    mostrarStatusCep("Endereço encontrado. Confira e informe o número.");
    inputNumeroEl.focus();
  } catch (error) {
    if (cep !== ultimoCepConsultado) return;

    console.error("Erro ao consultar o CEP:", error);
    mostrarStatusCep("Não foi possível buscar o CEP. Preencha o endereço manualmente.", true);
  }
}

// Máscara do CEP e busca automática quando completa os 8 dígitos
inputCepEl?.addEventListener("input", () => {
  inputCepEl.value = formatarCep(inputCepEl.value);

  const cep = somenteDigitos(inputCepEl.value);

  if (cep.length === 8) {
    buscarEnderecoPorCep(cep);
  } else {
    ultimoCepConsultado = "";
    mostrarStatusCep("");
  }
});

// UF: só letras, em maiúsculas, no máximo 2
inputEstadoEl?.addEventListener("input", () => {
  inputEstadoEl.value = inputEstadoEl.value
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase()
    .slice(0, 2);
});

/**
 * Lê os campos e devolve o objeto que vai para a API.
 */
function lerEndereco() {
  return {
    cep: somenteDigitos(inputCepEl.value),
    rua: inputRuaEl.value.trim(),
    numero: inputNumeroEl.value.trim(),
    complemento: inputComplementoEl.value.trim() || null,
    bairro: inputBairroEl.value.trim(),
    cidade: inputCidadeEl.value.trim(),
    estado: inputEstadoEl.value.trim().toUpperCase(),
  };
}

/**
 * Retorna null se o endereço está completo, ou o texto do erro.
 * (O backend repete essa validação: ele é a validação final.)
 */
function validarEndereco(endereco) {
  if (endereco.cep.length !== 8) return "Informe um CEP válido (8 dígitos).";
  if (!endereco.rua) return "Informe a rua do atendimento.";
  if (!endereco.numero) return "Informe o número do endereço.";
  if (!endereco.bairro) return "Informe o bairro.";
  if (!endereco.cidade) return "Informe a cidade.";
  if (!/^[A-Z]{2}$/.test(endereco.estado)) return "Informe a UF com 2 letras (ex.: SP).";
  return null;
}

// ==========================================================
// CRIAÇÃO DO AGENDAMENTO
// ==========================================================

/**
 * Envia o agendamento para o backend.
 * Rota: POST /agendamento/marcando
 * O backend identifica o contratante (cliente ou empresa) pelo JWT.
 */
async function criarAgendamento() {
  limparMensagens();
  btnConfirmar.disabled = true;
  btnConfirmar.textContent = "Confirmando...";

  const data = document.getElementById("input-data").value;
  const horario = document.getElementById("input-horario").value;

  if (!servicoAtual) {
    mostrarMsgErro("Serviço inválido. Volte e selecione novamente.");
    resetarBotao();
    return;
  }

  // Não aceita data no passado (o input já limita, mas isso cobre digitação manual)
  if (data < new Date().toLocaleDateString("en-CA")) {
    mostrarMsgErro("Escolha uma data a partir de hoje.");
    resetarBotao();
    return;
  }

  // Recorrência (só empresas)
  const recorrencia =
    getRole() === "EMPRESA" && recorrenciaEl ? recorrenciaEl.value : "NENHUMA";
  const dataFim = inputDataFimEl?.value ?? "";

  if (recorrencia !== "NENHUMA") {
    if (!dataFim) {
      mostrarMsgErro("Informe até quando o agendamento deve se repetir.");
      resetarBotao();
      return;
    }

    if (dataFim <= data) {
      mostrarMsgErro(
        "A data final precisa ser depois da data do primeiro agendamento."
      );
      resetarBotao();
      return;
    }
  }

  // Endereço onde o serviço será realizado (obrigatório)
  const endereco = lerEndereco();
  const erroEndereco = validarEndereco(endereco);

  if (erroEndereco) {
    mostrarMsgErro(erroEndereco);
    resetarBotao();
    return;
  }

  // Valida contra os horários do prestador antes de chamar a API
  const erroDisponibilidade = validarContraDisponibilidades(data, horario);

  if (erroDisponibilidade) {
    mostrarMsgErro(erroDisponibilidade);
    resetarBotao();
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/agendamento/marcando`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        servicoId: servicoAtual.id,
        // Meio-dia em UTC: evita que "2026-11-02" vire meia-noite UTC e,
        // ao ser exibido no fuso do Brasil (UTC-3), apareça como o dia anterior.
        data: `${data}T12:00:00.000Z`,
        horario,
        endereco, // { cep, rua, numero, complemento, bairro, cidade, estado }
        // Só vai para a API quando a empresa escolheu repetir
        ...(recorrencia !== "NENHUMA" && {
          recorrencia,
          dataFim: `${dataFim}T12:00:00.000Z`,
        }),
      }),
    });

    const resultado = await response.json();

    // Sessão expirada: volta para o login
    if (response.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("usuario");
      window.location.href = "login.html";
      return;
    }

    if (!response.ok) {
      throw new Error(
        resultado.message ||
          resultado.erro ||
          `Erro na requisição: ${response.status}`
      );
    }

    mostrarSucesso();

    // Dá tempo de ler a mensagem e leva cada tipo de usuário ao lugar certo
    const destino = DESTINO_APOS_AGENDAR[getRole()] || DESTINO_PADRAO;
    setTimeout(() => {
      window.location.href = destino;
    }, ATRASO_REDIRECIONAMENTO);
  } catch (error) {
    console.error("Erro ao criar agendamento:", error);
    mostrarMsgErro(error.message || "Erro ao criar agendamento. Tente novamente.");
    resetarBotao();
  }
}

function mostrarSucesso() {
  formEl.hidden = true;
  msgSucessoEl.hidden = false;
}

function mostrarMsgErro(mensagem) {
  msgErroEl.textContent = mensagem;
  msgErroEl.hidden = false;
}

function limparMensagens() {
  msgSucessoEl.hidden = true;
  msgErroEl.hidden = true;
}

function resetarBotao() {
  btnConfirmar.disabled = false;
  btnConfirmar.textContent = "Confirmar agendamento";
}