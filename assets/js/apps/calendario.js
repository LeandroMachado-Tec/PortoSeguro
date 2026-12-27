/* ==========================================================
   CALENDÁRIO - controlador da página
   ==========================================================
   Liga o mini-calendário, os filtros, as quatro
   visualizações (mês, semana, dia e próximos), o CRUD de
   compromissos e os feriados da BrasilAPI.

   - Compromissos: gravados na conta do usuário (Supabase,
     com fallback local sinalizado) via JS/data.js.
   - Feriados: só leitura, em cache no navegador — nunca
     viram eventos do usuário.
   ========================================================== */

import { validarSessaoAtual } from '../core/auth-guard.js?v=21';
import { carregarMarcaComFoto, observarMarcaCompartilhada } from '../core/brand.js?v=21';
import {
    obterEventos,
    salvarEvento,
    removerEvento,
    origemEventos
} from '../core/data.js?v=21';
import * as C from './calendario-comum.js?v=21';
import { carregarFeriados, feriadosPorData } from './calendario-feriados.js?v=21';

// Marca "R + PP" compartilhada
carregarMarcaComFoto();
observarMarcaCompartilhada();

// SEGURANÇA: encerra sessões fora da whitelist de e-mails
validarSessaoAtual({ redirecionarPara: 'Login.html' });

/* ==========================================================
   1. ELEMENTOS
   ========================================================== */

const el = (id) => document.getElementById(id);

const avisoLocal = el('cal-aviso-local');
const periodoStatus = el('cal-periodo-status');

const painelLateral = el('painel-lateral');
const painelFechar = el('painel-fechar');
const btnAbrirFiltros = el('abrir-filtros');
const backdrop = el('cal-backdrop');

const miniAnterior = el('mini-anterior');
const miniProximo = el('mini-proximo');
const miniTitulo = el('mini-titulo');
const miniGrade = el('mini-grade');

const filtrosCategorias = el('filtros-categorias');
const filtroFeriados = el('filtro-feriados');
const filtroUf = el('filtro-uf');
const feriadosStatus = el('feriados-status');
const feriadosRetry = el('feriados-retry');

const btnHoje = el('cal-hoje');
const btnAnterior = el('cal-anterior');
const btnProximo = el('cal-proximo');
const mesSelect = el('cal-mes-select');
const anoSelect = el('cal-ano-select');
const abas = el('cal-abas');
const btnNovoDesktop = el('cal-novo');
const btnNovoMobile = el('cal-novo-mobile');

const carregando = el('cal-carregando');
const carregandoTexto = el('cal-carregando-texto');

const painelMes = el('painel-mes');
const painelSemana = el('painel-semana');
const painelDia = el('painel-dia');
const painelLista = el('painel-lista');

const cabecalho = el('cal-cabecalho');
const corpoGrade = el('cal-corpo');
const mesVazio = el('mes-vazio');

const semanaGrade = el('semana-grade');
const semanaVazio = el('semana-vazio');

const diaConteudo = el('dia-conteudo');
const diaVazio = el('dia-vazio');

const listaConteudo = el('lista-conteudo');
const listaVazio = el('lista-vazio');

const toast = el('cal-toast');
const toastIcone = el('cal-toast-icone');
const toastTexto = el('cal-toast-texto');

const eventoDialogo = el('evento-dialogo');
const eventoTituloDialogo = el('evento-dialogo-titulo');
const eventoForm = el('evento-form');
const evTitulo = el('ev-titulo');
const evData = el('ev-data');
const evDiaInteiro = el('ev-dia-inteiro');
const evHorarios = el('ev-horarios');
const evInicio = el('ev-inicio');
const evFim = el('ev-fim');
const evCategoria = el('ev-categoria');
const evCor = el('ev-cor');
const evDescricao = el('ev-descricao');
const evExcluir = el('ev-excluir');
const evCancelar = el('ev-cancelar');
const evSalvar = el('ev-salvar');
const evErroTitulo = el('ev-erro-titulo');
const evErroData = el('ev-erro-data');
const evErroHorario = el('ev-erro-horario');

const confirmDialogo = el('confirm-dialogo');
const confirmTitulo = el('confirm-titulo');
const confirmTexto = el('confirm-texto');
const confirmPrimario = el('confirm-primario');
const confirmSecundario = el('confirm-secundario');

const UFS = [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS',
    'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC',
    'SP', 'SE', 'TO'
];

/* ==========================================================
   2. ESTADO + PREFERÊNCIAS
   ========================================================== */

const CHAVE_PREFS = 'calendarioPreferencias';

const hoje = C.hojeIso();
const { ano: anoHoje, mes: mesHoje } = C.parseIso(hoje);

const estado = {
    vista: 'mes',
    dataFoco: hoje,
    mesVisivel: { ano: anoHoje, mes: mesHoje },
    eventos: [],
    feriados: [],
    feriadosAno: null,
    feriadosUf: null,
    feriadosOrigem: null,
    feriadosAviso: null,
    feriadosCarregando: false,
    categoriasAtivas: new Set(C.CATEGORIAS.map((c) => c.id)),
    mostrarFeriados: true,
    uf: '',
    edicaoId: null
};

function lerPrefs() {
    try {
        const bruto = localStorage.getItem(CHAVE_PREFS);
        const prefs = bruto ? JSON.parse(bruto) : null;
        if (!prefs || typeof prefs !== 'object') return;

        if (typeof prefs.mostrarFeriados === 'boolean') {
            estado.mostrarFeriados = prefs.mostrarFeriados;
        }
        if (typeof prefs.uf === 'string' && UFS.includes(prefs.uf)) {
            estado.uf = prefs.uf;
        }
        if (Array.isArray(prefs.categorias) && prefs.categorias.length) {
            const validas = prefs.categorias.filter(
                (id) => C.CATEGORIAS.some((c) => c.id === id)
            );
            if (validas.length) estado.categoriasAtivas = new Set(validas);
        }
    } catch (e) {
        // preferências corrompidas: segue com os padrões
    }
}

function salvarPrefs() {
    try {
        localStorage.setItem(CHAVE_PREFS, JSON.stringify({
            mostrarFeriados: estado.mostrarFeriados,
            uf: estado.uf,
            categorias: Array.from(estado.categoriasAtivas)
        }));
    } catch (e) {
        // sem espaço: as preferências ficam só nesta sessão
    }
}

