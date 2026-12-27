/* ==========================================================
   1. IMPORTS & CONFIG
   ========================================================== */

console.log('[script.js] Iniciando carregamento...');

import { 
    listarEncontros, 
    obterEncontroAleatorio,
    obterHistorico,
    obterPendentes,
    salvarNoHistorico,
    removerDoHistorico,
    adicionarAosPendentes,
    removerDosPendentes,
    salvarFotoPerfil,
    removerFotoPerfil,
    fazerLogout,
    escapeHtml,
    formatDate,
    sanitizarUrlExterno,
    isSupabaseConfigured,
    obterUsuario,
    observarAuth
} from '../core/data.js?v=21';

import {
    aplicarFotoPerfilNaMarca,
    restaurarMarcaPadrao,
    carregarMarcaComFoto,
    observarMarcaCompartilhada
} from '../core/brand.js?v=21';

import {
    validarSessaoAtual,
    mensagemAcessoNegado
} from '../core/auth-guard.js?v=21';

import { ehAdmin } from '../core/admin-guard.js?v=21';
import {
    ehCategoriaMusica,
    extrairVideoIdYoutube,
    criarUrlPlayerMusica,
    MENSAGEM_SEM_VIDEO
} from '../core/musica.js?v=22';

console.log('[script.js] Imports carregados');

/* ==========================================================
   2. ELEMENTOS DA PÁGINA
   ========================================================== */

/** Botões de categoria (lista viva: o admin pode criar novas categorias) */
function botoesDeCategoria() {
    return Array.from(document.querySelectorAll('.category-grid [data-cat]'));
}

const textoCategoriaSelecionada = document.getElementById("selected-label");
const mensagemDeStatus = document.getElementById("status");
const painelDeResultado = document.getElementById("result");
const botaoSurpresa = document.getElementById("surprise");
const botaoSortearNovamente = document.getElementById("again");
const botaoRecolher = document.getElementById("collapse-result");

const resultadoIcone = document.getElementById("result-icon");
const resultadoTitulo = document.getElementById("result-title");
const resultadoDescricao = document.getElementById("result-description");
const resultadoDuracao = document.getElementById("result-time");
const resultadoCusto = document.getElementById("result-cost");
const resultadoCustoLabel = document.getElementById("result-cost-label");
const resultadoMetaRight = document.getElementById("result-meta-right");
const resultadoLink = document.getElementById("result-link");
const resultadoLinkIcone = document.getElementById("result-link-icon");
const resultadoLinkTexto = document.getElementById("result-link-texto");
const resultadoLinkErro = document.getElementById("result-link-erro");
const botaoMarcar = document.getElementById("mark-btn");
const botaoPendente = document.getElementById("pending-btn");
const acoesResultado = document.getElementById("result-actions");

// Menu elements
const botaoMenu = document.getElementById("menu-btn");
const painelMenu = document.getElementById("menu-panel");
const botaoFecharMenu = document.getElementById("close-menu");
const botaoOpcoesFoto = document.getElementById("photo-options-btn");
const botaoLogout = document.getElementById("logout-btn");
const backdropMenu = painelMenu?.querySelector(".menu-backdrop");

// Modal de foto de perfil
const modalFoto = document.getElementById("photo-modal");
const modalFotoFundo = document.getElementById("photo-modal-backdrop");
const botaoFecharModalFoto = document.getElementById("photo-modal-close");
const botaoFotoPerfil = document.getElementById("profile-photo-btn");
const botaoFotoPadrao = document.getElementById("default-photo-btn");

/* ==========================================================
   3. ESTADO ATUAL DO SITE
   ========================================================== */

let categoriaSelecionada = "Todas";
let ultimoTituloSorteado = "";
let encontroAtual = null;
let encontrosCache = [];
let usuarioAtual = null;

/* ==========================================================
   4. INICIALIZAÇÃO
   ========================================================== */

