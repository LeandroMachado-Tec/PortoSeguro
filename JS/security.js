/**
 * Proteções de segurança do lado do cliente - PortoSeguro
 * =============================================================
 *
 * A diretiva CSP `frame-ancestors` é IGNORADA quando entregue via
 * <meta> (só funciona em cabeçalho HTTP). O GitHub Pages não permite
 * cabeçalhos customizados, então usamos este frame-buster como
 * camada complementar anti-clickjacking.
 *
 * Carregado no <head> de todas as páginas.
 */

(function () {
    'use strict';

    // ------------------------------------------------------------
    // Anti-clickjacking: nunca ficar embutido em um iframe
    // ------------------------------------------------------------
    try {
        if (window.top !== window.self) {
            window.top.location.replace(window.self.location.href);
            return;
        }
    } catch (e) {
        // DOMException de cross-origin: a página já está protegida
        // pelo próprio navegador (X-Frame-Options do GitHub Pages).
    }
})();
