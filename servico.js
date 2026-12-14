const API_URL = 'https://nexo-backend-9yyb.onrender.com/servico/criacao';
const TOKEN_KEY = 'token';

// Regras de imagem (precisam bater com o middleware de upload do backend)
const TAMANHO_MAXIMO = 5 * 1024 * 1024; // 5 MB por arquivo
const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp'];
const MIN_SLIDES = 2;
const MAX_SLIDES = 10;

// NOVO: limite da duração (24h em minutos). Precisa bater com o controller.
const DURACAO_MAXIMA_MINUTOS = 1440;

// ==========================================================
// TIPO DE COBRANÇA E PREÇO (NOVO)
// O campo de preço muda conforme o tipo escolhido:
//  - POR_HORA   -> rótulo vira "Preço por hora (R$)"
//  - A_COMBINAR -> campo desabilitado e sem preço
//  - FIXO       -> comportamento normal
// ==========================================================
const inputTipoCobranca = document.getElementById('inputTipoCobranca');
const inputPreco = document.getElementById('inputPreco');
const campoPreco = document.getElementById('campoPreco');
const rotuloPreco = document.getElementById('rotuloPreco');
const asteriscoPreco = document.getElementById('asteriscoPreco');
const dicaPreco = document.getElementById('dicaPreco');

function atualizarCampoPreco() {
    const tipo = inputTipoCobranca.value;
    const aCombinar = tipo === 'A_COMBINAR';

    rotuloPreco.textContent = tipo === 'POR_HORA' ? 'Preço por hora (R$)' : 'Preço (R$)';

    // "A combinar": não há preço para preencher, então limpa e trava o campo
    inputPreco.disabled = aCombinar;
    if (aCombinar) inputPreco.value = '';

    asteriscoPreco.hidden = aCombinar; // sem asterisco quando não é obrigatório
    dicaPreco.hidden = !aCombinar;
    campoPreco.classList.toggle('desabilitado', aCombinar);
}

inputTipoCobranca.addEventListener('change', atualizarCampoPreco);
atualizarCampoPreco(); // estado inicial

// ==========================================================
// FOTO DE CAPA (opcional)
// ==========================================================
const inputFoto = document.getElementById('foto');
const preview = document.getElementById('previewFoto');
const btnRemoverFoto = document.getElementById('btnRemoverFoto');
const iconeUpload = document.getElementById('iconeUpload');
const textoUpload = document.getElementById('textoUpload');
const dicaUpload = document.getElementById('dicaUpload');

let urlPreview = null;

function limparPreview() {
    if (urlPreview) {
        URL.revokeObjectURL(urlPreview); // libera memória
        urlPreview = null;
    }
    preview.removeAttribute('src');
    preview.style.display = 'none';
    btnRemoverFoto.style.display = 'none';
    iconeUpload.style.display = '';
    textoUpload.style.display = '';
    dicaUpload.style.display = '';
    inputFoto.value = ''; // zera o arquivo selecionado
}

inputFoto.addEventListener('change', () => {
    const arquivo = inputFoto.files[0];

    if (!arquivo) {
        limparPreview();
        return;
    }

    if (!TIPOS_ACEITOS.includes(arquivo.type)) {
        alert('Selecione uma imagem JPG, PNG ou WEBP.');
        limparPreview();
        return;
    }

    if (arquivo.size > TAMANHO_MAXIMO) {
        alert('A imagem deve ter no máximo 5 MB.');
        limparPreview();
        return;
    }

    if (urlPreview) URL.revokeObjectURL(urlPreview);
    urlPreview = URL.createObjectURL(arquivo);

    preview.src = urlPreview;
    preview.style.display = 'block';
    btnRemoverFoto.style.display = 'inline-block';

    // esconde o texto/ícone padrão
    iconeUpload.style.display = 'none';
    textoUpload.style.display = 'none';
    dicaUpload.style.display = 'none';
});

btnRemoverFoto.addEventListener('click', limparPreview);

// ==========================================================
// APRESENTAÇÃO EM SLIDES (2 a 10 imagens, em ordem)
// ==========================================================
const areaSlides = document.getElementById('areaSlides');
const inputSlides = document.getElementById('inputSlides');
const gridSlides = document.getElementById('gridSlides');
const contadorSlides = document.getElementById('contadorSlides');
const erroSlides = document.getElementById('erroSlides');

// Cada item: { id, file, url } — a ordem do array é a ordem da apresentação
let slides = [];
let proximoIdSlide = 0;

function mostrarErroSlides(mensagens) {
    if (!mensagens.length) {
        erroSlides.hidden = true;
        erroSlides.textContent = '';
        return;
    }
    erroSlides.textContent = mensagens.join('\n');
    erroSlides.hidden = false;
}

