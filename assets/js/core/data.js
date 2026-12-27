/**
 * Camada de Abstração de Dados - PortoSeguro
 * 
 * Fornece interface unificada para:
 * - Supabase (quando configurado e usuário autenticado)
 * - localStorage/JSON (fallback para usuários não logados ou Supabase não configurado)
 * 
 * Todas as funções retornam Promises para consistência.
 */

import { getSupabaseClient, isSupabaseConfigured as checkSupabaseConfigured, SUPABASE_CONFIG } from './supabase-config.js?v=21';
import {
    emailPermitido,
    encerrarSessao,
    mensagemAcessoNegado
} from './auth-guard.js?v=21';

// Re-export isSupabaseConfigured for other modules
export function isSupabaseConfigured() {
    return checkSupabaseConfigured();
}

// ============================================================
// UTILITÁRIOS INTERNOS
// ============================================================

// Chaves do localStorage (fallback)
const STORAGE_KEYS = {
    HISTORICO: 'historicoEncontros',
    PENDENTES: 'pendentesEncontros',
    NOTAS: 'notasEncontros',
    EVENTOS: 'eventosCalendario',
    PROFILE_PHOTO: 'profilePhoto'
};

// Cache em memória para dados públicos (encontros, poemas)
let publicDataCache = {
    encontros: null,
    poemas: null,
    cacheTime: null
};

const CACHE_DURATION = 5 * 60 * 1000; // 5 minutos

// Verifica se o cache ainda é válido
function isCacheValid() {
    return publicDataCache.cacheTime && 
           (Date.now() - publicDataCache.cacheTime) < CACHE_DURATION;
}

// Escape HTML para prevenir XSS
export function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Converte "<3" (que o navegador interpreta como tag HTML) em emoji ❤️
export function normalizarCoracoes(text) {
    if (!text) return '';
    return text.replace(/<3/g, '❤️');
}

/**
 * Sanitiza URLs externas antes de usá-las em `href`.
 * Bloqueia esquemas perigosos (javascript:, data:, vbscript:, file:).
 *
 * @param {string} url
 * @returns {string} URL segura ou '#'
 */
export function sanitizarUrlExterno(url) {
    const bruto = String(url || '').trim();
    if (!bruto) return '#';

    // Âncoras e caminhos internos são permitidos
    if (bruto.startsWith('#') || bruto.startsWith('/')) return bruto;

    try {
        const parsed = new URL(bruto, window.location.origin);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
        return '#';
    } catch (error) {
        return '#';
    }
}

// Limite de tamanho da foto de perfil (evita estourar o storage/localStorage)
export const TAMANHO_MAX_FOTO = 5 * 1024 * 1024; // 5 MB

/**
 * Valida se o data URL é uma imagem dentro do limite de tamanho.
 * @param {string} dataUrl
 * @returns {{ok: boolean, erro: string|null}}
 */
export function validarFotoPerfil(dataUrl) {
    const bruto = String(dataUrl || '');

    const match = bruto.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
    if (!match) {
        return { ok: false, erro: 'Arquivo inválido: use uma imagem (JPG, PNG ou WEBP).' };
    }

    // Tamanho aproximado a partir do base64
    const base64 = bruto.slice(match[0].length);
    const bytes = Math.floor((base64.length * 3) / 4);

    if (bytes > TAMANHO_MAX_FOTO) {
        return {
            ok: false,
            erro: `Foto muito grande (${Math.round(bytes / 1024 / 1024)}MB). Use uma imagem de até 5MB.`
        };
    }

    return { ok: true, erro: null };
}

// Formata data para exibição
export function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Gera ID único para itens locais
function generateLocalId() {
    return 'local_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// ============================================================
// AUTENTICAÇÃO
// ============================================================

/**
 * Faz login com Google via Supabase Auth
 * IMPORTANTE: valida a whitelist de e-mails. Se o e-mail não estiver
 * autorizado, a sessão é encerrada imediatamente (signOut).
 * @returns {Promise<{user: Object|null, error: Error|null}>}
 */
export async function fazerLoginGoogle() {
    const supabase = getSupabaseClient();
    if (!supabase) {
        return { user: null, error: new Error('Supabase não configurado') };
    }
    
    try {
        const { data, error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: window.location.origin + window.location.pathname
            }
        });
        
        if (error) throw error;

        // Se o provider retornou o usuário direto, já valida a whitelist
        if (data?.user) {
            const permitido = await emailPermitido(data.user.email);
            if (!permitido) {
                await encerrarSessao();
                return {
                    user: null,
                    error: new Error(mensagemAcessoNegado())
                };
            }
        }

        return { user: data?.user ?? null, error: null };
    } catch (error) {
        console.error('Erro no login Google:', error);
        return { user: null, error };
    }
}

/**
 * Faz logout do usuário atual
 * @returns {Promise<{error: Error|null}>}
 */
export async function fazerLogout() {
    const supabase = getSupabaseClient();
    if (!supabase) {
        return { error: null }; // Sem Supabase, nada para fazer
    }
    
    try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        return { error: null };
    } catch (error) {
        console.error('Erro no logout:', error);
        return { error };
    }
}

/**
 * Obtém o usuário autenticado atual
 * Usa getSession() (leitura local) para não travar a interface com uma
 * chamada de rede a cada carregamento de página.
 * @returns {Promise<Object|null>}
 */
export async function obterUsuario() {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    
    try {
        const { data: { session } } = await supabase.auth.getSession();
        return session?.user ?? null;
    } catch (error) {
        console.error('Erro ao obter usuário:', error);
        return null;
    }
}

// ============================================================
// WHITELIST DE ACESSO (CAMADA DE DADOS)
// ============================================================
//
// Usuários autenticados que NÃO estão na whitelist (`allowed_users`)
// nunca leem nem gravam dados no Supabase: caem no fallback localStorage.
// A proteção definitiva continua sendo o RLS restritivo no banco.

