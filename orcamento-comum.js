// ===== Utilidades compartilhadas pelas telas de orçamento =====
// Carregue este arquivo ANTES do JS da página.

const token = localStorage.getItem("token");
const usuario = JSON.parse(localStorage.getItem("usuario") || "{}");

const $ = (id) => document.getElementById(id);

// Barra quem não está logado ou não tem o papel esperado (EMPRESA ou PRESTADOR)
function exigirRole(roleEsperado) {
  if (!token || usuario.role !== roleEsperado) {
    window.location.href = "login.html";
  }
}

// Chamada à API já com o token. Em caso de erro, lança Error(mensagem)
// com o texto que o backend mandou ({ erro } ou { message }).
async function api(caminho, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}${caminho}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Não foi possível conectar ao servidor");
  }

  const dados = await res.json().catch(() => ({}));

  if (!res.ok) {
    // 401 = token inválido ou vencido: volta para o login
    if (res.status === 401) window.location.href = "login.html";
    throw new Error(dados.erro || dados.message || "Erro inesperado");
  }
  return dados;
}

// Aviso na própria página (no lugar de alert). Precisa de <p id="aviso">.
// tipo: "info" | "ok" | "erro". Mensagem vazia esconde o aviso.
function avisar(msg, tipo = "info") {
  const el = $("aviso");
  if (!el) return;
  el.textContent = msg || "";
  el.className = `aviso aviso-${tipo}`;
  el.hidden = !msg;
  if (msg && tipo !== "info") window.scrollTo({ top: 0, behavior: "smooth" });
}

// Evita que texto digitado por usuários (título, mensagem, nome) vire HTML
function escapar(texto) {
  return String(texto ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

function moeda(valor) {
  return Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// As datas são salvas como meia-noite UTC. Sem timeZone: "UTC", o navegador
// no Brasil (UTC-3) mostraria o dia anterior.
function formatarData(iso) {
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

// "hoje" no fuso do usuário, no formato YYYY-MM-DD (para o min dos <input type="date">)
function hojeISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

const ROTULOS_STATUS = {
  ABERTO: "Aberto",
  FECHADO: "Fechado",
  CANCELADO: "Cancelado",
  ENVIADA: "Enviada",
  ACEITA: "Aceita",
  RECUSADA: "Recusada",
};

// Selo colorido de status (as classes estão no orcamento.css)
function badge(status) {
  return `<span class="badge badge-${status.toLowerCase()}">${ROTULOS_STATUS[status] || status}</span>`;
}

// Troca o confirm() por "clique de novo para confirmar" (sem janela do navegador).
// Retorna true só no segundo clique, dado em até 4 segundos.
function confirmarComSegundoClique(botao, textoConfirmacao) {
  if (botao.dataset.pronto === "1") return true;

  const textoOriginal = botao.textContent;
  botao.dataset.pronto = "1";
  botao.textContent = textoConfirmacao;

  setTimeout(() => {
    botao.dataset.pronto = "";
    botao.textContent = textoOriginal;
  }, 4000);

  return false;
}