function adicionarSlides(arquivos) {
    const problemas = [];

    Array.from(arquivos).forEach((arquivo) => {
        if (slides.length >= MAX_SLIDES) {
            problemas.push(`Limite de ${MAX_SLIDES} imagens atingido. "${arquivo.name}" não foi adicionada.`);
            return;
        }

        if (!TIPOS_ACEITOS.includes(arquivo.type)) {
            problemas.push(`"${arquivo.name}": use JPG, PNG ou WEBP.`);
            return;
        }

        if (arquivo.size > TAMANHO_MAXIMO) {
            problemas.push(`"${arquivo.name}": passa de 5 MB.`);
            return;
        }

        slides.push({
            id: proximoIdSlide++,
            file: arquivo,
            url: URL.createObjectURL(arquivo)
        });
    });

    mostrarErroSlides(problemas);
    renderizarSlides();
}

function removerSlide(id) {
    const indice = slides.findIndex((s) => s.id === id);
    if (indice === -1) return;

    URL.revokeObjectURL(slides[indice].url); // libera memória
    slides.splice(indice, 1);

    mostrarErroSlides([]);
    renderizarSlides();
}

function moverSlide(id, direcao) {
    const indice = slides.findIndex((s) => s.id === id);
    const destino = indice + direcao;

    if (indice === -1 || destino < 0 || destino >= slides.length) return;

    [slides[indice], slides[destino]] = [slides[destino], slides[indice]];
    renderizarSlides();

    // Mantém o foco no botão que o usuário acabou de usar (bom para teclado)
    const seletor = direcao < 0 ? '.slide-subir' : '.slide-descer';
    gridSlides.children[destino]?.querySelector(seletor)?.focus();
}

function criarBotaoSlide(classe, icone, rotulo, aoClicar, desabilitado = false) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = classe;
    botao.setAttribute('aria-label', rotulo);
    botao.title = rotulo;
    botao.disabled = desabilitado;
    botao.innerHTML = `<i class="ti ${icone}"></i>`; // ícone fixo, sem dados do usuário
    botao.addEventListener('click', aoClicar);
    return botao;
}

function renderizarSlides() {
    gridSlides.replaceChildren();

    slides.forEach((slide, indice) => {
        const item = document.createElement('li');
        item.className = 'slide-item';

        const img = document.createElement('img');
        img.src = slide.url;
        img.alt = `Slide ${indice + 1}: ${slide.file.name}`;

        const ordem = document.createElement('span');
        ordem.className = 'slide-ordem';
        ordem.textContent = indice + 1;

        const acoes = document.createElement('div');
        acoes.className = 'slide-acoes';
        acoes.append(
            criarBotaoSlide('slide-subir', 'ti-chevron-left', 'Mover para antes', () => moverSlide(slide.id, -1), indice === 0),
            criarBotaoSlide('slide-descer', 'ti-chevron-right', 'Mover para depois', () => moverSlide(slide.id, 1), indice === slides.length - 1),
            criarBotaoSlide('slide-remover', 'ti-trash', 'Remover imagem', () => removerSlide(slide.id))
        );

        item.append(img, ordem, acoes);
        gridSlides.appendChild(item);
    });

    atualizarContadorSlides();
}

function atualizarContadorSlides() {
    const total = slides.length;
    const status = contadorSlides.parentElement;

    status.classList.toggle('incompleto', total < MIN_SLIDES);
    status.classList.toggle('completo', total >= MIN_SLIDES);

    contadorSlides.textContent =
        total < MIN_SLIDES
            ? `${total} de ${MAX_SLIDES} imagens · adicione pelo menos ${MIN_SLIDES}`
            : `${total} de ${MAX_SLIDES} imagens`;
}

// Clique e teclado (Enter / Espaço) na área de upload
areaSlides.addEventListener('click', () => inputSlides.click());
areaSlides.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        inputSlides.click();
    }
});

inputSlides.addEventListener('change', () => {
    adicionarSlides(inputSlides.files);
    inputSlides.value = ''; // permite escolher o mesmo arquivo de novo depois
});

// Arrastar e soltar
['dragenter', 'dragover'].forEach((evento) => {
    areaSlides.addEventListener(evento, (e) => {
        e.preventDefault();
        areaSlides.classList.add('arrastando');
    });
});

['dragleave', 'drop'].forEach((evento) => {
    areaSlides.addEventListener(evento, (e) => {
        e.preventDefault();
        areaSlides.classList.remove('arrastando');
    });
});

areaSlides.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.length) adicionarSlides(e.dataTransfer.files);
});

