// Tela do PRESTADOR: ver pedidos abertos, enviar proposta e acompanhar as enviadas.
// Depende do orcamento-comum.js (api, avisar, escapar, badge...).

exigirRole("PRESTADOR");

let meusServicos = []; // serviços do prestador (para escolher qual vai na proposta)
let abertos = [];      // pedidos abertos já carregados (usados ao abrir o formulário)

// ---------- Abas ----------
document.querySelectorAll("[data-aba]").forEach((botao) => {
  botao.addEventListener("click", () => {
    document.querySelectorAll("[data-aba]").forEach((b) => b.classList.toggle("ativa", b === botao));
    $("aba-abertos").hidden = botao.dataset.aba !== "abertos";
    $("aba-propostas").hidden = botao.dataset.aba !== "propostas";
  });
});

// ---------- Serviços do prestador ----------
// Pega o id pelo /prestador/me e busca os serviços em /servico/prestador/:id
async function carregarServicos() {
  try {
    const me = await api("/prestador/me");
    const prestador = me.prestador ?? me; // tolera os dois formatos de resposta
    meusServicos = await api(`/servico/prestador/${prestador.id}`);
  } catch (e) {
    avisar(e.message, "erro");
  }
}

// ---------- Pedidos abertos ----------
function formProposta(orc) {
  // Só serviços da MESMA categoria do pedido (o backend também confere)
  const servicos = meusServicos.filter(
    (s) => (s.categoria || "").toLowerCase() === orc.categoria.toLowerCase()
  );

  if (servicos.length === 0) {
    return `<p class="vazio">Você não tem serviço cadastrado nessa categoria.</p>`;
  }

  return `
    <form class="form-proposta form-grid" data-orcamento="${orc.id}">
      <label>Serviço
        <select name="servicoId" required>
          ${servicos.map((s) => `<option value="${s.id}">${escapar(s.titulo)}</option>`).join("")}
        </select>
      </label>
      <label>Valor combinado (R$)
        <input type="number" name="valor" min="0.01" step="0.01" required />
      </label>
      <label>Data
        <input type="date" name="data" min="${hojeISO()}" required />
      </label>
      <label>Horário
        <input type="time" name="horario" required />
      </label>
      <label class="largo">Mensagem para a empresa (opcional)
        <textarea name="mensagem" rows="3" maxlength="500"></textarea>
      </label>
      <div class="acoes largo" style="margin-top: 0;">
        <button type="submit" class="btn"><i class="ti ti-send"></i> Enviar proposta</button>
        <button type="button" class="btn btn-sec" data-fechar-form>Cancelar</button>
      </div>
      <p class="msg-form aviso largo" hidden></p>
    </form>`;
}

function renderizarAbertos() {
  if (abertos.length === 0) {
    $("lista-abertos").innerHTML = `<p class="vazio">Nenhum pedido aberto nas suas categorias no momento.</p>`;
    return;
  }

  $("lista-abertos").innerHTML = abertos
    .map((o) => {
      const jaRespondeu = o.minhaProposta;

      return `
        <article class="card">
          <div class="item-topo">
            <h3>${escapar(o.titulo)}</h3>
            ${badge(o.status)}
          </div>

          <p class="meta">
            <span><i class="ti ti-building"></i> ${escapar(o.empresa.nomeFantasia)}</span>
            <span><i class="ti ti-tag"></i> ${escapar(o.categoria)}</span>
            <span><i class="ti ti-calendar-due"></i> ${o.prazo ? "Até " + formatarData(o.prazo) : "Sem prazo"}</span>
          </p>

          <p class="descricao">${escapar(o.descricao)}</p>

          ${
            jaRespondeu
              ? `<div class="acoes">
                   <span class="tag">Você já enviou: ${moeda(jaRespondeu.valor)}</span>
                   ${badge(jaRespondeu.status)}
                 </div>`
              : `<div class="acoes">
                   <button class="btn" data-abrir="${o.id}"><i class="ti ti-file-plus"></i> Enviar proposta</button>
                 </div>
                 <div class="form-area" id="form-${o.id}" hidden></div>`
          }
        </article>`;
    })
    .join("");
}

