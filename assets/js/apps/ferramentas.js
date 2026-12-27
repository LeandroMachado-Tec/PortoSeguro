/* ==========================================================
   FERRAMENTAS - Launcher's de aplicativos
   (Calculadora + Bloco de Notas)
   ==========================================================
   A página funciona como um "launcher": cada ferramenta é um
   app individual (ícone próprio) que abre a sua própria tela.
   ========================================================== */

import {
    obterNotas,
    salvarNota,
    removerNota,
    usuarioComAcesso
} from '../core/data.js?v=21';
import { carregarMarcaComFoto, observarMarcaCompartilhada } from '../core/brand.js?v=21';
import { validarSessaoAtual } from '../core/auth-guard.js?v=21';
import { registrarFerramentasExtra } from './ferramentas-extra.js?v=34';

// Marca "R + PP" compartilhada
carregarMarcaComFoto();
observarMarcaCompartilhada();

// SEGURANÇA: encerra sessões fora da whitelist de e-mails
validarSessaoAtual({ redirecionarPara: "Login.html" });

/* ==========================================================
   1. LANÇADOR DE APPS (navegação entre as telas)
   ========================================================== */

const APPS = {
    calculadora: { nome: 'Calculadora', icone: '🧮' },
    notas: { nome: 'Bloco de Notas', icone: '📝' }
};

const intro = document.getElementById('ferramentas-intro');
const lancador = document.getElementById('lancador');
const appAberto = document.getElementById('app-aberto');
const appTitulo = document.getElementById('app-titulo');
const appTituloTexto = document.getElementById('app-titulo-texto');
const appTituloIcone = document.getElementById('app-titulo-icone');
const appVoltar = document.getElementById('app-voltar');
const appTiles = Array.from(document.querySelectorAll('.app-tile'));
const appViews = Array.from(document.querySelectorAll('.app-view'));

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
        visao.hidden = visao.id !== `view-${chave}`;
    });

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
 * Botão "Ferramentas" (voltar) e tecla Esc.
 * Se o app foi aberto nesta sessão, volta pelo histórico do navegador
 * (assim o botão "voltar" do navegador também funciona).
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

        // Garante uma entrada do "lançador" no histórico: assim o botão
        // voltar do navegador também cai na tela inicial das ferramentas.
        history.replaceState({ app: null }, '', URL_LANCADOR);
        history.pushState({ app: chave }, '', `#${chave}`);

        abrirApp(chave, { focar: true, origem: tile });
    });
});

appVoltar?.addEventListener('click', voltarAoLancador);

/** Registra as ferramentas extras (menu hambúrguer + telas) */
registrarFerramentasExtra({
    APPS,
    abrirApp,
    fecharApp,
    URL_LANCADOR
});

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

// Abre direto o app pedido pela URL (ex.: Ferramentas.html#notas)
sincronizarTela();

/* ==========================================================
   2. CALCULADORA
   ========================================================== */

const calcDisplay = document.getElementById('calc-display');
const calcExpressao = document.getElementById('calc-expressao');
const calcTeclado = document.getElementById('calc-teclado');

const calc = {
    expressao: '',
    resultado: null,     // string formatada (ex.: "46")
    resultadoNum: null,  // número bruto
    avaliada: false
};

const OPERADORES = '+-×÷';

/**
 * Converte a expressão em tokens.
 * Aceita: números (com .), operadores + - × ÷ % e parênteses.
 */
function tokenizar(expressao) {
    const tokens = [];
    let i = 0;

    while (i < expressao.length) {
        const caractere = expressao[i];

        if (caractere === ' ') {
            i += 1;
            continue;
        }

        if (/[0-9.]/.test(caractere)) {
            let numero = '';
            while (i < expressao.length && /[0-9.]/.test(expressao[i])) {
                numero += expressao[i];
                i += 1;
            }
            if ((numero.match(/\./g) || []).length > 1) {
                throw new Error('Número inválido');
            }
            tokens.push({ tipo: 'numero', valor: parseFloat(numero) });
            continue;
        }

        if ('+-×÷%'.includes(caractere)) {
            tokens.push({ tipo: 'operador', valor: caractere });
            i += 1;
            continue;
        }

        if (caractere === '(' || caractere === ')') {
            tokens.push({ tipo: 'parêntese', valor: caractere });
            i += 1;
            continue;
        }

        throw new Error('Caractere inválido');
    }

    return tokens;
}

