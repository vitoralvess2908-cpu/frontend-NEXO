

const token = localStorage.getItem("token");

// Dados atuais da empresa (usados para restaurar o formulário ao cancelar)
let empresaAtual = null;

// Campos editáveis (o CNPJ nunca entra aqui)
const CAMPOS_EDITAVEIS = ["razaoSocial", "nomeFantasia", "telefone", "endereco"];

// =========================
// FUNÇÕES AUXILIARES
// =========================
function sair() {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.href = "login.html";
}

function mensagemDeErro(dados, padrao) {
  return dados?.erro || dados?.message || padrao;
}

// 00000000000191 -> 00.000.000/0001-91
function formatarCNPJ(valor) {
  const d = String(valor ?? "").replace(/\D/g, "").slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

// 11900000000 -> (11) 90000-0000  |  1130000000 -> (11) 3000-0000
function formatarTelefone(valor) {
  const d = String(valor ?? "").replace(/\D/g, "").slice(0, 11);

  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

// Só empresas acessam esta página
function protegerPagina() {
  if (!token) {
    window.location.href = "login.html";
    return false;
  }

  try {
    const usuario = JSON.parse(localStorage.getItem("usuario"));
    if (usuario?.role && usuario.role !== "EMPRESA") {
      window.location.href =
        usuario.role === "PRESTADOR" ? "dashboard.html" : "user-dashboard.html";
      return false;
    }
  } catch (erro) {
    console.error("Erro ao ler usuário salvo:", erro);
  }

  return true;
}

function mostrarMensagem(texto, tipo) {
  const el = document.getElementById("mensagemForm");
  el.textContent = texto;
  el.className = `mensagem-form${tipo ? ` ${tipo}` : ""}`;
}

// =========================
// PREENCHER A TELA
// =========================
function preencherCabecalho(empresa) {
  const nome = empresa.nomeFantasia || "Empresa";

  document.getElementById("tituloNomeFantasia").textContent = nome;
  document.getElementById("tituloRazaoSocial").textContent = empresa.razaoSocial || "";
  document.getElementById("avatarEmpresa").textContent = nome.charAt(0).toUpperCase();

  if (empresa.createdAt) {
    const desde = new Date(empresa.createdAt).toLocaleDateString("pt-BR", {
      month: "long",
      year: "numeric",
    });
    document.getElementById("membroDesde").textContent = `Na Nexo desde ${desde}`;
  }
}

function preencherFormulario(empresa) {
  document.getElementById("razaoSocial").value = empresa.razaoSocial || "";
  document.getElementById("nomeFantasia").value = empresa.nomeFantasia || "";
  document.getElementById("cnpj").value = formatarCNPJ(empresa.cnpj);
  document.getElementById("telefone").value = formatarTelefone(empresa.telefone);
  document.getElementById("endereco").value = empresa.endereco || "";

  // Dados de acesso (vêm do User)
  document.getElementById("responsavel").value = empresa.user?.nome || "";
  document.getElementById("email").value = empresa.user?.email || "";
}

// =========================
// MODO DE EDIÇÃO
// =========================
function definirModoEdicao(editando) {
  CAMPOS_EDITAVEIS.forEach((id) => {
    const campo = document.getElementById(id);
    campo.disabled = !editando;
    campo.classList.remove("invalido");
  });

  document.getElementById("acoesForm").hidden = !editando;
  document.getElementById("btnEditar").hidden = editando;

  if (editando) {
    document.getElementById("razaoSocial").focus();
  }
}

function cancelarEdicao() {
  preencherFormulario(empresaAtual); // descarta o que foi digitado
  mostrarMensagem("", "");
  definirModoEdicao(false);
}

// =========================
// VALIDAR E SALVAR
// =========================
function validarFormulario() {
  let valido = true;

  for (const id of ["razaoSocial", "nomeFantasia", "endereco"]) {
    const campo = document.getElementById(id);
    const vazio = !campo.value.trim();
    campo.classList.toggle("invalido", vazio);
    if (vazio) valido = false;
  }

  const campoTelefone = document.getElementById("telefone");
  const digitos = campoTelefone.value.replace(/\D/g, "");
  const telefoneInvalido = digitos.length < 10 || digitos.length > 11;
  campoTelefone.classList.toggle("invalido", telefoneInvalido);
  if (telefoneInvalido) valido = false;

  if (!valido) {
    mostrarMensagem(
      "Confira os campos destacados (o telefone precisa ter DDD).",
      "erro"
    );
  }

  return valido;
}

async function salvarPerfil(e) {
  e.preventDefault();
  mostrarMensagem("", "");

  if (!validarFormulario()) return;

  const btnSalvar = document.getElementById("btnSalvar");
  const btnCancelar = document.getElementById("btnCancelarEdicao");

  btnSalvar.disabled = true;
  btnCancelar.disabled = true;
  btnSalvar.textContent = "Salvando...";

  try {
    const resposta = await fetch(`${API_URL}/empresa/update`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        razaoSocial: document.getElementById("razaoSocial").value.trim(),
        nomeFantasia: document.getElementById("nomeFantasia").value.trim(),
        telefone: document.getElementById("telefone").value.replace(/\D/g, ""),
        endereco: document.getElementById("endereco").value.trim(),
      }),
    });

    // Token inválido ou expirado
    if (resposta.status === 401) {
      sair();
      return;
    }

    const dados = await resposta.json();

    if (!resposta.ok) {
      throw new Error(mensagemDeErro(dados, "Erro ao atualizar o perfil."));
    }

    // O update devolve só a empresa; mantemos o user que já tínhamos
    empresaAtual = { ...empresaAtual, ...dados, user: empresaAtual.user };

    preencherCabecalho(empresaAtual);
    preencherFormulario(empresaAtual);
    definirModoEdicao(false);
    mostrarMensagem("Perfil atualizado com sucesso!", "sucesso");
  } catch (erro) {
    console.error(erro);
    mostrarMensagem(erro.message, "erro");
  } finally {
    btnSalvar.disabled = false;
    btnCancelar.disabled = false;
    btnSalvar.textContent = "Salvar alterações";
  }
}