let cacheAcesso = { email: null, permitido: false, timestamp: 0 };
const CACHE_ACESSO_MS = 60 * 1000; // 1 minuto

/**
 * Retorna o usuário SOMENTE se o e-mail estiver autorizado na whitelist.
 * @returns {Promise<Object|null>}
 */
export async function usuarioComAcesso() {
    const userSessao = await obterUsuario();
    if (!userSessao) return null;

    const email = String(userSessao.email || '').trim().toLowerCase();
    if (!email) return null;

    const agora = Date.now();

    if (
        cacheAcesso.email === email &&
        (agora - cacheAcesso.timestamp) < CACHE_ACESSO_MS
    ) {
        return cacheAcesso.permitido ? userSessao : null;
    }

    const permitido = await emailPermitido(email);
    cacheAcesso = { email, permitido, timestamp: agora };

    return permitido ? userSessao : null;
}

/**
 * Limpa o cache da whitelist (usar após login/logout).
 */
export function limparCacheAcesso() {
    cacheAcesso = { email: null, permitido: false, timestamp: 0 };
}

/**
 * Observa mudanças no estado de autenticação
 * @param {Function} callback - Função chamada com (user|null)
 * @returns {Function} Função para cancelar a observação
 */
export function observarAuth(callback) {
    const supabase = getSupabaseClient();
    if (!supabase) {
        callback(null);
        return () => {};
    }
    
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        callback(session?.user ?? null);
    });
    
    return () => subscription.unsubscribe();
}

// ============================================================
// DADOS PÚBLICOS (ENCONTROS E POEMAS)
// ============================================================

/**
 * Lista todos os encontros
 * @param {boolean} forceRefresh - Força recarregar do servidor
 * @returns {Promise<Array>}
 */
export async function listarEncontros(forceRefresh = false) {
    // Tenta Supabase primeiro
    if (isSupabaseConfigured() && !forceRefresh && isCacheValid() && publicDataCache.encontros) {
        return publicDataCache.encontros;
    }
    
    const supabase = getSupabaseClient();
    if (supabase) {
        try {
            const { data, error } = await supabase
                .from('encontros')
                .select('*')
                .order('categoria', { ascending: true })
                .order('titulo', { ascending: true });
            
            if (error) throw error;
            
            // Adapta campos do banco para formato esperado pelo frontend
            const encontros = data.map(item => ({
                id: item.id,
                categoria: item.categoria,
                icone: item.icone,
                titulo: item.titulo,
                descricao: normalizarCoracoes(item.descricao),
                duracao: item.duracao,
                custo: item.custo,
                link: item.link,
                linkTexto: item.link_texto
            }));
            
            publicDataCache.encontros = encontros;
            publicDataCache.cacheTime = Date.now();
            return encontros;
        } catch (error) {
            console.warn('Erro ao buscar encontros no Supabase, usando fallback:', error);
        }
    }
    
    // Fallback: JSON local
    try {
        const response = await fetch(new URL('../../assets/data/encontros.json', import.meta.url));
        if (!response.ok) throw new Error('Falha ao carregar JSON local');
        const encontros = await response.json();
        publicDataCache.encontros = encontros.map(e => ({
            ...e,
            descricao: normalizarCoracoes(e.descricao)
        }));
        publicDataCache.cacheTime = Date.now();
        return publicDataCache.encontros;
    } catch (error) {
        console.error('Erro ao carregar encontros:', error);
        return [];
    }
}

/**
 * Lista todos os poemas
 *
 * Estratégia "stale-while-revalidate" (carregamento instantâneo):
 *   1. cache em memória            -> instantâneo
 *   2. cache no localStorage       -> instantâneo (sem rede)
 *   3. JSON local (assets/data/poemas.json)-> instantâneo (sem rede)
 *   4. Supabase                    -> fonte da verdade (em segundo plano)
 *
 * Antes, a página ficava esperando uma ida ao Supabase (centenas de ms
 * em 4G) antes de mostrar qualquer poema. Agora ela mostra na hora e
 * atualiza sozinha quando a resposta do servidor chega.
 *
 * @param {boolean} forceRefresh - Força recarregar do servidor
 * @returns {Promise<Array>}
 */
export async function listarPoemas(forceRefresh = false) {
    if (isSupabaseConfigured() && !forceRefresh && isCacheValid() && publicDataCache.poemas) {
        return publicDataCache.poemas;
    }

    // 2) Cache local (localStorage) - devolve na hora e revalida depois
    const local = lerCacheLocalPoemas();
    if (!forceRefresh && local && local.poemas.length > 0) {
        publicDataCache.poemas = local.poemas;
        publicDataCache.cacheTime = local.timestamp;
        revalidarPoemas();
        return local.poemas;
    }

    // 3) JSON local - também instantâneo (3 KB) e revalida depois
    if (!forceRefresh) {
        const json = await buscarPoemasDoJsonLocal();
        if (json.length > 0) {
            publicDataCache.poemas = json;
            publicDataCache.cacheTime = Date.now();
            gravarCacheLocalPoemas(json);
            revalidarPoemas();
            return json;
        }
    }

    // 4) Supabase (fonte da verdade)
    const poemas = await buscarPoemasNoSupabase();
    if (poemas) {
        publicDataCache.poemas = poemas;
        publicDataCache.cacheTime = Date.now();
        gravarCacheLocalPoemas(poemas);
        return poemas;
    }

    return publicDataCache.poemas || [];
}

// ============================================================
// POEMAS - CACHE LOCAL E REVALIDAÇÃO
// ============================================================

const CHAVE_CACHE_POEMAS = 'porto-cache-poemas';
const TTL_CACHE_POEMAS = 30 * 60 * 1000; // 30 minutos

// Ouvintes avisados quando a versão do servidor chega
const ouvintesPoemas = [];

/**
 * Registra um callback para receber a versão atualizada dos poemas.
 * @param {Function} fn
 */
export function aoMudarPoemas(fn) {
    if (typeof fn === 'function') {
        ouvintesPoemas.push(fn);
    }
}