async function carregarAbertos() {
  try {
    abertos = await api("/orcamento/abertos");
    renderizarAbertos();
  } catch (e) {
    $("lista-abertos").innerHTML = "";
    avisar(e.message, "erro");
  }
}

// Abrir e fechar o formulário dentro do card do pedido
$("lista-abertos").addEventListener("click", (e) => {
  const abrir = e.target.closest("[data-abrir]");
  if (abrir) {
    const orc = abertos.find((o) => o.id === Number(abrir.dataset.abrir));
    const area = $(`form-${orc.id}`);

    if (area.hidden) {
      area.innerHTML = formProposta(orc);
      area.hidden = false;
    } else {
      area.hidden = true;
    }
    return;
  }

  if (e.target.closest("[data-fechar-form]")) {
    const area = e.target.closest(".form-area");
    area.hidden = true;
  }
});

// Enviar proposta
$("lista-abertos").addEventListener("submit", async (e) => {
  if (!e.target.matches(".form-proposta")) return;
  e.preventDefault();

  const form = e.target;
  const msg = form.querySelector(".msg-form");
  const botao = form.querySelector("button[type=submit]");
  const f = new FormData(form);

  // Erros aparecem dentro do próprio formulário (fica mais perto de quem digitou)
  msg.hidden = false;
  msg.className = "msg-form aviso aviso-info largo";
  msg.textContent = "Enviando proposta...";
  botao.disabled = true;

  try {
    await api(`/orcamento/${form.dataset.orcamento}/propostas`, {
      method: "POST",
      body: {
        servicoId: Number(f.get("servicoId")),
        valor: Number(f.get("valor")),
        data: f.get("data"),
        horario: f.get("horario"),
        mensagem: f.get("mensagem").trim() || undefined,
      },
    });

    avisar("Proposta enviada! Acompanhe a resposta em “Minhas propostas”.", "ok");
    await Promise.all([carregarAbertos(), carregarPropostas()]);
  } catch (err) {
    msg.className = "msg-form aviso aviso-erro largo";
    msg.textContent = err.message; // ex.: "O prestador não trabalha no dia 25/11/2026."
    botao.disabled = false;
  }
});

// ---------- Minhas propostas ----------
async function carregarPropostas() {
  try {
    const propostas = await api("/orcamento/minhas-propostas");

    if (propostas.length === 0) {
      $("lista-propostas").innerHTML = `<p class="vazio">Você ainda não enviou nenhuma proposta.</p>`;
      return;
    }

    $("lista-propostas").innerHTML = propostas
      .map(
        (p) => `
        <article class="card">
          <div class="item-topo">
            <h3>${escapar(p.orcamento.titulo)}</h3>
            ${badge(p.status)}
          </div>

          <p class="meta">
            <span><i class="ti ti-building"></i> ${escapar(p.orcamento.empresa.nomeFantasia)}</span>
            <span><i class="ti ti-tag"></i> ${escapar(p.orcamento.categoria)}</span>
            <span><i class="ti ti-tool"></i> ${escapar(p.servico.titulo)}</span>
          </p>

          <p class="meta">
            <span><i class="ti ti-currency-real"></i> ${moeda(p.valor)}</span>
            <span><i class="ti ti-calendar"></i> ${formatarData(p.data)}</span>
            <span><i class="ti ti-clock"></i> ${escapar(p.horario)}</span>
          </p>

          ${p.mensagem ? `<p class="mensagem">“${escapar(p.mensagem)}”</p>` : ""}

          ${
            p.status === "ACEITA"
              ? `<p class="descricao">A empresa aceitou! O agendamento já aparece no seu dashboard para confirmação.</p>`
              : ""
          }
        </article>`
      )
      .join("");
  } catch (e) {
    $("lista-propostas").innerHTML = "";
    avisar(e.message, "erro");
  }
}

// ---------- Início ----------
// Os serviços precisam estar prontos antes de abrir qualquer formulário
carregarServicos().then(() => {
  carregarAbertos();
  carregarPropostas();
});