/* ==========================================================
   CONVERSOR DE ARQUIVOS - monitor de rede (para testes)
   ==========================================================
   Instrumenta as APIs de rede do navegador (fetch, XHR,
   WebSocket, EventSource, sendBeacon) e registra qualquer
   chamada feita DURANTE a janela de conversão.

   A conversão em si nunca chama essas APIs; o monitor existe
   para comprovar isso nos testes. Ele NÃO bloqueia nem envia
   nada — apenas observa.

   Uso nos testes (console do navegador):
     __conversorDebug.ultimaConversao
     __conversorDebug.relatorioRede()
   ========================================================== */

let instalado = false;

const estado = {
    ativa: false,
    ferramentaId: null,
    inicio: 0,
    indiceRecursosInicio: 0,
    chamadas: [],
    ultimaConversao: null,
    historico: []
};

function urlDeRecurso(entrada) {
    try {
        if (typeof entrada === 'string') return entrada;
        if (entrada && typeof entrada.url === 'string') return entrada.url;
        if (entrada instanceof URL) return entrada.href;
        return String(entrada ?? '');
    } catch (e) {
        return '(url desconhecida)';
    }
}

function registrar(tipo, entrada) {
    if (!estado.ativa) return;
    estado.chamadas.push({
        tipo,
        url: urlDeRecurso(entrada),
        emMs: Math.round(performance.now() - estado.inicio)
    });
}

function instalarHooks() {
    if (instalado) return;
    instalado = true;

    try {
        if (typeof performance !== 'undefined' && performance.setResourceTimingBufferSize) {
            performance.setResourceTimingBufferSize(1000);
        }
    } catch (e) {
        /* opcional */
    }

    // fetch
    if (typeof window.fetch === 'function') {
        const fetchOriginal = window.fetch.bind(window);
        window.fetch = function (entrada, init) {
            registrar('fetch', entrada);
            return fetchOriginal(entrada, init);
        };
    }

    // XMLHttpRequest
    if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype.open) {
        const abrirOriginal = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (metodo, url, ...resto) {
            registrar('xhr', url);
            return abrirOriginal.call(this, metodo, url, ...resto);
        };
    }

    // navigator.sendBeacon
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const beaconOriginal = navigator.sendBeacon.bind(navigator);
        navigator.sendBeacon = function (url, dados) {
            registrar('sendBeacon', url);
            return beaconOriginal(url, dados);
        };
    }

    // WebSocket
    if (typeof window.WebSocket === 'function') {
        const WSOriginal = window.WebSocket;
        try {
            window.WebSocket = new Proxy(WSOriginal, {
                construct(alvo, args, novoAlvo) {
                    registrar('websocket', args[0]);
                    return Reflect.construct(alvo, args, novoAlvo === window.WebSocket ? alvo : novoAlvo);
                }
            });
        } catch (e) {
            /* se o navegador não permitir Proxy aqui, segue sem este hook */
        }
    }

    // EventSource
    if (typeof window.EventSource === 'function') {
        const ESOriginal = window.EventSource;
        try {
            window.EventSource = new Proxy(ESOriginal, {
                construct(alvo, args, novoAlvo) {
                    registrar('eventsource', args[0]);
                    return Reflect.construct(alvo, args, novoAlvo === window.EventSource ? alvo : novoAlvo);
                }
            });
        } catch (e) {
            /* opcional */
        }
    }
}

export function iniciarMonitorRede() {
    instalarHooks();
    return {
        iniciarJanelaConversao,
        finalizarJanelaConversao,
        relatorioRede
    };
}

export function iniciarJanelaConversao(ferramentaId) {
    instalarHooks();
    estado.ativa = true;
    estado.ferramentaId = String(ferramentaId || '');
    estado.inicio = performance.now();
    estado.indiceRecursosInicio = performance.getEntriesByType('resource').length;
    estado.chamadas = [];
}

function origemDe(url) {
    try {
        return new URL(url, location.href).origin;
    } catch (e) {
        return '';
    }
}

export function listarNovosRecursos(inicioIndice) {
    const entradas = performance.getEntriesByType('resource').slice(inicioIndice);
    return entradas.map((e) => ({
        url: e.name,
        tipo: e.initiatorType || '',
        origem: origemDe(e.name),
        externo: origemDe(e.name) !== location.origin && !/^(data|blob):/.test(e.name)
    }));
}

export function finalizarJanelaConversao() {
    const duracaoMs = Math.round(performance.now() - estado.inicio);
    const recursos = listarNovosRecursos(estado.indiceRecursosInicio);
    const relatorio = {
        ferramenta: estado.ferramentaId,
        duracaoMs,
        chamadasRedeDuranteConversao: [...estado.chamadas],
        recursosCarregados: recursos.map((r) => r.url),
        recursosExternos: recursos.filter((r) => r.externo).map((r) => r.url),
        semChamadasDeRede: estado.chamadas.length === 0,
        semRecursosExternos: recursos.every((r) => !r.externo)
    };
    estado.ativa = false;
    estado.ultimaConversao = relatorio;
    estado.historico.push(relatorio);
    if (estado.historico.length > 30) estado.historico.shift();
    return relatorio;
}

export function relatorioRede() {
    return {
        ativa: estado.ativa,
        ultimaConversao: estado.ultimaConversao,
        historico: [...estado.historico]
    };
}