function notificarPoemas(poemas) {
    ouvintesPoemas.forEach((fn) => {
        try {
            fn(poemas);
        } catch (e) {
            console.warn('Erro ao atualizar os poemas na tela:', e);
        }
    });
}

/** Assinatura simples para saber se o conteúdo mudou mesmo */
function assinaturaPoemas(poemas) {
    return (poemas || [])
        .map((p) => `${p.id || ''}|${p.titulo || ''}|${(p.texto || '').length}|${p.fraseFinal || ''}`)
        .join('#');
}

function lerCacheLocalPoemas() {
    try {
        const bruto = localStorage.getItem(CHAVE_CACHE_POEMAS);
        if (!bruto) return null;

        const dados = JSON.parse(bruto);
        if (!dados || !Array.isArray(dados.poemas)) return null;

        return {
            poemas: dados.poemas,
            timestamp: Number(dados.timestamp) || 0
        };
    } catch (e) {
        return null;
    }
}

function gravarCacheLocalPoemas(poemas) {
    try {
        localStorage.setItem(
            CHAVE_CACHE_POEMAS,
            JSON.stringify({ timestamp: Date.now(), poemas })
        );
    } catch (e) {
        /* localStorage cheio/bloqueado - segue sem cache */
    }
}

async function buscarPoemasDoJsonLocal() {
    try {
        // Caminho resolvido a partir do próprio módulo (assets/js/core/data.js),
        // então funciona igual em qualquer página (sem 404).
        const url = new URL('../../assets/data/poemas.json', import.meta.url);
        const response = await fetch(url);
        if (!response.ok) throw new Error('Falha ao carregar JSON local');

        const poemas = await response.json();
        return (Array.isArray(poemas) ? poemas : []).map((p) => ({
            ...p,
            fraseFinal: normalizarCoracoes(p.fraseFinal)
        }));
    } catch (error) {
        return [];
    }
}

async function buscarPoemasNoSupabase() {
    const supabase = getSupabaseClient();
    if (!supabase) return null;

    try {
        const { data, error } = await supabase
            .from('poemas')
            .select('*')
            .order('titulo', { ascending: true });

        if (error) throw error;

        return data.map((item) => ({
            id: item.id,
            titulo: item.titulo,
            texto: item.texto,
            fraseFinal: normalizarCoracoes(item.frase_final)
        }));
    } catch (error) {
        console.warn('Erro ao buscar poemas no Supabase:', error);
        return null;
    }
}

/**
 * Busca a versão mais nova no Supabase em segundo plano e avisa a tela
 * se o conteúdo mudou (sem travar a renderização).
 */
function revalidarPoemas() {
    buscarPoemasNoSupabase().then((poemas) => {
        if (!poemas || poemas.length === 0) return;

        const mudou = assinaturaPoemas(poemas) !== assinaturaPoemas(publicDataCache.poemas);

        publicDataCache.poemas = poemas;
        publicDataCache.cacheTime = Date.now();
        gravarCacheLocalPoemas(poemas);

        if (mudou) {
            notificarPoemas(poemas);
        }
    }).catch(() => {
        /* silencioso: a versão local já está na tela */
    });
}

/**
 * Obtém um encontro aleatório (para o botão "Surpresa")
 * @param {string} categoria - Categoria a filtrar ('Todas' para todas)
 * @param {Array<Object>} itensExcluidos - Itens já no histórico/pendentes (para não repetir)
 * @param {string} tituloAnterior - Título do último sorteio (evita repetição imediata)
 * @returns {Promise<Object|null>}
 */
export async function obterEncontroAleatorio(categoria = 'Todas', itensExcluidos = [], tituloAnterior = null) {
    const encontros = await listarEncontros();

    // Filtra por categoria selecionada
    let disponiveis = (categoria && categoria !== 'Todas')
        ? encontros.filter(e => e.categoria === categoria)
        : [...encontros];

    // Filtra itens já marcados (histórico + pendentes)
    const chavesExcluidas = new Set(
        itensExcluidos.map(item => `${item.titulo}|${item.categoria}`)
    );
    disponiveis = disponiveis.filter(e => !chavesExcluidas.has(`${e.titulo}|${e.categoria}`));

    if (disponiveis.length === 0) return null;

    // Evita repetir o mesmo item sorteado imediatamente antes
    if (tituloAnterior) {
        const semRepeticao = disponiveis.filter(e => e.titulo !== tituloAnterior);
        if (semRepeticao.length > 0) disponiveis = semRepeticao;
    }

    const indice = Math.floor(Math.random() * disponiveis.length);
    return disponiveis[indice];
}

// ============================================================
// HISTÓRICO DO USUÁRIO
// ============================================================

/**
 * Obtém o histórico do usuário atual
 * @returns {Promise<Array>}
 */
export async function obterHistorico() {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    // Se tem Supabase configurado e usuário logado, busca do banco
    if (supabase && user) {
        try {
            const { data, error } = await supabase
                .from('historico')
                .select('*')
                .eq('user_id', user.id)
                .order('data', { ascending: false });
            
            if (error) throw error;
            
            return data.map(item => ({
                id: item.id,
                titulo: item.titulo,
                categoria: item.categoria,
                icone: item.icone,
                descricao: normalizarCoracoes(item.descricao),
                duracao: item.duracao,
                custo: item.custo,
                link: item.link,
                linkTexto: item.link_texto,
                data: item.data
            }));
        } catch (error) {
            console.warn('Erro ao buscar histórico no Supabase, usando localStorage:', error);
        }
    }
    
    // Fallback: localStorage
    try {
        const stored = localStorage.getItem(STORAGE_KEYS.HISTORICO);
        return stored ? JSON.parse(stored) : [];
    } catch (error) {
        console.error('Erro ao ler histórico do localStorage:', error);
        return [];
    }
}

