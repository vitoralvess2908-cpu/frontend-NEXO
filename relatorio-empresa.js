
const token = localStorage.getItem("token");
if (!token) window.location.href = "login.html";

const $ = (id) => document.getElementById(id);
const moeda = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Aviso na própria página (sem alert)
function avisar(msg) {
  $("aviso").textContent = msg;
  $("aviso").hidden = !msg;
}

// Monta a query string a partir dos campos preenchidos
function montarQuery() {
  const params = new URLSearchParams();
  [["inicio", "inicio"], ["fim", "fim"], ["status", "status"], ["prestadorId", "prestador"]].forEach(([chave, id]) => {
    if ($(id).value) params.append(chave, $(id).value);
  });
  return params.toString();
}

let selectPreenchido = false;

async function carregar() {
  avisar("Carregando...");
  try {
    const res = await fetch(`${API_URL}/empresa/relatorio?${montarQuery()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const dados = await res.json();
    if (!res.ok) return avisar(dados.erro || "Erro ao carregar relatório");
    avisar("");

    $("t-total").textContent = dados.totais.total;
    $("t-mes").textContent = dados.totais.concluidosNoMes;
    $("t-gasto").textContent = moeda(dados.totais.gastoTotal);

    $("tb-prestadores").innerHTML = dados.gastoPorPrestador
      .map((p) => `<tr><td>${p.nome}</td><td>${p.qtd}</td><td>${moeda(p.gasto)}</td></tr>`)
      .join("") || `<tr><td colspan="3">Sem dados</td></tr>`;

    $("tb-historico").innerHTML = dados.agendamentos
      .map((a) => `<tr>
        <td>${new Date(a.data).toLocaleDateString("pt-BR")}</td>
        <td>${a.horario}</td><td>${a.servico ?? "—"}</td>
        <td>${a.prestador ?? "—"}</td><td>${a.status}</td><td>${moeda(a.valor)}</td></tr>`)
      .join("") || `<tr><td colspan="6">Nenhum agendamento encontrado</td></tr>`;

    // Preenche o select de prestadores uma vez, com quem aparece no histórico
    if (!selectPreenchido) {
      const vistos = new Map();
      dados.agendamentos.forEach((a) => a.prestadorId && vistos.set(a.prestadorId, a.prestador));
      vistos.forEach((nome, id) => $("prestador").add(new Option(nome, id)));
      selectPreenchido = true;
    }
  } catch (e) {
    console.error(e);
    avisar("Não foi possível conectar ao servidor");
  }
}

// CSV precisa de fetch (o link direto não enviaria o token)
async function exportarCsv() {
  avisar("Gerando CSV...");
  try {
    const res = await fetch(`${API_URL}/empresa/relatorio/csv?${montarQuery()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return avisar("Erro ao exportar CSV");
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "relatorio-nexo.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    avisar("");
  } catch (e) {
    console.error(e);
    avisar("Erro ao exportar CSV");
  }
}

$("filtros").addEventListener("submit", (e) => { e.preventDefault(); carregar(); });
$("btn-csv").addEventListener("click", exportarCsv);
carregar();

$("btnSair").addEventListener("click", () => {
  localStorage.removeItem("token");
  window.location.href = "login.html";
});