// =========================
// CARREGAR DADOS
// =========================
async function carregarPerfil() {
  const estado = document.getElementById("estadoPagina");
  const conteudo = document.getElementById("conteudo");

  try {
    const resposta = await fetch(`${API_URL}/empresa/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    // Token inválido ou expirado
    if (resposta.status === 401 || resposta.status === 403) {
      sair();
      return;
    }

    const dados = await resposta.json();

    if (!resposta.ok) {
      throw new Error(mensagemDeErro(dados, "Não foi possível carregar o perfil."));
    }

    empresaAtual = dados;

    preencherCabecalho(empresaAtual);
    preencherFormulario(empresaAtual);

    estado.hidden = true;
    conteudo.hidden = false;
  } catch (erro) {
    console.error("Erro ao carregar perfil:", erro);
    estado.textContent = erro.message;
    estado.classList.add("erro");
  }
}

// =========================
// INICIALIZAÇÃO
// =========================
document.addEventListener("DOMContentLoaded", () => {
  if (!protegerPagina()) return;

  document.getElementById("btnSair").addEventListener("click", sair);

  document.getElementById("btnEditar").addEventListener("click", () => {
    mostrarMensagem("", "");
    definirModoEdicao(true);
  });

  document
    .getElementById("btnCancelarEdicao")
    .addEventListener("click", cancelarEdicao);

  document.getElementById("formPerfil").addEventListener("submit", salvarPerfil);

  // Máscara do telefone enquanto digita
  document.getElementById("telefone").addEventListener("input", (e) => {
    e.target.value = formatarTelefone(e.target.value);
  });

  // Tira o destaque de erro assim que o usuário volta a digitar no campo
  CAMPOS_EDITAVEIS.forEach((id) => {
    document.getElementById(id).addEventListener("input", (e) => {
      e.target.classList.remove("invalido");
    });
  });

  carregarPerfil();
});