/**
 * Calcula uma expressão sem usar eval() (seguro + compatível com a CSP).
 *
 * Gramática:
 *   expr  := termo (('+'|'-') termo)*
 *   termo := fator (('×'|'÷') fator)*
 *   fator := ['-'] (numero | '(' expr ')') ['%']
 *
 * Semântica do "%" (porcentagem):
 *   "50%"        -> 0,5
 *   "200 + 10%"  -> 220   (10% de 200)
 *   "200 - 10%"  -> 180
 *   "200 × 10%"  -> 20
 *   "200 ÷ 10%"  -> 2000
 */
function avaliar(expressao) {
    const tokens = tokenizar(expressao);
    let pos = 0;

    function peek() {
        return tokens[pos];
    }

    function consumir(tipo, valor) {
        const token = peek();
        if (!token || token.tipo !== tipo || (valor !== undefined && token.valor !== valor)) {
            throw new Error('Expressão incompleta');
        }
        pos += 1;
        return token;
    }

    /** fator := ['-'] (numero | '(' expr ')') ['%'] */
    function fator() {
        let negativo = false;

        const sinal = peek();
        if (sinal && sinal.tipo === 'operador' && (sinal.valor === '-' || sinal.valor === '+')) {
            negativo = sinal.valor === '-';
            pos += 1;
        }

        const proximo = peek();
        let base;

        if (proximo && proximo.tipo === 'numero') {
            base = proximo.valor;
            pos += 1;
        } else if (proximo && proximo.tipo === 'parêntese' && proximo.valor === '(') {
            pos += 1;
            base = expressaoAte(')');
            consumir('parêntese', ')');
        } else {
            throw new Error('Expressão incompleta');
        }

        const valor = negativo ? -base : base;

        // "%" pós-fixo (porcentagem)
        const depois = peek();
        if (depois && depois.tipo === 'operador' && depois.valor === '%') {
            pos += 1;
            return { valor: valor / 100, bruto: valor, porcento: true };
        }

        return { valor, bruto: valor, porcento: false };
    }

    /** termo := fator (('×'|'÷') fator)* */
    function termo() {
        let esq = fator();

        while (peek() && peek().tipo === 'operador' && '×÷'.includes(peek().valor)) {
            const operador = peek().valor;
            pos += 1;

            const dir = fator();
            const dirValor = dir.porcento ? dir.bruto / 100 : dir.valor;

            let resultado;
            if (operador === '×') {
                resultado = esq.valor * dirValor;
            } else {
                if (dirValor === 0) throw new Error('Não é possível dividir por zero');
                resultado = esq.valor / dirValor;
            }

            esq = { valor: resultado, bruto: resultado, porcento: false };
        }

        return esq;
    }

    /** expr := termo (('+'|'-') termo)* */
    function expressaoAte(fim) {
        let esq = termo();

        while (peek() && peek().tipo === 'operador' && '+-'.includes(peek().valor)) {
            const operador = peek().valor;
            pos += 1;

            const dir = termo();

            // "200 + 10%" -> 10% de 200
            const dirValor = dir.porcento ? (esq.valor * dir.bruto) / 100 : dir.valor;

            const resultado = operador === '+' ? esq.valor + dirValor : esq.valor - dirValor;
            esq = { valor: resultado, bruto: resultado, porcento: false };
        }

        if (fim === ')' && peek() && peek().tipo === 'parêntese' && peek().valor === ')') {
            return esq.valor;
        }

        return esq.valor;
    }

    if (tokens.length === 0) throw new Error('Expressão vazia');

    const resultado = expressaoAte(null);

    if (pos !== tokens.length) {
        throw new Error('Expressão incompleta');
    }

    return resultado;
}

/** Formata o resultado sem ruído de ponto flutuante */
function formatarResultado(valor) {
    if (!Number.isFinite(valor)) return 'Erro';

    const arredondado = Math.round(valor * 1e10) / 1e10;

    if (Math.abs(arredondado) >= 1e12 || (arredondado !== 0 && Math.abs(arredondado) < 1e-6)) {
        return arredondado.toExponential(6).replace('.', ',');
    }

    return String(arredondado).replace('.', ',');
}

