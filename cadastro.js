

// Tempo que o aviso de "redirecionando" fica visível antes de trocar de página
const ATRASO_REDIRECIONAMENTO_MS = 1500;

// Avisos de cada formulário
const avisoCliente = document.getElementById("aviso-cliente");
const avisoEmpresa = document.getElementById("aviso-empresa");
const avisoPrestador = document.getElementById("aviso-prestador");

// =========================
// FUNÇÕES AUXILIARES
// =========================
function validarCNPJ(cnpj) {
  cnpj = cnpj.replace(/\D/g, "");

  if (cnpj.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;

  function calcularDigito(base, pesos) {
    let soma = 0;
    for (let i = 0; i < base.length; i++) {
      soma += Number(base[i]) * pesos[i];
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  }

  const pesos1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const primeiro = calcularDigito(cnpj.slice(0, 12), pesos1);

  const pesos2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const segundo = calcularDigito(cnpj.slice(0, 12) + primeiro, pesos2);

  return cnpj.endsWith(`${primeiro}${segundo}`);
}

// O backend responde com "erro"; mantém "message" como alternativa
function mensagemDeErro(dados, padrao) {
  return dados.erro || dados.message || padrao;
}

// Mostra o aviso de sucesso e leva o usuário para a tela do PIN.
// Para prestador e empresa, guarda os dados do perfil no sessionStorage:
// o perfil só pode ser criado depois da verificação, quando o token existir.
// (A senha NÃO é guardada em lugar nenhum.)
function irParaVerificacao(email, aviso, tipo = null, dadosPerfil = null) {
  if (tipo && dadosPerfil) {
    sessionStorage.setItem(
      "perfilPendente",
      JSON.stringify({ email, tipo, dados: dadosPerfil })
    );
  } else {
    // Cliente não tem perfil extra; limpa qualquer sobra de cadastro anterior
    sessionStorage.removeItem("perfilPendente");
  }

  mostrarAviso(
    aviso,
    "carregando",
    "Cadastro realizado! Enviamos um código para o seu e-mail. Redirecionando para a verificação..."
  );

  setTimeout(() => {
    window.location.href = `verificar-email.html?email=${encodeURIComponent(email)}`;
  }, ATRASO_REDIRECIONAMENTO_MS);
}

// Mostra o feedback de CNPJ válido/inválido ao sair do campo
// (usado pelos formulários de prestador e de empresa)
function configurarFeedbackCNPJ(campo, mensagem) {
  campo.addEventListener("blur", () => {
    const cnpj = campo.value;

    if (!cnpj) {
      mensagem.textContent = "";
      return;
    }

    if (validarCNPJ(cnpj)) {
      mensagem.textContent = "CNPJ válido.";
      mensagem.style.color = "green";
    } else {
      mensagem.textContent = "CNPJ inválido. Verifique os números.";
      mensagem.style.color = "red";
    }
  });
}

// =========================
// FORMULÁRIO CLIENTE
// =========================
const formCliente = document.getElementById("form-cliente");

formCliente.addEventListener("submit", async (e) => {
  e.preventDefault();

  const botao = formCliente.querySelector("button[type='submit']");

  const nome = document.getElementById("nome").value;
  const email = document.getElementById("email-cliente").value.trim();
  const senha = document.getElementById("senha-cliente").value;
  const confirmarSenha = document.getElementById(
    "confirmar-senha-cliente"
  ).value;

  if (senha !== confirmarSenha) {
    mostrarAviso(avisoCliente, "erro", "As senhas não coincidem.");
    return;
  }

  setCarregando(botao, true, "Cadastrando...");
  mostrarAviso(avisoCliente, "carregando", "Aguarde, criando sua conta...");

  let redirecionando = false;

  try {
    const respostaRegistro = await fetch(`${API_URL}/user/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, email, senha, role: "CLIENTE" }),
    });

    const dadosRegistro = await respostaRegistro.json();

    if (!respostaRegistro.ok) {
      throw new Error(
        mensagemDeErro(dadosRegistro, "Erro ao cadastrar usuário.")
      );
    }

    redirecionando = true;
    irParaVerificacao(email, avisoCliente);
  } catch (erro) {
    console.error(erro);
    mostrarAviso(avisoCliente, "erro", erro.message);
  } finally {
    if (!redirecionando) setCarregando(botao, false);
  }
});

// =========================
// FORMULÁRIO EMPRESA
// =========================
const formEmpresa = document.getElementById("form-empresa");

formEmpresa.addEventListener("submit", async (e) => {
  e.preventDefault();

  const botao = formEmpresa.querySelector("button[type='submit']");

  // Dados do usuário
  const nome = document.getElementById("nome-responsavel-empresa").value.trim();
  const email = document.getElementById("email-empresa").value.trim();
  const senha = document.getElementById("senha-empresa").value;
  const confirmarSenha = document.getElementById(
    "confirmar-senha-empresa"
  ).value;

  // Dados da empresa (só dígitos em CNPJ e telefone)
  const razaoSocial = document.getElementById("razao-social").value.trim();
  const nomeFantasia = document.getElementById("nome-fantasia").value.trim();
  const cnpj = document.getElementById("cnpj-empresa").value.replace(/\D/g, "");
  const telefone = document
    .getElementById("telefone-empresa")
    .value.replace(/\D/g, "");
  const endereco = document.getElementById("endereco-empresa").value.trim();

  // Validações ANTES de criar o usuário, para não deixar conta órfã
  if (senha !== confirmarSenha) {
    mostrarAviso(avisoEmpresa, "erro", "As senhas não coincidem.");
    return;
  }

  if (!nome || !razaoSocial || !nomeFantasia || !endereco) {
    mostrarAviso(avisoEmpresa, "erro", "Preencha todos os campos obrigatórios.");
    return;
  }

  if (!validarCNPJ(cnpj)) {
    mostrarAviso(avisoEmpresa, "erro", "CNPJ inválido. Verifique os números.");
    return;
  }

  if (telefone.length < 10 || telefone.length > 11) {
    mostrarAviso(avisoEmpresa, "erro", "Informe um telefone válido com DDD.");
    return;
  }

  setCarregando(botao, true, "Cadastrando...");
  mostrarAviso(avisoEmpresa, "carregando", "Aguarde, criando sua conta...");

  let redirecionando = false;

  try {
    // 1) REGISTRO DO USER (com role EMPRESA). O backend envia o PIN por e-mail.
    const respostaRegistro = await fetch(`${API_URL}/user/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, email, senha, role: "EMPRESA" }),
    });

    const dadosRegistro = await respostaRegistro.json();

    if (!respostaRegistro.ok) {
      throw new Error(
        mensagemDeErro(dadosRegistro, "Erro ao cadastrar usuário.")
      );
    }

    // 2) Não faz login nem cria o perfil agora: guarda os dados e vai verificar
    // o e-mail; o perfil é criado lá, logo depois que o PIN for confirmado.
    redirecionando = true;
    irParaVerificacao(email, avisoEmpresa, "EMPRESA", {
      razaoSocial,
      nomeFantasia,
      cnpj,
      telefone,
      endereco,
    });
  } catch (erro) {
    console.error(erro);
    mostrarAviso(avisoEmpresa, "erro", erro.message);
  } finally {
    if (!redirecionando) setCarregando(botao, false);
  }
});