async function inicializar() {
    // SEGURANÇA: valida a whitelist de e-mails ANTES de usar qualquer dado.
    // Se houver sessão com e-mail não autorizado, a sessão é encerrada
    // (signOut) e o usuário é redirecionado para a tela de login.
    const acesso = await validarSessaoAtual({
        redirecionarPara: "pages/login.html"
    });

    if (!acesso.ok) {
        console.warn('[script.js] Acesso não autorizado:', mensagemAcessoNegado());
        return;
    }

    // Carrega encontros
    await carregarEncontros();
    
    // Carrega foto de perfil salva
    await carregarFotoPerfilSalva();
    
    // Observa mudanças de autenticação
    observarAuth(async (user) => {
        usuarioAtual = user;
        if (user) {
            // Revalida a whitelist (login acabou de acontecer)
            const check = await validarSessaoAtual({
                redirecionarPara: "pages/login.html"
            });

            if (!check.ok) {
                usuarioAtual = null;
                atualizarUIAuth();
                return;
            }

            // Migra dados locais para Supabase se necessário
            const { migrarDadosLocalParaSupabase } = await import('../core/data.js?v=21');
            await migrarDadosLocalParaSupabase();
            // Recarrega foto do Supabase
            await carregarFotoPerfilSalva();
        } else {
            // Ao sair: volta à marca padrão e usa apenas a foto local
            restaurarMarcaPadrao();
            await carregarMarcaComFoto();
        }
        atualizarUIAuth();
    });
    
    // Verifica usuário atual
    usuarioAtual = await obterUsuario();
    atualizarUIAuth();
}

// Carregar encontros ao iniciar
async function carregarEncontros() {
    try {
        encontrosCache = await listarEncontros();
        sincronizarCategorias();
        atualizarMensagemDaCategoria();
    } catch (error) {
        console.error("Erro ao carregar encontros:", error);
        mensagemDeStatus.textContent = "Erro ao carregar opções. Recarregue a página.";
    }
}

/**
 * Cria os botões de filtro das categorias que ainda não existem na tela
 * (o admin pode cadastrar uma categoria nova pela área de Administração).
 * As categorias originais continuam com a ordem e o texto original.
 */
function sincronizarCategorias() {
    const grid = document.querySelector('.category-grid');
    if (!grid) return;

    const existentes = new Set(botoesDeCategoria().map((botao) => botao.dataset.cat));

    const novas = [];
    for (const encontro of encontrosCache) {
        const categoria = String(encontro?.categoria || '').trim();
        if (!categoria || existentes.has(categoria)) continue;
        existentes.add(categoria);
        novas.push(categoria);
    }

    for (const categoria of novas) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'choice';
        botao.dataset.cat = categoria;
        botao.setAttribute('aria-pressed', 'false');

        // Mesmo visual dos botões originais: a inicial da categoria no quadradinho
        const icone = document.createElement('span');
        icone.className = 'choice-icon';
        icone.setAttribute('aria-hidden', 'true');
        icone.textContent = categoria.charAt(0).toUpperCase();

        const nome = document.createElement('span');
        nome.className = 'choice-name';
        nome.textContent = categoria;

        const nota = document.createElement('span');
        nota.className = 'choice-note';
        nota.textContent = 'Categoria nova';

        botao.append(icone, nome, nota);
        botao.addEventListener('click', () => selecionarCategoria(botao));
        grid.appendChild(botao);
    }
}

console.log('[script.js] Chamando inicializar()...');
inicializar().catch(err => {
    console.error('[script.js] Erro na inicialização:', err);
    const status = document.getElementById('status');
    if (status) status.textContent = 'Erro ao inicializar: ' + err.message;
});
console.log('[script.js] inicializar() chamado (async)');

/* ==========================================================
   4. SELEÇÃO DE CATEGORIA
   ========================================================== */