function atualizarCalculadora() {
    if (calc.resultado !== null) {
        calcDisplay.textContent = calc.resultado;
        calcExpressao.textContent = `${calc.expressao} =`;
    } else {
        calcDisplay.textContent = calc.expressao === '' ? '0' : calc.expressao;
        calcExpressao.textContent = '';
    }

    // Estado para leitores de tela: a expressão e o resultado
    calcDisplay.setAttribute(
        'aria-label',
        calc.resultado !== null
            ? `Resultado: ${calc.resultado}`
            : `Expressão: ${calc.expressao || 'zero'}`
    );
}

/** Inverte o sinal do último número da expressão */
function alternarSinal() {
    const achado = /([0-9]+(?:\.[0-9]+)?)$/.exec(calc.expressao);

    if (!achado) {
        calc.expressao = `-${calc.expressao}`;
        return;
    }

    const numero = achado[1];
    const antes = calc.expressao.slice(0, calc.expressao.length - numero.length);
    const ultimo = antes[antes.length - 1];
    const jaNegativo = ultimo === '-'
        && (antes.length === 1 || '+-×÷('.includes(antes[antes.length - 2]));

    calc.expressao = jaNegativo
        ? antes.slice(0, -1) + numero
        : `${antes}-${numero}`;
}

function inserirNaCalculadora(trecho) {
    if (trecho === 'AC') {
        calc.expressao = '';
        calc.resultado = null;
        calc.resultadoNum = null;
        calc.avaliada = false;
    } else if (trecho === '⌫') {
        if (calc.avaliada) {
            calc.expressao = calc.resultadoNum === null ? '' : String(calc.resultadoNum);
            calc.avaliada = false;
        } else {
            calc.expressao = calc.expressao.slice(0, -1);
        }
        calc.resultado = null;
        calc.resultadoNum = null;
    } else if (trecho === '=') {
        try {
            const numero = avaliar(calc.expressao);
            calc.resultadoNum = numero;
            calc.resultado = formatarResultado(numero);
            calc.avaliada = true;
        } catch (erro) {
            calc.resultado = 'Erro';
            calc.resultadoNum = null;
            calc.avaliada = true;
        }
    } else if (trecho === '±') {
        calc.avaliada = false;
        calc.resultado = null;
        calc.resultadoNum = null;
        alternarSinal();
    } else {
        // Depois de "=", um número começa uma conta nova; um operador continua
        // a partir do resultado anterior.
        let acrescentarTrecho = true;

        if (calc.avaliada) {
            if (/[0-9.]/.test(trecho)) {
                calc.expressao = trecho;
                acrescentarTrecho = false;
            } else if (OPERADORES.includes(trecho)) {
                const anterior = calc.resultadoNum;
                calc.expressao = anterior !== null
                    && Number.isFinite(anterior)
                    && Math.abs(anterior) < 1e15
                    ? `${anterior}${trecho}`
                    : '';
            } else {
                calc.expressao = '';
            }

            calc.avaliada = false;
            calc.resultado = null;
            calc.resultadoNum = null;
        }

        if (acrescentarTrecho) calc.expressao += trecho;
    }

    atualizarCalculadora();
}

if (calcTeclado) {
    calcTeclado.addEventListener('click', (evento) => {
        const botao = evento.target.closest('button[data-valor]');
        if (!botao) return;
        inserirNaCalculadora(botao.dataset.valor);
    });
}

