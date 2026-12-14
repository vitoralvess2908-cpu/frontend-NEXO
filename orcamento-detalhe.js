// Tela da EMPRESA: ver as propostas de UM orçamento e aceitar uma.
// Depende do orcamento-comum.js. O id vem na URL: orcamento-detalhe.html?id=5

exigirRole("EMPRESA");

const orcamentoId = new URLSearchParams(window.location.search).get("id");

if (!orcamentoId) {
  window.location.href = "orcamentos-empresa.html";
}

// ---------- Cabeçalho (dados do pedido) ----------
function renderizarCabecalho(o) {
  $("cabecalho").innerHTML = `
    <div class="item-topo">
      <h2 style="margin: 0;">${escapar(o.titulo)}</h2>
      ${badge(o.status)}
    </div>

    <p class="meta">
      <span><i class="ti ti-tag"></i> ${escapar(o.categoria)}</span>
      <span><i class="ti ti-calendar-due"></i> ${o.prazo ? "Propostas até " + formatarData(o.prazo) : "Sem prazo"}</span>
      <span><i class="ti ti-clock"></i> Criado em ${formatarData(o.createdAt)}</span>
    </p>

    <p class="descricao">${escapar(o.descricao)}</p>

    ${
      o.status === "ABERTO"
        ? `<div class="acoes">
             <button class="btn btn-sec" id="btn-cancelar-pedido">Cancelar pedido</button>
           </div>`
        : ""
    }
  `;
}

// ---------- Propostas ----------
function renderizarPropostas(o) {
  if (o.propostas.length === 0) {
    $("propostas").innerHTML = `<p class="vazio">Nenhuma proposta recebida ainda.</p>`;
    return;
  }

  const aberto = o.status === "ABERTO";

  // O backend já entrega da mais barata para a mais cara.
  // Só destaca "Menor valor" quando há mais de uma proposta pendente para comparar.
  const pendentes = o.propostas.filter((p) => p.status === "ENVIADA");
  const idMenorValor = pendentes.length > 1 ? pendentes[0].id : null;

  $("propostas").innerHTML = o.propostas
    .map((p) => {
      const nome = p.prestador.user?.nome ?? "Prestador";
      const local = [p.prestador.cidade, p.prestador.estado].filter(Boolean).join("/");

      return `
        <article class="proposta ${p.status === "ACEITA" ? "destaque" : ""}">
          <div class="prestador">
            ${
              p.prestador.imagem
                ? `<img src="${escapar(p.prestador.imagem)}" alt="Foto de ${escapar(nome)}" />`
                : `<span class="avatar"><i class="ti ti-user"></i></span>`
            }
            <div>
              <strong>${escapar(nome)}</strong>
              <small>${p.prestador.experiencia} ano(s) de experiência${local ? " · " + escapar(local) : ""}</small>
            </div>
          </div>

          <p class="valor">
            ${moeda(p.valor)}
            ${p.id === idMenorValor ? `<span class="tag">Menor valor</span>` : ""}
          </p>

          <p class="meta">
            <span><i class="ti ti-tool"></i> ${escapar(p.servico.titulo)}</span>
            <span><i class="ti ti-calendar"></i> ${formatarData(p.data)}</span>
            <span><i class="ti ti-clock"></i> ${escapar(p.horario)}</span>
          </p>

          ${p.mensagem ? `<p class="mensagem">“${escapar(p.mensagem)}”</p>` : ""}

          <div class="acoes">
            ${badge(p.status)}
            ${
              aberto && p.status === "ENVIADA"
                ? `<button class="btn" data-aceitar="${p.id}"><i class="ti ti-check"></i> Aceitar proposta</button>`
                : ""
            }
          </div>
        </article>`;
    })
    .join("");
}

async function carregar() {
  try {
    const orcamento = await api(`/orcamento/${orcamentoId}`);
    renderizarCabecalho(orcamento);
    renderizarPropostas(orcamento);
  } catch (e) {
    $("cabecalho").hidden = true;
    avisar(e.message, "erro");
  }
}

// ---------- Aceitar proposta (2 cliques para confirmar) ----------
$("propostas").addEventListener("click", async (e) => {
  const botao = e.target.closest("[data-aceitar]");
  if (!botao) return;

  if (!confirmarComSegundoClique(botao, "Clique de novo para confirmar")) return;

  botao.disabled = true;
  avisar("Aceitando proposta...");

  try {
    await api(`/orcamento/propostas/${botao.dataset.aceitar}/aceitar`, { method: "POST" });

    avisar("Proposta aceita! O agendamento foi criado. Redirecionando para o seu dashboard...", "ok");
    setTimeout(() => (window.location.href = "dashboard-empresa.html"), 1800);
  } catch (err) {
    botao.disabled = false;
    avisar(err.message, "erro");
    carregar(); // o estado pode ter mudado (ex.: horário ocupado), então atualiza a tela
  }
});

// ---------- Cancelar o pedido (o botão é criado pelo JS, por isso delegamos no document) ----------
document.addEventListener("click", async (e) => {
  const botao = e.target.closest("#btn-cancelar-pedido");
  if (!botao) return;

  if (!confirmarComSegundoClique(botao, "Clique de novo para confirmar")) return;

  botao.disabled = true;
  try {
    await api(`/orcamento/${orcamentoId}/cancelar`, { method: "POST" });
    avisar("Pedido cancelado.", "ok");
    await carregar();
  } catch (err) {
    botao.disabled = false;
    avisar(err.message, "erro");
  }
});

carregar();