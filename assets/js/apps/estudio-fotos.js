/* ==========================================================
   ESTÚDIO DE FOTOS - controlador da página
   ==========================================================
   Liga as duas áreas do estúdio (Editar foto e Criar colagem):
   abas, avisos (toast), diálogos de exportação e confirmação,
   carregamento, arrastar-e-soltar, atalhos de teclado, gaveta
   de ferramentas no celular e aviso ao sair com alterações.

   Nenhuma imagem sai do dispositivo: só passamos por aqui
   os utilitários de interface.
   ========================================================== */

import { criarAreaEditar } from './estudio-editar.js?v=21';
import { criarAreaColagem } from './estudio-colagem.js?v=21';
import { baixarCanvas } from './estudio-comum.js?v=21';
import { carregarMarcaComFoto, observarMarcaCompartilhada } from '../core/brand.js?v=21';
import { validarSessaoAtual } from '../core/auth-guard.js?v=21';

// Marca "R + PP" compartilhada
carregarMarcaComFoto();
observarMarcaCompartilhada();

// SEGURANÇA: encerra sessões fora da whitelist de e-mails
validarSessaoAtual({ redirecionarPara: 'Login.html' });

/* ==========================================================
   1. ELEMENTOS
   ========================================================== */

const abas = [
    { chave: 'editar', botao: document.getElementById('aba-editar'), painel: document.getElementById('panel-editar') },
    { chave: 'colagem', botao: document.getElementById('aba-colagem'), painel: document.getElementById('panel-colagem') }
];

const toast = document.getElementById('estudio-toast');
const toastIcone = document.getElementById('estudio-toast-icone');
const toastTexto = document.getElementById('estudio-toast-texto');

const carregando = document.getElementById('estudio-carregando');
const carregandoTexto = document.getElementById('estudio-carregando-texto');

const exportDialogo = document.getElementById('export-dialogo');
const exportQualidadeLinha = document.getElementById('export-qualidade-linha');
const exportTamanhoLinha = document.getElementById('export-tamanho-linha');
const exportQualidade = document.getElementById('export-qualidade');
const valExportQualidade = document.getElementById('val-export-qualidade');
const exportTamanho = document.getElementById('export-tamanho');
const exportCancelar = document.getElementById('export-cancelar');
const exportConfirmar = document.getElementById('export-confirmar');
const radiosFormato = Array.from(document.querySelectorAll('input[name="export-formato"]'));

const confirmDialogo = document.getElementById('confirm-dialogo');
const confirmTitulo = document.getElementById('confirm-titulo');
const confirmTexto = document.getElementById('confirm-texto');
const confirmPrimario = document.getElementById('confirm-primario');
const confirmSecundario = document.getElementById('confirm-secundario');

const btnAbrirFerramentas = document.getElementById('abrir-ferramentas');
const sheetBackdrop = document.getElementById('sheet-backdrop');

/* ==========================================================
   2. TOAST DE AVISOS
   ========================================================== */

let toastTemporizador = null;
let toastOcultacao = null;

function aviso(texto, tipo = 'ok') {
    if (!texto) return;

    clearTimeout(toastTemporizador);
    clearTimeout(toastOcultacao);

    toast.hidden = false;
    toast.classList.toggle('is-erro', tipo === 'erro');
    toastIcone.textContent = tipo === 'erro' ? '!' : '✓';
    toastTexto.textContent = texto;

    requestAnimationFrame(() => {
        requestAnimationFrame(() => toast.classList.add('is-visible'));
    });

    toastTemporizador = setTimeout(() => {
        toast.classList.remove('is-visible');
        toastOcultacao = setTimeout(() => {
            toast.hidden = true;
        }, 260);
    }, tipo === 'erro' ? 5200 : 3000);
}

/* ==========================================================
   3. CARREGANDO
   ========================================================== */

function mostrarCarregando(texto) {
    if (texto) {
        carregandoTexto.textContent = texto;
        carregando.hidden = false;
    } else {
        carregando.hidden = true;
    }
}

/* ==========================================================
   4. DIÁLOGOS (confirmação + exportação)
   ========================================================== */

let confirmResolver = null;
let exportResolver = null;
let focoAnterior = null;

function guardarFoco() {
    focoAnterior = document.activeElement;
}

function devolverFoco() {
    if (focoAnterior && typeof focoAnterior.focus === 'function') {
        focoAnterior.focus();
    }
    focoAnterior = null;
}

/** Prende o Tab dentro de um diálogo aberto */
function prenderFoco(evento, caixa) {
    if (evento.key !== 'Tab') return;

    const focaveis = Array.from(caixa.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter((el) => el.getClientRects().length > 0);

    if (!focaveis.length) return;

    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];

    if (evento.shiftKey && document.activeElement === primeiro) {
        evento.preventDefault();
        ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primeiro.focus();
    }
}