// =========================
// FORMULÁRIO PRESTADOR
// =========================
const formPrestador = document.getElementById("form-prestador");

formPrestador.addEventListener("submit", async (e) => {
  e.preventDefault();

  const botao = formPrestador.querySelector("button[type='submit']");

  // Dados do usuário
  const nome = document.getElementById("nome-responsavel").value;
  const email = document.getElementById("email-prestador").value.trim();
  const senha = document.getElementById("senha-prestador").value;
  const confirmarSenha = document.getElementById(
    "confirmar-senha-prestador"
  ).value;

  // Dados do prestador
  const descricao = document.getElementById("descricao-prestador").value;
  const precoHora = parseFloat(document.getElementById("preco-hora").value);
  const experiencia = parseInt(
    document.getElementById("experiencia").value,
    10
  );

  // CNPJ e endereço (só dígitos em CNPJ e CEP)
  const cnpj = document.getElementById("cnpj").value.replace(/\D/g, "");
  const cep = document.getElementById("cep").value.replace(/\D/g, "");
  const rua = document.getElementById("logradouro").value.trim();
  const numero = document.getElementById("numero").value.trim();
  const complemento = document.getElementById("complemento").value.trim();
  const bairro = document.getElementById("bairro").value.trim();
  const cidade = document.getElementById("cidade").value.trim();
  const estado = document.getElementById("estado").value.trim().toUpperCase();

  // Validações ANTES de criar o usuário, para não deixar conta órfã
  if (senha !== confirmarSenha) {
    mostrarAviso(avisoPrestador, "erro", "As senhas não coincidem.");
    return;
  }

  if (isNaN(precoHora) || precoHora < 0) {
    mostrarAviso(avisoPrestador, "erro", "Informe um preço por hora válido.");
    return;
  }

  if (isNaN(experiencia) || experiencia < 0) {
    mostrarAviso(
      avisoPrestador,
      "erro",
      "Informe um número válido de anos de experiência."
    );
    return;
  }

  if (!validarCNPJ(cnpj)) {
    mostrarAviso(avisoPrestador, "erro", "CNPJ inválido. Verifique os números.");
    return;
  }

  if (cep.length !== 8) {
    mostrarAviso(avisoPrestador, "erro", "Informe um CEP válido.");
    return;
  }

  if (!rua || !numero || !bairro || !cidade || estado.length !== 2) {
    mostrarAviso(
      avisoPrestador,
      "erro",
      "Preencha o endereço completo (estado com a sigla da UF)."
    );
    return;
  }

  setCarregando(botao, true, "Cadastrando...");
  mostrarAviso(avisoPrestador, "carregando", "Aguarde, criando sua conta...");

  let redirecionando = false;

  try {
    // 1) REGISTRO DO USER. O backend envia o PIN por e-mail.
    const respostaRegistro = await fetch(`${API_URL}/user/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, email, senha, role: "PRESTADOR" }),
    });

    const dadosRegistro = await respostaRegistro.json();

    if (!respostaRegistro.ok) {
      throw new Error(
        mensagemDeErro(dadosRegistro, "Erro ao cadastrar usuário.")
      );
    }

    // 2) Não faz login nem cria o perfil agora: guarda os dados e vai verificar
    // o e-mail; o perfil é criado lá, logo depois que o PIN for confirmado.
    redirecionando = true;
    irParaVerificacao(email, avisoPrestador, "PRESTADOR", {
      descricao,
      precoHora,
      experiencia,
      cnpj,
      cep,
      rua,
      numero,
      complemento,
      bairro,
      cidade,
      estado,
    });
  } catch (erro) {
    console.error(erro);
    mostrarAviso(avisoPrestador, "erro", erro.message);
  } finally {
    if (!redirecionando) setCarregando(botao, false);
  }
});

// =========================
// CEP (ViaCEP) - formulário do prestador
// =========================
const campoCep = document.getElementById("cep");

campoCep.addEventListener("blur", async () => {
  const cep = campoCep.value.replace(/\D/g, "");

  if (cep.length !== 8) return;

  mostrarAviso(avisoPrestador, "carregando", "Buscando endereço pelo CEP...");

  try {
    const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`);

    if (!resposta.ok) {
      throw new Error("Erro ao consultar o CEP.");
    }

    const dados = await resposta.json();

    if (dados.erro) {
      mostrarAviso(avisoPrestador, "erro", "CEP não encontrado.");
      return;
    }

    document.getElementById("logradouro").value = dados.logradouro || "";
    document.getElementById("bairro").value = dados.bairro || "";
    document.getElementById("cidade").value = dados.localidade || "";
    document.getElementById("estado").value = dados.uf || "";

    // Deu certo: some o aviso e leva o cursor para o número
    limparAviso(avisoPrestador);
    document.getElementById("numero").focus();
  } catch (erro) {
    console.error("Erro na consulta do CEP:", erro);
    mostrarAviso(
      avisoPrestador,
      "erro",
      "Não foi possível consultar o CEP. Preencha o endereço manualmente."
    );
  }
});

// =========================
// CNPJ (feedback ao sair do campo)
// =========================
configurarFeedbackCNPJ(
  document.getElementById("cnpj"),
  document.getElementById("mensagem-cnpj")
);

configurarFeedbackCNPJ(
  document.getElementById("cnpj-empresa"),
  document.getElementById("mensagem-cnpj-empresa")
);