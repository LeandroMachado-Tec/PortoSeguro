/* ==========================================================
   HISTÓRICO - LÓGICA (Supabase + localStorage fallback)
   ========================================================== */

import { 
    obterHistorico, 
    obterPendentes, 
    removerDoHistorico,
    removerDosPendentes as removerDosPendentesData,
    moverPendenteParaHistorico,
    escapeHtml,
    sanitizarUrlExterno,
    formatDate
} from '../core/data.js?v=21';

import { carregarMarcaComFoto, observarMarcaCompartilhada } from '../core/brand.js?v=21';
import { validarSessaoAtual } from '../core/auth-guard.js?v=21';
import {
    ehCategoriaMusica,
    extrairVideoIdYoutube,
    criarUrlPlayerMusica,
    MENSAGEM_SEM_VIDEO
} from '../core/musica.js?v=22';

const botoesCategoriaHistorico = document.querySelectorAll("#history-category-grid [data-cat]");
const textoCategoriaHistorico = document.getElementById("history-selected-label");
const mensagemStatusHistorico = document.getElementById("history-status");
const listaHistorico = document.getElementById("history-list");
const secaoVazia = document.getElementById("history-empty");

let categoriaHistoricoSelecionada = "Todas";

// Usuário da sessão atual (para avisar quando o dado ficou só no navegador)
let usuarioSessaoAtual = null;

/**
 * Se o usuário está logado mas a operação foi salva só no navegador, avisa.
 * @param {{origem?: string}} resultado
 * @returns {string}
 */
function avisoSeSalvoLocal(resultado) {
    if (!resultado || resultado.origem !== 'local') return '';
    if (!usuarioSessaoAtual) return '';
    return ' ⚠️ Salvo só neste navegador (não foi possível gravar no Supabase).';
}

/* ==========================================================
   INICIALIZAÇÃO
   ========================================================== */

document.addEventListener("DOMContentLoaded", () => {
    // SEGURANÇA: encerra sessões fora da whitelist de e-mails
    validarSessaoAtual({ redirecionarPara: "login.html" }).then((acesso) => {
        if (!acesso.ok) return;

        usuarioSessaoAtual = acesso.user || null;

        carregarHistorico();
        configurarEventos();
        // Marca "R + PP" com a foto de perfil (igual em todas as páginas)
        carregarMarcaComFoto();
        observarMarcaCompartilhada();
    });
});

function configurarEventos() {
    botoesCategoriaHistorico.forEach((botao) => {
        botao.addEventListener("click", () => selecionarCategoriaHistorico(botao));
    });

    // Event delegation for pending buttons
    listaHistorico.addEventListener("click", (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;

        if (target.classList.contains("history-pending-remove-btn")) {
            removerDosPendentes(target.dataset.id);
        } else if (target.classList.contains("history-pending-mark-btn")) {
            marcarPendenteComoFeito(target.dataset.id);
        } else {
            const linkMusica = target.closest("a.history-item-link--musica");
            if (linkMusica && linkMusica.getAttribute("data-sem-video") === "true") {
                event.preventDefault();
                mostrarErroLinkMusica(linkMusica);
            }
        }
    });
}

/* ==========================================================
   CATEGORIAS
   ========================================================== */

function selecionarCategoriaHistorico(botaoClicado) {
    const categoriaDoBotao = botaoClicado.dataset.cat;
    const clicouNaCategoriaAtiva = categoriaHistoricoSelecionada === categoriaDoBotao;

    categoriaHistoricoSelecionada = clicouNaCategoriaAtiva ? "Todas" : categoriaDoBotao;

    atualizarBotoesCategoriaHistorico();
    atualizarLabelCategoriaHistorico();
    carregarHistorico();
}

function atualizarBotoesCategoriaHistorico() {
    botoesCategoriaHistorico.forEach((botao) => {
        const estaAtivo = botao.dataset.cat === categoriaHistoricoSelecionada;
        botao.classList.toggle("active", estaAtivo);
        botao.setAttribute("aria-pressed", String(estaAtivo));
    });
}

function atualizarLabelCategoriaHistorico() {
    textoCategoriaHistorico.textContent =
        categoriaHistoricoSelecionada === "Todas"
            ? "Todas as categorias"
            : categoriaHistoricoSelecionada;
}

/* ==========================================================
   HISTÓRICO
   ========================================================== */

async function carregarHistorico() {
    mensagemStatusHistorico.textContent = "Carregando...";
    
    let historicoFiltrado;
    if (categoriaHistoricoSelecionada === "Pendentes") {
        historicoFiltrado = await obterPendentes();
    } else {
        const historico = await obterHistorico();
        if (categoriaHistoricoSelecionada === "Todas") {
            historicoFiltrado = historico;
        } else {
            historicoFiltrado = historico.filter(item => item.categoria === categoriaHistoricoSelecionada);
        }
    }

    // Ordenar por data mais recente primeiro
    historicoFiltrado.sort((a, b) => new Date(b.data) - new Date(a.data));

    if (historicoFiltrado.length === 0) {
        listaHistorico.innerHTML = "";
        listaHistorico.hidden = true;
        secaoVazia.hidden = false;
        mensagemStatusHistorico.textContent = categoriaHistoricoSelecionada === "Todas"
            ? "Nenhum encontro marcado ainda."
            : categoriaHistoricoSelecionada === "Pendentes"
                ? "Nenhum encontro pendente."
                : `Nenhum encontro na categoria "${categoriaHistoricoSelecionada}".`;
        return;
    }

    secaoVazia.hidden = true;
    listaHistorico.hidden = false;
    listaHistorico.innerHTML = historicoFiltrado.map(criarItemHistorico).join("");

    // Adicionar eventos aos botões de desmarcar
    document.querySelectorAll(".history-unmark-btn").forEach((botao) => {
        botao.addEventListener("click", () => desmarcarItem(botao.dataset.id));
    });

    mensagemStatusHistorico.textContent = `${historicoFiltrado.length} encontro${historicoFiltrado.length !== 1 ? "s" : ""} encontrado${historicoFiltrado.length !== 1 ? "s" : ""}.`;
}