/**
 * Salva um item no histórico do usuário
 * @param {Object} item - Item do encontro
 * @returns {Promise<{success: boolean, error: Error|null, origem: 'supabase'|'local'}>}
 *   `origem` indica ONDE foi salvo. Se o usuário está logado e a origem é
 *   'local', houve FALHA ao gravar no Supabase (a UI avisa o usuário).
 */
export async function salvarNoHistorico(item) {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    const itemComData = {
        ...item,
        data: item.data || new Date().toISOString()
    };
    
    // Se tem Supabase e usuário logado, salva no banco
    if (supabase && user) {
        try {
            const { error } = await supabase
                .from('historico')
                .insert({
                    user_id: user.id,
                    titulo: itemComData.titulo,
                    categoria: itemComData.categoria,
                    icone: itemComData.icone,
                    descricao: itemComData.descricao,
                    duracao: itemComData.duracao,
                    custo: itemComData.custo,
                    link: itemComData.link,
                    link_texto: itemComData.linkTexto,
                    data: itemComData.data
                });
            
            if (error) throw error;
            return { success: true, error: null, origem: 'supabase' };
        } catch (error) {
            console.warn('Erro ao salvar histórico no Supabase, usando localStorage:', error);
        }
    }
    
    // Fallback: localStorage
    try {
        const historico = await obterHistorico();
        // Evita duplicatas (mesmo título + categoria)
        const existe = historico.some(h => h.titulo === itemComData.titulo && h.categoria === itemComData.categoria);
        if (!existe) {
            historico.unshift(itemComData);
            localStorage.setItem(STORAGE_KEYS.HISTORICO, JSON.stringify(historico));
        }
        return { success: true, error: null, origem: 'local' };
    } catch (error) {
        console.error('Erro ao salvar histórico no localStorage:', error);
        return { success: false, error, origem: 'local' };
    }
}

/**
 * Remove um item do histórico
 * @param {string} itemId - ID do item (UUID do Supabase ou ID local)
 * @returns {Promise<{success: boolean, error: Error|null}>}
 */
export async function removerDoHistorico(itemId) {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    // Se é UUID do Supabase e tem usuário logado
    if (supabase && user && itemId && !itemId.startsWith('local_')) {
        try {
            const { error } = await supabase
                .from('historico')
                .delete()
                .eq('id', itemId)
                .eq('user_id', user.id);
            
            if (error) throw error;
            return { success: true, error: null, origem: 'supabase' };
        } catch (error) {
            console.warn('Erro ao remover histórico no Supabase, usando localStorage:', error);
        }
    }
    
    // Fallback: localStorage (remove por título+categoria se não for UUID)
    try {
        const historico = await obterHistorico();
        const filtrado = historico.filter(h => {
            const hId = h.id || `${h.titulo}|${h.categoria}`;
            return hId !== itemId;
        });
        localStorage.setItem(STORAGE_KEYS.HISTORICO, JSON.stringify(filtrado));
        return { success: true, error: null, origem: 'local' };
    } catch (error) {
        console.error('Erro ao remover histórico do localStorage:', error);
        return { success: false, error, origem: 'local' };
    }
}

/**
 * Limpa todo o histórico do usuário
 * @returns {Promise<{success: boolean, error: Error|null}>}
 */
export async function limparHistorico() {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    if (supabase && user) {
        try {
            const { error } = await supabase
                .from('historico')
                .delete()
                .eq('user_id', user.id);
            
            if (error) throw error;
            return { success: true, error: null, origem: 'supabase' };
        } catch (error) {
            console.warn('Erro ao limpar histórico no Supabase, usando localStorage:', error);
        }
    }
    
    try {
        localStorage.removeItem(STORAGE_KEYS.HISTORICO);
        return { success: true, error: null, origem: 'local' };
    } catch (error) {
        console.error('Erro ao limpar histórico do localStorage:', error);
        return { success: false, error, origem: 'local' };
    }
}

// ============================================================
// PENDENTES DO USUÁRIO
// ============================================================

/**
 * Obtém os pendentes do usuário atual
 * @returns {Promise<Array>}
 */
export async function obterPendentes() {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    if (supabase && user) {
        try {
            const { data, error } = await supabase
                .from('pendentes')
                .select('*')
                .eq('user_id', user.id)
                .order('data', { ascending: false });
            
            if (error) throw error;
            
            return data.map(item => ({
                id: item.id,
                titulo: item.titulo,
                categoria: item.categoria,
                icone: item.icone,
                descricao: normalizarCoracoes(item.descricao),
                duracao: item.duracao,
                custo: item.custo,
                link: item.link,
                linkTexto: item.link_texto,
                data: item.data
            }));
        } catch (error) {
            console.warn('Erro ao buscar pendentes no Supabase, usando localStorage:', error);
        }
    }
    
    try {
        const stored = localStorage.getItem(STORAGE_KEYS.PENDENTES);
        return stored ? JSON.parse(stored) : [];
    } catch (error) {
        console.error('Erro ao ler pendentes do localStorage:', error);
        return [];
    }
}

/**
 * Adiciona um item aos pendentes
 * @param {Object} item - Item do encontro
 * @returns {Promise<{success: boolean, error: Error|null, jaExiste: boolean}>}
 */
export async function adicionarAosPendentes(item) {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    const itemComData = {
        ...item,
        data: item.data || new Date().toISOString()
    };
    
    if (supabase && user) {
        try {
            const { error } = await supabase
                .from('pendentes')
                .insert({
                    user_id: user.id,
                    titulo: itemComData.titulo,
                    categoria: itemComData.categoria,
                    icone: itemComData.icone,
                    descricao: itemComData.descricao,
                    duracao: itemComData.duracao,
                    custo: itemComData.custo,
                    link: itemComData.link,
                    link_texto: itemComData.linkTexto,
                    data: itemComData.data
                });
            
            if (error) {
                // Verifica se é erro de duplicata (constraint única)
                if (error.code === '23505') {
                    return { success: true, error: null, jaExiste: true, origem: 'supabase' };
                }
                throw error;
            }
            return { success: true, error: null, jaExiste: false, origem: 'supabase' };
        } catch (error) {
            console.warn('Erro ao adicionar pendente no Supabase, usando localStorage:', error);
        }
    }
    
    try {
        const pendentes = await obterPendentes();
        const existe = pendentes.some(p => p.titulo === itemComData.titulo && p.categoria === itemComData.categoria);
        if (!existe) {
            const novoItem = { ...itemComData, id: generateLocalId() };
            pendentes.unshift(novoItem);
            localStorage.setItem(STORAGE_KEYS.PENDENTES, JSON.stringify(pendentes));
        }
        return { success: true, error: null, jaExiste: existe, origem: 'local' };
    } catch (error) {
        console.error('Erro ao adicionar pendente no localStorage:', error);
        return { success: false, error, jaExiste: false, origem: 'local' };
    }
}

