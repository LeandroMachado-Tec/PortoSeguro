/* ==========================================================
   POEMAS - LÓGICA (Supabase + localStorage fallback)
   ========================================================== */

import { listarPoemas, aoMudarPoemas } from '../core/data.js?v=21';
import { carregarMarcaComFoto, observarMarcaCompartilhada } from '../core/brand.js?v=21';
import { validarSessaoAtual } from '../core/auth-guard.js?v=21';

const LINHAS_POR_ESTROFE = 4;
const ESTROFES_VISIVEIS = 2;

const listaPoemas = document.getElementById("poemas-lista");
const statusPoemas = document.getElementById("poemas-status");
const contadorPoemas = document.getElementById("poemas-contador");

/* ==========================================================
   INICIALIZAÇÃO
   ========================================================== */

// Marca "R + PP" com a foto de perfil (igual em todas as páginas)
carregarMarcaComFoto();
observarMarcaCompartilhada();

/* Os poemas são dados públicos (o `anon` pode ler a tabela) e a proteção
   dos dados pessoais (histórico, pendentes, perfil) fica no RLS do banco.
   Por isso os poemas são carregados IMEDIATAMENTE, em paralelo com a
   checagem da whitelist - antes, a página esperava uma ida ao Supabase
   (centenas de ms em 4G) antes de mostrar qualquer poema. */
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", carregarPoemas);
} else {
    carregarPoemas();
}

// Quando a versão mais nova chega do servidor, a tela se atualiza sozinha
aoMudarPoemas((poemas) => renderizarPoemas(poemas));

// SEGURANÇA: encerra sessões fora da whitelist de e-mails
validarSessaoAtual({ redirecionarPara: "login.html" }).then((acesso) => {
    // Se o acesso for negado, validarSessaoAtual já encerrou a sessão
    // e redirecionou para a tela de login.
    if (!acesso.ok) return;
});

listaPoemas.addEventListener("click", tratarCliquePoema);

/* ==========================================================
   CARREGAMENTO DOS POEMAS
   ========================================================== */

async function carregarPoemas() {
    try {
        const poemas = await listarPoemas();
        renderizarPoemas(Array.isArray(poemas) ? poemas : []);
    } catch (error) {
        console.error("Erro ao carregar poemas:", error);
        listaPoemas.replaceChildren();
        contadorPoemas.textContent = "Erro";
        statusPoemas.textContent = "Erro ao carregar os poemas. Recarregue a página.";
    }
}

/* ==========================================================
   RENDERIZAÇÃO
   ========================================================== */

function renderizarPoemas(poemas) {
    listaPoemas.replaceChildren();

    if (poemas.length === 0) {
        contadorPoemas.textContent = "0 poemas";
        statusPoemas.textContent = "Nenhum poema cadastrado ainda.";
        return;
    }

    const fragmento = document.createDocumentFragment();
    poemas.forEach((poema, indice) => fragmento.appendChild(criarCartaoPoema(poema, indice)));
    listaPoemas.appendChild(fragmento);

    contadorPoemas.textContent = `${poemas.length} poema${poemas.length !== 1 ? "s" : ""}`;
    statusPoemas.textContent = "";
}

function criarCartaoPoema(poema, indice) {
    const cartao = document.createElement("article");
    cartao.className = "poema-card";

    const estrela = document.createElement("span");
    estrela.className = "poema-estrela";
    estrela.setAttribute("aria-hidden", "true");
    estrela.textContent = indice % 2 === 0 ? "✦" : "✧";
    cartao.appendChild(estrela);

    const titulo = document.createElement("h2");
    titulo.className = "poema-titulo";
    titulo.textContent = obterTitulo(poema);
    cartao.appendChild(titulo);

    const estrofes = agruparEmEstrofes(normalizarLinhas(obterTexto(poema)));
    const estrofesVisiveis = estrofes.slice(0, ESTROFES_VISIVEIS);
    const estrofesExtras = estrofes.slice(ESTROFES_VISIVEIS);

    const texto = document.createElement("div");
    texto.className = "poema-texto";
    estrofesVisiveis.forEach(linhas => texto.appendChild(criarEstrofe(linhas)));
    cartao.appendChild(texto);

    const fraseFinal = criarFraseFinal(obterFraseFinal(poema));

    if (estrofesExtras.length > 0) {
        const idExtra = `poema-extra-${indice}`;

        const extra = document.createElement("div");
        extra.className = "poema-extra";
        extra.id = idExtra;
        extra.setAttribute("inert", "");
        extra.setAttribute("aria-hidden", "true");

        const conteudoExtra = document.createElement("div");
        conteudoExtra.className = "poema-extra-conteudo";
        estrofesExtras.forEach(linhas => conteudoExtra.appendChild(criarEstrofe(linhas)));
        conteudoExtra.appendChild(fraseFinal);
        extra.appendChild(conteudoExtra);

        cartao.appendChild(extra);
        cartao.appendChild(criarBotaoLerMais(idExtra));
    } else {
        cartao.appendChild(fraseFinal);
    }

    return cartao;
}

