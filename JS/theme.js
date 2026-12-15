/**
 * Gerenciador de Tema - PortoSeguro
 *
 * Script clássico (não módulo) carregado no <head> para aplicar o tema
 * ANTES da renderização da página, evitando "flash" de tema incorreto.
 *
 * Modos:
 *   - "auto"   -> segue a preferência do sistema (padrão)
 *   - "claro"  -> tema claro fixo
 *   - "escuro" -> tema escuro fixo
 *
 * API exposta em window.PortoTema:
 *   obter()          -> "auto" | "claro" | "escuro"
 *   definir(tema)    -> aplica e persiste
 *   alternar()       -> alterna entre claro/escuro e retorna o novo tema
 *   temaEfetivo()    -> "claro" | "escuro" (resolve "auto" pelo sistema)
 *   aoMudar(fn)      -> inscreve callback para mudanças de tema
 */

(function () {
    'use strict';

    const CHAVE = 'porto-tema';
    const VALORES = ['auto', 'claro', 'escuro'];
    const ouvintes = [];

    function obterSalvo() {
        try {
            const valor = localStorage.getItem(CHAVE);
            return VALORES.includes(valor) ? valor : 'auto';
        } catch (e) {
            return 'auto';
        }
    }

    function salvar(tema) {
        try {
            localStorage.setItem(CHAVE, tema);
        } catch (e) {
            /* modo privado / storage bloqueado - segue sem persistir */
        }
    }

    function temaEfetivo() {
        const atual = obterSalvo();
        if (atual !== 'auto') return atual;

        const prefereEscuro =
            window.matchMedia &&
            window.matchMedia('(prefers-color-scheme: dark)').matches;

        return prefereEscuro ? 'escuro' : 'claro';
    }

    function aplicar(tema) {
        const raiz = document.documentElement;

        if (tema === 'auto') {
            raiz.removeAttribute('data-theme');
        } else {
            raiz.setAttribute('data-theme', tema);
        }

        // Mantém o <meta name="theme-color"> alinhado com o tema
        atualizarThemeColor(temaEfetivo());

        // Avisa os ouvintes
        ouvintes.forEach(function (fn) {
            try {
                fn(tema);
            } catch (e) {
                console.error('Erro em callback de tema:', e);
            }
        });
    }

    function atualizarThemeColor(efetivo) {
        const meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) return;

        // O primeiro meta sem media é o "geral"
        const principal =
            document.querySelector('meta[name="theme-color"]:not([media])') || meta;

        principal.setAttribute('content', efetivo === 'escuro' ? '#171514' : '#8d3544');
    }

    function definir(tema) {
        const valido = VALORES.includes(tema) ? tema : 'auto';
        salvar(valido);
        aplicar(valido);
        return valido;
    }

    function alternar() {
        const novo = temaEfetivo() === 'escuro' ? 'claro' : 'escuro';
        return definir(novo);
    }

    function aoMudar(fn) {
        if (typeof fn === 'function') {
            ouvintes.push(fn);
        }
    }

    // Aplica o tema salvo assim que o script é avaliado
    aplicar(obterSalvo());

    // Se o usuário estiver em "auto", acompanha mudanças do sistema
    if (window.matchMedia) {
        const consulta = window.matchMedia('(prefers-color-scheme: dark)');
        const aoMudarSistema = function () {
            if (obterSalvo() === 'auto') {
                aplicar('auto');
            }
        };

        if (typeof consulta.addEventListener === 'function') {
            consulta.addEventListener('change', aoMudarSistema);
        } else if (typeof consulta.addListener === 'function') {
            consulta.addListener(aoMudarSistema);
        }
    }

    window.PortoTema = {
        obter: obterSalvo,
        definir: definir,
        alternar: alternar,
        temaEfetivo: temaEfetivo,
        aoMudar: aoMudar
    };

    // Liga automaticamente qualquer botão com id="theme-toggle"
    function ligarBotao(botao) {
        if (!botao || botao.dataset.themeLigado === 'true') return;

        botao.dataset.themeLigado = 'true';
        botao.addEventListener('click', function () {
            alternar();
        });
    }

    function ligarTodosBotoes() {
        document.querySelectorAll('#theme-toggle').forEach(ligarBotao);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ligarTodosBotoes);
    } else {
        ligarTodosBotoes();
    }
})();