/**
 * Remove um item dos pendentes
 * @param {string} itemId - ID do item
 * @returns {Promise<{success: boolean, error: Error|null}>}
 */
export async function removerDosPendentes(itemId) {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    if (supabase && user && itemId && !itemId.startsWith('local_')) {
        try {
            const { error } = await supabase
                .from('pendentes')
                .delete()
                .eq('id', itemId)
                .eq('user_id', user.id);
            
            if (error) throw error;
            return { success: true, error: null, origem: 'supabase' };
        } catch (error) {
            console.warn('Erro ao remover pendente no Supabase, usando localStorage:', error);
        }
    }
    
    try {
        const pendentes = await obterPendentes();
        const filtrado = pendentes.filter(p => {
            const pId = p.id || `${p.titulo}|${p.categoria}`;
            return pId !== itemId;
        });
        localStorage.setItem(STORAGE_KEYS.PENDENTES, JSON.stringify(filtrado));
        return { success: true, error: null, origem: 'local' };
    } catch (error) {
        console.error('Erro ao remover pendente do localStorage:', error);
        return { success: false, error, origem: 'local' };
    }
}

/**
 * Move um item de pendentes para histórico
 * @param {Object} item - Item a mover
 * @returns {Promise<{success: boolean, error: Error|null, origem: 'supabase'|'local'}>}
 */
export async function moverPendenteParaHistorico(item) {
    const [removeResult, saveResult] = await Promise.all([
        removerDosPendentes(item.id),
        salvarNoHistorico(item)
    ]);
    
    return {
        success: removeResult.success && saveResult.success,
        error: removeResult.error || saveResult.error,
        origem: removeResult.origem === 'supabase' && saveResult.origem === 'supabase'
            ? 'supabase'
            : 'local'
    };
}

// ============================================================
// BLOCO DE NOTAS (FERRAMENTAS)
// ============================================================

/**
 * Lê as notas do localStorage (sem tocar no Supabase).
 * Usado como fallback e para editar a cópia local quando o banco falha.
 * @returns {Array<Object>}
 */
function obterNotasLocais() {
    try {
        const stored = localStorage.getItem(STORAGE_KEYS.NOTAS);
        const notas = stored ? JSON.parse(stored) : [];
        return Array.isArray(notas) ? notas : [];
    } catch (error) {
        console.error('Erro ao ler notas do localStorage:', error);
        return [];
    }
}

/**
 * Obtém as notas do usuário atual.
 * @returns {Promise<Array<{id: string, titulo: string, conteudo: string, criado_em: string, atualizado_em: string}>>}
 */
export async function obterNotas() {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();

    if (supabase && user) {
        try {
            const { data, error } = await supabase
                .from('notas')
                .select('*')
                .eq('user_id', user.id)
                .order('atualizado_em', { ascending: false });

            if (error) throw error;

            return data.map((item) => ({
                id: item.id,
                titulo: item.titulo || 'Sem título',
                conteudo: item.conteudo || '',
                criado_em: item.criado_em,
                atualizado_em: item.atualizado_em
            }));
        } catch (error) {
            console.warn('Erro ao buscar notas no Supabase, usando localStorage:', error);
        }
    }

    // Fallback: localStorage
    return obterNotasLocais();
}

/**
 * Salva (cria ou atualiza) uma nota do usuário.
 * @param {Object} nota - {id?, titulo, conteudo}
 * @returns {Promise<{success: boolean, error: Error|null, origem: 'supabase'|'local', nota: Object|null}>}
 */
export async function salvarNota(nota) {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();

    const titulo = String(nota.titulo || '').trim() || 'Sem título';
    const conteudo = String(nota.conteudo || '');
    const id = nota.id || null;

    if (supabase && user) {
        try {
            const payload = {
                user_id: user.id,
                titulo,
                conteudo
            };

            let notaSalva = null;

            if (id) {
                const { data, error } = await supabase
                    .from('notas')
                    .update(payload)
                    .eq('id', id)
                    .eq('user_id', user.id)
                    .select()
                    .maybeSingle();

                if (error) throw error;
                notaSalva = data;
            } else {
                const { data, error } = await supabase
                    .from('notas')
                    .insert(payload)
                    .select()
                    .maybeSingle();

                if (error) throw error;
                notaSalva = data;
            }

            if (!notaSalva) throw new Error('Nota não encontrada ou não permitida');

            return {
                success: true,
                error: null,
                origem: 'supabase',
                nota: notaSalva
                    ? {
                        id: notaSalva.id,
                        titulo: notaSalva.titulo,
                        conteudo: notaSalva.conteudo,
                        criado_em: notaSalva.criado_em,
                        atualizado_em: notaSalva.atualizado_em
                    }
                    : { id, titulo, conteudo }
            };
        } catch (error) {
            console.warn('Erro ao salvar nota no Supabase, usando localStorage:', error);
        }
    }

    // Fallback: localStorage
    try {
        const notas = obterNotasLocais();
        const agora = new Date().toISOString();

        if (id) {
            const indice = notas.findIndex((n) => n.id === id);
            if (indice >= 0) {
                notas[indice] = { ...notas[indice], titulo, conteudo, atualizado_em: agora };
                localStorage.setItem(STORAGE_KEYS.NOTAS, JSON.stringify(notas));
                return { success: true, error: null, origem: 'local', nota: notas[indice] };
            }
        }

        const nova = {
            id: id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            titulo,
            conteudo,
            criado_em: agora,
            atualizado_em: agora
        };

        notas.unshift(nova);
        localStorage.setItem(STORAGE_KEYS.NOTAS, JSON.stringify(notas));
        return { success: true, error: null, origem: 'local', nota: nova };
    } catch (error) {
        console.error('Erro ao salvar nota no localStorage:', error);
        return { success: false, error, origem: 'local', nota: null };
    }
}

