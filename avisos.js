// Helpers de aviso na página, usados no lugar de alert().

// tipo: "carregando" | "sucesso" | "erro"
function mostrarAviso(el, tipo, texto) {
  el.className = `aviso aviso--${tipo}`;
  el.hidden = false;
  // Leitores de tela: erro interrompe, os demais são avisos educados
  el.setAttribute("role", tipo === "erro" ? "alert" : "status");

  el.textContent = "";

  // Spinner só no tipo "carregando"
  if (tipo === "carregando") {
    const spinner = document.createElement("span");
    spinner.className = "aviso__spinner";
    el.appendChild(spinner);
  }

  // textContent (e não innerHTML): mensagens vindas do servidor
  // nunca são interpretadas como HTML
  const span = document.createElement("span");
  span.textContent = texto;
  el.appendChild(span);

  // Em formulários longos, garante que o aviso aparece na tela
  el.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function limparAviso(el) {
  el.hidden = true;
  el.textContent = "";
}

// Liga/desliga o estado "carregando" de um botão (evita clique duplo)
function setCarregando(botao, carregando, textoCarregando = "Aguarde...") {
  if (carregando) {
    botao.dataset.textoOriginal = botao.textContent;
    botao.textContent = textoCarregando;
    botao.disabled = true;
  } else {
    botao.textContent = botao.dataset.textoOriginal || botao.textContent;
    botao.disabled = false;
  }
}