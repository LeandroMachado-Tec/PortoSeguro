/* ==========================================================
   SOBRE - carrega a foto de perfil na marca "R + PP"
   ==========================================================
   A marca é compartilhada entre todas as páginas (JS/brand.js),
   garantindo o mesmo visual e a mesma foto em qualquer tela.
   ========================================================== */

import { carregarMarcaComFoto, observarMarcaCompartilhada } from './brand.js?v=20';
import { validarSessaoAtual } from './auth-guard.js?v=20';

carregarMarcaComFoto();
observarMarcaCompartilhada();

// SEGURANÇA: encerra sessões fora da whitelist de e-mails
validarSessaoAtual({ redirecionarPara: "Login.html" });