function criarItemHistorico(item) {
    const dataFormatada = formatDate(item.data);
    const temCusto = item.custo && item.custo !== "R$ 0";
    const ehMusica = ehCategoriaMusica(item.categoria);
    const linkSeguro = item.link ? sanitizarUrlExterno(item.link) : "";
    const videoId = linkSeguro ? extrairVideoIdYoutube(linkSeguro) : "";
    const isPendente = categoriaHistoricoSelecionada === "Pendentes";
    const itemId = item.id || `${item.titulo}|${item.categoria}`;

    let linkHtml = "";
    if (ehMusica) {
        const href = videoId
            ? criarUrlPlayerMusica(videoId, {
                titulo: item.titulo,
                descricao: item.descricao
            })
            : "#";
        const semVideo = videoId ? "" : ' data-sem-video="true"';
        const rotulo = videoId
            ? "Ouvir Música no player do site"
            : "Ouvir Música — vídeo do YouTube não vinculado";
        linkHtml = `
            <a href="${escapeHtml(href)}" class="history-item-link history-item-link--musica"${semVideo} aria-label="${rotulo}">
                Ouvir Música
            </a>
        `;
    } else if (linkSeguro) {
        linkHtml = `
            <a href="${escapeHtml(linkSeguro)}" target="_blank" rel="noopener noreferrer" class="history-item-link">
                ${escapeHtml(item.linkTexto || "Abrir link")}
            </a>
        `;
    }

    // For pending items, show different buttons
    let botoesHtml = "";
    if (isPendente) {
        const isMusica = item.categoria === "Músicas";
        const btnMarcarTexto = isMusica ? "Marcar como ouvida" : "Marcar como feita";
        botoesHtml = `
            <div class="history-item-actions">
                <button type="button" class="history-pending-remove-btn" data-id="${escapeHtml(itemId)}">
                    Remover dos Pendentes
                </button>
                <button type="button" class="history-pending-mark-btn" data-id="${escapeHtml(itemId)}">
                    ${btnMarcarTexto}
                </button>
            </div>
        `;
    } else {
        botoesHtml = `
            <div class="history-item-actions">
                <button type="button" class="history-unmark-btn" data-id="${escapeHtml(itemId)}">
                    Desmarcar
                </button>
            </div>
        `;
    }

    return `
        <article class="history-item" data-id="${escapeHtml(itemId)}">
            <div class="history-item-header">
                <div class="history-item-icon" aria-hidden="true">${escapeHtml(item.icone)}</div>
                <div class="history-item-content">
                    <h3 class="history-item-title">${escapeHtml(item.titulo)}</h3>
                    <span class="history-item-category">${escapeHtml(item.categoria)}</span>
                </div>
            </div>

            <div class="history-item-meta">
                <div class="history-item-meta-item">
                    <span class="history-item-meta-label">Data:</span>
                    <span class="history-item-meta-value">${dataFormatada}</span>
                </div>
                <div class="history-item-meta-item">
                    <span class="history-item-meta-label">Duração:</span>
                    <span class="history-item-meta-value">${escapeHtml(item.duracao)}</span>
                </div>
                ${temCusto ? `
                <div class="history-item-meta-item">
                    <span class="history-item-meta-label">Custo:</span>
                    <span class="history-item-meta-value">${escapeHtml(item.custo)}</span>
                </div>
                ` : ""}
            </div>

            ${linkHtml}

            ${botoesHtml}
        </article>
    `;
}

function mostrarErroLinkMusica(link) {
    const artigo = link.closest(".history-item");
    if (!artigo) return;

    let erro = artigo.querySelector(".history-item-erro");
    if (!erro) {
        erro = document.createElement("p");
        erro.className = "history-item-erro";
        erro.setAttribute("role", "alert");
        const acoes = artigo.querySelector(".history-item-actions");
        artigo.insertBefore(erro, acoes);
    }

    erro.textContent = MENSAGEM_SEM_VIDEO;
    erro.hidden = false;
    mensagemStatusHistorico.textContent = MENSAGEM_SEM_VIDEO;
}

async function desmarcarItem(itemId) {
    const result = await removerDoHistorico(itemId);
    carregarHistorico();
    mensagemStatusHistorico.textContent = "Desmarcado! Voltará a aparecer nas surpresas."
        + avisoSeSalvoLocal(result);
}

async function removerDosPendentes(itemId) {
    const result = await removerDosPendentesData(itemId);
    carregarHistorico();
    mensagemStatusHistorico.textContent = "Removido dos pendentes! Voltará a aparecer nas surpresas."
        + avisoSeSalvoLocal(result);
}

async function marcarPendenteComoFeito(itemId) {
    const pendentes = await obterPendentes();
    const item = pendentes.find(p => (p.id || `${p.titulo}|${p.categoria}`) === itemId);
    
    if (item) {
        const result = await moverPendenteParaHistorico(item);
        carregarHistorico();
        const isMusica = item.categoria === "Músicas";
        mensagemStatusHistorico.textContent = (isMusica ? "Marcada como ouvida!" : "Marcada como feita!")
            + avisoSeSalvoLocal(result);
    }
}