function selecionarCategoria(botaoClicado) {
    const categoriaDoBotao = botaoClicado.dataset.cat;
    const clicouNaCategoriaAtiva = categoriaSelecionada === categoriaDoBotao;

    // Clicar novamente na categoria ativa remove o filtro.
    categoriaSelecionada = clicouNaCategoriaAtiva
        ? "Todas"
        : categoriaDoBotao;

    atualizarBotoesDeCategoria();
    atualizarMensagemDaCategoria();
}

function atualizarBotoesDeCategoria() {
    botoesDeCategoria().forEach((botao) => {
        const estaAtivo = botao.dataset.cat === categoriaSelecionada;

        botao.classList.toggle("active", estaAtivo);
        botao.setAttribute("aria-pressed", String(estaAtivo));
    });

    textoCategoriaSelecionada.textContent =
        categoriaSelecionada === "Todas"
            ? "Todas as opções"
            : categoriaSelecionada;
}

function atualizarMensagemDaCategoria() {
    mensagemDeStatus.textContent =
        categoriaSelecionada === "Todas"
            ? "Todas as categorias estão disponíveis."
            : `Categoria selecionada: ${categoriaSelecionada}`;
}

/* ==========================================================
   5. SORTEIO DO ENCONTRO
   ========================================================== */

async function sortearEncontro() {
    if (encontrosCache.length === 0) {
        mensagemDeStatus.textContent = "Carregando opções...";
        await carregarEncontros();
        if (encontrosCache.length === 0) return;
    }

    // Obtém histórico e pendentes atuais
    const [historico, pendentes] = await Promise.all([
        obterHistorico(),
        obterPendentes()
    ]);

    const itensExcluidos = [...historico, ...pendentes];

    const encontroSorteado = await obterEncontroAleatorio(
        categoriaSelecionada,
        itensExcluidos,
        ultimoTituloSorteado
    );

    if (!encontroSorteado) {
        mensagemDeStatus.textContent = "Não há opções disponíveis nesta categoria.";
        return;
    }

    ultimoTituloSorteado = encontroSorteado.titulo;
    exibirResultado(encontroSorteado);
}

/* ==========================================================
   6. EXIBIÇÃO DO RESULTADO
   ========================================================== */

function exibirResultado(encontro) {
    encontroAtual = encontro;
    resultadoIcone.textContent = encontro.icone;
    resultadoTitulo.textContent = escapeHtml(encontro.titulo);
    resultadoDescricao.textContent = escapeHtml(encontro.descricao);
    resultadoDuracao.textContent = encontro.duracao;

    // Limpa aviso de música sem vídeo e vínculos antigos do botão
    esconderErroDoLinkMusica();
    resultadoLink.removeAttribute("aria-label");
    resultadoLink.removeAttribute("data-sem-video");

    const ehMusica = ehCategoriaMusica(encontro.categoria);
    const linkSeguro = encontro.link && encontro.link !== "#"
        ? sanitizarUrlExterno(encontro.link)
        : "";
    const videoId = linkSeguro ? extrairVideoIdYoutube(linkSeguro) : "";

    // Handle cost vs link in the same grid position
    if (ehMusica) {
        // Músicas sempre abrem o player interno (ou avisam quando não há vídeo)
        resultadoCustoLabel.style.display = "none";
        resultadoCusto.style.display = "none";
        resultadoLinkIcone.hidden = false;
        resultadoLinkTexto.textContent = "Ouvir Música";

        if (videoId) {
            resultadoLink.href = criarUrlPlayerMusica(videoId, {
                titulo: encontro.titulo,
                descricao: encontro.descricao
            });
            resultadoLink.removeAttribute("target");
            resultadoLink.removeAttribute("rel");
            resultadoLink.setAttribute(
                "aria-label",
                `Ouvir música ${encontro.titulo} no player do site`
            );
        } else {
            resultadoLink.href = "#";
            resultadoLink.setAttribute("data-sem-video", "true");
            resultadoLink.setAttribute(
                "aria-label",
                `Ouvir música ${encontro.titulo} — vídeo do YouTube não vinculado`
            );
        }

        resultadoLink.style.display = "inline-flex";
        resultadoMetaRight.style.display = "block";
    } else if (linkSeguro) {
        // Link externo para categorias que não são de músicas
        resultadoCustoLabel.style.display = "none";
        resultadoCusto.style.display = "none";
        resultadoLinkIcone.hidden = true;
        resultadoLinkTexto.textContent = encontro.linkTexto || "Abrir link";
        resultadoLink.href = linkSeguro;
        resultadoLink.target = "_blank";
        resultadoLink.rel = "noopener noreferrer";
        resultadoLink.style.display = "inline-flex";
        resultadoMetaRight.style.display = "block";
    } else if (encontro.custo) {
        // Show cost (for other categories)
        resultadoCustoLabel.style.display = "block";
        resultadoCusto.style.display = "block";
        resultadoCusto.textContent = encontro.custo;
        resultadoLink.style.display = "none";
        resultadoMetaRight.style.display = "block";
    } else {
        // Hide both
        resultadoLink.style.display = "none";
        resultadoMetaRight.style.display = "none";
    }

    // Update buttons
    atualizarBotaoMarcar(encontro);
    atualizarBotaoPendente(encontro);

    painelDeResultado.style.display = "block";
    painelDeResultado.classList.add("show");
    mensagemDeStatus.textContent = "Encontro escolhido.";

    setTimeout(() => {
        painelDeResultado.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }, 40);
}

