/**
 * Camada de Abstração de Dados - PortoSeguro
 * 
 * Fornece interface unificada para:
 * - Supabase (quando configurado e usuário autenticado)
 * - localStorage/JSON (fallback para usuários não logados ou Supabase não configurado)
 * 
 * Todas as funções retornam Promises para consistência.
 */

import { getSupabaseClient, isSupabaseConfigured as checkSupabaseConfigured } from './supabase-config.js';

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
        return { user: data.user, error: null };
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
 * @returns {Promise<Object|null>}
 */
export async function obterUsuario() {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    
    try {
        const { data: { user } } = await supabase.auth.getUser();
        return user;
    } catch (error) {
        console.error('Erro ao obter usuário:', error);
        return null;
    }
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
        const response = await fetch('./JSON/encontros.json');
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
 * @param {boolean} forceRefresh - Força recarregar do servidor
 * @returns {Promise<Array>}
 */
export async function listarPoemas(forceRefresh = false) {
    if (isSupabaseConfigured() && !forceRefresh && isCacheValid() && publicDataCache.poemas) {
        return publicDataCache.poemas;
    }
    
    const supabase = getSupabaseClient();
    if (supabase) {
        try {
            const { data, error } = await supabase
                .from('poemas')
                .select('*')
                .order('titulo', { ascending: true });
            
            if (error) throw error;
            
            const poemas = data.map(item => ({
                id: item.id,
                titulo: item.titulo,
                texto: item.texto,
                fraseFinal: normalizarCoracoes(item.frase_final)
            }));
            
            publicDataCache.poemas = poemas;
            publicDataCache.cacheTime = Date.now();
            return poemas;
        } catch (error) {
            console.warn('Erro ao buscar poemas no Supabase, usando fallback:', error);
        }
    }
    
    // Fallback: JSON local (caminho relativo à raiz ou UTILS/)
    try {
        // Tenta caminho da raiz primeiro, depois de UTILS/
        let response = await fetch('./JSON/Poemas.json');
        if (!response.ok) {
            response = await fetch('../JSON/Poemas.json');
        }
        if (!response.ok) throw new Error('Falha ao carregar JSON local');
        const poemas = await response.json();
        publicDataCache.poemas = poemas.map(p => ({
            ...p,
            fraseFinal: normalizarCoracoes(p.fraseFinal)
        }));
        publicDataCache.cacheTime = Date.now();
        return publicDataCache.poemas;
    } catch (error) {
        console.error('Erro ao carregar poemas:', error);
        return [];
    }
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
    const user = await obterUsuario();
    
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
 * @returns {Promise<{success: boolean, error: Error|null}>}
 */
export async function salvarNoHistorico(item) {
    const supabase = getSupabaseClient();
    const user = await obterUsuario();
    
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
            return { success: true, error: null };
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
        return { success: true, error: null };
    } catch (error) {
        console.error('Erro ao salvar histórico no localStorage:', error);
        return { success: false, error };
    }
}

/**
 * Remove um item do histórico
 * @param {string} itemId - ID do item (UUID do Supabase ou ID local)
 * @returns {Promise<{success: boolean, error: Error|null}>}
 */
export async function removerDoHistorico(itemId) {
    const supabase = getSupabaseClient();
    const user = await obterUsuario();
    
    // Se é UUID do Supabase e tem usuário logado
    if (supabase && user && itemId && !itemId.startsWith('local_')) {
        try {
            const { error } = await supabase
                .from('historico')
                .delete()
                .eq('id', itemId)
                .eq('user_id', user.id);
            
            if (error) throw error;
            return { success: true, error: null };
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
        return { success: true, error: null };
    } catch (error) {
        console.error('Erro ao remover histórico do localStorage:', error);
        return { success: false, error };
    }
}

/**
 * Limpa todo o histórico do usuário
 * @returns {Promise<{success: boolean, error: Error|null}>}
 */
export async function limparHistorico() {
    const supabase = getSupabaseClient();
    const user = await obterUsuario();
    
    if (supabase && user) {
        try {
            const { error } = await supabase
                .from('historico')
                .delete()
                .eq('user_id', user.id);
            
            if (error) throw error;
            return { success: true, error: null };
        } catch (error) {
            console.warn('Erro ao limpar histórico no Supabase, usando localStorage:', error);
        }
    }
    
    try {
        localStorage.removeItem(STORAGE_KEYS.HISTORICO);
        return { success: true, error: null };
    } catch (error) {
        console.error('Erro ao limpar histórico do localStorage:', error);
        return { success: false, error };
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
    const user = await obterUsuario();
    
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
    const user = await obterUsuario();
    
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
                    return { success: true, error: null, jaExiste: true };
                }
                throw error;
            }
            return { success: true, error: null, jaExiste: false };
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
        return { success: true, error: null, jaExiste: existe };
    } catch (error) {
        console.error('Erro ao adicionar pendente no localStorage:', error);
        return { success: false, error, jaExiste: false };
    }
}

