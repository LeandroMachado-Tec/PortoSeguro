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
    escapeHtml,
    formatDate,
    isSupabaseConfigured,
    obterUsuario,
    observarAuth
} from './data.js';

import {
    aplicarFotoPerfilNaMarca,
    restaurarMarcaPadrao,
    carregarMarcaComFoto,
    observarMarcaCompartilhada
} from './brand.js';

console.log('[script.js] Imports carregados');

/* ==========================================================
   2. ELEMENTOS DA PÁGINA
   ========================================================== */

const botoesDeCategoria = document.querySelectorAll("[data-cat]");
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
const botaoMarcar = document.getElementById("mark-btn");
const botaoPendente = document.getElementById("pending-btn");
const acoesResultado = document.getElementById("result-actions");

// Menu elements
const botaoMenu = document.getElementById("menu-btn");
const painelMenu = document.getElementById("menu-panel");
const botaoFecharMenu = document.getElementById("close-menu");
const botaoFotoPerfil = document.getElementById("profile-photo-btn");
const botaoFotoPadrao = document.getElementById("default-photo-btn");
const backdropMenu = painelMenu?.querySelector(".menu-backdrop");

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
    // Carrega encontros
    await carregarEncontros();
    
    // Carrega foto de perfil salva
    await carregarFotoPerfilSalva();
    
    // Observa mudanças de autenticação
    observarAuth(async (user) => {
        usuarioAtual = user;
        if (user) {
            // Migra dados locais para Supabase se necessário
            const { migrarDadosLocalParaSupabase } = await import('./data.js');
            await migrarDadosLocalParaSupabase();
            // Recarrega foto do Supabase
            await carregarFotoPerfilSalva();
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
        atualizarMensagemDaCategoria();
    } catch (error) {
        console.error("Erro ao carregar encontros:", error);
        mensagemDeStatus.textContent = "Erro ao carregar opções. Recarregue a página.";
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
    botoesDeCategoria.forEach((botao) => {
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

    // Handle cost vs link in the same grid position
    if (encontro.link) {
        // Show link (for Músicas category)
        resultadoCustoLabel.style.display = "none";
        resultadoCusto.style.display = "none";
        resultadoLink.href = encontro.link;
        resultadoLink.textContent = encontro.linkTexto || "Abrir link";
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
    acoesResultado.style.display = "";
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
        await salvarNoHistorico({
            titulo: encontroAtual.titulo,
            categoria: encontroAtual.categoria,
            icone: encontroAtual.icone,
            descricao: encontroAtual.descricao,
            duracao: encontroAtual.duracao,
            custo: encontroAtual.custo || null,
            link: encontroAtual.link || null,
            linkTexto: encontroAtual.linkTexto || null
        });
        mensagemDeStatus.textContent = encontroAtual.categoria === "Músicas" ? "Marcada como ouvida!" : "Marcada como feita!";
    } else {
        // Remove from history
        const historico = await obterHistorico();
        const item = historico.find(h => h.titulo === encontroAtual.titulo && h.categoria === encontroAtual.categoria);
        if (item) {
            await removerDoHistorico(item.id);
            mensagemDeStatus.textContent = "Desmarcado! Voltará a aparecer nas surpresas.";
        }
    }

    await atualizarBotaoMarcar(encontroAtual);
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
            linkTexto: encontroAtual.linkTexto || null
        });
        if (result.jaExiste) {
            mensagemDeStatus.textContent = "Este encontro já está nos pendentes!";
        } else {
            mensagemDeStatus.textContent = "Marcado como pendente! Aparecerá no Histórico/Pendentes.";
        }
    } else {
        // Remove from pending
        const pendentes = await obterPendentes();
        const item = pendentes.find(p => p.titulo === encontroAtual.titulo && p.categoria === encontroAtual.categoria);
        if (item) {
            await removerDosPendentes(item.id);
            mensagemDeStatus.textContent = "Removido dos pendentes! Voltará a aparecer nas surpresas.";
        }
    }

    await atualizarBotaoPendente(encontroAtual);
}

/* ==========================================================
   7. EVENTOS
   ========================================================== */

botoesDeCategoria.forEach((botao) => {
    botao.addEventListener("click", () => selecionarCategoria(botao));
});

botaoSurpresa.addEventListener("click", sortearEncontro);
botaoSortearNovamente.addEventListener("click", sortearEncontro);
botaoRecolher?.addEventListener("click", recolherResultado);
botaoMarcar?.addEventListener("click", alternarMarcar);
botaoPendente?.addEventListener("click", alternarPendente);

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
    document.body.style.overflow = "hidden";

    // Focus first menu item for accessibility
    setTimeout(() => botaoFotoPerfil?.focus(), 50);
}

function fecharMenu() {
    painelMenu.hidden = true;
    botaoMenu.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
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
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.style.display = "none";

    input.addEventListener("change", async (event) => {
        const file = event.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = async (e) => {
                const result = await salvarFotoPerfil(e.target.result);
                if (result.url) {
                    atualizarFotoPerfil(result.url);
                    mensagemDeStatus.textContent = "Foto de perfil atualizada!";
                } else {
                    mensagemDeStatus.textContent = "Erro ao salvar foto.";
                }
            };
            reader.readAsDataURL(file);
        }
    });

    document.body.appendChild(input);
    input.click();
    document.body.removeChild(input);
    fecharMenu();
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

/* ==========================================================
   10. EVENTOS DO MENU
   ========================================================== */

botaoMenu?.addEventListener("click", alternarMenu);
botaoFecharMenu?.addEventListener("click", fecharMenu);
backdropMenu?.addEventListener("click", fecharMenu);
botaoFotoPerfil?.addEventListener("click", handleFotoPerfil);
botaoFotoPadrao?.addEventListener("click", handleFotoPadrao);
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
    fecharMenu();
}

function resetarFotoPerfil() {
    restaurarMarcaPadrao();
}

/* ==========================================================
   12. UI DE AUTENTICAÇÃO
   ========================================================== */

function atualizarUIAuth() {
    // Mostra aviso se Supabase não configurado (para páginas que tenham o elemento)
    const supabaseWarning = document.getElementById("supabase-warning");
    if (supabaseWarning) {
        supabaseWarning.style.display = isSupabaseConfigured() ? "none" : "block";
    }
}