async function atualizarBotaoMarcar(encontro) {
    const historico = await obterHistorico();
    const jaMarcado = historico.some(item => item.titulo === encontro.titulo && item.categoria === encontro.categoria);

    if (jaMarcado) {
        botaoMarcar.textContent = encontro.categoria === "Músicas" ? "✓ Marcada como ouvida" : "✓ Marcada como feita";
        botaoMarcar.classList.add("marked");
        botaoMarcar.setAttribute("data-action", "unmark");
    } else {
        botaoMarcar.textContent = encontro.categoria === "Músicas" ? "Marcar como ouvida" : "Marcar como feita";
        botaoMarcar.classList.remove("marked");
        botaoMarcar.setAttribute("data-action", "mark");
    }
    // "flex" explícito: o CSS esconde .result-actions por padrão (sem style="" inline)
    acoesResultado.style.display = "flex";
}

async function atualizarBotaoPendente(encontro) {
    if (!botaoPendente) return;

    const pendentes = await obterPendentes();
    const jaPendente = pendentes.some(item => item.titulo === encontro.titulo && item.categoria === encontro.categoria);

    if (jaPendente) {
        botaoPendente.textContent = "Remover dos Pendentes";
        botaoPendente.classList.add("pending-active");
        botaoPendente.setAttribute("data-action", "remove-pending");
    } else {
        botaoPendente.textContent = "Marcar como Pendente";
        botaoPendente.classList.remove("pending-active");
        botaoPendente.setAttribute("data-action", "add-pending");
    }
    botaoPendente.style.display = "";
}

async function alternarMarcar() {
    if (!encontroAtual) return;

    const acao = botaoMarcar.getAttribute("data-action");

    if (acao === "mark") {
        // Add to history
        const result = await salvarNoHistorico({
            titulo: encontroAtual.titulo,
            categoria: encontroAtual.categoria,
            icone: encontroAtual.icone,
            descricao: encontroAtual.descricao,
            duracao: encontroAtual.duracao,
            custo: encontroAtual.custo || null,
            link: encontroAtual.link || null,
            linkTexto: ehCategoriaMusica(encontroAtual.categoria)
                ? "Ouvir Música"
                : (encontroAtual.linkTexto || null)
        });
        mensagemDeStatus.textContent = (encontroAtual.categoria === "Músicas" ? "Marcada como ouvida!" : "Marcada como feita!")
            + avisoSeSalvoLocal(result);
    } else {
        // Remove from history
        const historico = await obterHistorico();
        const item = historico.find(h => h.titulo === encontroAtual.titulo && h.categoria === encontroAtual.categoria);
        if (item) {
            const result = await removerDoHistorico(item.id);
            mensagemDeStatus.textContent = "Desmarcado! Voltará a aparecer nas surpresas."
                + avisoSeSalvoLocal(result);
        }
    }

    await atualizarBotaoMarcar(encontroAtual);
}

