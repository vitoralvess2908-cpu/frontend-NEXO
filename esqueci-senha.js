

const form = document.getElementById("form-esqueci");
const mensagem = document.getElementById("mensagem");
const btn = document.getElementById("btn-enviar");
const btnTexto = btn.querySelector("span");

// Mostra um aviso na página. tipo: "erro" | "sucesso" | "info"
function mostrarMensagem(tipo, texto) {
  const icones = {
    erro: "ti-alert-circle",
    sucesso: "ti-circle-check",
    info: "ti-loader-2",
  };
  mensagem.className = `mensagem visivel ${tipo}`;
  mensagem.innerHTML = `<i class="ti ${icones[tipo]}"></i><span></span>`;
  // textContent evita injetar HTML vindo do servidor
  mensagem.querySelector("span").textContent = texto;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("email").value.trim();

  // Trava o botão para evitar cliques repetidos
  btn.disabled = true;
  btnTexto.textContent = "Enviando...";
  mostrarMensagem("info", "Aguarde, estamos enviando o código...");

  try {
    const res = await fetch(`${API_URL}/user/auth/esqueci-senha`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();

    if (!res.ok) {
      mostrarMensagem("erro", data.erro || "Erro ao enviar o código.");
      btn.disabled = false;
      btnTexto.textContent = "Enviar código";
      return;
    }

    mostrarMensagem("sucesso", "Código enviado! Redirecionando...");
    // E-mail vai na URL, como na tela de verificação de e-mail
    setTimeout(() => {
      window.location.href = `redefinir-senha.html?email=${encodeURIComponent(email)}`;
    }, 1200);
  } catch (err) {
    mostrarMensagem("erro", "Não foi possível conectar ao servidor.");
    btn.disabled = false;
    btnTexto.textContent = "Enviar código";
  }
});