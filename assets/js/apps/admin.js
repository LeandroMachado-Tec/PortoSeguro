/* ==========================================================
   ADMIN - Área de administração (somente contas admin)
   ==========================================================
   A tela funciona como um "launcher": cada app tem o seu
   próprio ícone e abre a sua própria tela.

   Apps:
     - Tipos de Encontro: criar/editar/excluir os tipos (categorias)
                          e escolher quais campos cada tipo libera
     - Encontros:         adicionar/editar/excluir os encontros — o formulário
                          mostra só os campos do tipo escolhido
     - Poemas:            adicionar/excluir poemas

   A segurança real está no banco (RLS + public.is_admin()).
   Aqui o front-end apenas esconde a área para quem não é admin.
   ========================================================== */

import { carregarMarcaComFoto, observarMarcaCompartilhada } from '../core/brand.js?v=21';
import { validarAcessoAdmin } from '../core/admin-guard.js?v=21';
import {
    listarEncontrosAdmin,
    criarEncontroAdmin,
    atualizarEncontroAdmin,
    removerEncontroAdmin,
    listarPoemasAdmin,
    criarPoemaAdmin,
    removerPoemaAdmin,
    traduzirErroAdmin,
    listarTipos,
    salvarTipo,
    removerTipo,
    renomearCategoriaDosEncontros,
    normalizarCampos,
    todosOsCampos,
    tiposDerivadosDeEncontros,
    CAMPOS_TIPO
} from './admin-data.js?v=22';

// Marca "R + PP" compartilhada
carregarMarcaComFoto();
observarMarcaCompartilhada();

/* ==========================================================
   1. LANÇADOR DE APPS
   ========================================================== */

const APPS = {
    tipos: { nome: 'Tipos de Encontro', icone: '🧩' },
    encontros: { nome: 'Encontros', icone: '💌' },
    poemas: { nome: 'Poemas', icone: '🌌' }
};

const bloqueado = document.getElementById('admin-bloqueado');
const bloqueadoMsg = document.getElementById('admin-bloqueado-msg');
const bloqueadoLogin = document.getElementById('admin-bloqueio-login');

const intro = document.getElementById('admin-intro');
const lancador = document.getElementById('admin-lancador');
const appAberto = document.getElementById('admin-app-aberto');
const appTitulo = document.getElementById('admin-app-titulo');
const appTituloTexto = document.getElementById('admin-app-titulo-texto');
const appTituloIcone = document.getElementById('admin-app-titulo-icone');
const appVoltar = document.getElementById('admin-app-voltar');
const appTiles = Array.from(document.querySelectorAll('.admin-app-tile'));
const appViews = Array.from(document.querySelectorAll('.admin-app-view'));

let appAtual = null;
let tileDeOrigem = null;

/** URL base da página (sem hash de app) */
const URL_LANCADOR = location.pathname + location.search;

/** Abre a tela de um app */
function abrirApp(chave, opcoes = {}) {
    const { focar = true, origem = null } = opcoes;
    const app = APPS[chave];
    if (!app) return;

    if (origem) tileDeOrigem = origem;

    appAtual = chave;

    intro.hidden = true;
    lancador.hidden = true;
    appAberto.hidden = false;

    appTituloTexto.textContent = app.nome;
    appTituloIcone.textContent = app.icone;

    appViews.forEach((visao) => {
        visao.hidden = visao.id !== `admin-view-${chave}`;
    });

    if (chave === 'tipos') carregarTipos();
    if (chave === 'encontros') carregarEncontros();
    if (chave === 'poemas') carregarPoemas();

    if (focar) appTitulo.focus();
}

/** Volta para a tela do lançador */
function fecharApp(opcoes = {}) {
    const { focar = true } = opcoes;

    const focoEstavaNoApp = appAberto.contains(document.activeElement);

    appAtual = null;
    intro.hidden = false;
    lancador.hidden = false;
    appAberto.hidden = true;
    appViews.forEach((visao) => { visao.hidden = true; });

    if (focar && tileDeOrigem && (focoEstavaNoApp || document.activeElement === document.body)) {
        tileDeOrigem.focus();
    }
}

/**
 * Botão "Administração" (voltar) e tecla Esc.
 * Se o app foi aberto nesta sessão, volta pelo histórico do navegador.
 */
function voltarAoLancador() {
    if (history.state && history.state.app && history.state.app === appAtual) {
        history.back();
        return;
    }

    history.replaceState(null, '', URL_LANCADOR);
    fecharApp({ focar: true });
}

appTiles.forEach((tile) => {
    tile.addEventListener('click', () => {
        const chave = tile.dataset.app;
        if (!APPS[chave]) return;

        history.replaceState({ app: null }, '', URL_LANCADOR);
        history.pushState({ app: chave }, '', `#${chave}`);

        abrirApp(chave, { focar: true, origem: tile });
    });
});

appVoltar?.addEventListener('click', voltarAoLancador);

