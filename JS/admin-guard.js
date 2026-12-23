/**
 * GUARDA DE ADMIN - PortoSeguro
 * =============================================================
 *
 * Separa o perfil "user" do perfil "admin".
 *
 * A FONTE DA VERDADE é o banco:
 *   - `public.allowed_users.papel` = 'user' | 'admin'
 *   - `public.is_admin()` (função do banco, ver supabase/admin.sql)
 *
 * Aqui no front-end isto é apenas a camada de EXPERIÊNCIA (UX):
 * esconde o item "Administração" do menu e bloqueia a página para quem
 * não é admin. Quem grava de verdade no banco são as RLS + policies
 * (sem elas, nem um admin consegue gravar).
 *
 * Uso:
 *   import { ehAdmin, validarAcessoAdmin } from './admin-guard.js';
 *
 *   if (await ehAdmin()) { ... }
 */

import {
    getSupabaseClient,
    isSupabaseConfigured
} from './supabase-config.js?v=20';

import { validarSessaoAtual } from './auth-guard.js?v=20';

// ============================================================
// CONFIGURAÇÃO
// ============================================================

const MENSAGEM_SEM_PERMISSAO =
    'Esta área é exclusiva para contas administradoras.';

const MENSAGEM_SEM_SESSAO =
    'Entre com uma conta administradora para abrir esta área.';

// ============================================================
// CACHE POR USUÁRIO (evita uma ida ao banco a cada clique)
// ============================================================

let cacheAdmin = {
    userId: null,
    admin: false,
    carregado: false
};

/** Limpa o cache (usado ao trocar de conta) */
export function limparCacheAdmin() {
    cacheAdmin = { userId: null, admin: false, carregado: false };
}

/**
 * Descobre se o usuário da sessão atual é administrador.
 *
 * @param {boolean} forcar - Ignora o cache e pergunta ao banco de novo
 * @returns {Promise<boolean>}
 */
export async function ehAdmin(forcar = false) {
    if (!isSupabaseConfigured()) return false;

    const supabase = getSupabaseClient();
    if (!supabase) return false;

    let user = null;

    try {
        const { data } = await supabase.auth.getSession();
        user = data?.session?.user ?? null;
    } catch (error) {
        console.warn('[admin-guard] Não foi possível ler a sessão:', error);
        return false;
    }

    // Sem sessão: ninguém é admin
    if (!user) {
        cacheAdmin = { userId: null, admin: false, carregado: true };
        return false;
    }

    if (!forcar && cacheAdmin.carregado && cacheAdmin.userId === user.id) {
        return cacheAdmin.admin;
    }

    let admin = false;

    // 1) Função do banco (fonte da verdade)
    try {
        const { data, error } = await supabase.rpc('is_admin');

        if (error) throw error;
        admin = data === true;
    } catch (error) {
        // 2) Fallback: lê a própria linha da whitelist (policy só permite
        //    o próprio registro) - usado enquanto o SQL de admin não rodou.
        try {
            const { data, error } = await supabase
                .from('allowed_users')
                .select('papel, ativo')
                .eq('email', String(user.email || '').trim().toLowerCase())
                .maybeSingle();

            if (!error && data) {
                admin = data.papel === 'admin' && data.ativo !== false;
            }
        } catch (erroFallback) {
            console.warn('[admin-guard] Falha ao verificar o perfil:', erroFallback);
            admin = false;
        }
    }

    cacheAdmin = { userId: user.id, admin, carregado: true };
    return admin;
}

/**
 * Valida o acesso à área administrativa.
 * Encerra sessões fora da whitelist (via auth-guard) e diz o motivo
 * da negativa (sem sessão / sem permissão).
 *
 * @returns {Promise<{ok: boolean, user: Object|null, motivo: string, mensagem: string}>}
 */
export async function validarAcessoAdmin() {
    const acesso = await validarSessaoAtual();

    if (!acesso.ok) {
        return {
            ok: false,
            user: null,
            motivo: 'nao-autorizado',
            mensagem: 'Acesso não autorizado: este e-mail não está na lista de permitidos.'
        };
    }

    if (!acesso.user) {
        return {
            ok: false,
            user: null,
            motivo: 'sem-sessao',
            mensagem: MENSAGEM_SEM_SESSAO
        };
    }

    const admin = await ehAdmin();

    if (!admin) {
        return {
            ok: false,
            user: acesso.user,
            motivo: 'sem-permissao',
            mensagem: MENSAGEM_SEM_PERMISSAO
        };
    }

    return {
        ok: true,
        user: acesso.user,
        motivo: 'admin',
        mensagem: 'Acesso de administrador liberado.'
    };
}

export { MENSAGEM_SEM_PERMISSAO, MENSAGEM_SEM_SESSAO };