// ==========================================================
// PUBLICAR
// ==========================================================
document.addEventListener('DOMContentLoaded', () => {
    const btnPublicar = document.getElementById('btnPublicar');
    const btnCancelar = document.getElementById('btnCancelar');

    if(btnPublicar){
        btnPublicar.addEventListener('click', publicarServico);
    }

    if(btnCancelar){
        btnCancelar.addEventListener('click', () => history.back());
    }

    atualizarContadorSlides();
});

function pegarValor(id){
    const elemento = document.getElementById(id);

    if(!elemento){
        console.error(`Campo com id="${id}" não foi encontrado no HTML. Verifique se o servico.html está atualizado.`);
        return '';
    }

    return elemento.value.trim();
}

async function publicarServico(){
    const btnPublicar = document.getElementById('btnPublicar');

    // campos que existem no model Servico
    const titulo = pegarValor('inputTitulo');
    const categoria = pegarValor('inputCategoria');
    const descricao = pegarValor('inputDescricao');
    const precoTexto = pegarValor('inputPreco');
    const tipoPreco = pegarValor('inputTipoCobranca');   // NOVO
    const duracaoTexto = pegarValor('inputDuracao');     // NOVO
    const arquivoCapa = inputFoto.files[0] ?? null;

    // A cidade de atendimento ainda não existe no model Servico (a região exibida
    // ao cliente vem do endereço do prestador), então ela não é enviada pra API

    // ALTERADO: o preço só é obrigatório quando o tipo NÃO é "a combinar"
    const aCombinar = tipoPreco === 'A_COMBINAR';

    if(!titulo || !categoria || !descricao || !tipoPreco){
        alert('Preencha nome do serviço, categoria, descrição e tipo de cobrança antes de publicar.');
        return;
    }

    let preco = null;

    if(!aCombinar){
        if(!precoTexto){
            alert('Informe o preço do serviço.');
            return;
        }

        preco = parseFloat(precoTexto.replace(',', '.'));

        if(isNaN(preco) || preco < 0){
            alert('Informe um preço válido.');
            return;
        }
    }

    // NOVO: duração é opcional; se preenchida, precisa ser inteiro entre 1 e 1440
    let duracao = null;

    if(duracaoTexto){
        duracao = Number(duracaoTexto);

        if(!Number.isInteger(duracao) || duracao <= 0 || duracao > DURACAO_MAXIMA_MINUTOS){
            alert(`Informe a duração em minutos (número inteiro de 1 a ${DURACAO_MAXIMA_MINUTOS}).`);
            return;
        }
    }

    if(slides.length < MIN_SLIDES){
        alert(`Adicione pelo menos ${MIN_SLIDES} imagens na apresentação do serviço.`);
        areaSlides.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }

    const token = localStorage.getItem(TOKEN_KEY);

    if(!token){
        alert('Sessão não encontrada. Faça login novamente.');
        return;
    }

    const dadosServico = new FormData();
    dadosServico.append('titulo', titulo);
    dadosServico.append('categoria', categoria);
    dadosServico.append('descricao', descricao);
    dadosServico.append('tipoPreco', tipoPreco); // NOVO

    // ALTERADO: "a combinar" não envia preço (o backend salva 0)
    if(preco !== null){
        dadosServico.append('preco', preco);
    }

    // NOVO: só envia a duração se foi preenchida
    if(duracao !== null){
        dadosServico.append('duracaoMinutos', duracao);
    }

    if(arquivoCapa){
        dadosServico.append('imagem', arquivoCapa);
    }

    // A ordem do append é a ordem dos slides no backend
    slides.forEach((slide) => dadosServico.append('slides', slide.file));

    // Evita duplo clique enviando o serviço duas vezes
    btnPublicar.disabled = true;
    const textoOriginal = btnPublicar.innerHTML;
    btnPublicar.textContent = 'Publicando...';

    try{
        const resposta = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
                // não defina 'Content-Type' aqui: o navegador monta o boundary do multipart/form-data automaticamente
            },
            body: dadosServico
        });

        if(resposta.status === 401 || resposta.status === 403){
            alert('Sessão expirada. Faça login novamente.');
            return;
        }

        if(!resposta.ok){
            // Mostra a mensagem do backend (ex.: "Envie pelo menos 2 imagens...")
            const erro = await resposta.json().catch(() => ({}));
            throw new Error(erro.mensagem || `Erro ${resposta.status} ao cadastrar serviço`);
        }

        // O alert vem antes: depois do redirecionamento ele nunca apareceria
        alert('Serviço publicado com sucesso!');
        window.location.href = 'dashboard.html';

    }catch(erro){
        console.error('Falha ao publicar serviço:', erro);
        alert(erro.message || 'Não foi possível publicar o serviço. Tente novamente.');
    }finally{
        btnPublicar.disabled = false;
        btnPublicar.innerHTML = textoOriginal;
    }
}