function confirmar({ titulo, texto, primario, secundario }) {
    return new Promise((resolve) => {
        confirmResolver = resolve;
        confirmTitulo.textContent = titulo || 'Tem certeza?';
        confirmTexto.textContent = texto || '';
        confirmPrimario.textContent = primario || 'Confirmar';
        confirmSecundario.textContent = secundario || 'Cancelar';

        guardarFoco();
        confirmDialogo.hidden = false;
        confirmPrimario.focus();
    });
}

function resolverConfirmacao(valor) {
    if (!confirmResolver) return;
    const resolver = confirmResolver;
    confirmResolver = null;
    confirmDialogo.hidden = true;
    devolverFoco();
    resolver(valor);
}

confirmPrimario.addEventListener('click', () => resolverConfirmacao(true));
confirmSecundario.addEventListener('click', () => resolverConfirmacao(false));
confirmDialogo.querySelector('[data-confirmo-cancelar]')
    .addEventListener('click', () => resolverConfirmacao(false));
confirmDialogo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') {
        evento.stopPropagation();
        resolverConfirmacao(false);
        return;
    }
    prenderFoco(evento, confirmDialogo);
});

function abrirExportacao({ permitirTamanho = false } = {}) {
    return new Promise((resolve) => {
        exportResolver = resolve;

        const radioPng = radiosFormato.find((r) => r.value === 'png');
        if (radioPng) radioPng.checked = true;
        exportQualidadeLinha.hidden = true;
        exportTamanhoLinha.hidden = !permitirTamanho;
        exportQualidade.value = '90';
        valExportQualidade.textContent = '90%';

        guardarFoco();
        exportDialogo.hidden = false;
        if (radioPng) radioPng.focus();
    });
}

function resolverExportacao(valor) {
    if (!exportResolver) return;
    const resolver = exportResolver;
    exportResolver = null;
    exportDialogo.hidden = true;
    devolverFoco();
    resolver(valor);
}

radiosFormato.forEach((radio) => {
    radio.addEventListener('change', () => {
        if (radio.checked) exportQualidadeLinha.hidden = radio.value !== 'jpeg';
    });
});

exportQualidade.addEventListener('input', () => {
    valExportQualidade.textContent = `${exportQualidade.value}%`;
});

exportCancelar.addEventListener('click', () => resolverExportacao(null));
exportDialogo.querySelector('[data-dialogo-cancelar]')
    .addEventListener('click', () => resolverExportacao(null));
exportDialogo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') {
        evento.stopPropagation();
        resolverExportacao(null);
        return;
    }
    prenderFoco(evento, exportDialogo);
});

exportConfirmar.addEventListener('click', () => {
    const formato = (radiosFormato.find((r) => r.checked) || {}).value || 'png';
    resolverExportacao({
        formato,
        qualidade: Number(exportQualidade.value) / 100,
        tamanho: exportTamanhoLinha.hidden ? undefined : Number(exportTamanho.value)
    });
});

/* ==========================================================
   5. CONTEXTO PASSADO PARA AS ÁREAS
   ========================================================== */

async function exportar(gerar, { nome = 'imagem', permitirTamanho = false } = {}) {
    const config = await abrirExportacao({ permitirTamanho });
    if (!config) return false;

    mostrarCarregando('Preparando o arquivo…');

    try {
        const canvas = await gerar(config.tamanho);
        if (!canvas || !canvas.width || !canvas.height) {
            throw new Error('Não foi possível gerar a imagem.');
        }
        await baixarCanvas(canvas, {
            formato: config.formato,
            qualidade: config.qualidade,
            nome
        });
        return true;
    } catch (erro) {
        aviso(erro && erro.message ? erro.message : 'Falha ao exportar a imagem.', 'erro');
        return false;
    } finally {
        mostrarCarregando(null);
    }
}

const areas = {};
let abaAtiva = 'editar';

const contexto = {
    aviso,
    confirmar,
    mostrarCarregando,
    exportar,
    atualizarChrome() {
        const area = areas[abaAtiva];
        if (area) area.atualizarBotoes();
    }
};

areas.editar = criarAreaEditar(contexto);
areas.colagem = criarAreaColagem(contexto);

function areaAtual() {
    return areas[abaAtiva];
}

/* ==========================================================
   6. ABAS PRINCIPAIS
   ========================================================== */

function painelDaArea(chave) {
    return chave === 'editar'
        ? document.getElementById('painel-editar')
        : document.getElementById('painel-colagem');
}

function trocarAba(chave, { focar = false } = {}) {
    if (chave === abaAtiva) return;

    const anterior = areaAtual();
    if (anterior) anterior.aoDesativar();

    fecharSheet();

    abaAtiva = chave;

    abas.forEach((aba) => {
        const ativa = aba.chave === chave;
        aba.painel.hidden = !ativa;
        aba.botao.setAttribute('aria-selected', ativa ? 'true' : 'false');
        aba.botao.tabIndex = ativa ? 0 : -1;
        aba.botao.classList.toggle('is-ativa', ativa);
    });

    const area = areaAtual();
    if (area) {
        area.aoAtivar();
        area.atualizarBotoes();
    }

    if (focar) {
        const aba = abas.find((a) => a.chave === chave);
        if (aba) aba.botao.focus();
    }
}

