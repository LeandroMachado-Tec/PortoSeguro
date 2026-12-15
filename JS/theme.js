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

    function sistemaPrefereEscuro() {
        return !!(
            window.matchMedia &&
            window.matchMedia('(prefers-color-scheme: dark)').matches
        );
    }

    function temaEfetivo() {
        const atual = obterSalvo();

        if (atual !== 'auto') return atual;

        return sistemaPrefereEscuro() ? 'escuro' : 'claro';
    }

    /**
     * Aplica o tema.
     *
     * IMPORTANTE (bug do celular no modo escuro):
     * o atributo `data-theme` recebe sempre o tema EFETIVO ("claro" ou
     * "escuro"), nunca "auto". Assim o CSS decide as cores de forma
     * determinística, sem depender de media query - e o botão troca de
     * ícone corretamente mesmo quando o celular está no modo escuro.
     *
     * Já `data-theme-mode` guarda a ESCOLHA do usuário
     * ("auto" | "claro" | "escuro"), útil para depuração e para o CSS
     * diferenciar "escolhi claro" de "o sistema está claro".
     */
    function aplicar(modo) {
        const raiz = document.documentElement;
        const efetivo = modo === 'auto'
            ? (sistemaPrefereEscuro() ? 'escuro' : 'claro')
            : modo;

        raiz.setAttribute('data-theme', efetivo);
        raiz.setAttribute('data-theme-mode', modo);

        // Mantém o <meta name="theme-color"> alinhado com o tema
        atualizarThemeColor(efetivo);

        // Atualiza o rótulo acessível dos botões de tema
        atualizarBotoes();

        // Avisa os ouvintes
        ouvintes.forEach(function (fn) {
            try {
                fn(modo);
            } catch (e) {
                console.error('Erro em callback de tema:', e);
            }
        });
    }

    /**
     * Mantém o aria-label/title do botão coerentes com o tema atual.
     * O ícone mostra a PRÓXIMA ação (lua = clarear... ver CSS/style.css),
     * então o rótulo anuncia exatamente isso.
     */
    function atualizarBotao(botao) {
        if (!botao) return;

        const modo = obterSalvo();
        const efetivo = temaEfetivo();
        const proximo = efetivo === 'escuro' ? 'claro' : 'escuro';

        const rotulo = proximo === 'claro'
            ? 'Mudar para o tema claro'
            : 'Mudar para o tema escuro';

        const descricao = modo === 'auto'
            ? 'Tema automático (do sistema)'
            : (modo === 'claro' ? 'Tema claro' : 'Tema escuro');

        botao.setAttribute('aria-label', rotulo);
        botao.setAttribute('title', rotulo + ' — ' + descricao);
        botao.setAttribute('data-tema-efetivo', efetivo);
    }

    function atualizarBotoes() {
        document.querySelectorAll('#theme-toggle').forEach(atualizarBotao);
    }

    /**
     * Mantém o <meta name="theme-color"> alinhado com o tema atual.
     * Páginas com identidade visual própria (ex.: Poemas, que é sempre
     * galáctica) podem declarar suas próprias cores no <body>:
     *   data-theme-color-claro="#eceafd" data-theme-color-escuro="#05060f"
     */
    function atualizarThemeColor(efetivo) {
        const principal = document.querySelector('meta[name="theme-color"]:not([media])');
        if (!principal) return;

        const corpo = document.body;
        const custom = corpo
            ? (efetivo === 'escuro'
                ? corpo.getAttribute('data-theme-color-escuro')
                : corpo.getAttribute('data-theme-color-claro'))
            : null;

        principal.setAttribute(
            'content',
            custom || (efetivo === 'escuro' ? '#171514' : '#8d3544')
        );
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

        atualizarBotao(botao);
    }

    function ligarTodosBotoes() {
        document.querySelectorAll('#theme-toggle').forEach(ligarBotao);

        // O <body> só existe agora: reaplica a cor da barra do navegador
        // (páginas com identidade própria definem cores customizadas)
        atualizarThemeColor(temaEfetivo());
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ligarTodosBotoes);
    } else {
        ligarTodosBotoes();
    }
})();