/**
 * Remove uma nota do usuário.
 * @param {string} notaId
 * @returns {Promise<{success: boolean, error: Error|null, origem: 'supabase'|'local'}>}
 */
export async function removerNota(notaId) {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();

    if (supabase && user && !String(notaId).startsWith('local-') && !String(notaId).startsWith('pendente-')) {
        try {
            const { error } = await supabase
                .from('notas')
                .delete()
                .eq('id', notaId)
                .eq('user_id', user.id);

            if (error) throw error;
            return { success: true, error: null, origem: 'supabase' };
        } catch (error) {
            console.warn('Erro ao remover nota no Supabase, usando localStorage:', error);
        }
    }

    try {
        const notas = obterNotasLocais();
        const restantes = notas.filter((n) => n.id !== notaId);
        localStorage.setItem(STORAGE_KEYS.NOTAS, JSON.stringify(restantes));
        return { success: true, error: null, origem: 'local' };
    } catch (error) {
        console.error('Erro ao remover nota do localStorage:', error);
        return { success: false, error, origem: 'local' };
    }
}

// ============================================================
// CALENDÁRIO (COMPROMISSOS)
// ============================================================

// De onde vieram os eventos da última operação: 'supabase' | 'local'.
// O app usa isso para avisar o usuário quando o Supabase não responde
// (nada é gravado em silêncio só no navegador).
let ultimaOrigemEventos = 'supabase';

/**
 * Origem da última leitura/gravação de compromissos.
 * @returns {'supabase'|'local'}
 */
export function origemEventos() {
    return ultimaOrigemEventos;
}

/**
 * Lê os eventos do localStorage (sem tocar no Supabase).
 * Usado como fallback quando o banco não responde.
 * @returns {Array<Object>}
 */
function obterEventosLocais() {
    try {
        const stored = localStorage.getItem(STORAGE_KEYS.EVENTOS);
        const eventos = stored ? JSON.parse(stored) : [];
        return Array.isArray(eventos) ? eventos : [];
    } catch (error) {
        console.error('Erro ao ler eventos do localStorage:', error);
        return [];
    }
}

/** Normaliza um registro vindo do banco/local para o formato do app */
function normalizarEvento(item) {
    return {
        id: item.id,
        titulo: item.titulo || 'Sem título',
        data: item.data || '',
        inicio: item.inicio || null,
        fim: item.fim || null,
        dia_inteiro: Boolean(item.dia_inteiro),
        descricao: item.descricao || '',
        categoria: item.categoria || 'pessoal',
        cor: item.cor || '#c56d7c',
        criado_em: item.criado_em,
        atualizado_em: item.atualizado_em
    };
}

/**
 * Obtém os compromissos do usuário atual (só os próprios, via RLS).
 * @returns {Promise<Array<Object>>}
 */
export async function obterEventos() {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();

    if (supabase && user) {
        try {
            const { data, error } = await supabase
                .from('eventos')
                .select('*')
                .eq('user_id', user.id)
                .order('data', { ascending: true })
                .order('inicio', { ascending: true, nullsFirst: false });

            if (error) throw error;
            ultimaOrigemEventos = 'supabase';
            return (data || []).map(normalizarEvento);
        } catch (error) {
            console.warn('Erro ao buscar eventos no Supabase, usando localStorage:', error);
        }
    }

    // Fallback: localStorage
    ultimaOrigemEventos = 'local';
    return obterEventosLocais();
}

/**
 * Salva (cria ou atualiza) um compromisso do usuário.
 * @param {Object} evento - {id?, titulo, data, inicio, fim, dia_inteiro, descricao, categoria, cor}
 * @returns {Promise<{success: boolean, error: Error|null, origem: 'supabase'|'local', evento: Object|null}>}
 */