// Suporte ao teclado físico (enquanto o app da calculadora estiver aberto)
document.addEventListener('keydown', (evento) => {
    if (appAtual !== 'calculadora') return;
    if (evento.ctrlKey || evento.metaKey || evento.altKey) return;

    const emCampo = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (emCampo) return;

    const tecla = evento.key;

    if (/^[0-9]$/.test(tecla)) {
        inserirNaCalculadora(tecla);
        evento.preventDefault();
    } else if (tecla === '.' || tecla === ',') {
        inserirNaCalculadora('.');
        evento.preventDefault();
    } else if (tecla === '+') {
        inserirNaCalculadora('+');
        evento.preventDefault();
    } else if (tecla === '-') {
        inserirNaCalculadora('-');
        evento.preventDefault();
    } else if (tecla === '*' || tecla === 'x' || tecla === 'X') {
        inserirNaCalculadora('×');
        evento.preventDefault();
    } else if (tecla === '/') {
        inserirNaCalculadora('÷');
        evento.preventDefault();
    } else if (tecla === '%') {
        inserirNaCalculadora('%');
        evento.preventDefault();
    } else if (tecla === '(' || tecla === ')') {
        inserirNaCalculadora(tecla);
        evento.preventDefault();
    } else if (tecla === 'Enter' || tecla === '=') {
        inserirNaCalculadora('=');
        evento.preventDefault();
    } else if (tecla === 'Backspace') {
        inserirNaCalculadora('⌫');
        evento.preventDefault();
    } else if (tecla.toLowerCase() === 'c') {
        inserirNaCalculadora('AC');
        evento.preventDefault();
    }
});

atualizarCalculadora();

/* ==========================================================
   3. BLOCO DE NOTAS
   ========================================================== */

const notasLista = document.getElementById('notas-lista');
const notasBadge = document.getElementById('app-notas-contador');
const notasBusca = document.getElementById('notas-busca');
const notasTitulo = document.getElementById('notas-titulo');
const notasConteudo = document.getElementById('notas-conteudo');
const notasStatus = document.getElementById('notas-status');
const notasAviso = document.getElementById('notas-aviso');
const notasVazio = document.getElementById('notas-vazio');
const notasToast = document.getElementById('notas-toast');
const notasToastTexto = document.getElementById('notas-toast-texto');
const notasToastIcone = document.querySelector('.notas-toast-icone');
const notasEditor = document.querySelector('.notas-editor');
const notaNovaBotao = document.getElementById('nota-nova');
const notaSalvarBotao = document.getElementById('nota-salvar');
const notaExcluirBotao = document.getElementById('nota-excluir');

const notas = {
    itens: [],
    ativaId: null,
    timer: null,
    logged: false
};

const ATRASO_AUTOSAVE = 700;

/* ---------- Indicador de status + aviso flutuante ---------- */

function definirStatus(texto, estado = '') {
    if (!notasStatus) return;

    notasStatus.textContent = texto;
    notasStatus.classList.remove('is-salvando', 'is-salvo', 'is-erro');

    if (estado) notasStatus.classList.add(`is-${estado}`);
}

let notasToastTimer = null;

function mostrarToast(mensagem, estado = '') {
    if (!notasToast) return;

    if (notasToastTexto) notasToastTexto.textContent = mensagem;
    if (notasToastIcone) notasToastIcone.textContent = estado === 'erro' ? '!' : '✓';

    notasToast.classList.remove('is-erro');
    if (estado) notasToast.classList.add(`is-${estado}`);

    // Reinicia a transição de entrada (força o recálculo de estilo)
    notasToast.classList.remove('is-visible');
    notasToast.hidden = false;
    void notasToast.offsetWidth;
    notasToast.classList.add('is-visible');

    // Cancela qualquer ocultação pendente (inclusive a do fade-out anterior)
    if (notasToastTimer) {
        clearTimeout(notasToastTimer);
        notasToastTimer = null;
    }

    notasToastTimer = setTimeout(() => {
        notasToast.classList.remove('is-visible');

        notasToastTimer = setTimeout(() => {
            notasToast.hidden = true;
            notasToastTimer = null;
        }, 220);
    }, 2600);
}

function piscarBotaoSalvo() {
    if (!notaSalvarBotao) return;

    const textoOriginal = notaSalvarBotao.textContent;
    notaSalvarBotao.textContent = 'Salvo ✓';
    notaSalvarBotao.classList.add('is-confirmado');

    setTimeout(() => {
        notaSalvarBotao.textContent = textoOriginal;
        notaSalvarBotao.classList.remove('is-confirmado');
    }, 1500);
}

/* ---------- Renderização ---------- */

function formatarData(iso) {
    if (!iso) return '';

    try {
        const data = new Date(iso);
        const agora = new Date();
        const mesmoDia = data.toDateString() === agora.toDateString();

        if (mesmoDia) {
            return data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        }

        return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
    } catch (e) {
        return '';
    }
}