/**
 * Se o usuário está logado mas o item foi salvo só no navegador, avisa.
 * (O fallback local é NORMAL quando não há login — aí não avisa.)
 * @param {{origem?: string}} resultado
 * @returns {string}
 */
function avisoSeSalvoLocal(resultado) {
    if (!resultado || resultado.origem !== 'local') return '';
    if (!usuarioAtual) return '';
    return ' ⚠️ Salvo só neste navegador (não foi possível gravar no Supabase).';
}

async function alternarPendente() {
    if (!encontroAtual) return;

    const acao = botaoPendente.getAttribute("data-action");

    if (acao === "add-pending") {
        // Add to pending
        const result = await adicionarAosPendentes({
            titulo: encontroAtual.titulo,
            categoria: encontroAtual.categoria,
            icone: encontroAtual.icone,
            descricao: encontroAtual.descricao,
            duracao: encontroAtual.duracao,
            custo: encontroAtual.custo || null,
            link: encontroAtual.link || null,
            linkTexto: ehCategoriaMusica(encontroAtual.categoria)
                ? "Ouvir Música"
                : (encontroAtual.linkTexto || null)
        });
        if (result.jaExiste) {
            mensagemDeStatus.textContent = "Este encontro já está nos pendentes!";
        } else {
            mensagemDeStatus.textContent = "Marcado como pendente! Aparecerá no Histórico/Pendentes."
                + avisoSeSalvoLocal(result);
        }
    } else {
        // Remove from pending
        const pendentes = await obterPendentes();
        const item = pendentes.find(p => p.titulo === encontroAtual.titulo && p.categoria === encontroAtual.categoria);
        if (item) {
            const result = await removerDosPendentes(item.id);
            mensagemDeStatus.textContent = "Removido dos pendentes! Voltará a aparecer nas surpresas."
                + avisoSeSalvoLocal(result);
        }
    }

    await atualizarBotaoPendente(encontroAtual);
}

/* ==========================================================
   7. EVENTOS
   ========================================================== */

botoesDeCategoria().forEach((botao) => {
    botao.addEventListener("click", () => selecionarCategoria(botao));
});

botaoSurpresa.addEventListener("click", sortearEncontro);
botaoSortearNovamente.addEventListener("click", sortearEncontro);
botaoRecolher?.addEventListener("click", recolherResultado);
botaoMarcar?.addEventListener("click", alternarMarcar);
botaoPendente?.addEventListener("click", alternarPendente);
resultadoLink?.addEventListener("click", (event) => {
    if (resultadoLink.getAttribute("data-sem-video") === "true") {
        event.preventDefault();
        mostrarErroDoLinkMusica(MENSAGEM_SEM_VIDEO);
    }
});

/* ==========================================================
   8. MENU HAMBÚRGUER
   ========================================================== */

function alternarMenu() {
    const estaAberto = painelMenu.hasAttribute("hidden");

    if (estaAberto) {
        abrirMenu();
    } else {
        fecharMenu();
    }
}

function abrirMenu() {
    painelMenu.hidden = false;
    botaoMenu.setAttribute("aria-expanded", "true");
    atualizarOverflowBody();

    // Focus first visible menu item for accessibility
    const primeiroItem = painelMenu?.querySelector(".menu-items .menu-item:not([hidden])");
    setTimeout(() => primeiroItem?.focus(), 50);
}

function fecharMenu() {
    // Se o modal de foto estiver aberto, fecha junto
    if (modalFoto && !modalFoto.hidden) {
        fecharModalFoto(false);
    }

    painelMenu.hidden = true;
    botaoMenu.setAttribute("aria-expanded", "false");
    atualizarOverflowBody();
}