export async function salvarEvento(evento) {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();

    const titulo = String(evento.titulo || '').trim();
    const data = String(evento.data || '');
    const diaInteiro = Boolean(evento.dia_inteiro);
    const inicio = diaInteiro ? null : (evento.inicio || null);
    const fim = diaInteiro ? null : (evento.fim || null);
    const descricao = String(evento.descricao || '');
    const categoria = String(evento.categoria || 'pessoal');
    const cor = String(evento.cor || '#c56d7c');
    const id = evento.id || null;

    if (supabase && user) {
        try {
            const payload = {
                user_id: user.id,
                titulo,
                data,
                inicio,
                fim,
                dia_inteiro: diaInteiro,
                descricao,
                categoria,
                cor
            };

            let eventoSalvo = null;

            if (id && !String(id).startsWith('local-')) {
                const { data: row, error } = await supabase
                    .from('eventos')
                    .update(payload)
                    .eq('id', id)
                    .eq('user_id', user.id)
                    .select()
                    .maybeSingle();

                if (error) throw error;
                eventoSalvo = row;
            } else {
                const { data: row, error } = await supabase
                    .from('eventos')
                    .insert(payload)
                    .select()
                    .maybeSingle();

                if (error) throw error;
                eventoSalvo = row;
            }

            if (!eventoSalvo) throw new Error('Evento não encontrado ou não permitido');

            ultimaOrigemEventos = 'supabase';
            return {
                success: true,
                error: null,
                origem: 'supabase',
                evento: normalizarEvento(eventoSalvo)
            };
        } catch (error) {
            console.warn('Erro ao salvar evento no Supabase, usando localStorage:', error);
        }
    }

    // Fallback: localStorage
    try {
        const eventos = obterEventosLocais();
        const agora = new Date().toISOString();

        if (id) {
            const indice = eventos.findIndex((e) => e.id === id);
            if (indice >= 0) {
                eventos[indice] = {
                    ...eventos[indice],
                    titulo, data, inicio, fim,
                    dia_inteiro: diaInteiro, descricao, categoria, cor,
                    atualizado_em: agora
                };
                localStorage.setItem(STORAGE_KEYS.EVENTOS, JSON.stringify(eventos));
                ultimaOrigemEventos = 'local';
                return {
                    success: true,
                    error: null,
                    origem: 'local',
                    evento: normalizarEvento(eventos[indice])
                };
            }
        }

        const novo = {
            id: id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            titulo,
            data,
            inicio,
            fim,
            dia_inteiro: diaInteiro,
            descricao,
            categoria,
            cor,
            criado_em: agora,
            atualizado_em: agora
        };

        eventos.push(novo);
        eventos.sort((a, b) =>
            String(a.data).localeCompare(String(b.data)) ||
            String(a.inicio || '').localeCompare(String(b.inicio || ''))
        );
        localStorage.setItem(STORAGE_KEYS.EVENTOS, JSON.stringify(eventos));
        ultimaOrigemEventos = 'local';
        return { success: true, error: null, origem: 'local', evento: normalizarEvento(novo) };
    } catch (error) {
        console.error('Erro ao salvar evento no localStorage:', error);
        return { success: false, error, origem: 'local', evento: null };
    }
}

/**
 * Remove um compromisso do usuário.
 * @param {string} eventoId
 * @returns {Promise<{success: boolean, error: Error|null, origem: 'supabase'|'local'}>}
 */
export async function removerEvento(eventoId) {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();

    if (supabase && user && !String(eventoId).startsWith('local-')) {
        try {
            const { error } = await supabase
                .from('eventos')
                .delete()
                .eq('id', eventoId)
                .eq('user_id', user.id);

            if (error) throw error;
            ultimaOrigemEventos = 'supabase';
            return { success: true, error: null, origem: 'supabase' };
        } catch (error) {
            console.warn('Erro ao remover evento no Supabase, usando localStorage:', error);
        }
    }

    try {
        const eventos = obterEventosLocais();
        const restantes = eventos.filter((e) => e.id !== eventoId);
        localStorage.setItem(STORAGE_KEYS.EVENTOS, JSON.stringify(restantes));
        ultimaOrigemEventos = 'local';
        return { success: true, error: null, origem: 'local' };
    } catch (error) {
        console.error('Erro ao remover evento do localStorage:', error);
        return { success: false, error, origem: 'local' };
    }
}

// ============================================================
// FOTO DE PERFIL
// ============================================================

/**
 * Salva a foto de perfil do usuário
 * @param {File|string} foto - File object ou data URL (base64)
 * @returns {Promise<{url: string|null, error: Error|null}>}
 */
export async function salvarFotoPerfil(foto) {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    // Converte File para data URL se necessário
    let dataUrl;
    if (foto instanceof File) {
        // Validação do arquivo antes de converter (tipo e tamanho)
        if (!/^image\//i.test(foto.type || '')) {
            return { url: null, error: new Error('Arquivo inválido: use uma imagem (JPG, PNG ou WEBP).') };
        }
        if (foto.size > TAMANHO_MAX_FOTO) {
            return {
                url: null,
                error: new Error(`Foto muito grande (${Math.round(foto.size / 1024 / 1024)}MB). Use uma imagem de até 5MB.`)
            };
        }
        dataUrl = await fileToDataUrl(foto);
    } else if (typeof foto === 'string') {
        dataUrl = foto;
    } else {
        return { url: null, error: new Error('Formato de foto inválido') };
    }

    // Valida o data URL resultante (tipo + tamanho)
    const validacao = validarFotoPerfil(dataUrl);
    if (!validacao.ok) {
        return { url: null, error: new Error(validacao.erro) };
    }
    
    // Se tem Supabase, usuário logado e bucket configurado, faz upload para Storage
    if (supabase && user && isSupabaseConfigured()) {
        try {
            const bucket = SUPABASE_CONFIG.storageBucket || 'profile-photos';

            // Converte data URL para blob preservando o MIME real da imagem
            const blob = dataUrlToBlob(dataUrl);
            const mime = (dataUrl.match(/^data:([^;]+);/) || [])[1] || 'image/jpeg';
            const extensao = mime === 'image/png' ? 'png'
                : mime === 'image/webp' ? 'webp'
                : mime === 'image/gif' ? 'gif'
                : 'jpg';

            // Pasta por usuário: as policies do Storage só permitem o próprio uid
            const fileName = `${user.id}/${Date.now()}.${extensao}`;

            const { error } = await supabase.storage
                .from(bucket)
                .upload(fileName, blob, {
                    contentType: mime,
                    upsert: true
                });

            if (error) throw error;

            // Obtém URL pública
            const { data: { publicUrl } } = supabase.storage
                .from(bucket)
                .getPublicUrl(fileName);

            // Salva referência no perfil
            const { error: erroPerfil } = await supabase
                .from('perfil')
                .upsert({
                    user_id: user.id,
                    foto_url: publicUrl,
                    foto_storage_path: fileName
                });

            if (erroPerfil) throw erroPerfil;

            return { url: publicUrl, error: null, origem: 'supabase' };
        } catch (error) {
            console.warn('Erro ao fazer upload da foto no Supabase Storage, usando localStorage:', error);
        }
    }
    
    // Fallback: localStorage (data URL)
    try {
        localStorage.setItem(STORAGE_KEYS.PROFILE_PHOTO, dataUrl);
        return { url: dataUrl, error: null, origem: 'local' };
    } catch (error) {
        console.error('Erro ao salvar foto no localStorage:', error);
        return {
            url: null,
            error: new Error(
                'Não foi possível salvar a foto (armazenamento do navegador cheio ou indisponível). ' +
                'Tente uma imagem menor (até 1 MB) ou use o Supabase Storage.'
            ),
            origem: 'local'
        };
    }
}