function notaAtiva() {
    return notas.itens.find((n) => n.id === notas.ativaId) || null;
}

function atualizarBadge() {
    if (!notasBadge) return;

    const total = notas.itens.length;
    notasBadge.hidden = total === 0;
    notasBadge.textContent = String(total);
}

function renderizarLista() {
    const termo = (notasBusca?.value || '').trim().toLowerCase();

    const filtradas = termo
        ? notas.itens.filter((n) =>
            `${n.titulo || ''} ${n.conteudo || ''}`.toLowerCase().includes(termo)
        )
        : notas.itens;

    notasLista.replaceChildren();

    if (filtradas.length === 0) {
        notasVazio.hidden = false;
        notasVazio.textContent = termo
            ? 'Nenhuma nota encontrada para essa busca.'
            : 'Nenhuma nota ainda. Clique em “Nova nota” para começar.';
        return;
    }

    notasVazio.hidden = true;

    const fragmento = document.createDocumentFragment();

    filtradas.forEach((nota) => {
        const item = document.createElement('li');
        item.className = 'nota-item';
        if (nota.id === notas.ativaId) {
            item.classList.add('is-ativa');
        }

        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'nota-item-btn';
        botao.setAttribute('aria-current', nota.id === notas.ativaId ? 'true' : 'false');

        const titulo = document.createElement('span');
        titulo.className = 'nota-item-titulo';
        titulo.textContent = nota.titulo || 'Sem título';

        const previa = document.createElement('span');
        previa.className = 'nota-item-previa';
        previa.textContent = (nota.conteudo || '').trim() || 'Nota vazia';

        const data = document.createElement('span');
        data.className = 'nota-item-data';
        data.textContent = formatarData(nota.atualizado_em);

        botao.append(titulo, previa, data);
        botao.addEventListener('click', () => selecionarNota(nota.id));

        item.appendChild(botao);
        fragmento.appendChild(item);
    });

    notasLista.appendChild(fragmento);
}

function renderizarEditor() {
    const nota = notaAtiva();

    const temNota = Boolean(nota);
    notasTitulo.disabled = !temNota;
    notasConteudo.disabled = !temNota;
    notaSalvarBotao.disabled = !temNota;
    notaExcluirBotao.disabled = !temNota;

    if (!temNota) {
        notasTitulo.value = '';
        notasConteudo.value = '';
        definirStatus('Selecione uma nota para editar.');
        return;
    }

    notasTitulo.value = nota.titulo || '';
    notasConteudo.value = nota.conteudo || '';

    if (!nota.suja) {
        definirStatus(`Salvo ${formatarData(nota.atualizado_em) || 'agora'}`, 'salvo');
    }
}

function renderizarTudo() {
    renderizarLista();
    renderizarEditor();
    atualizarBadge();
}

/* ---------- Ações ---------- */

async function selecionarNota(id) {
    if (notas.ativaId === id) return;

    // Salva a nota atual antes de trocar (evita perder edição)
    await salvarNotaAtiva(false, null, true);

    // O usuário pode ter clicado em outra nota durante o salvamento
    if (notas.ativaId === id) return;

    notas.ativaId = id;
    renderizarTudo();
}

