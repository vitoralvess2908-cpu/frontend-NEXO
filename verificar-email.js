

// Mesmos destinos do login.js
const DESTINOS_POR_ROLE = {
  PRESTADOR: "dashboard.html",
  CLIENTE: "user-dashboard.html",
  EMPRESA: "dashboard-empresa.html",
};
const DESTINO_PADRAO = "user-dashboard.html";

// Endpoint de criação de perfil para cada tipo que tem perfil extra
const ENDPOINT_PERFIL = {
  PRESTADOR: "/prestador/perfil",
  EMPRESA: "/empresa/perfil",
};

const ATRASO_REDIRECIONAMENTO_MS = 1200;
const INTERVALO_REENVIO_S = 60; // igual ao do backend

// O e-mail vem da URL (?email=...) após o cadastro ou do login bloqueado
const email = new URLSearchParams(window.location.search).get("email");

const aviso = document.getElementById("mensagem");
const inputPin = document.getElementById("pin");
const formPin = document.getElementById("form-pin");
const botaoConfirmar = formPin.querySelector("button[type='submit']");
const botaoReenviar = document.getElementById("btn-reenviar");

// Guarda a resposta da verificação (token + user). Se o perfil falhar depois,
// o PIN já foi gasto, então o "tentar novamente" reaproveita esta sessão.
let sessao = null;

// Sem e-mail na URL não há o que verificar: volta para o login
if (!email) {
  mostrarAviso(
    aviso,
    "erro",
    "Não foi possível identificar o e-mail. Redirecionando para o login..."
  );
  botaoConfirmar.disabled = true;
  botaoReenviar.disabled = true;
  setTimeout(() => (window.location.href = "login.html"), 2000);
} else {
  document.getElementById("email-alvo").textContent = email;
}

// Só aceita números
inputPin.addEventListener("input", () => {
  inputPin.value = inputPin.value.replace(/\D/g, "");
});

// Cria o perfil de prestador/empresa guardado no cadastro (se houver).
// Devolve true se deu certo ou se não havia perfil pendente.
async function criarPerfilPendente(token) {
  const pendente = JSON.parse(sessionStorage.getItem("perfilPendente") || "null");

  // Só usa os dados guardados se forem deste mesmo e-mail
  if (!pendente || pendente.email !== email || !ENDPOINT_PERFIL[pendente.tipo]) {
    return true;
  }

  mostrarAviso(aviso, "carregando", "E-mail verificado! Aguarde, criando seu perfil...");

  const resPerfil = await fetch(`${API_URL}${ENDPOINT_PERFIL[pendente.tipo]}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(pendente.dados),
  });
  const dadosPerfil = await resPerfil.json();

  if (!resPerfil.ok) {
    mostrarAviso(
      aviso,
      "erro",
      "E-mail verificado, mas não foi possível criar o perfil: " +
        (dadosPerfil.erro || dadosPerfil.message || "erro desconhecido")
    );
    return false;
  }

  sessionStorage.removeItem("perfilPendente");
  return true;
}

formPin.addEventListener("submit", async (e) => {
  e.preventDefault();

  // Só valida o PIN se a verificação ainda não aconteceu
  if (!sessao && inputPin.value.length !== 6) {
    mostrarAviso(aviso, "erro", "Digite os 6 dígitos do código.");
    return;
  }

  setCarregando(botaoConfirmar, true, "Aguarde...");
  let redirecionando = false;

  try {
    // 1) Confere o PIN (pulado se já verificou e só falta o perfil)
    if (!sessao) {
      mostrarAviso(aviso, "carregando", "Aguarde, verificando o código...");

      const res = await fetch(`${API_URL}/user/auth/verificar-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, pin: inputPin.value }),
      });
      const dados = await res.json();

      if (!res.ok) {
        mostrarAviso(aviso, "erro", dados.erro || dados.message || "Código inválido.");
        return;
      }

      sessao = dados;

      // E-mail verificado: já salva a sessão (mesmo formato do login.js)
      localStorage.setItem("token", sessao.token);
      localStorage.setItem("usuario", JSON.stringify(sessao.user));
    }

    // 2) Se veio de um cadastro de prestador/empresa, cria o perfil agora
    const perfilOk = await criarPerfilPendente(sessao.token);

    if (!perfilOk) {
      // PIN já foi usado: o botão passa a só repetir a criação do perfil
      botaoConfirmar.dataset.textoOriginal = "Tentar criar perfil novamente";
      inputPin.disabled = true;
      return;
    }

    // 3) Redireciona para o dashboard conforme o tipo de usuário
    redirecionando = true;
    mostrarAviso(aviso, "sucesso", "Tudo certo! Redirecionando para o seu painel...");
    setTimeout(() => {
      window.location.href = DESTINOS_POR_ROLE[sessao.user?.role] || DESTINO_PADRAO;
    }, ATRASO_REDIRECIONAMENTO_MS);
  } catch (erro) {
    console.error(erro);
    mostrarAviso(aviso, "erro", "Não foi possível conectar com o servidor.");
  } finally {
    if (!redirecionando) setCarregando(botaoConfirmar, false);
  }
});

// =========================
// REENVIAR CÓDIGO (com contagem regressiva)
// =========================
let temporizador = null;

function iniciarContagemReenvio(segundos) {
  let restante = segundos;
  botaoReenviar.disabled = true;
  botaoReenviar.textContent = `Reenviar código (${restante}s)`;

  clearInterval(temporizador);
  temporizador = setInterval(() => {
    restante--;
    if (restante <= 0) {
      clearInterval(temporizador);
      botaoReenviar.disabled = false;
      botaoReenviar.textContent = "Reenviar código";
    } else {
      botaoReenviar.textContent = `Reenviar código (${restante}s)`;
    }
  }, 1000);
}

botaoReenviar.addEventListener("click", async () => {
  botaoReenviar.disabled = true;
  mostrarAviso(aviso, "carregando", "Aguarde, enviando um novo código...");

  try {
    const res = await fetch(`${API_URL}/user/auth/reenviar-pin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const dados = await res.json();

    if (res.ok) {
      mostrarAviso(aviso, "sucesso", "Novo código enviado! Confira seu e-mail (e a caixa de spam).");
    } else {
      mostrarAviso(aviso, "erro", dados.erro || dados.message || "Não foi possível reenviar o código.");
    }
  } catch (erro) {
    console.error(erro);
    mostrarAviso(aviso, "erro", "Não foi possível conectar com o servidor.");
  } finally {
    // Trava por 60s em qualquer caso, igual ao intervalo do backend
    iniciarContagemReenvio(INTERVALO_REENVIO_S);
  }
});