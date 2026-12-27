/**
 * Tela de Login - PortoSeguro
 *
 * Integração com Supabase Auth:
 *  - Login com Google (OAuth)
 *  - Login com e-mail e senha
 *  - Recuperação de senha (envio de e-mail)
 *  - Definição de nova senha (quando chega pelo link de recuperação)
 */

import { getSupabaseClient, isSupabaseConfigured } from '../core/supabase-config.js?v=21';
import { carregarMarcaComFoto, observarMarcaCompartilhada } from '../core/brand.js?v=21';
import {
    emailPermitido,
    encerrarSessao,
    mensagemAcessoNegado,
    validarSessaoAtual
} from '../core/auth-guard.js?v=21';

// ============================================================
// ELEMENTOS DA PÁGINA
// ============================================================

const els = {
    card: document.getElementById('login-app')?.querySelector('.login-card'),
    title: document.getElementById('login-title'),
    copy: document.getElementById('login-copy'),
    divider: document.getElementById('login-divider'),
    message: document.getElementById('login-message'),

    googleBtn: document.getElementById('google-btn'),
    loginForm: document.getElementById('login-form'),
    emailInput: document.getElementById('email-input'),
    passwordInput: document.getElementById('password-input'),
    rememberInput: document.getElementById('remember-input'),
    forgotBtn: document.getElementById('forgot-btn'),
    submitBtn: document.getElementById('submit-btn'),

    passwordToggle: document.getElementById('password-toggle'),

    recoveryForm: document.getElementById('recovery-form'),
    recoveryEmail: document.getElementById('recovery-email'),
    recoverySubmit: document.getElementById('recovery-submit'),
    recoveryCancel: document.getElementById('recovery-cancel'),

    newPasswordForm: document.getElementById('new-password-form'),
    newPasswordInput: document.getElementById('new-password-input'),
    newPasswordToggle: document.getElementById('new-password-toggle'),
    newPasswordSubmit: document.getElementById('new-password-submit')
};

const REDIRECIONAR_APOS_LOGIN = '../index.html';

// ============================================================
// MENSAGENS
// ============================================================

function mostrarMensagem(texto, tipo = 'info') {
    if (!els.message) return;

    els.message.textContent = texto;
    els.message.className = `login-message show ${tipo}`;
}

function limparMensagem() {
    if (!els.message) return;

    els.message.textContent = '';
    els.message.className = 'login-message';
}

function esconderFormularios() {
    els.loginForm.hidden = true;
    els.recoveryForm.hidden = true;
    els.newPasswordForm.hidden = true;
}

function mostrarLogin() {
    els.card?.classList.remove('is-recovery');
    els.title.textContent = 'Entre para guardar nossas memórias';
    els.copy.textContent =
        'Faça login para manter seu histórico e pendentes salvos em qualquer dispositivo.';
    els.googleBtn.hidden = false;
    els.divider.hidden = false;
    els.loginForm.hidden = false;
    els.recoveryForm.hidden = true;
    els.newPasswordForm.hidden = true;
}

function mostrarRecuperacao() {
    els.card?.classList.add('is-recovery');
    els.title.textContent = 'Recuperar minha senha';
    els.copy.textContent =
        'Informe o e-mail cadastrado e enviaremos um link para você criar uma nova senha.';
    els.googleBtn.hidden = true;
    els.divider.hidden = true;
    els.loginForm.hidden = true;
    els.recoveryForm.hidden = false;
    els.newPasswordForm.hidden = true;

    if (els.emailInput?.value) {
        els.recoveryEmail.value = els.emailInput.value;
    }

    setTimeout(() => els.recoveryEmail?.focus(), 50);
}

function mostrarNovaSenha() {
    els.card?.classList.add('is-recovery');
    els.title.textContent = 'Crie uma nova senha';
    els.copy.textContent =
        'Escolha uma nova senha para proteger o nosso espaço.';
    els.googleBtn.hidden = true;
    els.divider.hidden = true;
    els.loginForm.hidden = true;
    els.recoveryForm.hidden = true;
    els.newPasswordForm.hidden = false;

    setTimeout(() => els.newPasswordInput?.focus(), 50);
}

// ============================================================
// ESTADO DE CARREGAMENTO
// ============================================================

function definirCarregando(carregando, rotuloPadrao) {
    if (!els.submitBtn) return;

    els.submitBtn.disabled = carregando;
    els.submitBtn.innerHTML = '';

    if (carregando) {
        const spinner = document.createElement('span');
        spinner.className = 'btn-spinner';
        els.submitBtn.appendChild(spinner);

        const texto = document.createElement('span');
        texto.textContent = 'Aguarde...';
        els.submitBtn.appendChild(texto);
    } else {
        const texto = document.createElement('span');
        texto.className = 'btn-label';
        texto.textContent = rotuloPadrao;
        els.submitBtn.appendChild(texto);
    }
}

