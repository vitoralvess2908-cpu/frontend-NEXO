// ===== Configuração ===== // AJUSTE: URL base do seu backend
const INTERVALO_POLLING = 3000;          // busca novas mensagens a cada 3s

// ===== Dados da sessão =====
const token = localStorage.getItem("token"); // AJUSTE: chave onde você guarda o JWT
const params = new URLSearchParams(window.location.search);
const agendamentoId = params.get("agendamento");

// O id do usuário logado vem do payload do JWT (campo userId, como no backend)
function obterUserIdDoToken(jwt) {
  try {
    const payload = JSON.parse(atob(jwt.split(".")[1]));
    return payload.userId;
  } catch {
    return null;
  }
}
const meuId = obterUserIdDoToken(token);

// Sem token ou sem agendamento: volta para o login
const sessaoValida = Boolean(token && meuId && agendamentoId);
if (!sessaoValida) {
  window.location.href = "login.html"; // AJUSTE: sua página de login
}

// ===== Elementos =====
const listaMensagens = document.getElementById("listaMensagens");
const formMensagem = document.getElementById("formMensagem");
const inputMensagem = document.getElementById("inputMensagem");
const btnEnviar = document.getElementById("btnEnviar");
const chatErro = document.getElementById("chatErro");
const btnVoltar = document.getElementById("btnVoltar");
const btnSair = document.getElementById("btnSair");
const chatTitulo = document.getElementById("chatTitulo");

chatTitulo.textContent = `Chat do agendamento #${agendamentoId ?? ""}`.trim();

let ultimoTotal = 0;       // evita redesenhar se nada mudou
let ultimoIdMensagem = 0;  // id da última mensagem renderizada
let timerPolling = null;

// ===== Helpers =====
function mostrarErro(texto) {
  chatErro.textContent = texto;
  chatErro.hidden = false;
}
function limparErro() {
  chatErro.hidden = true;
}

function formatarHora(iso) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

// Chave do dia no fuso do usuário (YYYY-MM-DD), usada para agrupar as mensagens
function chaveDoDia(iso) {
  return new Date(iso).toLocaleDateString("en-CA");
}

// "Hoje", "Ontem" ou a data completa
function rotuloDoDia(iso) {
  const chave = chaveDoDia(iso);
  const hoje = new Date();
  const ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);

  if (chave === hoje.toLocaleDateString("en-CA")) return "Hoje";
  if (chave === ontem.toLocaleDateString("en-CA")) return "Ontem";

  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function criarSeparadorDeDia(iso) {
  const sep = document.createElement("div");
  sep.className = "chat-dia";
  sep.textContent = rotuloDoDia(iso);
  return sep;
}

// Usa textContent (e não innerHTML) para evitar injeção de HTML/XSS nas mensagens
// `continua` = mesma pessoa da mensagem anterior (não repete o nome e aproxima os balões)
function criarBalao(msg, continua) {
  const minha = msg.remetenteId === meuId;

  const balao = document.createElement("div");
  balao.className = `msg ${minha ? "msg--minha" : "msg--outro"}${continua ? " msg--continua" : ""}`;

  if (!minha && !continua) {
    const autor = document.createElement("span");
    autor.className = "msg__autor";
    autor.textContent = msg.remetente?.nome || "Usuário";
    balao.appendChild(autor);
  }

  const texto = document.createElement("span");
  texto.textContent = msg.conteudo;
  balao.appendChild(texto);

  const hora = document.createElement("span");
  hora.className = "msg__hora";
  hora.textContent = formatarHora(msg.createdAt);
  balao.appendChild(hora);

  return balao;
}

function criarEstadoVazio() {
  const vazio = document.createElement("div");
  vazio.className = "chat-vazio";

  const icone = document.createElement("i");
  icone.className = "ti ti-message-circle";

  const texto = document.createElement("p");
  texto.textContent = "Nenhuma mensagem ainda. Comece a conversa!";

  vazio.append(icone, texto);
  return vazio;
}