/* Impede a página de rolar por trás do menu/modal */
function atualizarOverflowBody() {
    const menuAberto = Boolean(painelMenu && !painelMenu.hidden);
    const modalAberto = Boolean(modalFoto && !modalFoto.hidden);
    document.body.style.overflow = (menuAberto || modalAberto) ? "hidden" : "";
}

/* ==========================================================
   8.1 MODAL DE FOTO DE PERFIL
   ========================================================== */

function abrirModalFoto() {
    if (!modalFoto) return;

    modalFoto.hidden = false;

    // O menu continua aberto atrás do modal, mas fica "inerte":
    // o leitor de tela e o teclado ficam restritos ao diálogo.
    painelMenu?.setAttribute("inert", "");
    painelMenu?.setAttribute("aria-hidden", "true");

    atualizarOverflowBody();
    botaoFecharModalFoto?.focus();
}

function fecharModalFoto(devolverFoco = true) {
    if (!modalFoto || modalFoto.hidden) return;

    modalFoto.hidden = true;

    painelMenu?.removeAttribute("inert");
    painelMenu?.removeAttribute("aria-hidden");

    atualizarOverflowBody();

    if (devolverFoco) {
        botaoOpcoesFoto?.focus();
    }
}

function handleModalFotoKeydown(event) {
    if (!modalFoto || modalFoto.hidden) return;

    if (event.key === "Escape") {
        event.preventDefault();
        fecharModalFoto();
        return;
    }

    // Trap focus within the modal
    if (event.key === "Tab") {
        const focusableElements = modalFoto.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (event.shiftKey && document.activeElement === firstElement) {
            event.preventDefault();
            lastElement.focus();
        } else if (!event.shiftKey && document.activeElement === lastElement) {
            event.preventDefault();
            firstElement.focus();
        }
    }
}

function handleMenuKeydown(event) {
    if (event.key === "Escape") {
        fecharMenu();
        botaoMenu.focus();
    }

    // Trap focus within menu
    if (event.key === "Tab") {
        const focusableElements = painelMenu.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (event.shiftKey && document.activeElement === firstElement) {
            event.preventDefault();
            lastElement.focus();
        } else if (!event.shiftKey && document.activeElement === lastElement) {
            event.preventDefault();
            firstElement.focus();
        }
    }
}

async function handleFotoPerfil() {
    // Fecha o modal (devolvendo o foco ao item do menu) antes do seletor de arquivos
    fecharModalFoto(true);

    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.className = "hidden-file-input";

    const limparInput = () => input.remove();

    input.addEventListener("change", async (event) => {
        const file = event.target.files[0];
        limparInput();

        if (file) {
            const reader = new FileReader();
            reader.onload = async (e) => {
                const result = await salvarFotoPerfil(e.target.result);
                if (result.url) {
                    atualizarFotoPerfil(result.url);
                    mensagemDeStatus.textContent = "Foto de perfil atualizada!"
                        + avisoSeSalvoLocal(result);
                } else {
                    mensagemDeStatus.textContent = result.error?.message || "Erro ao salvar foto.";
                }
            };
            reader.readAsDataURL(file);
        }
    });

    // Navegadores modernos avisam quando o seletor é cancelado
    input.addEventListener("cancel", limparInput);

    document.body.appendChild(input);
    input.click();
}

function atualizarFotoPerfil(fotoDataUrl) {
    aplicarFotoPerfilNaMarca(fotoDataUrl);
}

async function carregarFotoPerfilSalva() {
    await carregarMarcaComFoto();
}

/* ==========================================================
   9. RECOLHER RESULTADO
   ========================================================== */

function recolherResultado() {
    painelDeResultado.classList.remove("show");
    // Wait for animation to complete before hiding
    setTimeout(() => {
        if (!painelDeResultado.classList.contains("show")) {
            painelDeResultado.style.display = "none";
        }
    }, 280);
    mensagemDeStatus.textContent = "Resultado recolhido.";
}