// ============================================================
// MENSAGENS DE ERRO DO SUPABASE (traduzidas)
// ============================================================

function traduzirErro(mensagemOriginal) {
    const msg = (mensagemOriginal || '').toLowerCase();

    if (msg.includes('invalid login credentials')) {
        return 'E-mail ou senha incorretos. Tente novamente.';
    }
    if (msg.includes('email not confirmed')) {
        return 'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada.';
    }
    if (msg.includes('user already registered')) {
        return 'Este e-mail já está cadastrado.';
    }
    if (msg.includes('password should be at least')) {
        return 'A senha precisa ter pelo menos 6 caracteres.';
    }
    if (msg.includes('rate limit') || msg.includes('too many requests')) {
        return 'Muitas tentativas. Aguarde um instante e tente novamente.';
    }
    if (msg.includes('unable to validate email')) {
        return 'E-mail inválido. Confira o endereço digitado.';
    }
    if (msg.includes('failed to fetch') || msg.includes('network')) {
        return 'Erro de conexão. Verifique sua internet e tente novamente.';
    }

    return mensagemOriginal || 'Não foi possível concluir. Tente novamente.';
}

// ============================================================
// REDIRECIONAMENTO
// ============================================================

function redirecionar(destino = REDIRECIONAR_APOS_LOGIN) {
    window.location.replace(destino);
}

// ============================================================
// INICIALIZAÇÃO
// ============================================================

async function init() {
    // Marca "R + PP" idêntica às demais telas (inclui a foto de perfil)
    carregarMarcaComFoto();
    observarMarcaCompartilhada();

    // Mensagem vinda da proteção de rota (?erro=acesso_negado)
    const paramsUrl = new URLSearchParams(window.location.search);
    if (paramsUrl.get('erro') === 'acesso_negado') {
        mostrarMensagem(mensagemAcessoNegado(), 'error');
    } else if (paramsUrl.get('erro') === 'admin_necessario') {
        mostrarMensagem(
            'Esta área é exclusiva para contas administradoras. Entre com uma conta admin.',
            'error'
        );
    }

    if (!isSupabaseConfigured()) {
        mostrarMensagem(
            'O login está indisponível no momento. Você pode continuar usando o site normalmente.',
            'error'
        );
        els.googleBtn.disabled = true;
        els.submitBtn.disabled = true;
        return;
    }

    const supabase = getSupabaseClient();

    // Detecta link de recuperação de senha (Supabase usa ?type=recovery)
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace('#', ''));

    // Erro devolvido pelo Supabase durante o OAuth. Ex.: o trigger em
    // auth.users recusou a criação de um usuário fora da whitelist.
    const erroOAuth = hashParams.get('error_description') || hashParams.get('error');
    if (erroOAuth) {
        const texto = decodeURIComponent(erroOAuth.replace(/\+/g, ' '));
        const textoLower = texto.toLowerCase();

        if (
            textoLower.includes('database error') ||
            textoLower.includes('not authorized') ||
            textoLower.includes('não autorizado')
        ) {
            mostrarMensagem(mensagemAcessoNegado(), 'error');
        } else {
            mostrarMensagem(traduzirErro(texto), 'error');
        }

        // limpa o hash para a mensagem não repetir ao recarregar
        window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search
        );
        return;
    }

    const tipoRecuperacao =
        params.get('type') || hashParams.get('type') || null;

    const temCodigoRecuperacao =
        params.has('code') ||
        hashParams.has('access_token') ||
        hashParams.has('error_description');

    if (tipoRecuperacao === 'recovery' || (temCodigoRecuperacao && tipoRecuperacao)) {
        mostrarNovaSenha();
        mostrarMensagem('Defina uma nova senha para continuar.', 'info');
        return;
    }

    // Já está logado? Valida a whitelist ANTES de redirecionar
    try {
        const { data: { session } } = await supabase.auth.getSession();

        if (session?.user) {
            const acesso = await validarSessaoAtual();

            if (!acesso.ok) {
                // Sessão encerrada: mostra o aviso de acesso não autorizado
                mostrarMensagem(mensagemAcessoNegado(), 'error');
                return;
            }

            redirecionar();
            return;
        }
    } catch (e) {
        console.warn('Não foi possível verificar a sessão:', e);
    }
}

// ============================================================
// EVENTOS
// ============================================================

