/**
 * WHITELIST DE ACESSO - PortoSeguro
 * =============================================================
 *
 * Camada de UX/segurança no cliente: valida se o e-mail do usuário
 * autenticado está na lista de permitidos do Supabase (`allowed_users`).
 *
 * IMPORTANTE: esta validação é a camada de EXPERIÊNCIA (UX).
 * A segurança real está no banco (RLS restritiva + trigger em auth.users),
 * pois o front-end pode ser contornado. Veja `supabase/whitelist.sql`.
 *
 * Uso:
 *   import { validarSessaoAtual, emailPermitido, mensagemAcessoNegado } from './auth-guard.js';
 *
 *   const acesso = await validarSessaoAtual({ redirecionarPara: 'UTILS/Login.html' });
 *   if (!acesso.ok) return; // sessão encerrada + redirecionado
 */

import {
    getSupabaseClient,
    isSupabaseConfigured,
    SUPABASE_CONFIG
} from './supabase-config.js?v=17';

const MENSAGEM_PADRAO =
    'Acesso não autorizado: este e-mail não está na lista de permitidos.';

// ============================================================
// CONFIGURAÇÃO
// ============================================================

export function whitelistHabilitada() {
    return SUPABASE_CONFIG.whitelist?.habilitada !== false;
}

export function mensagemAcessoNegado() {
    return SUPABASE_CONFIG.whitelist?.mensagem || MENSAGEM_PADRAO;
}

function tabelaWhitelist() {
    return SUPABASE_CONFIG.whitelist?.tabela || 'allowed_users';
}

/**
 * Lista de emergência local (opcional).
 * Só é útil enquanto a tabela `allowed_users` ainda não existir no Supabase.
 */
function emailsEmergencia() {
    const lista = SUPABASE_CONFIG.whitelist?.emailsEmergencia || [];
    return lista.map((email) => String(email).trim().toLowerCase());
}

// ============================================================
// CONSULTA DA WHITELIST
// ============================================================

/**
 * Verifica se um e-mail está autorizado.
 *
 * A RLS da tabela `allowed_users` permite que o usuário autenticado
 * leia SOMENTE a própria linha, então a consulta só devolve
 * "permitido" para o próprio e-mail do usuário logado.
 *
 * @param {string} email
 * @returns {Promise<boolean>}
 */
export async function emailPermitido(email) {
    if (!whitelistHabilitada()) return true;

    const alvo = String(email || '').trim().toLowerCase();
    if (!alvo) return false;

    // Liberação local de emergência
    if (emailsEmergencia().includes(alvo)) {
        console.info('[auth-guard] E-mail liberado pela lista de emergência local.');
        return true;
    }

    const supabase = getSupabaseClient();
    if (!supabase || !isSupabaseConfigured()) return false;

    const tabela = tabelaWhitelist();

    try {
        const { data, error } = await supabase
            .from(tabela)
            .select('email')
            .eq('email', alvo)
            .maybeSingle();

        if (error) {
            const msg = error.message || '';

            if (
                msg.includes('Could not find the table') ||
                msg.includes('does not exist') ||
                error.code === '42P01' ||
                error.code === 'PGRST205'
            ) {
                console.error(
                    `[auth-guard] A tabela "${tabela}" não existe no Supabase. ` +
                    'Rode o SQL de whitelist (supabase/whitelist.sql) ou defina ' +
                    'SUPABASE_CONFIG.whitelist.emailsEmergencia.'
                );
            } else {
                console.warn('[auth-guard] Erro ao consultar a whitelist:', msg);
            }

            // Falha fechada: sem whitelist configurada, ninguém entra
            return false;
        }

        return Boolean(data);
    } catch (error) {
        console.warn('[auth-guard] Falha ao consultar a whitelist:', error);
        return false;
    }
}

// ============================================================
// ENCERRAMENTO DE SESSÃO NEGADA
// ============================================================

/**
 * Encerra imediatamente a sessão do usuário.
 * @returns {Promise<void>}
 */
export async function encerrarSessao() {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    try {
        const { error } = await supabase.auth.signOut();
        if (error) console.warn('[auth-guard] Erro ao encerrar a sessão:', error.message);
    } catch (error) {
        console.warn('[auth-guard] Exceção ao encerrar a sessão:', error);
    }
}

// ============================================================
// GUARDA DE ROTA
// ============================================================

/**
 * Aguarda o cliente Supabase processar os tokens que chegam no hash
 * logo após o redirect do Google OAuth.
 *
 * @param {Object} supabase
 * @param {number} timeoutMs
 * @returns {Promise<Object|null>} usuário ou null
 */
function aguardarSessaoOAuth(supabase, timeoutMs = 5000) {
    const hash = window.location.hash || '';
    if (!hash.includes('access_token')) return Promise.resolve(null);

    return new Promise((resolve) => {
        let resolvido = false;
        let subscription = null;
        let timer = null;

        const concluir = (usuario) => {
            if (resolvido) return;
            resolvido = true;
            if (timer) clearTimeout(timer);
            try {
                subscription?.unsubscribe();
            } catch (e) {
                /* ignora */
            }
            resolve(usuario);
        };

        const resultado = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
                concluir(session?.user ?? null);
            }
        });

        subscription = resultado?.data?.subscription ?? null;
        timer = setTimeout(() => concluir(null), timeoutMs);
    });
}

/**
 * Valida a sessão atual. Se houver sessão com e-mail NÃO autorizado:
 *   1. encerra a sessão imediatamente (signOut)
 *   2. redireciona para a tela de login com a mensagem de erro
 *
 * @param {Object} opcoes
 * @param {string|null} opcoes.redirecionarPara - Caminho da tela de login
 * @returns {Promise<{ok: boolean, user: Object|null, motivo: string}>}
 */
export async function validarSessaoAtual(opcoes = {}) {
    const { redirecionarPara = null } = opcoes;

    if (!whitelistHabilitada()) {
        return { ok: true, user: null, motivo: 'whitelist-desativada' };
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
        return { ok: true, user: null, motivo: 'supabase-indisponivel' };
    }

    let user = null;

    try {
        const { data } = await supabase.auth.getSession();
        user = data?.session?.user ?? null;

        // Retorno do OAuth: os tokens ainda podem estar no hash
        if (!user) {
            user = await aguardarSessaoOAuth(supabase);
        }
    } catch (error) {
        console.warn('[auth-guard] Não foi possível ler a sessão:', error);
        return { ok: true, user: null, motivo: 'erro-leitura-sessao' };
    }

    // Sem sessão: o site continua funcionando em modo local (sem conta)
    if (!user) {
        return { ok: true, user: null, motivo: 'sem-sessao' };
    }

    const permitido = await emailPermitido(user.email);

    if (permitido) {
        return { ok: true, user, motivo: 'permitido' };
    }

    // ---- Acesso negado ----
    console.warn(
        `[auth-guard] Acesso negado para "${user.email}". Sessão encerrada.`
    );

    await encerrarSessao();

    if (redirecionarPara) {
        const separador = redirecionarPara.includes('?') ? '&' : '?';
        window.location.replace(
            `${redirecionarPara}${separador}erro=acesso_negado`
        );
    }

    return { ok: false, user: null, motivo: 'nao-autorizado' };
}

/**
 * Atalho para proteger uma página inteira.
 * @param {string} caminhoLogin - Ex.: 'UTILS/Login.html' ou 'Login.html'
 * @returns {Promise<{ok: boolean, user: Object|null, motivo: string}>}
 */
export async function protegerPagina(caminhoLogin) {
    return validarSessaoAtual({ redirecionarPara: caminhoLogin });
}