/**
 * Remove um item dos pendentes
 * @param {string} itemId - ID do item
 * @returns {Promise<{success: boolean, error: Error|null}>}
 */
export async function removerDosPendentes(itemId) {
    const supabase = getSupabaseClient();
    const user = await obterUsuario();
    
    if (supabase && user && itemId && !itemId.startsWith('local_')) {
        try {
            const { error } = await supabase
                .from('pendentes')
                .delete()
                .eq('id', itemId)
                .eq('user_id', user.id);
            
            if (error) throw error;
            return { success: true, error: null };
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
        return { success: true, error: null };
    } catch (error) {
        console.error('Erro ao remover pendente do localStorage:', error);
        return { success: false, error };
    }
}

/**
 * Move um item de pendentes para histórico
 * @param {Object} item - Item a mover
 * @returns {Promise<{success: boolean, error: Error|null}>}
 */
export async function moverPendenteParaHistorico(item) {
    const [removeResult, saveResult] = await Promise.all([
        removerDosPendentes(item.id),
        salvarNoHistorico(item)
    ]);
    
    return {
        success: removeResult.success && saveResult.success,
        error: removeResult.error || saveResult.error
    };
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
    const user = await obterUsuario();
    
    // Converte File para data URL se necessário
    let dataUrl;
    if (foto instanceof File) {
        dataUrl = await fileToDataUrl(foto);
    } else if (typeof foto === 'string') {
        dataUrl = foto;
    } else {
        return { url: null, error: new Error('Formato de foto inválido') };
    }
    
    // Se tem Supabase, usuário logado e bucket configurado, faz upload para Storage
    if (supabase && user && isSupabaseConfigured()) {
        try {
            // Converte data URL para blob
            const blob = dataUrlToBlob(dataUrl);
            const fileName = `${user.id}/${Date.now()}.webp`;
            
            const { data, error } = await supabase.storage
                .from('profile-photos')
                .upload(fileName, blob, {
                    contentType: 'image/webp',
                    upsert: true
                });
            
            if (error) throw error;
            
            // Obtém URL pública
            const { data: { publicUrl } } = supabase.storage
                .from('profile-photos')
                .getPublicUrl(fileName);
            
            // Salva referência no perfil
            await supabase
                .from('perfil')
                .upsert({
                    user_id: user.id,
                    foto_url: publicUrl,
                    foto_storage_path: fileName
                });
            
            return { url: publicUrl, error: null };
        } catch (error) {
            console.warn('Erro ao fazer upload da foto no Supabase Storage, usando localStorage:', error);
        }
    }
    
    // Fallback: localStorage (data URL)
    try {
        localStorage.setItem(STORAGE_KEYS.PROFILE_PHOTO, dataUrl);
        return { url: dataUrl, error: null };
    } catch (error) {
        console.error('Erro ao salvar foto no localStorage:', error);
        return { url: null, error };
    }
}

/**
 * Obtém a foto de perfil do usuário atual
 * @returns {Promise<string|null>} Data URL ou URL pública
 */
export async function obterFotoPerfil() {
    const supabase = getSupabaseClient();
    const user = await obterUsuario();
    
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
    const user = await obterUsuario();
    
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
    const user = await obterUsuario();
    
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
    obterEncontroAleatorio,
    
    // Histórico
    obterHistorico,
    salvarNoHistorico,
    removerDoHistorico,
    limparHistorico,
    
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