/**
 * Obtém a foto de perfil do usuário atual
 * @returns {Promise<string|null>} Data URL ou URL pública
 */
export async function obterFotoPerfil() {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    if (supabase && user) {
        try {
            const { data, error } = await supabase
                .from('perfil')
                .select('foto_url')
                .eq('user_id', user.id)
                .single();
            
            if (!error && data?.foto_url) {
                return data.foto_url;
            }
        } catch (error) {
            console.warn('Erro ao buscar foto no Supabase, usando localStorage:', error);
        }
    }
    
    // Fallback: localStorage
    try {
        return localStorage.getItem(STORAGE_KEYS.PROFILE_PHOTO);
    } catch (error) {
        console.error('Erro ao ler foto do localStorage:', error);
        return null;
    }
}

/**
 * Remove a foto de perfil
 * @returns {Promise<{success: boolean, error: Error|null}>}
 */
export async function removerFotoPerfil() {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    if (supabase && user) {
        try {
            // Busca path do storage
            const { data: perfil } = await supabase
                .from('perfil')
                .select('foto_storage_path')
                .eq('user_id', user.id)
                .single();
            
            if (perfil?.foto_storage_path) {
                await supabase.storage
                    .from('profile-photos')
                    .remove([perfil.foto_storage_path]);
            }
            
            // Limpa referência no perfil
            await supabase
                .from('perfil')
                .update({ foto_url: null, foto_storage_path: null })
                .eq('user_id', user.id);
            
            return { success: true, error: null };
        } catch (error) {
            console.warn('Erro ao remover foto no Supabase, usando localStorage:', error);
        }
    }
    
    try {
        localStorage.removeItem(STORAGE_KEYS.PROFILE_PHOTO);
        return { success: true, error: null };
    } catch (error) {
        console.error('Erro ao remover foto do localStorage:', error);
        return { success: false, error };
    }
}

// ============================================================
// HELPERS PARA CONVERSÃO DE ARQUIVOS
// ============================================================

function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function dataUrlToBlob(dataUrl) {
    const arr = dataUrl.split(',');
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
}

// ============================================================
// MIGRAÇÃO DE DADOS (localStorage -> Supabase)
// ============================================================

/**
 * Migra dados do localStorage para o Supabase (após login)
 * Deve ser chamado após o usuário fazer login
 * @returns {Promise<{historico: number, pendentes: number, foto: boolean}>}
 */
export async function migrarDadosLocalParaSupabase() {
    const supabase = getSupabaseClient();
    const user = await usuarioComAcesso();
    
    if (!supabase || !user) {
        return { historico: 0, pendentes: 0, foto: false };
    }
    
    let historicoCount = 0;
    let pendentesCount = 0;
    let fotoMigrada = false;
    
    try {
        // Migra histórico
        const historicoLocal = JSON.parse(localStorage.getItem(STORAGE_KEYS.HISTORICO) || '[]');
        for (const item of historicoLocal) {
            const { error } = await supabase
                .from('historico')
                .upsert({
                    user_id: user.id,
                    titulo: item.titulo,
                    categoria: item.categoria,
                    icone: item.icone,
                    descricao: item.descricao,
                    duracao: item.duracao,
                    custo: item.custo,
                    link: item.link,
                    link_texto: item.linkTexto,
                    data: item.data || new Date().toISOString()
                }, { onConflict: 'user_id,titulo,categoria' });
            
            if (!error) historicoCount++;
        }
        
        // Migra pendentes
        const pendentesLocal = JSON.parse(localStorage.getItem(STORAGE_KEYS.PENDENTES) || '[]');
        for (const item of pendentesLocal) {
            const { error } = await supabase
                .from('pendentes')
                .upsert({
                    user_id: user.id,
                    titulo: item.titulo,
                    categoria: item.categoria,
                    icone: item.icone,
                    descricao: item.descricao,
                    duracao: item.duracao,
                    custo: item.custo,
                    link: item.link,
                    link_texto: item.linkTexto,
                    data: item.data || new Date().toISOString()
                }, { onConflict: 'user_id,titulo,categoria' });
            
            if (!error) pendentesCount++;
        }
        
        // Migra foto
        const fotoLocal = localStorage.getItem(STORAGE_KEYS.PROFILE_PHOTO);
        if (fotoLocal) {
            const result = await salvarFotoPerfil(fotoLocal);
            fotoMigrada = !result.error;
        }
        
        console.log(`Migração concluída: ${historicoCount} histórico, ${pendentesCount} pendentes, foto: ${fotoMigrada}`);
    } catch (error) {
        console.error('Erro na migração de dados:', error);
    }
    
    return { historico: historicoCount, pendentes: pendentesCount, foto: fotoMigrada };
}

// ============================================================
// EXPORTAÇÃO PADRÃO
// ============================================================

export default {
    // Auth
    fazerLoginGoogle,
    fazerLogout,
    obterUsuario,
    observarAuth,
    
    // Dados públicos
    listarEncontros,
    listarPoemas,
    aoMudarPoemas,
    obterEncontroAleatorio,
    
    // Histórico
    obterHistorico,
    salvarNoHistorico,
    removerDoHistorico,
    limparHistorico,

    // Bloco de notas
    obterNotas,
    salvarNota,
    removerNota,
    
    // Pendentes
    obterPendentes,
    adicionarAosPendentes,
    removerDosPendentes,
    moverPendenteParaHistorico,
    
    // Foto de perfil
    salvarFotoPerfil,
    obterFotoPerfil,
    removerFotoPerfil,
    
    // Utilitários
    escapeHtml,
    normalizarCoracoes,
    formatDate,
    migrarDadosLocalParaSupabase,
    
    // Config
    isSupabaseConfigured
};