abas.forEach((aba, indice) => {
    aba.botao.addEventListener('click', () => trocarAba(aba.chave));

    aba.botao.addEventListener('keydown', (evento) => {
        let nova = null;
        if (evento.key === 'ArrowRight') nova = abas[(indice + 1) % abas.length];
        else if (evento.key === 'ArrowLeft') nova = abas[(indice - 1 + abas.length) % abas.length];
        else if (evento.key === 'Home') nova = abas[0];
        else if (evento.key === 'End') nova = abas[abas.length - 1];

        if (nova) {
            evento.preventDefault();
            trocarAba(nova.chave, { focar: true });
        }
    });
});

/* ==========================================================
   7. AÇÕES (desfazer, refazer, baixar…)
   ========================================================== */

document.addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-acao]');
    if (!botao || botao.disabled) return;

    const area = areaAtual();
    if (area) area.acao(botao.dataset.acao);
});

/* ==========================================================
   8. GAVETA DE FERRAMENTAS (CELULAR)
   ========================================================== */

function sheetAberto() {
    return Boolean(document.querySelector('.estudio-painel.is-aberto'));
}

function abrirSheet() {
    const painel = painelDaArea(abaAtiva);

    // getClientRects cobre o caso "display:none" (offsetParent é null
    // também em elementos fixed, então não serve aqui)
    if (!painel || painel.getClientRects().length === 0) {
        aviso('Abra uma foto primeiro para ver as ferramentas.', 'erro');
        return;
    }

    painel.classList.add('is-aberto');
    sheetBackdrop.hidden = false;

    const fechar = painel.querySelector('[data-fechar-ferramentas]');
    if (fechar) fechar.focus();
}

function fecharSheet() {
    document.querySelectorAll('.estudio-painel.is-aberto')
        .forEach((painel) => painel.classList.remove('is-aberto'));
    sheetBackdrop.hidden = true;
}

btnAbrirFerramentas.addEventListener('click', abrirSheet);
sheetBackdrop.addEventListener('click', fecharSheet);

document.addEventListener('click', (evento) => {
    if (evento.target.closest('[data-fechar-ferramentas]')) fecharSheet();
});

/* ==========================================================
   9. TECLADO (atalhos + Escape)
   ========================================================== */

const CAMPOS_TEXTO = [
    'text', 'search', 'email', 'url', 'password', 'number',
    'tel', 'date', 'datetime-local', 'month', 'time', 'week'
];

function emCampoDeTexto(alvo) {
    if (!alvo) return false;
    if (alvo.isContentEditable) return true;

    const tag = alvo.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') return CAMPOS_TEXTO.includes((alvo.type || 'text').toLowerCase());

    return false;
}

document.addEventListener('keydown', (evento) => {
    // Escape: fecha diálogo ou gaveta
    if (evento.key === 'Escape') {
        if (!exportDialogo.hidden || !confirmDialogo.hidden) return; // tratado no diálogo
        if (sheetAberto()) {
            fecharSheet();
            const aba = abas.find((a) => a.chave === abaAtiva);
            if (aba) aba.botao.focus();
        }
        return;
    }

    // Desfazer / refazer
    const ctrl = evento.ctrlKey || evento.metaKey;
    if (!ctrl || emCampoDeTexto(evento.target)) return;

    const tecla = evento.key.toLowerCase();
    const area = areaAtual();
    if (!area) return;

    if (tecla === 'z' && !evento.shiftKey) {
        evento.preventDefault();
        area.acao('desfazer');
    } else if (tecla === 'y' || (tecla === 'z' && evento.shiftKey)) {
        evento.preventDefault();
        area.acao('refazer');
    }
});

/* ==========================================================
   10. ARRASTAR E SOLTAR IMAGENS
   ========================================================== */

function temArquivos(evento) {
    const tipos = evento.dataTransfer && evento.dataTransfer.types;
    if (!tipos) return false;
    return Array.prototype.includes.call(tipos, 'Files');
}

document.addEventListener('dragover', (evento) => {
    if (!temArquivos(evento)) return;
    evento.preventDefault();
    if (evento.dataTransfer) evento.dataTransfer.dropEffect = 'copy';

    const area = areaAtual();
    if (area) area.trazerArquivos();
});

document.addEventListener('dragleave', (evento) => {
    if (evento.relatedTarget) return;
    const area = areaAtual();
    if (area) area.limparSobreposicao();
});

document.addEventListener('drop', (evento) => {
    if (!temArquivos(evento)) return;
    evento.preventDefault();

    const area = areaAtual();
    if (!area) return;

    area.limparSobreposicao();
    area.carregarArquivos(evento.dataTransfer.files);
});

/* ==========================================================
   11. AVISO AO SAIR COM ALTERAÇÕES
   ========================================================== */

window.addEventListener('beforeunload', (evento) => {
    const area = areaAtual();
    if (area && area.temAlteracoes()) {
        evento.preventDefault();
        evento.returnValue = '';
    }
});

/* ==========================================================
   12. INICIALIZAÇÃO
   ========================================================== */

contexto.atualizarChrome();