/** Mantém a tela em sincronia com a URL (hash) e com o botão "voltar" */
function sincronizarTela() {
    const chave = (location.hash || '').replace(/^#/, '');

    if (APPS[chave]) {
        abrirApp(chave, { focar: false });
    } else {
        fecharApp({ focar: true });
    }
}

window.addEventListener('popstate', sincronizarTela);
window.addEventListener('hashchange', sincronizarTela);

/* ==========================================================
   2. AVISOS (status acessível + toast visual)
   ========================================================== */

const adminToast = document.getElementById('admin-toast');
const adminToastTexto = document.getElementById('admin-toast-texto');
const adminToastIcone = document.querySelector('.admin-toast-icone');

let adminToastTimer = null;

/**
 * Mostra o selo visual de confirmação (barra do app).
 * @param {string} mensagem
 * @param {string} estado - '' (ok) ou 'erro'
 */
function mostrarToast(mensagem, estado = '') {
    if (!adminToast) return;

    if (adminToastTexto) adminToastTexto.textContent = mensagem;
    if (adminToastIcone) adminToastIcone.textContent = estado === 'erro' ? '!' : '✓';

    adminToast.classList.remove('is-erro');
    if (estado) adminToast.classList.add(`is-${estado}`);

    // Reinicia a transição de entrada (força o recálculo de estilo)
    adminToast.classList.remove('is-visible');
    adminToast.hidden = false;
    void adminToast.offsetWidth;
    adminToast.classList.add('is-visible');

    // Cancela qualquer ocultação pendente (inclusive a do fade-out anterior)
    if (adminToastTimer) {
        clearTimeout(adminToastTimer);
        adminToastTimer = null;
    }

    adminToastTimer = setTimeout(() => {
        adminToast.classList.remove('is-visible');

        adminToastTimer = setTimeout(() => {
            adminToast.hidden = true;
            adminToastTimer = null;
        }, 220);
    }, 2600);
}

/**
 * Atualiza a região de status (role="status") de um app.
 * @param {HTMLElement|null} elemento
 * @param {string} texto
 * @param {string} estado - '', 'ok', 'erro', 'salvando'
 */
function definirStatus(elemento, texto, estado = '') {
    if (!elemento) return;

    elemento.textContent = texto;
    elemento.classList.remove('is-ok', 'is-erro', 'is-salvando');
    if (estado) elemento.classList.add(`is-${estado}`);
}

/* ==========================================================
   3. APP: ENCONTROS
   ========================================================== */

const elEncontro = {
    form: document.getElementById('admin-encontro-form'),
    categoria: document.getElementById('admin-encontro-categoria'),
    tipoTexto: document.getElementById('admin-encontro-tipo-texto'),
    dicaTipo: document.getElementById('admin-encontro-dica-tipo'),
    icone: document.getElementById('admin-encontro-icone'),
    titulo: document.getElementById('admin-encontro-titulo'),
    descricao: document.getElementById('admin-encontro-descricao'),
    duracao: document.getElementById('admin-encontro-duracao'),
    custo: document.getElementById('admin-encontro-custo'),
    link: document.getElementById('admin-encontro-link'),
    linkTexto: document.getElementById('admin-encontro-link-texto'),
    cancelar: document.getElementById('admin-encontro-cancelar'),
    status: document.getElementById('admin-encontro-status'),
    busca: document.getElementById('admin-encontros-busca'),
    lista: document.getElementById('admin-encontros-lista'),
    vazio: document.getElementById('admin-encontros-vazio'),
    contador: document.getElementById('admin-encontros-contador')
};

let encontros = [];
let encontroParaExcluir = null;
let encontroEmEdicao = null;

/** Texto do botão principal do form de encontros */
function rotuloBotaoEncontro() {
    const botao = elEncontro.form?.querySelector('button[type="submit"]');
    if (!botao) return;

    botao.textContent = '';

    const icone = document.createElement('span');
    icone.setAttribute('aria-hidden', 'true');
    icone.textContent = encontroEmEdicao ? '💾' : '＋';

    const texto = document.createElement('span');
    texto.textContent = encontroEmEdicao ? 'Salvar alterações' : 'Adicionar encontro';

    botao.append(icone, texto);
}

/** Valor da opção "criar novo tipo" no combobox */
const OPCAO_NOVO_TIPO = '__novo_tipo__';

/** Contêineres dos campos que dependem do tipo */
const CAMPOS_ENCONTRO = {
    duracao: document.getElementById('admin-campo-duracao'),
    custo: document.getElementById('admin-campo-custo'),
    link: document.getElementById('admin-campo-link'),
    link_texto: document.getElementById('admin-campo-link-texto')
};

/**
 * Mostra/esconde os campos conforme o tipo escolhido.
 * - Tipo novo: TODOS os campos ficam liberados.
 * - Tipo existente: só os campos marcados no tipo.
 */
function aplicarCamposDoTipo() {
    const opcao = elEncontro.categoria?.value || '';
    const ehNovo = !encontroEmEdicao && opcao === OPCAO_NOVO_TIPO;

    if (elEncontro.tipoTexto) {
        elEncontro.tipoTexto.hidden = !ehNovo;
        if (!ehNovo) elEncontro.tipoTexto.value = '';
    }

    const tipo = ehNovo ? null : tipos.find((item) => item.nome === opcao);
    const campos = ehNovo ? todosOsCampos() : normalizarCampos(tipo?.campos);

    Object.entries(CAMPOS_ENCONTRO).forEach(([chave, elemento]) => {
        if (elemento) elemento.hidden = !campos[chave];
    });

    if (elEncontro.dicaTipo) {
        elEncontro.dicaTipo.textContent = ehNovo
            ? 'Tipo novo: todos os campos ficam liberados. Ele é criado junto com o encontro.'
            : (tipo
                ? `Campos do tipo “${tipo.nome}”.`
                : 'Os campos do formulário seguem o tipo escolhido.');
    }
}

/** Preenche o combobox com os tipos cadastrados */
function preencherCategorias(valorSelecionado = elEncontro.categoria?.value || '') {
    if (!elEncontro.categoria) return;

    elEncontro.categoria.textContent = '';

    if (tipos.length === 0 && !valorSelecionado) {
        const opcao = document.createElement('option');
        opcao.value = '';
        opcao.textContent = 'Nenhum tipo cadastrado ainda';
        elEncontro.categoria.appendChild(opcao);
        return;
    }

    const nomes = new Set(tipos.map((tipo) => tipo.nome));

    tipos.forEach((tipo) => {
        const opcao = document.createElement('option');
        opcao.value = tipo.nome;
        opcao.textContent = `${tipo.icone || '✨'} ${tipo.nome}`;
        elEncontro.categoria.appendChild(opcao);
    });

    // Categoria do encontro em edição que não está mais na lista de tipos
    if (valorSelecionado && !nomes.has(valorSelecionado)) {
        const opcaoAtual = document.createElement('option');
        opcaoAtual.value = valorSelecionado;
        opcaoAtual.textContent = valorSelecionado;
        elEncontro.categoria.appendChild(opcaoAtual);
        nomes.add(valorSelecionado);
    }

    // Opção para criar um tipo novo (com todos os campos liberados).
    // Ao editar um encontro, a categoria precisa ser um tipo existente.
    const opcaoNova = document.createElement('option');
    opcaoNova.value = OPCAO_NOVO_TIPO;
    opcaoNova.textContent = '➕ Criar um tipo novo…';
    opcaoNova.disabled = Boolean(encontroEmEdicao);
    elEncontro.categoria.appendChild(opcaoNova);

    elEncontro.categoria.value = nomes.has(valorSelecionado)
        ? valorSelecionado
        : (tipos[0]?.nome || '');
}

/** Renderiza a lista de encontros */
function renderizarEncontros() {
    if (!elEncontro.lista) return;

    const termo = (elEncontro.busca?.value || '').trim().toLowerCase();

    const filtrados = termo
        ? encontros.filter((encontro) =>
            `${encontro.titulo || ''} ${encontro.categoria || ''}`
                .toLowerCase()
                .includes(termo)
        )
        : encontros;

    elEncontro.lista.textContent = '';
    encontroParaExcluir = null;

    filtrados.forEach((encontro) => {
        const item = document.createElement('li');
        item.className = 'admin-item';

        const icone = document.createElement('span');
        icone.className = 'admin-item-icone';
        icone.setAttribute('aria-hidden', 'true');
        icone.textContent = encontro.icone || '💌';

        const corpo = document.createElement('span');
        corpo.className = 'admin-item-corpo';

        const titulo = document.createElement('span');
        titulo.className = 'admin-item-titulo';
        titulo.textContent = encontro.titulo || '(sem título)';

        const meta = document.createElement('span');
        meta.className = 'admin-item-meta';
        meta.textContent = [
            encontro.categoria,
            encontro.duracao,
            encontro.custo
        ].filter(Boolean).join(' · ');

        corpo.append(titulo, meta);

        const acoes = document.createElement('span');
        acoes.className = 'admin-item-acoes';

        const botaoEditar = document.createElement('button');
        botaoEditar.type = 'button';
        botaoEditar.className = 'admin-btn admin-btn--pequeno';
        botaoEditar.textContent = 'Editar';
        botaoEditar.setAttribute('aria-label', `Editar o encontro ${encontro.titulo || '(sem título)'}`);
        botaoEditar.addEventListener('click', () => editarEncontro(encontro));

        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'admin-btn admin-btn--perigo admin-btn--pequeno';
        botao.textContent = 'Excluir';
        botao.setAttribute('aria-label', `Excluir o encontro ${encontro.titulo || '(sem título)'}`);
        botao.addEventListener('click', () => confirmarExclusaoEncontro(encontro, botao));

        acoes.append(botaoEditar, botao);

        item.append(icone, corpo, acoes);
        elEncontro.lista.appendChild(item);
    });

    if (elEncontro.vazio) {
        elEncontro.vazio.hidden = filtrados.length > 0;
    }

    if (elEncontro.contador) {
        elEncontro.contador.textContent = String(encontros.length);
        elEncontro.contador.hidden = encontros.length === 0;
    }
}

/** Preenche o formulário para editar um encontro */
function editarEncontro(encontro) {
    if (!elEncontro.form) return;

    encontroEmEdicao = encontro;

    preencherCategorias(encontro.categoria || '');

    if (elEncontro.icone) elEncontro.icone.value = encontro.icone || '';
    if (elEncontro.titulo) elEncontro.titulo.value = encontro.titulo || '';
    if (elEncontro.descricao) elEncontro.descricao.value = encontro.descricao || '';
    if (elEncontro.duracao) elEncontro.duracao.value = encontro.duracao || '';
    if (elEncontro.custo) elEncontro.custo.value = encontro.custo || '';
    if (elEncontro.link) elEncontro.link.value = encontro.link || '';
    if (elEncontro.linkTexto) {
        elEncontro.linkTexto.value = encontro.link_texto ?? encontro.linkTexto ?? '';
    }

    aplicarCamposDoTipo();

    if (elEncontro.cancelar) elEncontro.cancelar.hidden = false;
    rotuloBotaoEncontro();

    definirStatus(
        elEncontro.status,
        `Editando o encontro “${encontro.titulo || '(sem título)'}”.`,
        ''
    );

    renderizarEncontros();

    elEncontro.titulo?.focus();
    elEncontro.titulo?.scrollIntoView({ block: 'center' });
}

/** Volta o formulário para o modo "adicionar" */
function cancelarEdicaoEncontro() {
    encontroEmEdicao = null;

    elEncontro.form?.reset();
    preencherCategorias();
    aplicarCamposDoTipo();

    if (elEncontro.cancelar) elEncontro.cancelar.hidden = true;
    rotuloBotaoEncontro();

    definirStatus(
        elEncontro.status,
        'Preencha os campos e clique em “Adicionar encontro”.',
        ''
    );

    renderizarEncontros();
}

/** Exclusão em dois passos (evita apagar sem querer) */
function confirmarExclusaoEncontro(encontro, botao) {
    if (encontroParaExcluir === encontro.id) {
        excluirEncontro(encontro);
        return;
    }

    encontroParaExcluir = encontro.id;
    botao.textContent = 'Tem certeza?';
    botao.classList.add('is-confirmando');

    setTimeout(() => {
        if (encontroParaExcluir !== encontro.id) return;
        encontroParaExcluir = null;
        botao.textContent = 'Excluir';
        botao.classList.remove('is-confirmando');
    }, 4000);
}

/** Carrega os encontros do banco */
async function carregarEncontros() {
    if (!elEncontro.lista) return;

    definirStatus(elEncontro.status, 'Carregando os encontros...', 'salvando');

    try {
        encontros = await listarEncontrosAdmin();
        await carregarTipos();
        preencherCategorias();
        aplicarCamposDoTipo();
        renderizarEncontros();
        definirStatus(elEncontro.status, `${encontros.length} encontro(s) no site.`, '');
    } catch (error) {
        encontros = [];
        preencherCategorias();
        aplicarCamposDoTipo();
        renderizarEncontros();
        definirStatus(elEncontro.status, traduzirErroAdmin(error), 'erro');
    }
}

/** Salva um encontro (novo ou editando) */
async function salvarEncontro(evento) {
    evento.preventDefault();

    if (!elEncontro.form) return;

    const editando = Boolean(encontroEmEdicao);
    const titulo = (elEncontro.titulo?.value || '').trim();
    const opcao = elEncontro.categoria?.value || '';
    const ehNovoTipo = !editando && opcao === OPCAO_NOVO_TIPO;

    const tipo = ehNovoTipo ? null : tipos.find((item) => item.nome === opcao);
    const categoria = ehNovoTipo
        ? (elEncontro.tipoTexto?.value || '').trim()
        : (editando
            ? (opcao === OPCAO_NOVO_TIPO ? '' : opcao.trim())
            : (tipo?.nome || '').trim());

    if (!titulo) {
        definirStatus(elEncontro.status, 'Escreva o título do encontro.', 'erro');
        elEncontro.titulo?.focus();
        return;
    }

    if (!categoria) {
        definirStatus(
            elEncontro.status,
            ehNovoTipo ? 'Escreva o nome do novo tipo de encontro.' : 'Escolha o tipo do encontro.',
            'erro'
        );
        (ehNovoTipo ? elEncontro.tipoTexto : elEncontro.categoria)?.focus();
        return;
    }

    const botao = elEncontro.form.querySelector('button[type="submit"]');
    if (botao) botao.disabled = true;

    definirStatus(elEncontro.status, 'Salvando o encontro...', 'salvando');

    // Campos liberados: do tipo escolhido (ou todos, se for um tipo novo)
    const campos = ehNovoTipo ? todosOsCampos() : normalizarCampos(tipo?.campos);

    const dados = {
        categoria,
        icone: elEncontro.icone?.value || (tipo?.icone || ''),
        titulo,
        descricao: elEncontro.descricao?.value || '',
        duracao: campos.duracao ? (elEncontro.duracao?.value || '') : '',
        custo: campos.custo ? (elEncontro.custo?.value || '') : '',
        link: campos.link ? (elEncontro.link?.value || '') : '',
        linkTexto: campos.link_texto ? (elEncontro.linkTexto?.value || '') : ''
    };

    try {
        // Tipo novo: cria o tipo junto (com TODOS os campos liberados)
        if (ehNovoTipo) {
            const jaExiste = tipos.some((item) => item.nome.toLowerCase() === categoria.toLowerCase());

            if (!jaExiste) {
                await salvarTipo({
                    nome: categoria,
                    icone: elEncontro.icone?.value || '✨',
                    descricao: '',
                    campos: todosOsCampos()
                });
            }
        }

        if (editando) {
            await atualizarEncontroAdmin(encontroEmEdicao.id, dados);
            cancelarEdicaoEncontro();
        } else {
            await criarEncontroAdmin(dados);
            elEncontro.form.reset();
        }

        await carregarEncontros();
        if (editando) {
            definirStatus(elEncontro.status, `“${titulo}” foi atualizado.`, 'ok');
            mostrarToast('Encontro atualizado');
        } else {
            definirStatus(elEncontro.status, `“${titulo}” foi adicionado ao site.`, 'ok');
            mostrarToast('Encontro adicionado');
        }
    } catch (error) {
        definirStatus(elEncontro.status, traduzirErroAdmin(error), 'erro');
        mostrarToast('Não foi possível salvar', 'erro');
    } finally {
        if (botao) botao.disabled = false;
    }
}

/** Exclui um encontro */
async function excluirEncontro(encontro) {
    definirStatus(elEncontro.status, 'Excluindo o encontro...', 'salvando');

    try {
        await removerEncontroAdmin(encontro.id);

        // Se o encontro excluído estava sendo editado, sai do modo edição
        if (encontroEmEdicao?.id === encontro.id) {
            cancelarEdicaoEncontro();
        }

        await carregarEncontros();
        definirStatus(elEncontro.status, `“${encontro.titulo || 'Encontro'}” foi excluído.`, 'ok');
        mostrarToast('Encontro excluído');
    } catch (error) {
        definirStatus(elEncontro.status, traduzirErroAdmin(error), 'erro');
        mostrarToast('Não foi possível excluir', 'erro');
    }
}

elEncontro.form?.addEventListener('submit', salvarEncontro);
elEncontro.busca?.addEventListener('input', renderizarEncontros);
elEncontro.cancelar?.addEventListener('click', cancelarEdicaoEncontro);
rotuloBotaoEncontro();

elEncontro.categoria?.addEventListener('change', () => {
    aplicarCamposDoTipo();

    if (elEncontro.categoria.value === OPCAO_NOVO_TIPO) {
        elEncontro.tipoTexto?.focus();
    }
});

/* ==========================================================
   3.1 APP: TIPOS DE ENCONTRO
   ========================================================== */

const elTipo = {
    form: document.getElementById('admin-tipo-form'),
    nome: document.getElementById('admin-tipo-nome'),
    icone: document.getElementById('admin-tipo-icone'),
    descricao: document.getElementById('admin-tipo-descricao'),
    campos: {
        duracao: document.getElementById('admin-tipo-campo-duracao'),
        custo: document.getElementById('admin-tipo-campo-custo'),
        link: document.getElementById('admin-tipo-campo-link'),
        link_texto: document.getElementById('admin-tipo-campo-link-texto')
    },
    botaoSubmit: null,
    cancelar: document.getElementById('admin-tipo-cancelar'),
    status: document.getElementById('admin-tipo-status'),
    busca: document.getElementById('admin-tipos-busca'),
    lista: document.getElementById('admin-tipos-lista'),
    vazio: document.getElementById('admin-tipos-vazio'),
    contador: document.getElementById('admin-tipos-contador')
};

let tipos = [];
let tipoParaExcluir = null;
let tipoEmEdicao = null;

/** Texto do botão principal do form de tipos */
function rotuloBotaoTipo() {
    const botao = elTipo.form?.querySelector('button[type="submit"]');
    if (!botao) return;

    botao.textContent = '';

    const icone = document.createElement('span');
    icone.setAttribute('aria-hidden', 'true');
    icone.textContent = tipoEmEdicao ? '💾' : '＋';

    const texto = document.createElement('span');
    texto.textContent = tipoEmEdicao ? 'Salvar alterações' : 'Adicionar tipo';

    botao.append(icone, texto);
}

/** Carrega os tipos de encontro */
async function carregarTipos() {
    try {
        tipos = await listarTipos();
    } catch (error) {
        // Fallback: enquanto a tabela `encontro_tipos` não existir no banco,
        // os tipos vêm dos encontros que já estão no site.
        const msg = String(error?.message || '').toLowerCase();
        const semTabela = msg.includes('could not find the table') ||
            msg.includes('does not exist') ||
            msg.includes('pgrst205');

        tipos = semTabela ? tiposDerivadosDeEncontros(encontros) : [];

        if (elTipo.status) {
            definirStatus(
                elTipo.status,
                semTabela
                    ? 'A tabela de tipos ainda não existe no banco (rode supabase/admin.sql). Mostrando os tipos dos encontros.'
                    : traduzirErroAdmin(error),
                semTabela ? 'salvando' : 'erro'
            );
        }
    }

    renderizarTipos();

    if (elTipo.contador) {
        elTipo.contador.textContent = String(tipos.length);
        elTipo.contador.hidden = tipos.length === 0;
    }
}

/** Renderiza a lista de tipos */
function renderizarTipos() {
    if (!elTipo.lista) return;

    const termo = (elTipo.busca?.value || '').trim().toLowerCase();

    const filtrados = termo
        ? tipos.filter((tipo) => `${tipo.nome} ${tipo.descricao || ''}`.toLowerCase().includes(termo))
        : tipos;

    elTipo.lista.textContent = '';
    tipoParaExcluir = null;

    filtrados.forEach((tipo) => {
        const item = document.createElement('li');
        item.className = 'admin-item';

        const icone = document.createElement('span');
        icone.className = 'admin-item-icone';
        icone.setAttribute('aria-hidden', 'true');
        icone.textContent = tipo.icone || '✨';

        const corpo = document.createElement('span');
        corpo.className = 'admin-item-corpo';

        const titulo = document.createElement('span');
        titulo.className = 'admin-item-titulo';
        titulo.textContent = tipo.nome;

        const liberados = CAMPOS_TIPO
            .filter((campo) => tipo.campos?.[campo.chave])
            .map((campo) => campo.rotulo);

        const meta = document.createElement('span');
        meta.className = 'admin-item-meta';
        meta.textContent = [
            tipo.descricao || '',
            liberados.length ? `campos: ${liberados.join(', ')}` : 'sem campos extras',
            // Tipo "derivado" = veio dos encontros, não do banco (SQL ainda não rodou)
            tipo.derivado ? 'só leitura (rode o supabase/admin.sql)' : ''
        ].filter(Boolean).join(' · ');

        corpo.append(titulo, meta);

        const acoes = document.createElement('span');
        acoes.className = 'admin-item-acoes';

        const botaoEditar = document.createElement('button');
        botaoEditar.type = 'button';
        botaoEditar.className = 'admin-btn admin-btn--pequeno';
        botaoEditar.textContent = 'Editar';
        botaoEditar.setAttribute('aria-label', `Editar o tipo ${tipo.nome}`);
        botaoEditar.disabled = Boolean(tipo.derivado);
        botaoEditar.addEventListener('click', () => editarTipo(tipo));

        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'admin-btn admin-btn--perigo admin-btn--pequeno';
        botao.textContent = 'Excluir';
        botao.setAttribute('aria-label', `Excluir o tipo ${tipo.nome}`);
        botao.disabled = Boolean(tipo.derivado);
        botao.addEventListener('click', () => confirmarExclusaoTipo(tipo, botao));

        acoes.append(botaoEditar, botao);

        item.append(icone, corpo, acoes);
        elTipo.lista.appendChild(item);
    });

    if (elTipo.vazio) {
        elTipo.vazio.hidden = filtrados.length > 0;
    }
}

/** Preenche o formulário para editar um tipo */
function editarTipo(tipo) {
    tipoEmEdicao = tipo;

    if (elTipo.nome) elTipo.nome.value = tipo.nome || '';
    if (elTipo.icone) elTipo.icone.value = tipo.icone || '';
    if (elTipo.descricao) elTipo.descricao.value = tipo.descricao || '';

    Object.entries(elTipo.campos).forEach(([chave, caixa]) => {
        if (caixa) caixa.checked = tipo.campos?.[chave] !== false;
    });

    if (elTipo.cancelar) elTipo.cancelar.hidden = false;
    rotuloBotaoTipo();

    definirStatus(elTipo.status, `Editando o tipo “${tipo.nome}”.`, '');
    elTipo.nome?.focus();
    elTipo.nome?.scrollIntoView({ block: 'center' });
}

/** Volta o formulário para o modo "adicionar" */
function cancelarEdicaoTipo() {
    tipoEmEdicao = null;

    elTipo.form?.reset();
    Object.values(elTipo.campos).forEach((caixa) => {
        if (caixa) caixa.checked = true;
    });

    if (elTipo.cancelar) elTipo.cancelar.hidden = true;
    rotuloBotaoTipo();

    definirStatus(elTipo.status, 'Preencha os campos e clique em “Adicionar tipo”.', '');
}

/** Exclusão em dois passos */
function confirmarExclusaoTipo(tipo, botao) {
    if (tipoParaExcluir === tipo.id) {
        excluirTipo(tipo);
        return;
    }

    tipoParaExcluir = tipo.id;
    botao.textContent = 'Tem certeza?';
    botao.classList.add('is-confirmando');

    setTimeout(() => {
        if (tipoParaExcluir !== tipo.id) return;
        tipoParaExcluir = null;
        botao.textContent = 'Excluir';
        botao.classList.remove('is-confirmando');
    }, 4000);
}

/** Salva (cria ou edita) um tipo */
async function salvarTipoForm(evento) {
    evento.preventDefault();

    if (!elTipo.form) return;

    const nome = (elTipo.nome?.value || '').trim();

    if (!nome) {
        definirStatus(elTipo.status, 'Escreva o nome do tipo.', 'erro');
        elTipo.nome?.focus();
        return;
    }

    const campos = {};
    Object.entries(elTipo.campos).forEach(([chave, caixa]) => {
        campos[chave] = Boolean(caixa?.checked);
    });

    const botao = elTipo.form.querySelector('button[type="submit"]');
    if (botao) botao.disabled = true;

    definirStatus(elTipo.status, 'Salvando o tipo...', 'salvando');

    const nomeAntigo = tipoEmEdicao?.nome || null;

    try {
        await salvarTipo({
            id: tipoEmEdicao?.id || null,
            nome,
            icone: elTipo.icone?.value || '',
            descricao: elTipo.descricao?.value || '',
            campos
        });

        // Renomeou? Atualiza a categoria dos encontros que usam o tipo
        if (nomeAntigo && nomeAntigo !== nome) {
            const atualizados = await renomearCategoriaDosEncontros(nomeAntigo, nome);
            definirStatus(elTipo.status, `“${nome}” salvo — ${atualizados} encontro(s) atualizado(s).`, 'ok');
        } else {
            definirStatus(elTipo.status, `“${nome}” foi salvo.`, 'ok');
        }

        mostrarToast(tipoEmEdicao ? 'Tipo atualizado' : 'Tipo criado');

        cancelarEdicaoTipo();
        await carregarTipos();
        await carregarEncontros();
    } catch (error) {
        definirStatus(elTipo.status, traduzirErroAdmin(error), 'erro');
        mostrarToast('Não foi possível salvar', 'erro');
    } finally {
        if (botao) botao.disabled = false;
    }
}

/** Exclui um tipo */
async function excluirTipo(tipo) {
    definirStatus(elTipo.status, 'Excluindo o tipo...', 'salvando');

    // Quantos encontros ainda usam este tipo?
    const afetados = encontros.filter((item) => item.categoria === tipo.nome).length;

    try {
        await removerTipo(tipo.id);
        await carregarTipos();
        await carregarEncontros();

        if (afetados > 0) {
            definirStatus(
                elTipo.status,
                `O tipo “${tipo.nome}” foi excluído, mas ${afetados} encontro(s) continuam com essa categoria. Exclua esses encontros ou crie um tipo com o mesmo nome.`,
                'erro'
            );
            mostrarToast('Tipo excluído — há encontros com essa categoria', 'erro');
        } else {
            definirStatus(elTipo.status, `O tipo “${tipo.nome}” foi excluído.`, 'ok');
            mostrarToast('Tipo excluído');
        }
    } catch (error) {
        definirStatus(elTipo.status, traduzirErroAdmin(error), 'erro');
        mostrarToast('Não foi possível excluir', 'erro');
    }
}

elTipo.form?.addEventListener('submit', salvarTipoForm);
elTipo.busca?.addEventListener('input', renderizarTipos);
elTipo.cancelar?.addEventListener('click', cancelarEdicaoTipo);
rotuloBotaoTipo();

/* ==========================================================
   4. APP: POEMAS
   ========================================================== */

const elPoema = {
    form: document.getElementById('admin-poema-form'),
    titulo: document.getElementById('admin-poema-titulo'),
    texto: document.getElementById('admin-poema-texto'),
    frase: document.getElementById('admin-poema-frase'),
    status: document.getElementById('admin-poema-status'),
    busca: document.getElementById('admin-poemas-busca'),
    lista: document.getElementById('admin-poemas-lista'),
    vazio: document.getElementById('admin-poemas-vazio'),
    contador: document.getElementById('admin-poemas-contador')
};

let poemas = [];
let poemaParaExcluir = null;

/** Renderiza a lista de poemas */
function renderizarPoemas() {
    if (!elPoema.lista) return;

    const termo = (elPoema.busca?.value || '').trim().toLowerCase();

    const filtrados = termo
        ? poemas.filter((poema) => String(poema.titulo || '').toLowerCase().includes(termo))
        : poemas;

    elPoema.lista.textContent = '';
    poemaParaExcluir = null;

    filtrados.forEach((poema) => {
        const item = document.createElement('li');
        item.className = 'admin-item';

        const icone = document.createElement('span');
        icone.className = 'admin-item-icone';
        icone.setAttribute('aria-hidden', 'true');
        icone.textContent = '🌌';

        const corpo = document.createElement('span');
        corpo.className = 'admin-item-corpo';

        const titulo = document.createElement('span');
        titulo.className = 'admin-item-titulo';
        titulo.textContent = poema.titulo || '(sem título)';

        const versos = Array.isArray(poema.texto) ? poema.texto.length : 0;
        const meta = document.createElement('span');
        meta.className = 'admin-item-meta';
        meta.textContent = `${versos} verso(s)`;

        corpo.append(titulo, meta);

        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'admin-btn admin-btn--perigo admin-btn--pequeno';
        botao.textContent = 'Excluir';
        botao.setAttribute('aria-label', `Excluir o poema ${poema.titulo || '(sem título)'}`);
        botao.addEventListener('click', () => confirmarExclusaoPoema(poema, botao));

        item.append(icone, corpo, botao);
        elPoema.lista.appendChild(item);
    });

    if (elPoema.vazio) {
        elPoema.vazio.hidden = filtrados.length > 0;
    }

    if (elPoema.contador) {
        elPoema.contador.textContent = String(poemas.length);
        elPoema.contador.hidden = poemas.length === 0;
    }
}

/** Exclusão em dois passos */
function confirmarExclusaoPoema(poema, botao) {
    if (poemaParaExcluir === poema.id) {
        excluirPoema(poema);
        return;
    }

    poemaParaExcluir = poema.id;
    botao.textContent = 'Tem certeza?';
    botao.classList.add('is-confirmando');

    setTimeout(() => {
        if (poemaParaExcluir !== poema.id) return;
        poemaParaExcluir = null;
        botao.textContent = 'Excluir';
        botao.classList.remove('is-confirmando');
    }, 4000);
}

/** Carrega os poemas do banco */
async function carregarPoemas() {
    if (!elPoema.lista) return;

    definirStatus(elPoema.status, 'Carregando os poemas...', 'salvando');

    try {
        poemas = await listarPoemasAdmin();
        renderizarPoemas();
        definirStatus(elPoema.status, `${poemas.length} poema(s) no site.`, '');
    } catch (error) {
        poemas = [];
        renderizarPoemas();
        definirStatus(elPoema.status, traduzirErroAdmin(error), 'erro');
    }
}

/** Salva um novo poema */
async function salvarPoema(evento) {
    evento.preventDefault();

    if (!elPoema.form) return;

    const titulo = (elPoema.titulo?.value || '').trim();
    const texto = (elPoema.texto?.value || '').trim();

    if (!titulo) {
        definirStatus(elPoema.status, 'Escreva o título do poema.', 'erro');
        elPoema.titulo?.focus();
        return;
    }

    if (!texto) {
        definirStatus(elPoema.status, 'Escreva o texto do poema (um verso por linha).', 'erro');
        elPoema.texto?.focus();
        return;
    }

    const botao = elPoema.form.querySelector('button[type="submit"]');
    if (botao) botao.disabled = true;

    definirStatus(elPoema.status, 'Salvando o poema...', 'salvando');

    try {
        await criarPoemaAdmin({
            titulo,
            texto,
            fraseFinal: elPoema.frase?.value || ''
        });

        elPoema.form.reset();

        await carregarPoemas();
        definirStatus(elPoema.status, `“${titulo}” foi adicionado ao site.`, 'ok');
        mostrarToast('Poema adicionado');
    } catch (error) {
        definirStatus(elPoema.status, traduzirErroAdmin(error), 'erro');
        mostrarToast('Não foi possível salvar', 'erro');
    } finally {
        if (botao) botao.disabled = false;
    }
}

/** Exclui um poema */
async function excluirPoema(poema) {
    definirStatus(elPoema.status, 'Excluindo o poema...', 'salvando');

    try {
        await removerPoemaAdmin(poema.id);
        await carregarPoemas();
        definirStatus(elPoema.status, `“${poema.titulo || 'Poema'}” foi excluído.`, 'ok');
        mostrarToast('Poema excluído');
    } catch (error) {
        definirStatus(elPoema.status, traduzirErroAdmin(error), 'erro');
        mostrarToast('Não foi possível excluir', 'erro');
    }
}

elPoema.form?.addEventListener('submit', salvarPoema);
elPoema.busca?.addEventListener('input', renderizarPoemas);

/* ==========================================================
   5. INICIALIZAÇÃO (trava de acesso)
   ========================================================== */

function mostrarBloqueio(mensagem, mostrarLogin) {
    if (bloqueado) bloqueado.hidden = false;
    if (bloqueadoMsg) bloqueadoMsg.textContent = mensagem;
    if (bloqueadoLogin) bloqueadoLogin.hidden = !mostrarLogin;

    intro.hidden = true;
    lancador.hidden = true;
    appAberto.hidden = true;

    document.getElementById('admin-bloqueio-titulo')?.focus();
}

function mostrarAreaAdmin() {
    if (bloqueado) bloqueado.hidden = true;
    intro.hidden = false;
    lancador.hidden = false;

    // Pré-carrega as listas (dados públicos) para o contador dos ícones
    carregarEncontros();
    carregarPoemas();
}

async function iniciar() {
    const acesso = await validarAcessoAdmin();

    if (!acesso.ok) {
        mostrarBloqueio(acesso.mensagem, acesso.motivo === 'sem-sessao');
        return;
    }

    mostrarAreaAdmin();
    sincronizarTela();
}

iniciar().catch((erro) => {
    console.error('[admin.js] Erro na inicialização:', erro);
    mostrarBloqueio('Não foi possível verificar o acesso agora. Tente de novo em instantes.', false);
});