function criarEstrofe(linhas) {
    const estrofe = document.createElement("p");
    estrofe.className = "poema-estrofe";

    linhas.forEach(linha => {
        const elementoLinha = document.createElement("span");
        elementoLinha.className = "poema-linha";
        elementoLinha.textContent = linha;
        estrofe.appendChild(elementoLinha);
    });

    return estrofe;
}

function criarFraseFinal(textoFrase) {
    const fraseFinal = document.createElement("p");
    fraseFinal.className = "poema-frase-final";

    const rotulo = document.createElement("span");
    rotulo.className = "poema-frase-rotulo";
    rotulo.textContent = "Frase final";
    fraseFinal.appendChild(rotulo);

    const conteudo = document.createElement("span");
    conteudo.className = "poema-frase-texto";
    conteudo.textContent = textoFrase;
    fraseFinal.appendChild(conteudo);

    return fraseFinal;
}

function criarBotaoLerMais(idConteudo) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "poema-toggle";
    botao.setAttribute("aria-expanded", "false");
    botao.setAttribute("aria-controls", idConteudo);

    const rotulo = document.createElement("span");
    rotulo.className = "poema-toggle-texto";
    rotulo.textContent = "Ler mais";
    botao.appendChild(rotulo);

    const icone = document.createElement("span");
    icone.className = "poema-toggle-icone";
    icone.setAttribute("aria-hidden", "true");
    botao.appendChild(icone);

    return botao;
}

/* ==========================================================
   EXPANSÃO E RECOLHIMENTO
   ========================================================== */

function tratarCliquePoema(evento) {
    const botao = evento.target.closest(".poema-toggle");
    if (!botao || !listaPoemas.contains(botao)) {
        return;
    }

    const cartao = botao.closest(".poema-card");
    const extra = cartao ? cartao.querySelector(".poema-extra") : null;
    if (!cartao || !extra) {
        return;
    }

    const expandido = cartao.classList.toggle("is-expanded");
    botao.setAttribute("aria-expanded", String(expandido));

    const rotulo = botao.querySelector(".poema-toggle-texto");
    if (rotulo) {
        rotulo.textContent = expandido ? "Ler menos" : "Ler mais";
    }

    if (expandido) {
        extra.removeAttribute("inert");
        extra.removeAttribute("aria-hidden");
    } else {
        extra.setAttribute("inert", "");
        extra.setAttribute("aria-hidden", "true");
    }
}

/* ==========================================================
   NORMALIZAÇÃO DOS DADOS
   ========================================================== */

function obterTitulo(poema) {
    return primeiroTextoValido(poema.titulo, poema.Titulo, poema["título"], "Poema sem título");
}

function obterTexto(poema) {
    const candidatos = [poema.texto, poema.Texto, poema["texto do poema"]];

    for (const candidato of candidatos) {
        if (Array.isArray(candidato)) {
            const linhas = normalizarLinhas(candidato);
            if (linhas.length > 0) {
                return linhas;
            }
            continue;
        }

        if (typeof candidato === "string" && candidato.trim() !== "") {
            return candidato;
        }
    }

    return [];
}

function obterFraseFinal(poema) {
    return primeiroTextoValido(poema.fraseFinal, poema.frasefinal, poema["frase final"], "");
}

function primeiroTextoValido(...valores) {
    for (const valor of valores) {
        if (typeof valor === "string" && valor.trim() !== "") {
            return valor.trim();
        }
    }
    return "";
}

function normalizarLinhas(texto) {
    if (Array.isArray(texto)) {
        return texto.map(linha => String(linha).trim()).filter(linha => linha !== "");
    }

    if (typeof texto === "string") {
        return texto.split(/\r?\n/).map(linha => linha.trim()).filter(linha => linha !== "");
    }

    return [];
}

function agruparEmEstrofes(linhas) {
    const estrofes = [];

    for (let indice = 0; indice < linhas.length; indice += LINHAS_POR_ESTROFE) {
        estrofes.push(linhas.slice(indice, indice + LINHAS_POR_ESTROFE));
    }

    return estrofes;
}
