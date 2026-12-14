

// Página inicial de cada tipo de usuário após o login
const DESTINOS_POR_ROLE = {
    PRESTADOR: "dashboard.html",
    CLIENTE: "user-dashboard.html",
    EMPRESA: "dashboard-empresa.html"
};

// Fallback caso o role não venha como esperado
const DESTINO_PADRAO = "user-dashboard.html";

// Tempo que o aviso de "redirecionando" fica visível antes de trocar de página
const ATRASO_REDIRECIONAMENTO_MS = 1200;

document.addEventListener("DOMContentLoaded", () => {

    const btnLogin = document.getElementById("btnLogin");
    const aviso = document.getElementById("aviso");

    btnLogin.addEventListener("click", async () => {

        const email = document.getElementById("email").value.trim();
        const senha = document.getElementById("senha").value;

        // Validação básica
        if (!email || !senha) {
            mostrarAviso(aviso, "erro", "Preencha o e-mail e a senha.");
            return;
        }

        // Enquanto faz a requisição: botão travado + aviso de espera
        setCarregando(btnLogin, true, "Entrando...");
        mostrarAviso(aviso, "carregando", "Aguarde, verificando seus dados...");

        // Se vai trocar de página, o botão continua travado até lá
        let redirecionando = false;

        try {

            const resposta = await fetch(`${API_URL}/user/auth/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, senha })
            });

            const dados = await resposta.json();

            if (!resposta.ok) {

                // E-mail ainda não verificado -> tela do PIN, levando o e-mail na URL
                if (dados.codigo === "EMAIL_NAO_VERIFICADO") {
                    redirecionando = true;
                    mostrarAviso(
                        aviso,
                        "carregando",
                        "Seu e-mail ainda não foi verificado. Redirecionando para a verificação..."
                    );
                    setTimeout(() => {
                        window.location.href =
                            `verificar-email.html?email=${encodeURIComponent(email)}`;
                    }, ATRASO_REDIRECIONAMENTO_MS);
                    return;
                }

                // Demais erros
                // (o backend usa "message" em alguns controllers e "erro" em outros)
                mostrarAviso(
                    aviso,
                    "erro",
                    dados.message || dados.erro || dados.error || "E-mail ou senha incorretos."
                );
                return;
            }

            if (dados.token) {

                // Salva o token para usar nas próximas requisições
                localStorage.setItem("token", dados.token);

                // Salva as informações do usuário (inclui o role)
                if (dados.user) {
                    localStorage.setItem("usuario", JSON.stringify(dados.user));
                }

                // Login realizado: redireciona conforme o tipo de usuário
                const destino = DESTINOS_POR_ROLE[dados.user?.role] || DESTINO_PADRAO;

                redirecionando = true;
                mostrarAviso(aviso, "sucesso", "Login realizado! Redirecionando...");
                setTimeout(() => {
                    window.location.href = destino;
                }, ATRASO_REDIRECIONAMENTO_MS);

            } else {

                mostrarAviso(aviso, "erro", "Login realizado, mas a API não retornou um token.");

            }

        } catch (error) {

            console.error("Erro ao fazer login:", error);

            mostrarAviso(
                aviso,
                "erro",
                "Não foi possível conectar com o servidor. Verifique se sua API está funcionando."
            );

        } finally {

            if (!redirecionando) {
                setCarregando(btnLogin, false);
            }

        }

    });

});