function mostrarErroDoLinkMusica(mensagem) {
    if (!resultadoLinkErro) return;
    resultadoLinkErro.textContent = mensagem;
    resultadoLinkErro.hidden = false;
    resultadoLink.setAttribute("aria-describedby", "result-link-erro");
    mensagemDeStatus.textContent = mensagem;
}

function esconderErroDoLinkMusica() {
    if (!resultadoLinkErro) return;
    resultadoLinkErro.hidden = true;
    resultadoLinkErro.textContent = "";
    resultadoLink.removeAttribute("aria-describedby");
}

/* ==========================================================
   10. EVENTOS DO MENU
   ========================================================== */

botaoMenu?.addEventListener("click", alternarMenu);
botaoFecharMenu?.addEventListener("click", fecharMenu);
backdropMenu?.addEventListener("click", fecharMenu);
botaoOpcoesFoto?.addEventListener("click", abrirModalFoto);
botaoFecharModalFoto?.addEventListener("click", () => fecharModalFoto());
modalFotoFundo?.addEventListener("click", () => fecharModalFoto());
modalFoto?.addEventListener("keydown", handleModalFotoKeydown);
botaoFotoPerfil?.addEventListener("click", handleFotoPerfil);
botaoFotoPadrao?.addEventListener("click", handleFotoPadrao);
botaoLogout?.addEventListener("click", handleLogout);
painelMenu?.addEventListener("keydown", handleMenuKeydown);

// Load saved profile photo on init
carregarFotoPerfilSalva();

// Mantém a marca "R + PP" sincronizada entre abas
observarMarcaCompartilhada();

/* ==========================================================
   11. FOTO PADRÃO
   ========================================================== */

async function handleFotoPadrao() {
    await removerFotoPerfil();
    resetarFotoPerfil();
    mensagemDeStatus.textContent = "Foto padrão restaurada!";
    fecharModalFoto();
}

function resetarFotoPerfil() {
    restaurarMarcaPadrao();
}

/* ==========================================================
   11.1 SAIR DA CONTA
   ========================================================== */

async function handleLogout() {
    const resultado = await fazerLogout();
    fecharMenu();

    if (resultado?.error) {
        mensagemDeStatus.textContent = "Não foi possível sair da conta.";
    } else {
        mensagemDeStatus.textContent = "Você saiu da conta.";
    }
}

/* ==========================================================
   12. UI DE AUTENTICAÇÃO
   ========================================================== */

function atualizarUIAuth() {
    const logado = Boolean(usuarioAtual);

    // "Entrar" some quando há sessão; "Sair" aparece no lugar
    const loginBtn = document.getElementById("login-page-btn");
    const logoutBtn = document.getElementById("logout-btn");
    const userInfo = document.getElementById("user-info");

    if (loginBtn) loginBtn.hidden = logado;
    if (logoutBtn) logoutBtn.hidden = !logado;
    if (userInfo) {
        userInfo.hidden = !logado;
        userInfo.textContent = logado
            ? (usuarioAtual.user_metadata?.full_name || usuarioAtual.email || "Usuário conectado")
            : "";
    }

    // O item "Administração" só aparece para contas admin
    atualizarAcessoAdmin();

    // Mostra aviso se Supabase não configurado
    const supabaseWarning = document.getElementById("supabase-warning");
    if (supabaseWarning) {
        supabaseWarning.style.display = isSupabaseConfigured() ? "none" : "block";
    }
}

/**
 * Mostra/oculta o item "Administração" do menu.
 * A decisão vem do banco (papel = 'admin' na whitelist).
 */
async function atualizarAcessoAdmin() {
    const adminBtn = document.getElementById("admin-btn");
    if (!adminBtn) return;

    try {
        const admin = await ehAdmin();
        adminBtn.hidden = !admin;
    } catch (error) {
        console.warn('[script.js] Não foi possível verificar o perfil de admin:', error);
        adminBtn.hidden = true;
    }
}
