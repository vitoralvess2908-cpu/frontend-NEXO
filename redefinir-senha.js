

const form = document.getElementById("form-redefinir");
const mensagem = document.getElementById("mensagem");
const btn = document.getElementById("btn-redefinir");
const btnTexto = btn.querySelector("span");
const inputPin = document.getElementById("pin");

// E-mail vem da URL (?email=...), definido na tela anterior
const email = new URLSearchParams(window.location.search).get("email");
if (!email) {
  window.location.href = "esqueci-senha.html";
} else {
  document.getElementById("email-exibido").textContent = email;
}

// Mostra um aviso na página. tipo: "erro" | "sucesso" | "info"
function mostrarMensagem(tipo, texto) {
  const icones = {
    erro: "ti-alert-circle",
    sucesso: "ti-circle-check",
    info: "ti-loader-2",
  };
  mensagem.className = `mensagem visivel ${tipo}`;
  mensagem.innerHTML = `<i class="ti ${icones[tipo]}"></i><span></span>`;
  mensagem.querySelector("span").textContent = texto;
}

// Campo do código aceita somente números
inputPin.addEventListener("input", () => {
  inputPin.value = inputPin.value.replace(/\D/g, "");
});

// Botões de mostrar/ocultar senha
document.querySelectorAll(".btn-olho").forEach((botao) => {
  botao.addEventListener("click", () => {
    const campo = document.getElementById(botao.dataset.alvo);
    const icone = botao.querySelector("i");
    const mostrando = campo.type === "text";

    campo.type = mostrando ? "password" : "text";
    icone.className = mostrando ? "ti ti-eye" : "ti ti-eye-off";
  });
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const pin = inputPin.value.trim();
  const novaSenha = document.getElementById("nova-senha").value;
  const confirmar = document.getElementById("confirmar-senha").value;

  // Validações no front, antes de chamar o servidor
  if (pin.length !== 6) {
    mostrarMensagem("erro", "O código deve ter 6 dígitos.");
    return;
  }
  if (novaSenha.length < 6) {
    mostrarMensagem("erro", "A senha deve ter pelo menos 6 caracteres.");
    return;
  }
  if (novaSenha !== confirmar) {
    mostrarMensagem("erro", "As senhas não coincidem.");
    return;
  }

  btn.disabled = true;
  btnTexto.textContent = "Alterando...";
  mostrarMensagem("info", "Aguarde, estamos alterando sua senha...");

  try {
    const res = await fetch(`${API_URL}/user/auth/redefinir-senha`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, pin, novaSenha }),
    });
    const data = await res.json();

    if (!res.ok) {
      mostrarMensagem("erro", data.erro || "Erro ao redefinir a senha.");
      btn.disabled = false;
      btnTexto.textContent = "Alterar senha";
      return;
    }

    mostrarMensagem("sucesso", "Senha alterada! Redirecionando para o login...");
    setTimeout(() => (window.location.href = "login.html"), 1500);
  } catch (err) {
    mostrarMensagem("erro", "Não foi possível conectar ao servidor.");
    btn.disabled = false;
    btnTexto.textContent = "Alterar senha";
  }
});