function criarNota() {
    const agora = new Date().toISOString();
    const nova = {
        // id temporário: ainda não existe no banco (vira UUID ao salvar)
        id: `pendente-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        nova: true,
        suja: true,
        salvando: false,
        titulo: 'Nova nota',
        conteudo: '',
        criado_em: agora,
        atualizado_em: agora
    };

    notas.itens.unshift(nova);
    notas.ativaId = nova.id;
    renderizarTudo();

    // Grava a nova nota automaticamente (e mostra "Salvando...")
    agendarSalvamento();

    notasTitulo.focus();
    notasTitulo.select();
}

/* Grava uma nota no banco (Supabase ou localStorage).
   Cada nota tem a própria flag "suja": assim uma edição nunca é perdida
   ao trocar de nota no meio de uma gravação. */
async function gravarNota(nota) {
    const idAntes = nota.id;
    let resultado = { success: false };

    try {
        resultado = await salvarNota({
            id: nota.nova ? null : nota.id,
            titulo: (nota.titulo || '').trim() || 'Sem título',
            conteudo: nota.conteudo || ''
        }) || { success: false };
    } catch (erro) {
        console.error('Erro ao salvar nota:', erro);
    }

    // Liberado antes de resolver a promessa (para que a próxima rodada comece)
    nota.salvando = false;

    // O Supabase devolve o id real (uuid) - guarda para os próximos salvamentos
    if (resultado.nota && resultado.nota.id) {
        nota.id = resultado.nota.id;
        nota.nova = false;

        // Só troca a nota ativa se ela ainda for a nota que acabou de ser salva
        if (notas.ativaId === idAntes) notas.ativaId = nota.id;
    }

    if (resultado.nota && resultado.nota.atualizado_em) {
        nota.atualizado_em = resultado.nota.atualizado_em;
    }

    if (!resultado.success) {
        nota.suja = true;
    }

    return resultado;
}

/**
 * Salva a nota ativa.
 * @param {boolean} imediato - true quando o usuário pediu para salvar (botão/Ctrl+S)
 * @param {Object|null} notaAlvo - nota específica (usado nas gravações encadeadas)
 * @param {boolean} avisar - true para mostrar o aviso flutuante "Nota salva"
 */
async function salvarNotaAtiva(imediato = false, notaAlvo = null, avisar = false) {
    const nota = notaAlvo || notaAtiva();
    if (!nota) return;

    if (notas.timer) {
        clearTimeout(notas.timer);
        notas.timer = null;
    }

    // Já está gravando esta nota: espera terminar e grava o texto mais recente
    if (nota.salvando) {
        nota.suja = true;

        try {
            await nota.promessa;
        } catch (erro) {
            /* erro já tratado em gravarNota */
        }

        if (!nota.suja) return;
        return salvarNotaAtiva(imediato, nota, avisar);
    }

    // Nada novo para gravar
    if (!nota.suja) {
        if (imediato) {
            piscarBotaoSalvo();
            mostrarToast('Nota já está salva');
        }
        return;
    }

    nota.suja = false;
    nota.salvando = true;

    const promessa = gravarNota(nota);
    nota.promessa = promessa;

    const resultado = await promessa;

    const ativa = notas.ativaId === nota.id;

    renderizarLista();
    atualizarBadge();

    // Só redesenha o editor se a nota salva ainda for a que está aberta
    // (evita sobrescrever o texto que o usuário começou a digitar em outra nota)
    if (ativa && !nota.suja) {
        renderizarEditor();
    }

    if (!resultado.success) {
        if (ativa) {
            definirStatus('Não foi possível salvar.', 'erro');
            mostrarToast('Falha ao salvar a nota', 'erro');
        }
        return;
    }

    // O usuário digitou durante a gravação: salva de novo com o texto mais recente
    if (nota.suja) {
        if (ativa) definirStatus('Salvando...', 'salvando');
        return salvarNotaAtiva(imediato, nota, avisar);
    }

    // A nota salva não é a que está aberta: não mexe no status da tela
    if (!ativa) return;

    if (resultado.origem === 'supabase') {
        definirStatus(`Salvo na sua conta ${formatarData(nota.atualizado_em) || ''}`.trim(), 'salvo');
        mostrarAviso(false);
        if (avisar) mostrarToast('Nota salva na sua conta');
    } else {
        definirStatus('Salvo só neste navegador', 'salvo');
        mostrarAviso(notas.logged);
        if (avisar) mostrarToast('Nota salva (só neste navegador)');
    }

    if (imediato) piscarBotaoSalvo();
}

function agendarSalvamento() {
    const nota = notaAtiva();
    if (!nota) return;

    nota.suja = true;
    definirStatus('Salvando...', 'salvando');

    if (notas.timer) clearTimeout(notas.timer);
    notas.timer = setTimeout(() => salvarNotaAtiva(), ATRASO_AUTOSAVE);
}

async function excluirNota() {
    const nota = notaAtiva();
    if (!nota) return;

    // Confirmação em dois passos (evita diálogo nativo)
    if (notaExcluirBotao.dataset.confirmar !== 'true') {
        notaExcluirBotao.dataset.confirmar = 'true';
        notaExcluirBotao.textContent = 'Tem certeza?';
        notaExcluirBotao.classList.add('is-confirmando');

        setTimeout(() => {
            if (!notaExcluirBotao) return;
            notaExcluirBotao.dataset.confirmar = 'false';
            notaExcluirBotao.textContent = 'Excluir';
            notaExcluirBotao.classList.remove('is-confirmando');
        }, 3000);

        return;
    }

    notaExcluirBotao.dataset.confirmar = 'false';
    notaExcluirBotao.textContent = 'Excluir';
    notaExcluirBotao.classList.remove('is-confirmando');

    if (notas.timer) {
        clearTimeout(notas.timer);
        notas.timer = null;
    }

    await removerNota(nota.id);

    notas.itens = notas.itens.filter((n) => n.id !== nota.id);
    notas.ativaId = notas.itens.length > 0 ? notas.itens[0].id : null;
    nota.suja = false;

    renderizarTudo();
}

function mostrarAviso(mostrar) {
    if (!notasAviso) return;
    notasAviso.hidden = !mostrar;
}

/* ---------- Eventos ---------- */

notaNovaBotao?.addEventListener('click', criarNota);
notaSalvarBotao?.addEventListener('click', () => salvarNotaAtiva(true, null, true));
notaExcluirBotao?.addEventListener('click', excluirNota);
notasBusca?.addEventListener('input', renderizarLista);

notasTitulo?.addEventListener('input', () => {
    const nota = notaAtiva();
    if (!nota) return;
    nota.titulo = notasTitulo.value;
    agendarSalvamento();
    renderizarLista();
    atualizarBadge();
});

notasConteudo?.addEventListener('input', () => {
    const nota = notaAtiva();
    if (!nota) return;
    nota.conteudo = notasConteudo.value;
    agendarSalvamento();
});

notasTitulo?.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
        evento.preventDefault();
        notasConteudo.focus();
    }
});

/* Salva ao sair do campo (blur).
   Se o foco continuar dentro do editor (ex.: do título para o conteúdo),
   não salva — evita gravações desnecessárias. */
notasEditor?.addEventListener('focusout', (evento) => {
    const proximo = evento.relatedTarget;

    if (proximo && notasEditor.contains(proximo)) return;

    // Os botões de ação cuidam do próprio salvamento
    if (proximo === notaSalvarBotao || proximo === notaExcluirBotao) return;

    const nota = notaAtiva();
    if (!nota || !nota.suja) return;

    salvarNotaAtiva(false, null, true);
});

/* Salva quando a aba perde o foco ou a página é fechada
   (não dá pra esperar a resposta do Supabase nesses casos, mas tentamos) */
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;

    const nota = notaAtiva();
    if (!nota || !nota.suja) return;

    salvarNotaAtiva();
});

window.addEventListener('pagehide', () => {
    const nota = notaAtiva();
    if (!nota || !nota.suja) return;

    salvarNotaAtiva();
});

// Ctrl/Cmd + S salva
document.addEventListener('keydown', (evento) => {
    if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 's') {
        evento.preventDefault();
        salvarNotaAtiva(true, null, true);
    }
});

// Esc volta para o lançador de apps
document.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Escape' || !appAtual) return;

    const emCampo = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (emCampo) return;

    evento.preventDefault();
    voltarAoLancador();
});

/* ---------- Carga inicial ---------- */

async function carregarNotas() {
    try {
        const usuario = await usuarioComAcesso();
        notas.logged = Boolean(usuario);

        const lista = await obterNotas();
        notas.itens = (Array.isArray(lista) ? lista : []).map((nota) => ({
            ...nota,
            suja: false,
            salvando: false
        }));
        notas.ativaId = notas.itens.length > 0 ? notas.itens[0].id : null;

        renderizarTudo();

        if (!notas.logged) {
            mostrarAviso(false);
            definirStatus(
                notas.itens.length > 0
                    ? 'Salvo só neste navegador (entre na sua conta para salvar na nuvem)'
                    : 'Entre na sua conta para salvar suas notas na nuvem.'
            );
        }
    } catch (erro) {
        console.error('Erro ao carregar notas:', erro);
        definirStatus('Não foi possível carregar as notas.', 'erro');
    }
}

carregarNotas();
