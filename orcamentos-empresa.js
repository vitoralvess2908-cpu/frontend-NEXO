// Tela da EMPRESA: criar pedido de orçamento e acompanhar os pedidos.
// Depende do orcamento-comum.js (api, avisar, escapar, badge...).

exigirRole("EMPRESA");

// Prazo não pode ser no passado
$("prazo").min = hojeISO();

// ---------- Categorias ----------
// Vêm dos serviços que os prestadores já cadastraram,
// assim o pedido sempre casa com algum prestador.
async function carregarCategorias() {
  try {
    const categorias = await api("/orcamento/categorias");

    if (categorias.length === 0) {
      $("categoria").innerHTML = `<option value="">Nenhuma categoria disponível</option>`;
      return;
    }

    $("categoria").innerHTML =
      `<option value="">Selecione...</option>` +
      categorias.map((c) => `<option value="${escapar(c)}">${escapar(c)}</option>`).join("");
  } catch (e) {
    avisar(e.message, "erro");
  }
}

// ---------- Lista dos pedidos ----------
function renderizar(lista) {
  if (lista.length === 0) {
    $("lista").innerHTML = `<p class="vazio">Você ainda não criou nenhum pedido.</p>`;
    return;
  }

  $("lista").innerHTML = lista
    .map(
      (o) => `
      <article class="item">
        <div class="item-topo">
          <h3>${escapar(o.titulo)}</h3>
          ${badge(o.status)}
        </div>

        <p class="meta">
          <span><i class="ti ti-tag"></i> ${escapar(o.categoria)}</span>
          <span><i class="ti ti-calendar-due"></i> ${o.prazo ? "Propostas até " + formatarData(o.prazo) : "Sem prazo"}</span>
          <span><i class="ti ti-messages"></i> ${o._count.propostas} proposta(s)</span>
        </p>

        <p class="descricao">${escapar(o.descricao)}</p>

        <div class="acoes">
          <a class="btn" href="orcamento-detalhe.html?id=${o.id}">
            <i class="ti ti-eye"></i> Ver propostas
          </a>
          ${
            o.status === "ABERTO"
              ? `<button class="btn btn-sec" data-cancelar="${o.id}">Cancelar pedido</button>`
              : ""
          }
        </div>
      </article>`
    )
    .join("");
}

async function carregarLista() {
  try {
    renderizar(await api("/orcamento/meus"));
  } catch (e) {
    $("lista").innerHTML = "";
    avisar(e.message, "erro");
  }
}

// ---------- Criar pedido ----------
$("form-orcamento").addEventListener("submit", async (e) => {
  e.preventDefault();

  const botao = $("btn-publicar");
  botao.disabled = true;
  avisar("Publicando pedido...");

  try {
    await api("/orcamento", {
      method: "POST",
      body: {
        titulo: $("titulo").value.trim(),
        descricao: $("descricao").value.trim(),
        categoria: $("categoria").value,
        prazo: $("prazo").value || undefined, // opcional
      },
    });

    $("form-orcamento").reset();
    avisar("Pedido publicado! Os prestadores da categoria já podem enviar propostas.", "ok");
    await carregarLista();
  } catch (err) {
    avisar(err.message, "erro");
  } finally {
    botao.disabled = false;
  }
});

// ---------- Cancelar pedido (2 cliques para confirmar) ----------
$("lista").addEventListener("click", async (e) => {
  const botao = e.target.closest("[data-cancelar]");
  if (!botao) return;

  if (!confirmarComSegundoClique(botao, "Clique de novo para confirmar")) return;

  botao.disabled = true;
  try {
    await api(`/orcamento/${botao.dataset.cancelar}/cancelar`, { method: "POST" });
    avisar("Pedido cancelado.", "ok");
    await carregarLista();
  } catch (err) {
    botao.disabled = false;
    avisar(err.message, "erro");
  }
});

carregarCategorias();
carregarLista();