/* ==========================================================
   CALENDÁRIO - feriados do Brasil (BrasilAPI)
   ==========================================================
   Consulta GET https://brasilapi.com.br/api/feriados/v1/{ano}
   (UF opcional em ?uf=XX). A resposta traz data, nome e tipo
   (national/state).

   Regras deste módulo:
   - Cache por ano (+ UF) no localStorage: evita repetir chamadas.
   - Se a API falhar, usa o cache salvo (mesmo antigo) e avisa.
   - Feriados NUNCA viram eventos do usuário: fica em estado
     próprio, separado da persistência de compromissos.
   - Deduplicação por data+nome ao montar a lista.
   ========================================================== */

const URL_BASE = 'https://brasilapi.com.br/api/feriados/v1';
const CHAVE_CACHE = 'feriadosBrasilApi';
const TTL_CACHE_MS = 12 * 60 * 60 * 1000; // 12h de frescor; depois disso, revalida
const TIMEOUT_MS = 9000;

function lerCache() {
    try {
        const bruto = localStorage.getItem(CHAVE_CACHE);
        const dados = bruto ? JSON.parse(bruto) : {};
        return dados && typeof dados === 'object' ? dados : {};
    } catch (e) {
        return {};
    }
}

function gravarCache(cache) {
    try {
        localStorage.setItem(CHAVE_CACHE, JSON.stringify(cache));
    } catch (e) {
        // sem espaço/privacidade: segue sem cache, sem quebrar nada
    }
}

function chaveDoAno(ano, uf) {
    return uf ? `${ano}:${uf.toUpperCase()}` : String(ano);
}

/** Normaliza um item da API; devolve null se estiver malformado */
function normalizarFeriado(item, uf) {
    if (!item || typeof item !== 'object') return null;
    if (typeof item.date !== 'string' || typeof item.name !== 'string') return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return null;

    return {
        data: item.date,
        nome: item.name.trim(),
        tipo: item.type === 'state' ? 'state' : 'national',
        uf: item.type === 'state' ? String(uf || '').toUpperCase() : null
    };
}

/**
 * Carrega os feriados de um ano.
 *
 * @param {number} ano
 * @param {string} [uf] - sigla opcional (ex.: 'SP'); vazio = só nacionais
 * @param {Object} [opcoes]
 * @param {boolean} [opcoes.forcar] - ignora o cache fresco e vai à API
 * @returns {Promise<{
 *   feriados: Array<{data: string, nome: string, tipo: string, uf: string|null}>,
 *   origem: 'api'|'cache'|'cache-expirado'|'vazio',
 *   aviso: string|null,
 *   atualizadoEm: string|null
 * }>}
 */
export async function carregarFeriados(ano, uf = '', { forcar = false } = {}) {
    const chave = chaveDoAno(ano, uf);
    const cache = lerCache();
    const entrada = cache[chave];
    const agora = Date.now();

    const doCache = () => ({
        feriados: Array.isArray(entrada.itens) ? entrada.itens : [],
        origem: entrada.fetched_at && agora - entrada.fetched_at < TTL_CACHE_MS
            ? 'cache'
            : 'cache-expirado',
        aviso: null,
        atualizadoEm: entrada.fetched_at ? new Date(entrada.fetched_at).toISOString() : null
    });

    // Cache fresco: nem vai à rede
    if (!forcar && entrada && Array.isArray(entrada.itens) &&
        agora - entrada.fetched_at < TTL_CACHE_MS) {
        return doCache();
    }

    try {
        const url = uf
            ? `${URL_BASE}/${ano}?uf=${encodeURIComponent(uf.toUpperCase())}`
            : `${URL_BASE}/${ano}`;

        const controlador = new AbortController();
        const relogio = setTimeout(() => controlador.abort(), TIMEOUT_MS);

        const resposta = await fetch(url, {
            signal: controlador.signal,
            headers: { Accept: 'application/json' }
        });
        clearTimeout(relogio);

        if (!resposta.ok) {
            throw new Error(`A BrasilAPI respondeu ${resposta.status}.`);
        }

        const json = await resposta.json();
        if (!Array.isArray(json)) {
            throw new Error('Resposta inválida da BrasilAPI.');
        }

        // Deduplica por data + nome (a API pode repetir em some UFs)
        const vistos = new Set();
        const feriados = [];
        for (const item of json) {
            const normalizado = normalizarFeriado(item, uf);
            if (!normalizado) continue;
            const identidade = `${normalizado.data}|${normalizado.nome}`;
            if (vistos.has(identidade)) continue;
            vistos.add(identidade);
            feriados.push(normalizado);
        }
        feriados.sort((a, b) => a.data.localeCompare(b.data));

        cache[chave] = { itens: feriados, fetched_at: agora };
        gravarCache(cache);

        return {
            feriados,
            origem: 'api',
            aviso: null,
            atualizadoEm: new Date(agora).toISOString()
        };
    } catch (erro) {
        console.warn('Falha ao carregar feriados da BrasilAPI:', erro);

        if (entrada && Array.isArray(entrada.itens) && entrada.itens.length >= 0) {
            // Tem cache salvo: usa mesmo antigo e avisa de forma discreta
            return {
                feriados: entrada.itens,
                origem: 'cache-expirado',
                aviso: 'Feriados podem estar desatualizados (sem conexão com a BrasilAPI).',
                atualizadoEm: entrada.fetched_at
                    ? new Date(entrada.fetched_at).toISOString()
                    : null
            };
        }

        // Nada salvo: devolve vazio com aviso — o calendário segue funcionando
        return {
            feriados: [],
            origem: 'vazio',
            aviso: 'Não foi possível carregar os feriados. Tente novamente.',
            atualizadoEm: null
        };
    }
}

/**
 * Mapa data -> feriados daquele dia (para exibir na grade).
 * @param {Array} feriados
 * @returns {Map<string, Array>}
 */
export function feriadosPorData(feriados) {
    const mapa = new Map();
    for (const feriado of feriados || []) {
        if (!mapa.has(feriado.data)) mapa.set(feriado.data, []);
        mapa.get(feriado.data).push(feriado);
    }
    return mapa;
}