function renderizar(mensagens) {
  // Só rola para o fim se o usuário já estava perto do fim (não atrapalha quem está lendo histórico)
  const pertoDoFim =
    listaMensagens.scrollHeight - listaMensagens.scrollTop - listaMensagens.clientHeight < 80;

  listaMensagens.replaceChildren();

  if (mensagens.length === 0) {
    listaMensagens.appendChild(criarEstadoVazio());
    return;
  }

  let diaAnterior = null;
  let remetenteAnterior = null;

  mensagens.forEach((m) => {
    const dia = chaveDoDia(m.createdAt);
    const novoDia = dia !== diaAnterior;

    if (novoDia) {
      listaMensagens.appendChild(criarSeparadorDeDia(m.createdAt));
    }

    const continua = !novoDia && m.remetenteId === remetenteAnterior;
    listaMensagens.appendChild(criarBalao(m, continua));

    diaAnterior = dia;
    remetenteAnterior = m.remetenteId;
  });

  if (pertoDoFim) {
    listaMensagens.scrollTop = listaMensagens.scrollHeight;
  }
}

// ===== API =====
async function buscarMensagens({ forcar = false } = {}) {
  try {
    const resposta = await fetch(`${API_URL}/chat/${agendamentoId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (resposta.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("usuario");
      window.location.href = "login.html"; // AJUSTE: token expirado
      return;
    }

    const dados = await resposta.json();

    if (!resposta.ok) {
      mostrarErro(dados.erro || "Erro ao carregar mensagens");
      pararPolling(); // sem permissão ou agendamento inexistente: não adianta insistir
      return;
    }

    limparErro();

    const ultimoId = dados.length ? dados[dados.length - 1].id : 0;

    // Só redesenha se chegou mensagem nova (ou se foi forçado, como no primeiro load)
    if (forcar || dados.length !== ultimoTotal || ultimoId !== ultimoIdMensagem) {
      renderizar(dados);
      // Após enviar/primeiro load, sempre desce até o fim
      if (forcar) listaMensagens.scrollTop = listaMensagens.scrollHeight;
      ultimoTotal = dados.length;
      ultimoIdMensagem = ultimoId;
    }
  } catch (erro) {
    console.error(erro);
    mostrarErro("Sem conexão com o servidor. Tentando novamente...");
  }
}

async function enviarMensagem(conteudo) {
  btnEnviar.disabled = true;

  try {
    const resposta = await fetch(`${API_URL}/chat/${agendamentoId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ conteudo }),
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
      mostrarErro(dados.erro || "Não foi possível enviar a mensagem");
      return;
    }

    limparErro();
    inputMensagem.value = "";
    await buscarMensagens({ forcar: true }); // atualiza já, sem esperar o próximo ciclo
  } catch (erro) {
    console.error(erro);
    mostrarErro("Erro de conexão ao enviar a mensagem");
  } finally {
    btnEnviar.disabled = false;
    inputMensagem.focus();
  }
}

// ===== Polling =====
function iniciarPolling() {
  pararPolling();
  timerPolling = setInterval(buscarMensagens, INTERVALO_POLLING);
}

function pararPolling() {
  if (timerPolling) {
    clearInterval(timerPolling);
    timerPolling = null;
  }
}

// Pausa o polling quando a aba está em segundo plano e retoma ao voltar
document.addEventListener("visibilitychange", () => {
  if (!sessaoValida) return;

  if (document.hidden) {
    pararPolling();
  } else {
    buscarMensagens();
    iniciarPolling();
  }
});

// ===== Eventos =====
formMensagem.addEventListener("submit", (e) => {
  e.preventDefault();
  const texto = inputMensagem.value.trim();
  if (texto) enviarMensagem(texto);
});

btnVoltar.addEventListener("click", () => history.back());

btnSair.addEventListener("click", () => {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.href = "login.html";
});

// ===== Início =====
if (sessaoValida) {
  buscarMensagens({ forcar: true });
  iniciarPolling();
}