/* ==========================================================
   HISTÓRICO - LÓGICA
   ========================================================== */

const botoesCategoriaHistorico = document.querySelectorAll("#history-category-grid [data-cat]");
const textoCategoriaHistorico = document.getElementById("history-selected-label");
const mensagemStatusHistorico = document.getElementById("history-status");
const listaHistorico = document.getElementById("history-list");
const secaoVazia = document.getElementById("history-empty");

let categoriaHistoricoSelecionada = "Todas";

/* ==========================================================
   PENDENTES STORAGE
   ========================================================== */

function obterPendentes() {
    try {
        return JSON.parse(localStorage.getItem("pendentesEncontros") || "[]");
    } catch {
        return [];
    }
}

function salvarPendentes(pendentes) {
    localStorage.setItem("pendentesEncontros", JSON.stringify(pendentes));
}

/* ==========================================================
   INICIALIZAÇÃO
   ========================================================== */

document.addEventListener("DOMContentLoaded", () => {
    carregarHistorico();
    configurarEventos();
});

function configurarEventos() {
    botoesCategoriaHistorico.forEach((botao) => {
        botao.addEventListener("click", () => selecionarCategoriaHistorico(botao));
    });

    // Event delegation for pending buttons
    listaHistorico.addEventListener("click", (event) => {
        const target = event.target;
        if (target.classList.contains("history-pending-remove-btn")) {
            removerDosPendentes(target.dataset.titulo, target.dataset.categoria);
        } else if (target.classList.contains("history-pending-mark-btn")) {
            marcarPendenteComoFeito(
                target.dataset.titulo,
                target.dataset.categoria,
                target.dataset.icone,
                target.dataset.descricao,
                target.dataset.duracao,
                target.dataset.custo,
                target.dataset.link,
                target.dataset.linkTexto
            );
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

function obterHistorico() {
    try {
        return JSON.parse(localStorage.getItem("historicoEncontros") || "[]");
    } catch {
        return [];
    }
}

function filtrarHistorico(historico) {
    if (categoriaHistoricoSelecionada === "Todas") {
        return historico;
    }
    if (categoriaHistoricoSelecionada === "Pendentes") {
        return obterPendentes();
    }
    return historico.filter(item => item.categoria === categoriaHistoricoSelecionada);
}

function carregarHistorico() {
    let historicoFiltrado;
    if (categoriaHistoricoSelecionada === "Pendentes") {
        historicoFiltrado = obterPendentes();
    } else {
        const historico = obterHistorico();
        historicoFiltrado = filtrarHistorico(historico);
    }

    // Ordenar por data mais recente primeiro
    historicoFiltrado.sort((a, b) => new Date(b.data) - new Date(a.data));

    if (historicoFiltrado.length === 0) {
        listaHistorico.innerHTML = "";
        listaHistorico.hidden = true;
        secaoVazia.hidden = false;
        mensagemStatusHistorico.textContent = categoriaHistoricoSelecionada === "Todas"
            ? "Nenhum encontro marcado ainda."
            : `Nenhum encontro na categoria "${categoriaHistoricoSelecionada}".`;
        return;
    }

    secaoVazia.hidden = true;
    listaHistorico.hidden = false;
    listaHistorico.innerHTML = historicoFiltrado.map(criarItemHistorico).join("");

    // Adicionar eventos aos botões de desmarcar
    document.querySelectorAll(".history-unmark-btn").forEach((botao) => {
        botao.addEventListener("click", () => desmarcarItem(botao.dataset.titulo, botao.dataset.categoria));
    });

    mensagemStatusHistorico.textContent = `${historicoFiltrado.length} encontro${historicoFiltrado.length !== 1 ? "s" : ""} encontrado${historicoFiltrado.length !== 1 ? "s" : ""}.`;
}

function criarItemHistorico(item) {
    const dataFormatada = formatarData(item.data);
    const temCusto = item.custo && item.custo !== "R$ 0";
    const temLink = item.link;
    const isPendente = categoriaHistoricoSelecionada === "Pendentes";

    // For pending items, show different buttons
    let botoesHtml = "";
    if (isPendente) {
        const isMusica = item.categoria === "Músicas";
                const btnMarcarTexto = isMusica ? "Marcar como ouvida" : "Marcar como feita";
        botoesHtml = `
            <div class="history-item-actions">
                <button type="button" class="history-pending-remove-btn" data-titulo="${escapeHtml(item.titulo)}" data-categoria="${escapeHtml(item.categoria)}">
                    Remover dos Pendentes
                </button>
                <button type="button" class="history-pending-mark-btn" data-titulo="${escapeHtml(item.titulo)}" data-categoria="${escapeHtml(item.categoria)}" data-icone="${escapeHtml(item.icone)}" data-descricao="${escapeHtml(item.descricao)}" data-duracao="${escapeHtml(item.duracao)}" data-custo="${escapeHtml(item.custo || "")}" data-link="${escapeHtml(item.link || "")}" data-link-texto="${escapeHtml(item.linkTexto || "")}">
                    ${btnMarcarTexto}
                </button>
            </div>
        `;
    } else {
        botoesHtml = `
            <div class="history-item-actions">
                <button type="button" class="history-unmark-btn" data-titulo="${escapeHtml(item.titulo)}" data-categoria="${escapeHtml(item.categoria)}">
                    Desmarcar
                </button>
            </div>
        `;
    }

    return `
        <article class="history-item" data-titulo="${escapeHtml(item.titulo)}" data-categoria="${escapeHtml(item.categoria)}">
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

            ${temLink ? `
            <a href="${escapeHtml(item.link)}" target="_blank" rel="noopener noreferrer" class="history-item-link">
                ${escapeHtml(item.linkTexto || "Abrir link")}
            </a>
            ` : ""}

            ${botoesHtml}
        </article>
    `;
}

function desmarcarItem(titulo, categoria) {
    const historico = obterHistorico();
    const index = historico.findIndex(item => item.titulo === titulo && item.categoria === categoria);

    if (index !== -1) {
        historico.splice(index, 1);
        localStorage.setItem("historicoEncontros", JSON.stringify(historico));
        carregarHistorico();
        mensagemStatusHistorico.textContent = "Desmarcado! Voltará a aparecer nas surpresas.";
    }
}

function removerDosPendentes(titulo, categoria) {
    const pendentes = obterPendentes();
    const index = pendentes.findIndex(item => item.titulo === titulo && item.categoria === categoria);

    if (index !== -1) {
        pendentes.splice(index, 1);
        salvarPendentes(pendentes);
        carregarHistorico();
        mensagemStatusHistorico.textContent = "Removido dos pendentes! Voltará a aparecer nas surpresas.";
    }
}

function marcarPendenteComoFeito(titulo, categoria, icone, descricao, duracao, custo, link, linkTexto) {
    const pendentes = obterPendentes();
    const index = pendentes.findIndex(item => item.titulo === titulo && item.categoria === categoria);

    if (index !== -1) {
        const item = pendentes[index];
        // Remove from pending
        pendentes.splice(index, 1);
        salvarPendentes(pendentes);

        // Add to history
        const historico = obterHistorico();
        historico.push({
            titulo: item.titulo,
            categoria: item.categoria,
            icone: item.icone,
            descricao: item.descricao,
            duracao: item.duracao,
            custo: item.custo || null,
            link: item.link || null,
            linkTexto: item.linkTexto || null,
            data: new Date().toISOString()
        });
        localStorage.setItem("historicoEncontros", JSON.stringify(historico));

        carregarHistorico();
        const isMusica = categoria === "Músicas";
        mensagemStatusHistorico.textContent = isMusica ? "Marcada como ouvida!" : "Marcada como feita!";
    }
}

function formatarData(dataISO) {
    const data = new Date(dataISO);
    return data.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}