/* ==========================================================
   3. UTILITÁRIOS DE INTERFACE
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
        toastOcultacao = setTimeout(() => { toast.hidden = true; }, 260);
    }, 3600);
}

/** Renderiza `html` preservando o foco de quem estava ativo (data-*) */
function reRender(container, html, chave) {
    const ativo = document.activeElement;
    const valor = (ativo && container.contains(ativo)) ? ativo.dataset[chave] : null;

    container.innerHTML = html;

    if (valor === null || valor === undefined || valor === '') return;

    const nomeAttr = `data-${chave.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
    const novo = Array.from(container.querySelectorAll(`[${nomeAttr}]`))
        .find((n) => n.getAttribute(nomeAttr) === String(valor));

    if (novo && typeof novo.focus === 'function') novo.focus();
}

function escapar(texto) {
    return String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function mostrarCarregando(texto) {
    carregandoTexto.textContent = texto;
    carregando.hidden = false;
}

function ocultarCarregando() {
    carregando.hidden = true;
}

function atualizarAvisoLocal() {
    avisoLocal.hidden = origemEventos() !== 'local';
}

/* ---------- Diálogos: pilha, foco preso e Esc ---------- */

const pilhaDialogos = [];
let focoAnteriorGlobal = null;

function dialogoTopo() {
    return pilhaDialogos.length ? pilhaDialogos[pilhaDialogos.length - 1] : null;
}

function elementosFocaveis(raiz) {
    return Array.from(raiz.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
        'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter((n) => n.getClientRects().length > 0);
}

function abrirDialogo(caixa, aoFechar) {
    if (!pilhaDialogos.length) {
        focoAnteriorGlobal = document.activeElement;
        document.body.style.overflow = 'hidden';
    }

    pilhaDialogos.push({
        caixa,
        aoFechar,
        focoAnterior: document.activeElement
    });

    caixa.hidden = false;

    const focaveis = elementosFocaveis(caixa);
    if (focaveis.length) focaveis[0].focus();
}

function fecharDialogo() {
    const topo = pilhaDialogos.pop();
    if (!topo) return;

    topo.caixa.hidden = true;

    if (typeof topo.aoFechar === 'function') topo.aoFechar();

    if (!pilhaDialogos.length) {
        document.body.style.overflow = '';
        if (focoAnteriorGlobal && document.contains(focoAnteriorGlobal)) {
            focoAnteriorGlobal.focus();
        }
        focoAnteriorGlobal = null;
    } else if (topo.focoAnterior && document.contains(topo.focoAnterior)) {
        topo.focoAnterior.focus();
    }
}

document.addEventListener('keydown', (e) => {
    const topo = dialogoTopo();
    if (!topo) return;

    if (e.key === 'Escape') {
        e.preventDefault();
        solicitarFechamentoDialogo();
        return;
    }

    if (e.key === 'Tab') {
        const focaveis = elementosFocaveis(topo.caixa);
        if (!focaveis.length) return;
        const primeiro = focaveis[0];
        const ultimo = focaveis[focaveis.length - 1];

        if (e.shiftKey && document.activeElement === primeiro) {
            e.preventDefault();
            ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
            e.preventDefault();
            primeiro.focus();
        }
    }
});

/** Fecha o diálogo do topo (confirmando antes, se houver alterações) */
function solicitarFechamentoDialogo() {
    const topo = dialogoTopo();
    if (!topo) return;

    if (topo.caixa === eventoDialogo && formularioAlterado()) {
        confirmar({
            titulo: 'Descartar alterações?',
            texto: 'As mudanças deste compromisso ainda não foram salvas.',
            rotuloPrimario: 'Descartar',
            perigo: true
        }).then((ok) => { if (ok) fecharDialogo(); });
        return;
    }

    fecharDialogo();
}

/* ---------- Diálogo de confirmação ---------- */

let confirmResolver = null;

function confirmar({
    titulo,
    texto,
    rotuloPrimario = 'Confirmar',
    rotuloSecundario = 'Cancelar',
    perigo = true
}) {
    return new Promise((resolver) => {
        confirmResolver = resolver;
        confirmTitulo.textContent = titulo;
        confirmTexto.textContent = texto;
        confirmPrimario.textContent = rotuloPrimario;
        confirmSecundario.textContent = rotuloSecundario;
        confirmPrimario.classList.toggle('notas-botao--perigo', Boolean(perigo));
        confirmPrimario.classList.toggle('notas-botao--primario', !perigo);

        abrirDialogo(confirmDialogo, () => {
            if (confirmResolver) {
                confirmResolver(false);
                confirmResolver = null;
            }
        });
    });
}

function resolverConfirmacao(valor) {
    const resolver = confirmResolver;
    confirmResolver = null;
    fecharDialogo();
    if (resolver) resolver(valor);
}

confirmPrimario.addEventListener('click', () => resolverConfirmacao(true));
confirmSecundario.addEventListener('click', () => resolverConfirmacao(false));
confirmDialogo.querySelector('[data-confirmo-cancelar]')
    .addEventListener('click', () => resolverConfirmacao(false));

/* ==========================================================
   4. FILTROS (categorias + feriados)
   ========================================================== */

function criarFiltrosCategorias() {
    filtrosCategorias.innerHTML = C.CATEGORIAS.map((cat) => `
        <label class="cal-categoria" data-cat="${escapar(cat.id)}">
            <input type="checkbox" value="${escapar(cat.id)}" ${estado.categoriasAtivas.has(cat.id) ? 'checked' : ''}>
            <span class="cal-ponto" data-cor="${escapar(cat.cor)}" aria-hidden="true"></span>
            <span class="cal-categoria-nome">${escapar(cat.nome)}</span>
            <span class="cal-categoria-contador" data-contador="${escapar(cat.id)}">0</span>
        </label>
    `).join('');

    // cores via CSSOM (a CSP não permite atributo style)
    filtrosCategorias.querySelectorAll('.cal-ponto').forEach((ponto) => {
        ponto.style.setProperty('--cor', ponto.dataset.cor);
    });

    filtrosCategorias.querySelectorAll('input[type="checkbox"]').forEach((input) => {
        input.addEventListener('change', () => {
            if (input.checked) estado.categoriasAtivas.add(input.value);
            else estado.categoriasAtivas.delete(input.value);

            if (estado.categoriasAtivas.size === 0) {
                estado.categoriasAtivas = new Set(C.CATEGORIAS.map((c) => c.id));
                filtrosCategorias.querySelectorAll('input[type="checkbox"]').forEach((i) => {
                    i.checked = true;
                });
                aviso('Ao menos uma categoria fica visível.');
            }

            salvarPrefs();
            renderizarTudo();
        });
    });
}

function atualizarContadores() {
    const contadores = {};
    for (const cat of C.CATEGORIAS) contadores[cat.id] = 0;
    for (const evento of estado.eventos) {
        contadores[evento.categoria] = (contadores[evento.categoria] || 0) + 1;
    }

    filtrosCategorias.querySelectorAll('[data-contador]').forEach((no) => {
        no.textContent = String(contadores[no.dataset.contador] || 0);
    });

    filtrosCategorias.querySelectorAll('.cal-categoria').forEach((no) => {
        no.classList.toggle(
            'is-desativada',
            !estado.categoriasAtivas.has(no.dataset.cat)
        );
    });
}

function criarSelectUf() {
    filtroUf.innerHTML = '<option value="">Brasil (só nacionais)</option>' +
        UFS.map((uf) => `<option value="${uf}">Somente ${uf}</option>`).join('');
    filtroUf.value = estado.uf;
}

function popularSelectCategorias() {
    evCategoria.innerHTML = C.CATEGORIAS.map((cat) =>
        `<option value="${escapar(cat.id)}">${escapar(cat.nome)}</option>`
    ).join('');
}

/* ==========================================================
   5. FERIADOS (BrasilAPI)
   ========================================================== */

let pedidoFeriados = 0;

async function carregarFeriadosDoAno({ forcar = false } = {}) {
    const id = ++pedidoFeriados;
    const ano = estado.mesVisivel.ano;
    const uf = estado.uf;

    estado.feriadosCarregando = true;
    atualizarStatusFeriados();

    const resultado = await carregarFeriados(ano, uf, { forcar });

    // outro pedido mais novo assumiu enquanto esperava
    if (id !== pedidoFeriados) return;

    estado.feriadosCarregando = false;
    estado.feriados = resultado.feriados;
    estado.feriadosAno = ano;
    estado.feriadosUf = uf;
    estado.feriadosAviso = resultado.aviso;
    estado.feriadosOrigem = resultado.origem;

    atualizarStatusFeriados();
    renderizarTudo();
}

function atualizarStatusFeriados() {
    const ano = estado.mesVisivel.ano;

    if (estado.feriadosCarregando) {
        feriadosStatus.classList.remove('is-erro');
        feriadosStatus.textContent = `Buscando feriados de ${ano}…`;
        feriadosRetry.hidden = true;
        return;
    }

    if (estado.feriadosAviso) {
        feriadosStatus.classList.add('is-erro');
        feriadosStatus.textContent = estado.feriadosAviso;
        feriadosRetry.hidden = false;
        return;
    }

    feriadosStatus.classList.remove('is-erro');
    feriadosRetry.hidden = true;

    if (!estado.mostrarFeriados) {
        feriadosStatus.textContent = 'Feriados ocultos na grade.';
        return;
    }

    if (estado.feriadosAno !== ano) {
        feriadosStatus.textContent = `Buscando feriados de ${ano}…`;
        return;
    }

    if (!estado.feriados.length) {
        feriadosStatus.textContent = `Nenhum feriado encontrado para ${ano}.`;
        return;
    }

    const estaduais = estado.feriados.filter((f) => f.tipo === 'state').length;
    const sufixo = estaduais ? ` (${estaduais} de ${estado.uf || 'estaduais'})` : '';
    feriadosStatus.textContent =
        `${estado.feriados.length} feriado${estado.feriados.length > 1 ? 's' : ''} ` +
        `de ${ano}${sufixo}.`;
}

feriadosRetry.addEventListener('click', () => {
    carregarFeriadosDoAno({ forcar: true });
});

filtroFeriados.addEventListener('change', () => {
    estado.mostrarFeriados = filtroFeriados.checked;
    salvarPrefs();
    atualizarStatusFeriados();
    renderizarTudo();
});

filtroUf.addEventListener('change', () => {
    estado.uf = filtroUf.value;
    estado.feriadosAno = null;
    salvarPrefs();
    carregarFeriadosDoAno({ forcar: true });
});

/* ==========================================================
   6. COMPROMISSOS: carregar e filtrar
   ========================================================== */

async function carregarEventos() {
    mostrarCarregando('Carregando compromissos…');
    estado.eventos = await obterEventos();
    ocultarCarregando();
    atualizarAvisoLocal();
}

function eventosVisiveis() {
    return C.filtrarPorCategorias(
        [...estado.eventos].sort(C.ordenarEventos),
        estado.categoriasAtivas
    );
}

function feriadosVisiveis() {
    return estado.mostrarFeriados ? estado.feriados : [];
}

function mapaFeriados() {
    return feriadosPorData(feriadosVisiveis());
}

/* ==========================================================
   7. NAVEGAÇÃO
   ========================================================== */

function ultimoDiaDoMes(ano, mes) {
    return new Date(ano, mes + 1, 0).getDate();
}

function levarFocoPara(dataIso) {
    const { ano, mes } = C.parseIso(dataIso);
    if (ano !== estado.mesVisivel.ano || mes !== estado.mesVisivel.mes) {
        estado.mesVisivel = { ano, mes };
    }
    estado.dataFoco = dataIso;
}

function atualizarAposMudarPeriodo() {
    renderizarTudo();

    if (estado.feriadosAno !== estado.mesVisivel.ano || estado.feriadosUf !== estado.uf) {
        carregarFeriadosDoAno();
    }
}

function mudarMes(delta) {
    const base = C.isoDe(estado.mesVisivel.ano, estado.mesVisivel.mes + delta, 1);
    const { ano, mes } = C.parseIso(base);
    estado.mesVisivel = { ano, mes };

    const diaAtual = C.parseIso(estado.dataFoco).dia;
    estado.dataFoco = C.isoDe(ano, mes, Math.min(diaAtual, ultimoDiaDoMes(ano, mes)));

    atualizarAposMudarPeriodo();
}

function navegar(delta) {
    if (estado.vista === 'lista') return;

    if (estado.vista === 'mes') {
        mudarMes(delta);
        return;
    }

    const passo = estado.vista === 'semana' ? 7 : 1;
    levarFocoPara(C.somarDias(estado.dataFoco, delta * passo));
    atualizarAposMudarPeriodo();
}

function irParaHoje() {
    levarFocoPara(C.hojeIso());
    renderizarTudo();
}

function selecionarData(dataIso) {
    if (!C.ehIso(dataIso)) return;
    levarFocoPara(dataIso);
    renderizarTudo();
}

function irParaDia(dataIso) {
    selecionarData(dataIso);
    estado.vista = 'dia';
    aplicarVista();
    renderizarTudo();
}

/* ---------- Título do período + selects ---------- */

function tituloDoPeriodo() {
    if (estado.vista === 'dia') return C.dataLonga(estado.dataFoco);
    if (estado.vista === 'semana') return C.faixaDaSemana(C.inicioDaSemana(estado.dataFoco));
    if (estado.vista === 'lista') return 'Próximos compromissos';
    return C.tituloDoMes(estado.mesVisivel.ano, estado.mesVisivel.mes)
        .replace(/^./, (m) => m.toUpperCase());
}

function renderizarNav() {
    mesSelect.value = String(estado.mesVisivel.mes);
    anoSelect.value = String(estado.mesVisivel.ano);

    const lista = estado.vista === 'lista';
    btnAnterior.disabled = lista;
    btnProximo.disabled = lista;
    mesSelect.disabled = lista;
    anoSelect.disabled = lista;

    periodoStatus.textContent = `Período atual: ${tituloDoPeriodo()}`;
}

function irParaSelecao(ano, mes) {
    estado.mesVisivel = { ano, mes };
    const diaAtual = C.parseIso(estado.dataFoco).dia;
    estado.dataFoco = C.isoDe(ano, mes, Math.min(diaAtual, ultimoDiaDoMes(ano, mes)));
    atualizarAposMudarPeriodo();
}

function popularSelects() {
    mesSelect.innerHTML = C.MESES.map((nome, i) =>
        `<option value="${i}">${nome.replace(/^./, (m) => m.toUpperCase())}</option>`
    ).join('');

    const inicial = anoHoje - 10;
    const opcoes = [];
    for (let ano = inicial; ano <= inicial + 20; ano += 1) {
        opcoes.push(`<option value="${ano}">${ano}</option>`);
    }
    anoSelect.innerHTML = opcoes.join('');
}

mesSelect.addEventListener('change', () => {
    irParaSelecao(estado.mesVisivel.ano, Number(mesSelect.value));
});

anoSelect.addEventListener('change', () => {
    irParaSelecao(Number(anoSelect.value), estado.mesVisivel.mes);
});

btnHoje.addEventListener('click', irParaHoje);
btnAnterior.addEventListener('click', () => navegar(-1));
btnProximo.addEventListener('click', () => navegar(1));

/* ==========================================================
   8. ABAS DE VISUALIZAÇÃO
   ========================================================== */

function aplicarVista() {
    abas.querySelectorAll('.cal-aba').forEach((botao) => {
        const ativa = botao.dataset.vista === estado.vista;
        botao.classList.toggle('is-ativa', ativa);
        botao.setAttribute('aria-selected', ativa ? 'true' : 'false');
        botao.tabIndex = ativa ? 0 : -1;
    });

    painelMes.hidden = estado.vista !== 'mes';
    painelSemana.hidden = estado.vista !== 'semana';
    painelDia.hidden = estado.vista !== 'dia';
    painelLista.hidden = estado.vista !== 'lista';
}

function ativarVista(chave) {
    if (!chave || chave === estado.vista) return;
    estado.vista = chave;
    aplicarVista();
    renderizarTudo();
}

abas.addEventListener('click', (e) => {
    const botao = e.target.closest('.cal-aba');
    if (botao) ativarVista(botao.dataset.vista);
});

abas.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;

    const botoes = Array.from(abas.querySelectorAll('.cal-aba'));
    const indice = botoes.indexOf(document.activeElement);
    if (indice < 0) return;

    e.preventDefault();
    let alvo = indice;
    if (e.key === 'ArrowLeft') alvo = (indice - 1 + botoes.length) % botoes.length;
    if (e.key === 'ArrowRight') alvo = (indice + 1) % botoes.length;
    if (e.key === 'Home') alvo = 0;
    if (e.key === 'End') alvo = botoes.length - 1;

    botoes[alvo].focus();
    ativarVista(botoes[alvo].dataset.vista);
});

/* ==========================================================
   9. TECLADO NAS GRADES (roving tabindex + setas)
   ========================================================== */

const SETAS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function dataAlvoDoTeclado(e, isoBase) {
    if (Object.prototype.hasOwnProperty.call(SETAS, e.key)) {
        return C.somarDias(isoBase, SETAS[e.key]);
    }
    if (e.key === 'Home') return C.inicioDaSemana(isoBase);
    if (e.key === 'End') return C.somarDias(C.inicioDaSemana(isoBase), 6);
    if (e.key === 'PageUp') return C.somarMeses(isoBase, -1);
    if (e.key === 'PageDown') return C.somarMeses(isoBase, 1);
    return null;
}

function navegarGrade(container, seletorBotao, e) {
    const botao = e.target.closest(seletorBotao);
    if (!botao) return;

    const alvo = dataAlvoDoTeclado(e, botao.dataset.iso);
    if (!alvo) return;

    e.preventDefault();
    selecionarData(alvo);

    const novo = container.querySelector(`${seletorBotao}[data-iso="${alvo}"]`);
    if (novo) novo.focus();
}

/* ==========================================================
   10. MINI-CALENDÁRIO
   ========================================================== */

miniAnterior.addEventListener('click', () => mudarMes(-1));
miniProximo.addEventListener('click', () => mudarMes(1));

miniGrade.addEventListener('click', (e) => {
    const botao = e.target.closest('.cal-mini-dia');
    if (botao) selecionarData(botao.dataset.iso);
});

miniGrade.addEventListener('keydown', (e) => {
    navegarGrade(miniGrade, '.cal-mini-dia', e);
});

function renderizarMini() {
    const { ano, mes } = estado.mesVisivel;
    miniTitulo.textContent = C.tituloDoMes(ano, mes);

    const dias = C.diasDaGrade(ano, mes);
    const html = [
        ...C.DIAS_SEMANA_ABREV.map((d) =>
            `<span class="cal-mini-dia-semana" aria-hidden="true">${d}</span>`
        ),
        ...dias.map((iso) => {
            const fora = C.parseIso(iso).mes !== mes;
            const ehHoje = iso === hoje;
            const selecionado = iso === estado.dataFoco;
            const classes = ['cal-mini-dia'];
            if (fora) classes.push('is-fora');
            if (ehHoje) classes.push('is-hoje');
            if (selecionado) classes.push('is-selecionado');

            return `<button
                type="button"
                class="${classes.join(' ')}"
                data-iso="${iso}"
                tabindex="${selecionado ? '0' : '-1'}"
                ${selecionado ? 'aria-current="date"' : ''}
                aria-label="${escapar(C.dataLonga(iso))}${selecionado ? ' (selecionada)' : ''}"
            >${C.parseIso(iso).dia}</button>`;
        })
    ].join('');

    reRender(miniGrade, html, 'iso');
}

/* ==========================================================
   11. VISTA: MÊS
   ========================================================== */

function classeCelula(iso) {
    const classes = ['cal-celula'];
    if (C.parseIso(iso).mes !== estado.mesVisivel.mes) classes.push('is-fora');
    if (iso === hoje) classes.push('is-hoje');
    if (iso === estado.dataFoco) classes.push('is-selecionada');
    return classes.join(' ');
}

function rotuloDia(iso, eventos, feriadosDoDia) {
    const partes = [C.dataLonga(iso)];
    if (iso === hoje) partes.push('hoje');
    if (eventos.length === 1) partes.push('1 compromisso');
    else if (eventos.length > 1) partes.push(`${eventos.length} compromissos`);
    feriadosDoDia.forEach((f) => partes.push(`feriado ${f.nome}`));
    return partes.join(', ');
}

function renderizarGradeMes() {
    const { ano, mes } = estado.mesVisivel;
    const visiveis = eventosVisiveis();
    const porData = C.agruparPorData(visiveis);
    const feriadosMapa = mapaFeriados();

    cabecalho.innerHTML = C.DIAS_SEMANA_ABREV
        .map((d) => `<th scope="col">${d}</th>`)
        .join('');

    const dias = C.diasDaGrade(ano, mes);
    const linhas = [];

    for (let i = 0; i < dias.length; i += 7) {
        const celulas = dias.slice(i, i + 7).map((iso) => {
            const eventos = porData.get(iso) || [];
            const feriadosDoDia = feriadosMapa.get(iso) || [];
            const selecionado = iso === estado.dataFoco;

            const chips = [
                ...feriadosDoDia.map((f) => `
                    <span class="cal-chip cal-chip--feriado" title="${escapar(f.nome)}">
                        <span class="cal-chip-texto cal-chip-feriado-texto">${escapar(f.nome)}</span>
                    </span>
                `),
                ...eventos.slice(0, 2).map((ev) => `
                    <button
                        type="button"
                        class="cal-chip cal-chip--evento"
                        data-id="${escapar(ev.id)}"
                        aria-label="${escapar(`Abrir compromisso: ${ev.titulo}`)}"
                    >
                        <span class="cal-chip-texto">${escapar(ev.titulo)}</span>
                    </button>
                `),
                ...(eventos.length > 2 ? `
                    <button
                        type="button"
                        class="cal-chip-mais"
                        data-ver-dia="${iso}"
                        aria-label="${escapar(`Ver os ${eventos.length} compromissos de ${C.dataLonga(iso)}`)}"
                    >+${eventos.length - 2} mais</button>
                ` : '')
            ].join('');

            return `
                <td class="${classeCelula(iso)}" data-data="${iso}">
                    <button
                        type="button"
                        class="cal-dia-btn"
                        data-iso="${iso}"
                        tabindex="${selecionado ? '0' : '-1'}"
                        ${iso === hoje ? 'aria-current="date"' : ''}
                        aria-label="${escapar(rotuloDia(iso, eventos, feriadosDoDia))}"
                    >${C.parseIso(iso).dia}</button>
                    <button
                        type="button"
                        class="cal-dia-add"
                        data-novo="${iso}"
                        tabindex="-1"
                        aria-label="${escapar(`Criar compromisso em ${C.dataLonga(iso)}`)}"
                    >＋</button>
                    <div class="cal-chips">${chips}</div>
                </td>
            `;
        });

        linhas.push(`<tr>${celulas.join('')}</tr>`);
    }

    reRender(corpoGrade, linhas.join(''), 'iso');

    const noMes = visiveis.filter((ev) => {
        const { ano: a, mes: m } = C.parseIso(ev.data);
        return a === ano && m === mes;
    });
    mesVazio.hidden = noMes.length > 0;

    // cores via CSSOM (a CSP não permite atributo style)
    corpoGrade.querySelectorAll('.cal-chip--evento').forEach((chip) => {
        const evento = estado.eventos.find((e) => String(e.id) === chip.dataset.id);
        if (evento) chip.style.setProperty('--cor', C.corValida(evento.cor));
    });
}

corpoGrade.addEventListener('click', (e) => {
    const novo = e.target.closest('[data-novo]');
    if (novo) {
        abrirNovo(novo.dataset.novo);
        return;
    }

    const verDia = e.target.closest('[data-ver-dia]');
    if (verDia) {
        irParaDia(verDia.dataset.verDia);
        return;
    }

    const chip = e.target.closest('.cal-chip--evento');
    if (chip) {
        abrirEdicao(chip.dataset.id);
        return;
    }

    const diaBtn = e.target.closest('.cal-dia-btn');
    if (diaBtn) {
        selecionarData(diaBtn.dataset.iso);
        return;
    }

    const celula = e.target.closest('.cal-celula');
    if (celula && (e.target === celula || e.target.classList.contains('cal-chips'))) {
        selecionarData(celula.dataset.data);
        abrirNovo(celula.dataset.data);
    }
});

corpoGrade.addEventListener('keydown', (e) => {
    navegarGrade(corpoGrade, '.cal-dia-btn', e);
});

/* ==========================================================
   12. LINHA DE COMPROMISSO / FERIADO
   ========================================================== */

function linhaEvento(evento) {
    const temHora = !evento.dia_inteiro && C.ehHora(evento.inicio) && C.ehHora(evento.fim);
    const hora = temHora ? C.horaLegivel(evento.inicio) : 'Dia';

    const meta = [C.categoriaPorId(evento.categoria).nome];
    if (temHora) meta.push(`${C.horaLegivel(evento.inicio)} às ${C.horaLegivel(evento.fim)}`);

    return `
        <button
            type="button"
            class="cal-evento-linha"
            data-id="${escapar(evento.id)}"
            aria-label="${escapar(`Abrir compromisso: ${evento.titulo}, ${meta.join(', ')}`)}"
        >
            <span class="cal-evento-hora">${escapar(hora)}</span>
            <span class="cal-evento-corpo">
                <span class="cal-evento-titulo">${escapar(evento.titulo)}</span>
                <span class="cal-evento-meta">${escapar(meta.join(' · '))}</span>
            </span>
        </button>
    `;
}

function linhaFeriado(feriado) {
    const tipo = feriado.tipo === 'state'
        ? `Feriado estadual${feriado.uf ? ` · ${feriado.uf}` : ''}`
        : 'Feriado nacional';

    return `
        <div class="cal-feriado-bloco">
            <span aria-hidden="true">🎌</span>
            <span>${escapar(feriado.nome)}<small>${escapar(tipo)}</small></span>
        </div>
    `;
}

function ligarCliqueEmEventos(container) {
    container.addEventListener('click', (e) => {
        const linha = e.target.closest('.cal-evento-linha');
        if (linha) abrirEdicao(linha.dataset.id);
    });
}

/* ==========================================================
   13. VISTA: SEMANA
   ========================================================== */

function renderizarSemana() {
    const inicio = C.inicioDaSemana(estado.dataFoco);
    const porData = C.agruparPorData(eventosVisiveis());
    const feriadosMapa = mapaFeriados();

    let total = 0;
    const html = [];

    for (let i = 0; i < 7; i += 1) {
        const iso = C.somarDias(inicio, i);
        const eventos = porData.get(iso) || [];
        const feriadosDoDia = feriadosMapa.get(iso) || [];
        total += eventos.length;

        const classes = ['cal-semana-dia'];
        if (iso === hoje) classes.push('is-hoje');

        html.push(`
            <div class="${classes.join(' ')}">
                <button
                    type="button"
                    class="cal-semana-cab"
                    data-ir-dia="${iso}"
                    ${iso === hoje ? 'aria-current="date"' : ''}
                    aria-label="${escapar(`Ver ${C.dataLonga(iso)}`)}"
                >
                    <span class="cal-semana-dow">${C.DIAS_SEMANA_ABREV[C.diaDaSemana(iso)]}</span>
                    <span class="cal-semana-num">${C.parseIso(iso).dia}</span>
                </button>

                ${feriadosDoDia.map((f) => linhaFeriado(f)).join('')}

                <div class="cal-semana-lista">
                    ${eventos.length
                        ? eventos.map((ev) => linhaEvento(ev)).join('')
                        : '<p class="cal-semana-vazio-dia">Sem compromissos</p>'}
                </div>

                <button type="button" class="cal-semana-add" data-novo="${iso}">
                    ＋ Novo
                </button>
            </div>
        `);
    }

    reRender(semanaGrade, html.join(''), 'irDia');
    semanaVazio.hidden = total > 0;
}

semanaGrade.addEventListener('click', (e) => {
    const novo = e.target.closest('[data-novo]');
    if (novo) {
        abrirNovo(novo.dataset.novo);
        return;
    }

    const irDia = e.target.closest('[data-ir-dia]');
    if (irDia) irParaDia(irDia.dataset.irDia);
});

ligarCliqueEmEventos(semanaGrade);

/* ==========================================================
   14. VISTA: DIA
   ========================================================== */

function renderizarDia() {
    const iso = estado.dataFoco;
    const eventos = eventosVisiveis().filter((e) => e.data === iso);
    const feriadosDoDia = mapaFeriados().get(iso) || [];

    const inteiro = eventos.filter((e) => e.dia_inteiro || !C.ehHora(e.inicio));
    const comHora = eventos.filter((e) => !e.dia_inteiro && C.ehHora(e.inicio));

    diaVazio.hidden = eventos.length > 0;

    const partes = [];

    feriadosDoDia.forEach((f) => partes.push(linhaFeriado(f)));

    if (inteiro.length) {
        partes.push(`
            <div class="cal-dia-inteiro">
                <p class="cal-dia-inteiro-rotulo">Dia inteiro</p>
                <div class="cal-semana-lista">${inteiro.map((ev) => linhaEvento(ev)).join('')}</div>
            </div>
        `);
    }

    const porHora = new Map();
    comHora.forEach((ev) => {
        const chave = String(ev.inicio).slice(0, 2);
        if (!porHora.has(chave)) porHora.set(chave, []);
        porHora.get(chave).push(ev);
    });

    const linhas = [];
    for (let h = 0; h < 24; h += 1) {
        const chave = String(h).padStart(2, '0');
        const horaIso = `${chave}:00`;
        const eventosDaHora = porHora.get(chave) || [];

        if (eventosDaHora.length) {
            linhas.push(`
                <div class="cal-hora">
                    <span class="cal-hora-rotulo">${escapar(C.horaLegivel(horaIso))}</span>
                    <div class="cal-hora-caixa">${eventosDaHora.map((ev) => linhaEvento(ev)).join('')}</div>
                </div>
            `);
        } else {
            linhas.push(`
                <div class="cal-hora">
                    <span class="cal-hora-rotulo">${escapar(C.horaLegivel(horaIso))}</span>
                    <div class="cal-hora-caixa is-vazia">
                        <button
                            type="button"
                            class="cal-hora-add"
                            data-novo="${iso}"
                            data-hora="${horaIso}"
                            aria-label="${escapar(`Criar compromisso às ${C.horaLegivel(horaIso)} de ${C.dataLonga(iso)}`)}"
                        >＋ Compromisso às ${escapar(C.horaLegivel(horaIso))}</button>
                    </div>
                </div>
            `);
        }
    }

    partes.push(`<div class="cal-horas">${linhas.join('')}</div>`);

    reRender(diaConteudo, partes.join(''), 'novo');
}

diaConteudo.addEventListener('click', (e) => {
    const novo = e.target.closest('[data-novo]');
    if (novo) {
        abrirNovo(novo.dataset.novo, { inicio: novo.dataset.hora });
        return;
    }
    const linha = e.target.closest('.cal-evento-linha');
    if (linha) abrirEdicao(linha.dataset.id);
});

/* ==========================================================
   15. VISTA: PRÓXIMOS (lista)
   ========================================================== */

function renderizarLista() {
    const hojeIso = C.hojeIso();
    const grupos = new Map();

    const adicionar = (iso, item) => {
        if (!C.ehIso(iso) || iso < hojeIso) return;
        if (!grupos.has(iso)) grupos.set(iso, []);
        grupos.get(iso).push(item);
    };

    eventosVisiveis().forEach((ev) => adicionar(ev.data, { tipo: 'evento', item: ev }));
    feriadosVisiveis().forEach((f) => adicionar(f.data, { tipo: 'feriado', item: f }));

    const datas = Array.from(grupos.keys()).sort();

    if (!datas.length) {
        reRender(listaConteudo, '', 'id');
        listaVazio.hidden = false;
        return;
    }

    listaVazio.hidden = true;

    const html = datas.map((iso) => {
        const itens = grupos.get(iso);
        const eventos = itens.filter((i) => i.tipo === 'evento').map((i) => i.item);
        const feriados = itens.filter((i) => i.tipo === 'feriado').map((i) => i.item);

        const rotulo = iso === hojeIso ? `Hoje · ${C.dataLonga(iso)}` : C.dataLonga(iso);

        return `
            <section class="cal-lista-grupo">
                <h3 class="cal-lista-data ${iso === hojeIso ? 'is-hoje' : ''}">
                    ${escapar(rotulo)}
                </h3>
                <div class="cal-semana-lista">
                    ${feriados.map((f) => linhaFeriado(f)).join('')}
                    ${eventos.map((ev) => linhaEvento(ev)).join('')}
                </div>
            </section>
        `;
    }).join('');

    reRender(listaConteudo, html, 'id');
}

ligarCliqueEmEventos(listaConteudo);

/* ==========================================================
   16. FORMULÁRIO DE COMPROMISSO
   ========================================================== */

let snapshotFormulario = '';

function lerFormulario() {
    return {
        titulo: evTitulo.value,
        data: evData.value,
        dia_inteiro: evDiaInteiro.checked,
        inicio: evInicio.value,
        fim: evFim.value,
        categoria: evCategoria.value,
        cor: evCor.value,
        descricao: evDescricao.value
    };
}

function formularioAlterado() {
    return JSON.stringify(lerFormulario()) !== snapshotFormulario;
}

function limparErros() {
    [evTitulo, evData, evInicio, evFim].forEach((campo) => {
        campo.classList.remove('is-erro');
        campo.removeAttribute('aria-invalid');
    });
    evErroTitulo.textContent = '';
    evErroData.textContent = '';
    evErroHorario.textContent = '';
}

function mostrarErros(erros) {
    limparErros();

    if (erros.titulo) {
        evErroTitulo.textContent = erros.titulo;
        evTitulo.classList.add('is-erro');
        evTitulo.setAttribute('aria-invalid', 'true');
    }

    if (erros.data) {
        evErroData.textContent = erros.data;
        evData.classList.add('is-erro');
        evData.setAttribute('aria-invalid', 'true');
    }

    if (erros.inicio || erros.fim) {
        evErroHorario.textContent = erros.fim || erros.inicio;
        if (erros.inicio) {
            evInicio.classList.add('is-erro');
            evInicio.setAttribute('aria-invalid', 'true');
        }
        if (erros.fim) {
            evFim.classList.add('is-erro');
            evFim.setAttribute('aria-invalid', 'true');
        }
    }

    const mapa = { titulo: evTitulo, data: evData, inicio: evInicio, fim: evFim };
    const primeiro = Object.keys(erros).find((chave) => mapa[chave]);
    if (primeiro) mapa[primeiro].focus();
}

function sincronizarHorarios() {
    const inteiro = evDiaInteiro.checked;
    evHorarios.hidden = inteiro;

    if (inteiro) {
        evInicio.value = '';
        evFim.value = '';
        evErroHorario.textContent = '';
        evInicio.classList.remove('is-erro');
        evFim.classList.remove('is-erro');
        evInicio.removeAttribute('aria-invalid');
        evFim.removeAttribute('aria-invalid');
    }
}

evDiaInteiro.addEventListener('change', sincronizarHorarios);

// A cor acompanha a categoria enquanto o usuário não escolher uma própria
evCategoria.addEventListener('change', () => {
    const coresPadrao = C.CATEGORIAS.map((c) => c.cor.toLowerCase());
    const atual = String(evCor.value || '').toLowerCase();
    if (coresPadrao.includes(atual)) {
        evCor.value = C.categoriaPorId(evCategoria.value).cor;
    }
});

function horaPadrao(iso) {
    if (iso === C.hojeIso()) {
        // hora "agora" no fuso do calendário (não no do computador)
        let hora = 9;
        try {
            const partes = new Intl.DateTimeFormat('en-US', {
                timeZone: C.FUSO_PADRAO,
                hour: '2-digit',
                hour12: false
            }).formatToParts(new Date());
            hora = Number((partes.find((p) => p.type === 'hour') || {}).value || 9);
        } catch (e) {
            hora = new Date().getHours();
        }
        if (hora >= 23) hora = 22;
        return `${String(hora + 1).padStart(2, '0')}:00`;
    }
    return '09:00';
}

function abrirNovo(dataIso, { inicio = null } = {}) {
    estado.edicaoId = null;
    eventoTituloDialogo.textContent = 'Novo compromisso';
    evExcluir.hidden = true;

    eventoForm.reset();
    limparErros();

    const iso = C.ehIso(dataIso) ? dataIso : estado.dataFoco;
    const horaInicial = (inicio && C.ehHora(inicio)) ? inicio : horaPadrao(iso);

    evData.value = iso;
    evCategoria.value = 'pessoal';
    evCor.value = C.categoriaPorId('pessoal').cor;
    evDiaInteiro.checked = false;
    evInicio.value = horaInicial;
    evFim.value = C.proximaHora(horaInicial) || '23:59';
    evHorarios.hidden = false;

    snapshotFormulario = JSON.stringify(lerFormulario());

    abrirDialogo(eventoDialogo);
    evTitulo.focus();
}

async function abrirEdicao(eventoId) {
    const evento = estado.eventos.find((e) => String(e.id) === String(eventoId));
    if (!evento) {
        aviso('Compromisso não encontrado.', 'erro');
        return;
    }

    estado.edicaoId = evento.id;
    eventoTituloDialogo.textContent = 'Editar compromisso';
    evExcluir.hidden = false;

    eventoForm.reset();
    limparErros();

    evTitulo.value = evento.titulo;
    evData.value = evento.data;
    evDiaInteiro.checked = Boolean(evento.dia_inteiro);
    evInicio.value = evento.inicio || '';
    evFim.value = evento.fim || '';
    evCategoria.value = C.categoriaPorId(evento.categoria).id;
    evCor.value = C.corValida(evento.cor);
    evDescricao.value = evento.descricao || '';
    evHorarios.hidden = Boolean(evento.dia_inteiro);

    snapshotFormulario = JSON.stringify(lerFormulario());

    abrirDialogo(eventoDialogo);
    evTitulo.focus();
}

evCancelar.addEventListener('click', solicitarFechamentoDialogo);

eventoDialogo.querySelector('[data-dialogo-cancelar]')
    .addEventListener('click', solicitarFechamentoDialogo);

evExcluir.addEventListener('click', async () => {
    if (!estado.edicaoId) return;

    const ok = await confirmar({
        titulo: 'Excluir compromisso?',
        texto: 'Esta ação não pode ser desfeita.',
        rotuloPrimario: 'Excluir',
        perigo: true
    });
    if (!ok) return;

    const resultado = await removerEvento(estado.edicaoId);
    if (!resultado.success) {
        aviso('Não foi possível excluir. Tente novamente.', 'erro');
        return;
    }

    const removidoId = String(estado.edicaoId);
    estado.eventos = estado.eventos.filter((e) => String(e.id) !== removidoId);
    estado.edicaoId = null;

    fecharDialogo();
    atualizarAvisoLocal();
    renderizarTudo();
    aviso('Compromisso excluído.');
});

eventoForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const campos = lerFormulario();
    const erros = C.validarEventoCampos(campos);
    if (Object.keys(erros).length) {
        mostrarErros(erros);
        return;
    }

    limparErros();

    const dados = C.montarEvento({ ...campos, id: estado.edicaoId });
    evSalvar.disabled = true;

    try {
        const resultado = await salvarEvento(dados);

        if (!resultado.success) {
            aviso('Não foi possível salvar. Verifique sua conexão.', 'erro');
            return;
        }

        const salvo = resultado.evento;
        const indice = estado.eventos.findIndex((ev) => String(ev.id) === String(salvo.id));
        if (indice >= 0) estado.eventos[indice] = salvo;
        else estado.eventos.push(salvo);
        estado.eventos.sort(C.ordenarEventos);

        levarFocoPara(salvo.data);
        snapshotFormulario = JSON.stringify(lerFormulario());
        fecharDialogo();
        atualizarAvisoLocal();
        renderizarTudo();

        aviso(resultado.origem === 'local'
            ? 'Salvo neste navegador (Supabase indisponível).'
            : 'Compromisso salvo.');
    } finally {
        evSalvar.disabled = false;
    }
});

/* ==========================================================
   17. GAVETA DE FILTROS (CELULAR)
   ========================================================== */

function abrirPainel() {
    painelLateral.classList.add('is-aberto');
    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    const primeiro = painelLateral.querySelector('button, input, select');
    if (primeiro) primeiro.focus();
}

function fecharPainel() {
    painelLateral.classList.remove('is-aberto');
    backdrop.hidden = true;
    if (!pilhaDialogos.length) document.body.style.overflow = '';
    if (document.contains(btnAbrirFiltros)) btnAbrirFiltros.focus();
}

btnAbrirFiltros.addEventListener('click', abrirPainel);
painelFechar.addEventListener('click', fecharPainel);
backdrop.addEventListener('click', fecharPainel);

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' &&
        painelLateral.classList.contains('is-aberto') &&
        !pilhaDialogos.length) {
        fecharPainel();
    }
});

/* ==========================================================
   18. RENDER GERAL + BOTÕES DE NOVO
   ========================================================== */

function renderizarTudo() {
    renderizarNav();
    renderizarMini();
    atualizarContadores();
    renderizarGradeMes();
    renderizarSemana();
    renderizarDia();
    renderizarLista();
    atualizarStatusFeriados();
}

[btnNovoDesktop, btnNovoMobile].forEach((botao) => {
    botao.addEventListener('click', () => abrirNovo(estado.dataFoco));
});

document.addEventListener('click', (e) => {
    if (e.target.closest('[data-novo-compromisso]')) abrirNovo(estado.dataFoco);
});

/* ==========================================================
   19. INICIALIZAÇÃO
   ========================================================== */

async function iniciar() {
    lerPrefs();
    popularSelects();
    popularSelectCategorias();
    criarFiltrosCategorias();
    criarSelectUf();

    filtroFeriados.checked = estado.mostrarFeriados;

    aplicarVista();
    renderizarTudo();

    await carregarEventos();
    renderizarTudo();

    await carregarFeriadosDoAno();
}

iniciar();