// --- Mostrar/ocultar senha ---
function configurarToggleSenha(input, botao) {
    if (!input || !botao) return;

    botao.addEventListener('click', () => {
        const mostrando = input.type === 'text';
        input.type = mostrando ? 'password' : 'text';
        botao.classList.toggle('visible', !mostrando);
        botao.setAttribute('aria-label', mostrando ? 'Mostrar senha' : 'Ocultar senha');
        botao.setAttribute('title', mostrando ? 'Mostrar senha' : 'Ocultar senha');
        input.focus();
    });
}

// --- Login com Google ---
els.googleBtn?.addEventListener('click', async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    limparMensagem();
    els.googleBtn.disabled = true;

    try {
        const { error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: new URL(REDIRECIONAR_APOS_LOGIN, window.location.href).href
            }
        });

        if (error) throw error;
        // O navegador redireciona automaticamente.
        // A whitelist é validada no index.html (destino do redirect):
        // se o e-mail não estiver autorizado, a sessão é encerrada
        // e o usuário volta para esta tela com o aviso.
    } catch (e) {
        console.error('Erro no login com Google:', e);
        mostrarMensagem(traduzirErro(e.message), 'error');
        els.googleBtn.disabled = false;
    }
});

// --- Login com e-mail e senha ---
els.loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    limparMensagem();

    const email = els.emailInput.value.trim();
    const password = els.passwordInput.value;

    if (!email || !password) {
        mostrarMensagem('Preencha o e-mail e a senha para continuar.', 'error');
        return;
    }

    if (password.length < 6) {
        mostrarMensagem('A senha precisa ter pelo menos 6 caracteres.', 'error');
        return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    definirCarregando(true, 'Entrar');

    try {
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        if (!data.user) {
            throw new Error('Não foi possível identificar o usuário.');
        }

        // Whitelist: e-mail não autorizado encerra a sessão imediatamente
        const permitido = await emailPermitido(data.user.email);
        if (!permitido) {
            await encerrarSessao();
            mostrarMensagem(mensagemAcessoNegado(), 'error');
            definirCarregando(false, 'Entrar');
            return;
        }

        mostrarMensagem('Login realizado! Levando você para o site...', 'success');

        // Pequeno delay para o usuário ver a confirmação
        setTimeout(() => redirecionar(), 600);
    } catch (e) {
        console.error('Erro no login:', e);
        mostrarMensagem(traduzirErro(e.message), 'error');
        definirCarregando(false, 'Entrar');
    }
});

// --- Esqueci minha senha ---
els.forgotBtn?.addEventListener('click', () => {
    limparMensagem();
    mostrarRecuperacao();
});

// --- Cancelar recuperação ---
els.recoveryCancel?.addEventListener('click', () => {
    limparMensagem();
    mostrarLogin();
    els.emailInput?.focus();
});

// --- Enviar e-mail de recuperação ---
els.recoveryForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    limparMensagem();

    const email = els.recoveryEmail.value.trim();

    if (!email) {
        mostrarMensagem('Informe o e-mail cadastrado.', 'error');
        return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    els.recoverySubmit.disabled = true;

    try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: window.location.href
        });

        if (error) throw error;

        mostrarMensagem(
            'Se este e-mail estiver cadastrado, você receberá o link de recuperação em instantes.',
            'success'
        );
        els.recoverySubmit.disabled = false;
    } catch (e) {
        console.error('Erro na recuperação de senha:', e);
        mostrarMensagem(traduzirErro(e.message), 'error');
        els.recoverySubmit.disabled = false;
    }
});

// --- Salvar nova senha (após clicar no link do e-mail) ---
els.newPasswordForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    limparMensagem();

    const password = els.newPasswordInput.value;

    if (!password || password.length < 6) {
        mostrarMensagem('A senha precisa ter pelo menos 6 caracteres.', 'error');
        return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    els.newPasswordSubmit.disabled = true;

    try {
        const { error } = await supabase.auth.updateUser({ password });

        if (error) throw error;

        mostrarMensagem('Senha atualizada com sucesso! Entrando...', 'success');
        setTimeout(() => redirecionar(), 900);
    } catch (e) {
        console.error('Erro ao salvar nova senha:', e);
        mostrarMensagem(traduzirErro(e.message), 'error');
        els.newPasswordSubmit.disabled = false;
    }
});

// --- Limpar erro ao digitar ---
[els.emailInput, els.passwordInput].forEach((input) => {
    input?.addEventListener('input', () => {
        input.removeAttribute('aria-invalid');
        if (els.message?.classList.contains('error')) {
            limparMensagem();
        }
    });
});

// ============================================================
// START
// ============================================================

configurarToggleSenha(els.passwordInput, els.passwordToggle);
configurarToggleSenha(els.newPasswordInput, els.newPasswordToggle);

init();
