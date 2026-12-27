/* ==========================================================
   CONVERSOR DE ARQUIVOS - motor de documentos e texto
   ==========================================================
   Entradas: TXT, HTML, Markdown, DOCX, PDF
   Saídas:   HTML, TXT, Markdown, DOCX, PDF

   - HTML/Markdown/DOCX passam por um sanitizador próprio
     (allowlist de tags e atributos; scripts, estilos e
     recursos externos são removidos) antes de qualquer
     renderização.
   - DOCX é lido pelo Mammoth local e gerado com OOXML +
     fflate local.
   - PDF é lido pelo PDF.js local (extração de texto, sem
     layout) e gerado com jsPDF + html2canvas locais.
   - Nada sai do navegador; nenhum recurso externo é buscado.
   ========================================================== */

import {
    ErroCancelado,
    ErroConversao,
    decodificarTexto,
    nomeBase
} from './conversor-validacao.js?v=21';
import { carregarRecurso } from './conversor-recurso.js?v=21';

function verificarCancelado(sinal) {
    if (sinal?.aborted) throw new ErroCancelado();
}

function tituloDe(arquivo) {
    return nomeBase(arquivo?.name || 'documento') || 'documento';
}

/* ==========================================================
   1. SANITIZAÇÃO DE HTML
   ========================================================== */

const TAGS_PERMITIDAS = new Set([
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'br', 'hr', 'div', 'span', 'section', 'article', 'header', 'footer',
    'main', 'aside', 'blockquote', 'pre', 'code', 'kbd', 'samp', 'var',
    'ul', 'ol', 'li', 'dl', 'dt', 'dd',
    'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'sub', 'sup', 'mark', 'small',
    'a', 'img', 'figure', 'figcaption',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
    'details', 'summary', 'abbr', 'time', 'address'
]);

// Tags cujo conteúdo é descartado por completo
const TAGS_DESCARTADAS = new Set([
    'script', 'style', 'noscript', 'template', 'iframe', 'frame', 'frameset',
    'object', 'embed', 'applet', 'form', 'input', 'button', 'select', 'option',
    'textarea', 'link', 'meta', 'base', 'title', 'svg', 'math', 'canvas',
    'video', 'audio', 'source', 'track', 'dialog', 'menu'
]);

const ATRIBUTOS_PERMITIDOS = {
    a: ['href', 'title'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    th: ['colspan', 'rowspan', 'scope'],
    td: ['colspan', 'rowspan'],
    ol: ['start'],
    li: ['value'],
    abbr: ['title'],
    time: ['datetime']
};

const DATA_IMAGEM_SEGURA = /^data:image\/(png|jpe?g|gif|webp|bmp|avif);base64,[a-z0-9+/=\s]+$/i;
const LINK_SEGURO = /^(https?:\/\/|mailto:)/i;

function atributoNumerico(valor, maximo = 5000) {
    if (valor == null) return null;
    const n = parseInt(String(valor), 10);
    if (!Number.isFinite(n) || n < 1 || n > maximo) return null;
    return String(n);
}

function sanitizarNo(no) {
    if (no.nodeType === 3) {
        return document.createTextNode(no.nodeValue || '');
    }
    if (no.nodeType !== 1) return null;

    const tag = no.tagName.toLowerCase();
    if (TAGS_DESCARTADAS.has(tag)) return null;

    if (!TAGS_PERMITIDAS.has(tag)) {
        // Desembrulha: mantém o conteúdo de tags desconhecidas (ex.: <font>)
        const frag = document.createDocumentFragment();
        for (const filho of no.childNodes) {
            const limpo = sanitizarNo(filho);
            if (limpo) frag.appendChild(limpo);
        }
        return frag;
    }

    if (tag === 'img') {
        const src = (no.getAttribute('src') || '').trim();
        if (!DATA_IMAGEM_SEGURA.test(src)) return null;
    }

    const el = document.createElement(tag);
    const permitidos = ATRIBUTOS_PERMITIDOS[tag] || [];
    for (const attr of permitidos) {
        if (!no.hasAttribute(attr)) continue;
        const valor = no.getAttribute(attr);
        if (valor == null) continue;

        if (attr === 'href') {
            const href = valor.trim();
            if (!LINK_SEGURO.test(href)) continue;
            el.setAttribute('href', href);
            continue;
        }
        if (attr === 'src') {
            const src = valor.trim();
            if (!DATA_IMAGEM_SEGURA.test(src)) continue;
            el.setAttribute('src', src);
            continue;
        }
        if (attr === 'width' || attr === 'height') {
            const n = atributoNumerico(valor, 4000);
            if (n) el.setAttribute(attr, n);
            continue;
        }
        if (attr === 'colspan' || attr === 'rowspan') {
            const n = atributoNumerico(valor, 1000);
            if (n) el.setAttribute(attr, n);
            continue;
        }
        if (attr === 'scope') {
            const v = String(valor).toLowerCase();
            if (['row', 'col', 'rowgroup', 'colgroup'].includes(v)) el.setAttribute(attr, v);
            continue;
        }
        if (attr === 'start' || attr === 'value') {
            const n = parseInt(String(valor), 10);
            if (Number.isFinite(n)) el.setAttribute(attr, String(n));
            continue;
        }
        el.setAttribute(attr, String(valor));
    }

    if (tag === 'a' && el.hasAttribute('href')) {
        el.setAttribute('rel', 'noopener noreferrer');
    }

    for (const filho of no.childNodes) {
        const limpo = sanitizarNo(filho);
        if (limpo) el.appendChild(limpo);
    }
    return el;
}

function sanitizarHtml(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(html || ''), 'text/html');
    const frag = document.createDocumentFragment();
    for (const filho of doc.body.childNodes) {
        const limpo = sanitizarNo(filho);
        if (limpo) frag.appendChild(limpo);
    }
    return frag;
}

/* ==========================================================
   2. EXTRAÇÃO DE TEXTO (HTML sanitizado -> TXT)
   ========================================================== */

const BLOCOS_SIMPLES = new Set([
    'p', 'div', 'section', 'article', 'header', 'footer', 'main', 'aside',
    'figure', 'figcaption', 'dl', 'dt', 'dd', 'address', 'details', 'summary',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6'
]);

function extrairTexto(fragmento) {
    let out = '';
    const quebrar = () => {
        if (out && !out.endsWith('\n')) out += '\n';
    };

    function visitar(no) {
        if (no.nodeType === 3) {
            out += (no.nodeValue || '').replace(/\s+/g, ' ');
            return;
        }
        if (no.nodeType !== 1) return;
        const tag = no.tagName.toLowerCase();
        if (tag === 'br') {
            out += '\n';
            return;
        }
        if (tag === 'img') {
            const alt = no.getAttribute('alt');
            if (alt) out += `[${alt.trim()}]`;
            return;
        }
        if (tag === 'hr') {
            quebrar();
            out += '———\n';
            return;
        }
        if (tag === 'pre') {
            quebrar();
            const txt = (no.textContent || '').replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
            out += txt + '\n';
            return;
        }
        if (tag === 'ul' || tag === 'ol') {
            quebrar();
            const ordenada = tag === 'ol';
            let indice = parseInt(no.getAttribute('start') || '1', 10);
            if (!Number.isFinite(indice)) indice = 1;
            for (const li of no.children) {
                if (li.tagName.toLowerCase() !== 'li') continue;
                quebrar();
                out += ordenada ? `${indice}. ` : '• ';
                for (const filho of li.childNodes) visitar(filho);
                quebrar();
                indice++;
            }
            return;
        }
        if (tag === 'table') {
            quebrar();
            for (const filho of no.childNodes) visitar(filho);
            quebrar();
            return;
        }
        if (tag === 'tr') {
            quebrar();
            let primeiro = true;
            for (const celula of no.children) {
                const t = celula.tagName.toLowerCase();
                if (t !== 'td' && t !== 'th') continue;
                if (!primeiro) out += '\t';
                primeiro = false;
                for (const filho of celula.childNodes) visitar(filho);
            }
            quebrar();
            return;
        }
        if (tag === 'blockquote') {
            quebrar();
            for (const filho of no.childNodes) visitar(filho);
            quebrar();
            return;
        }
        if (BLOCOS_SIMPLES.has(tag)) {
            quebrar();
            for (const filho of no.childNodes) visitar(filho);
            quebrar();
            return;
        }
        for (const filho of no.childNodes) visitar(filho);
    }

    for (const filho of fragmento.childNodes) visitar(filho);
    return out
        .split('\n')
        .map((linha) => linha.replace(/[ \t]+/g, ' ').trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

/* ==========================================================
   3. HTML AUTÔNOMO (para saídas .html)
   ========================================================== */

function escaparHtml(texto) {
    return String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const ESTILO_DOCUMENTO = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
body {
  margin: 0; padding: 24px 16px 48px;
  background: #f4f1ed; color: #2b2422;
  font-family: Georgia, "Times New Roman", serif;
  line-height: 1.68; font-size: 17px;
}
.documento, .texto-puro-wrap {
  max-width: 820px; margin: 0 auto; padding: 36px 40px;
  background: #fffdfa; border: 1px solid #e7e0d9; border-radius: 14px;
  box-shadow: 0 10px 30px rgba(52, 39, 35, 0.08);
}
.texto-puro {
  margin: 0; white-space: pre-wrap; word-break: break-word;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
  font-size: 15px; line-height: 1.6; color: #2b2422;
}
.documento h1, .documento h2, .documento h3, .documento h4 {
  font-family: Georgia, "Times New Roman", serif; line-height: 1.25; color: #5f2630;
  margin: 1.3em 0 0.5em;
}
.documento h1 { font-size: 1.9em; margin-top: 0; }
.documento h2 { font-size: 1.5em; border-bottom: 1px solid #e7e0d9; padding-bottom: 0.25em; }
.documento h3 { font-size: 1.22em; }
.documento p { margin: 0.7em 0; }
.documento a { color: #8d3544; }
.documento hr { border: 0; border-top: 1px solid #e0d8d0; margin: 1.4em 0; }
.documento blockquote {
  margin: 1em 0; padding: 0.4em 1.1em; border-left: 4px solid #8d3544;
  background: #f7eef0; border-radius: 0 8px 8px 0; color: #4a3530;
}
.documento pre {
  background: #f3ede8; border: 1px solid #e7e0d9; border-radius: 8px;
  padding: 12px 14px; overflow-x: auto; font-size: 0.86em; line-height: 1.5;
}
.documento code, .documento kbd, .documento samp {
  font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace;
  font-size: 0.9em; background: #f3ede8; padding: 1px 5px; border-radius: 5px;
}
.documento pre code { background: transparent; padding: 0; }
.documento ul, .documento ol { padding-left: 1.5em; margin: 0.6em 0; }
.documento li { margin: 0.25em 0; }
.documento table { border-collapse: collapse; width: 100%; margin: 1em 0; font-size: 0.92em; }
.documento th, .documento td { border: 1px solid #d8d0c8; padding: 7px 10px; text-align: left; vertical-align: top; }
.documento th { background: #f3ede8; }
.documento img { max-width: 100%; height: auto; border-radius: 6px; }
@media (max-width: 600px) {
  body { padding: 12px 8px 28px; }
  .documento, .texto-puro-wrap { padding: 20px 16px; border-radius: 10px; }
  .documento { font-size: 16px; }
}
`.trim();

function montarDocumentoHtml(titulo, corpoHtml) {
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escaparHtml(titulo)}</title>
<style>
${ESTILO_DOCUMENTO}
</style>
</head>
<body>
${corpoHtml}
</body>
</html>
`;
}

/* ==========================================================
   4. DOCX: geração local (OOXML + fflate)
   ========================================================== */

function escaparXml(texto) {
    return String(texto ?? '')
        // Remove caracteres de controle inválidos em XML 1.0
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function wRunTexto(texto, fmt = {}) {
    if (texto == null) return '';
    const s = String(texto);
    if (!s) return '';
    const rPr = [];
    if (fmt.link) rPr.push('<w:rStyle w:val="Hyperlink"/><w:color w:val="0563C1"/><w:u w:val="single"/>');
    if (fmt.negrito) rPr.push('<w:b/>');
    if (fmt.italico) rPr.push('<w:i/>');
    if (fmt.riscado) rPr.push('<w:strike/>');
    if (fmt.codigo) rPr.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>');
    const props = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';
    const partes = s.split(/(\n|\t)/);
    const conteudo = partes
        .map((parte) => {
            if (parte === '\n') return '<w:br/>';
            if (parte === '\t') return '<w:tab/>';
            if (!parte) return '';
            return `<w:t xml:space="preserve">${escaparXml(parte)}</w:t>`;
        })
        .join('');
    if (!conteudo) return '';
    return `<w:r>${props}${conteudo}</w:r>`;
}

function relacionarLink(ctx, url) {
    if (ctx.mapaRels.has(url)) return ctx.mapaRels.get(url);
    const id = `rId${ctx.rels.length + 1}`;
    ctx.mapaRels.set(url, id);
    ctx.rels.push({ id, url });
    return id;
}

function xmlInline(no, formato, ctx) {
    if (no.nodeType === 3) {
        return wRunTexto((no.nodeValue || '').replace(/\s+/g, ' '), formato);
    }
    if (no.nodeType !== 1) return '';
    const tag = no.tagName.toLowerCase();

    if (tag === 'br') return '<w:r><w:br/></w:r>';
    if (tag === 'img') {
        const alt = (no.getAttribute('alt') || '').trim();
        return alt ? wRunTexto(`[imagem: ${alt}]`, { ...formato, italico: true }) : '';
    }
    if (tag === 'strong' || tag === 'b') return filhosInline(no, { ...formato, negrito: true }, ctx);
    if (tag === 'em' || tag === 'i') return filhosInline(no, { ...formato, italico: true }, ctx);
    if (tag === 'code' || tag === 'kbd' || tag === 'samp' || tag === 'var') {
        return filhosInline(no, { ...formato, codigo: true }, ctx);
    }
    if (tag === 's' || tag === 'del' || tag === 'strike') return filhosInline(no, { ...formato, riscado: true }, ctx);
    if (tag === 'a') {
        const href = no.getAttribute('href');
        const interno = filhosInline(no, formato, ctx);
        if (!href || !/^(https?:\/\/|mailto:)/i.test(href) || !interno) return interno;
        const rId = relacionarLink(ctx, href);
        const dentro = filhosInline(no, { ...formato, link: true }, ctx);
        return `<w:hyperlink r:id="${rId}">${dentro}</w:hyperlink>`;
    }
    return filhosInline(no, formato, ctx);
}

function filhosInline(no, formato, ctx) {
    let xml = '';
    for (const filho of no.childNodes) xml += xmlInline(filho, formato, ctx);
    return xml;
}

function criarParagrafoDocx(nodes, opcoes, ctx) {
    const {
        estilo = '',
        indent = 0,
        prefixo = '',
        negrito = false,
        italico = false,
        codigo = false
    } = opcoes || {};
    const formatoBase = { negrito, italico, codigo };
    let runs = '';
    for (const no of nodes) runs += xmlInline(no, formatoBase, ctx);
    if (prefixo) runs = wRunTexto(prefixo, formatoBase) + runs;

    const pPr = [];
    if (estilo) pPr.push(`<w:pStyle w:val="${estilo}"/>`);
    if (indent) pPr.push(`<w:ind w:left="${indent}"/>`);
    if (codigo) pPr.push('<w:shd w:val="clear" w:color="auto" w:fill="F4F4F4"/>');
    const props = pPr.length ? `<w:pPr>${pPr.join('')}</w:pPr>` : '';
    return `<w:p>${props}${runs}</w:p>`;
}

function processarListaDocx(lista, ctx, nivel) {
    const tag = lista.tagName.toLowerCase();
    const ordenada = tag === 'ol';
    let indice = parseInt(lista.getAttribute('start') || '1', 10);
    if (!Number.isFinite(indice)) indice = 1;

    for (const li of lista.children) {
        if (li.tagName.toLowerCase() !== 'li') continue;
        const inlineNos = [];
        const sublistas = [];
        for (const filho of li.childNodes) {
            if (filho.nodeType === 1 && ['ul', 'ol'].includes(filho.tagName.toLowerCase())) {
                sublistas.push(filho);
            } else {
                inlineNos.push(filho);
            }
        }
        const prefixo = ordenada ? `${indice}. ` : '• ';
        indice++;
        ctx.paragrafos.push(
            criarParagrafoDocx(inlineNos, { indent: 360 * (nivel + 1), prefixo }, ctx)
        );
        for (const sub of sublistas) processarListaDocx(sub, ctx, nivel + 1);
    }
}

function processarTabelaDocx(tabela, ctx) {
    const linhas = Array.from(tabela.querySelectorAll('tr'));
    let primeira = true;
    for (const tr of linhas) {
        const celulas = Array.from(tr.children)
            .filter((c) => ['td', 'th'].includes(c.tagName.toLowerCase()))
            .map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim());
        if (!celulas.length) continue;
        const ehCabecalho = primeira || Array.from(tr.children).some((c) => c.tagName.toLowerCase() === 'th');
        const texto = celulas.join(' | ');
        const noTexto = document.createTextNode(texto);
        ctx.paragrafos.push(
            criarParagrafoDocx([noTexto], { estilo: ehCabecalho ? 'TableHeader' : 'TableText' }, ctx)
        );
        primeira = false;
    }
}

function processarBlocosDocx(nodes, ctx) {
    let inline = [];

    const flush = (opcoes = {}) => {
        if (!inline.length) return;
        const temTexto = inline.some((n) => (n.textContent || '').trim().length > 0);
        const temImg = inline.some((n) => n.nodeType === 1 && n.tagName.toLowerCase() === 'img');
        if (temTexto || temImg) {
            ctx.paragrafos.push(criarParagrafoDocx(inline, opcoes, ctx));
        }
        inline = [];
    };

    function visitar(no, nivelLista = 0) {
        if (no.nodeType === 3) {
            if (no.nodeValue.trim() || inline.length) inline.push(no);
            return;
        }
        if (no.nodeType !== 1) return;
        const tag = no.tagName.toLowerCase();

        if (/^h[1-6]$/.test(tag)) {
            flush();
            const nivel = Math.min(3, Number(tag[1]));
            ctx.paragrafos.push(criarParagrafoDocx(Array.from(no.childNodes), { estilo: `Heading${nivel}` }, ctx));
            return;
        }
        if (tag === 'p') {
            flush();
            ctx.paragrafos.push(criarParagrafoDocx(Array.from(no.childNodes), {}, ctx));
            return;
        }
        if (tag === 'pre') {
            flush();
            const linhas = (no.textContent || '').replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
            for (const linha of linhas) {
                const noLinha = document.createTextNode(linha);
                ctx.paragrafos.push(
                    criarParagrafoDocx([noLinha], { estilo: 'CodeBlock', codigo: true }, ctx)
                );
            }
            return;
        }
        if (tag === 'blockquote') {
            flush();
            ctx.paragrafos.push(
                criarParagrafoDocx(Array.from(no.childNodes), { estilo: 'Quote', indent: 720, italico: true }, ctx)
            );
            return;
        }
        if (tag === 'ul' || tag === 'ol') {
            flush();
            processarListaDocx(no, ctx, nivelLista);
            return;
        }
        if (tag === 'table') {
            flush();
            processarTabelaDocx(no, ctx);
            return;
        }
        if (tag === 'hr') {
            flush();
            const noTraco = document.createTextNode('———');
            ctx.paragrafos.push(criarParagrafoDocx([noTraco], {}, ctx));
            return;
        }
        if (tag === 'img') {
            inline.push(no);
            return;
        }
        if (
            ['div', 'section', 'article', 'header', 'footer', 'main', 'aside',
                'figure', 'figcaption', 'dl', 'dt', 'dd', 'address', 'body'].includes(tag)
        ) {
            flush();
            for (const filho of no.childNodes) visitar(filho, nivelLista);
            flush();
            return;
        }
        inline.push(no);
    }

    for (const no of nodes) visitar(no);
    flush();
}

function estilosDocx() {
    const heading = (id, tamanho, cor = '5F2630') =>
        `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${id}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="${cor}"/><w:sz w:val="${tamanho}"/></w:rPr></w:style>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults>
<w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault>
</w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${heading('Heading1', 40)}
${heading('Heading2', 32)}
${heading('Heading3', 26)}
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/></w:pPr><w:rPr><w:i/><w:color w:val="5A4A45"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="CodeBlock"><w:name w:val="Code Block"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F4F4F4"/><w:spacing w:after="0"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TableHeader"><w:name w:val="Table Header"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/></w:pPr><w:rPr><w:b/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>
</w:styles>`;
}

function empacotarDocx(fflate, ctx) {
    const paragrafos = (ctx.paragrafos && ctx.paragrafos.length)
        ? ctx.paragrafos.join('')
        : '<w:p/>';
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${paragrafos}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const relsRaiz = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const relsDocumento = [];
    relsDocumento.push(
        '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    );
    // Garante que os ids de hyperlink não colidam com rIdStyles
    const usados = new Set(['rIdStyles']);
    const ajustar = (id) => {
        let novo = id;
        let n = 1;
        while (usados.has(novo)) novo = `rId${++n}H`;
        usados.add(novo);
        return novo;
    };
    const mapaAjustado = new Map();
    for (const rel of ctx.rels || []) {
        const idNovo = ajustar(rel.id);
        mapaAjustado.set(rel.id, idNovo);
        relsDocumento.push(
            `<Relationship Id="${idNovo}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escaparXml(rel.url)}" TargetMode="External"/>`
        );
    }
    let documentoFinal = documentXml;
    if (mapaAjustado.size) {
        const mapaFinal = new Map();
        for (const [antigo, novo] of mapaAjustado) {
            // ids gerados por relacionarLink são rId1, rId2...
            mapaFinal.set(antigo, novo);
        }
        documentoFinal = documentXml.replace(/r:id="(rId[^"]+)"/g, (m, id) => {
            const novo = mapaFinal.get(id) || id;
            return `r:id="${novo}"`;
        });
    }

    const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${relsDocumento.join('\n')}
</Relationships>`;

    const arquivos = {
        '[Content_Types].xml': fflate.strToU8(contentTypes),
        '_rels/.rels': fflate.strToU8(relsRaiz),
        'word/document.xml': fflate.strToU8(documentoFinal),
        'word/styles.xml': fflate.strToU8(estilosDocx()),
        'word/_rels/document.xml.rels': fflate.strToU8(relsXml)
    };

    const zip = fflate.zipSync(arquivos, { level: 6 });
    return new Blob([zip], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
}

/* ==========================================================
   5. PDF: leitura com PDF.js
   ========================================================== */

function montarLinhasPdf(itens) {
    const linhas = [];
    let atual = '';
    let prev = null;

    const empurrar = () => {
        const limpa = atual.replace(/[ \t]+/g, ' ').trim();
        if (limpa) linhas.push(limpa);
        atual = '';
    };

    for (const item of itens || []) {
        const texto = typeof item.str === 'string' ? item.str : '';
        const tr = item.transform || [1, 0, 0, 1, 0, 0];
        const x = Number(tr[4]) || 0;
        const y = Number(tr[5]) || 0;
        const altura = Number(item.height) || Math.abs(Number(tr[3])) || 10;

        if (!texto) {
            if (item.hasEOL) {
                empurrar();
                prev = null;
            }
            continue;
        }

        if (prev) {
            const mudouLinha = Math.abs(y - prev.y) > Math.max(2, Math.min(altura, prev.altura) * 0.35);
            if (mudouLinha) {
                empurrar();
                prev = null;
            } else {
                const gap = x - (prev.x + prev.largura);
                if (gap > altura * 0.25 && atual && !/\s$/.test(atual) && !/^\s/.test(texto)) {
                    atual += ' ';
                }
            }
        }

        atual += texto;

        if (item.hasEOL) {
            empurrar();
            prev = null;
            continue;
        }
        prev = { x, y, altura, largura: Number(item.width) || 0 };
    }

    empurrar();
    return linhas;
}

async function extrairPdf(arquivo, { sinal, onProgresso }) {
    const avisar = (p, t) => {
        if (onProgresso) onProgresso(p, t);
    };
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    verificarCancelado(sinal);

    avisar(8, 'Carregando PDF.js local…');
    const pdfjs = await carregarRecurso('pdfjs');
    verificarCancelado(sinal);
    avisar(12, 'Abrindo o PDF…');

    let tarefa = null;
    const aoAbortar = () => {
        try {
            if (tarefa) tarefa.destroy();
        } catch (e) {
            /* opcional */
        }
    };
    if (sinal) sinal.addEventListener('abort', aoAbortar, { once: true });

    try {
        tarefa = pdfjs.getDocument({
            data: bytes,
            isEvalSupported: false,
            disableFontFace: true,
            useSystemFonts: true,
            disableAutoFetch: true,
            disableStream: true
        });

        let doc;
        try {
            doc = await tarefa.promise;
        } catch (e) {
            if (sinal?.aborted || e?.name === 'AbortError') throw new ErroCancelado();
            if (e?.name === 'PasswordException') {
                throw new ErroConversao('Este PDF está protegido por senha e não pode ser lido.');
            }
            throw new ErroConversao('Não foi possível abrir o PDF. O arquivo pode estar corrompido ou não ser um PDF válido.');
        }
        verificarCancelado(sinal);

        const total = doc.numPages || 0;
        if (!total) throw new ErroConversao('O PDF não tem páginas legíveis.');
        if (total > 500) {
            throw new ErroConversao('O PDF tem mais de 500 páginas, acima do limite para extração neste navegador.');
        }

        const paginas = [];
        for (let i = 1; i <= total; i++) {
            verificarCancelado(sinal);
            avisar(12 + Math.round(((i - 1) / total) * 78), `Extraindo texto da página ${i} de ${total}…`);
            let pagina;
            try {
                pagina = await doc.getPage(i);
            } catch (e) {
                if (sinal?.aborted) throw new ErroCancelado();
                throw new ErroConversao(`Não foi possível ler a página ${i} do PDF.`);
            }
            let conteudo;
            try {
                conteudo = await pagina.getTextContent();
            } catch (e) {
                if (sinal?.aborted) throw new ErroCancelado();
                throw new ErroConversao(`Não foi possível extrair o texto da página ${i} do PDF.`);
            }
            verificarCancelado(sinal);
            paginas.push(montarLinhasPdf(conteudo.items));
            try {
                pagina.cleanup();
            } catch (e) {
                /* opcional */
            }
        }

        try {
            await doc.destroy();
        } catch (e) {
            /* opcional */
        }

        const textoTotal = paginas.map((p) => p.join('\n')).join('\n').trim();
        if (!textoTotal) {
            throw new ErroConversao(
                'Este PDF não contém texto extraível (pode ser um PDF digitalizado como imagem). A extração de texto e a conversão para DOCX não são suportadas para esse tipo de arquivo.'
            );
        }
        return { paginas, total };
    } finally {
        if (sinal) sinal.removeEventListener('abort', aoAbortar);
    }
}

/* ==========================================================
   6. PDF: geração com jsPDF / html2canvas
   ========================================================== */

async function pdfDeTexto(texto, titulo, { sinal, onProgresso }) {
    const avisar = (p, t) => {
        if (onProgresso) onProgresso(p, t);
    };
    avisar(10, 'Carregando jsPDF local…');
    const jsPDF = await carregarRecurso('jspdf');
    verificarCancelado(sinal);

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    try {
        pdf.setProperties({ title: titulo || 'Documento', creator: 'Conversor de Arquivos (local)' });
    } catch (e) {
        /* versão sem setProperties */
    }
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.setTextColor(43, 36, 34);

    const margem = 18;
    const largura = 210 - margem * 2;
    const alturaUtil = 297 - margem * 2;
    const alturaLinha = 5.6;
    const maxLinhas = Math.floor(alturaUtil / alturaLinha);

    avisar(20, 'Distribuindo o texto nas páginas…');
    const linhas = [];
    const paragrafos = String(texto).replace(/\r\n?/g, '\n').split('\n');
    for (const paragrafo of paragrafos) {
        if (!paragrafo.trim()) {
            linhas.push('');
            continue;
        }
        let quebradas;
        try {
            quebradas = pdf.splitTextToSize(paragrafo, largura);
        } catch (e) {
            quebradas = [paragrafo];
        }
        for (const l of quebradas) linhas.push(l);
    }
    if (!linhas.length) linhas.push('');

    const paginas = Math.max(1, Math.ceil(linhas.length / maxLinhas));
    if (paginas > 500) {
        throw new ErroConversao('O texto é longo demais para gerar PDF (mais de 500 páginas). Divida o arquivo e tente novamente.');
    }

    for (let p = 0; p < paginas; p++) {
        verificarCancelado(sinal);
        if (p > 0) pdf.addPage();
        let y = margem + 4;
        const inicio = p * maxLinhas;
        const fim = Math.min(linhas.length, inicio + maxLinhas);
        for (let i = inicio; i < fim; i++) {
            const linha = linhas[i];
            if (linha) pdf.text(linha, margem, y);
            y += alturaLinha;
        }
        avisar(25 + Math.round(((p + 1) / paginas) * 70), `Gerando página ${p + 1} de ${paginas}…`);
    }

    avisar(96, 'Montando o PDF…');
    const blob = pdf.output('blob');
    avisar(100, 'PDF pronto.');
    return blob;
}

async function pdfDeFragmento(fragmento, titulo, { sinal, onProgresso }) {
    const avisar = (p, t) => {
        if (onProgresso) onProgresso(p, t);
    };

    avisar(10, 'Carregando jsPDF e html2canvas locais…');
    const [jsPDF, html2canvas] = await Promise.all([
        carregarRecurso('jspdf'),
        carregarRecurso('html2canvas')
    ]);
    verificarCancelado(sinal);

    // Container fora da tela com a largura fixa de uma folha A4 (96 dpi)
    const container = document.createElement('div');
    container.className = 'conv-render-doc';
    container.setAttribute('aria-hidden', 'true');
    const artigo = document.createElement('article');
    artigo.className = 'conv-render-doc-conteudo';
    artigo.appendChild(fragmento);
    container.appendChild(artigo);

    if (!container.textContent.trim() && !artigo.querySelector('img')) {
        throw new ErroConversao('O documento não tem conteúdo para gerar o PDF.');
    }

    document.body.appendChild(container);

    try {
        if (document.fonts && document.fonts.ready) {
            try {
                await document.fonts.ready;
            } catch (e) {
                /* opcional */
            }
        }
        verificarCancelado(sinal);
        // Força o layout e espera imagens em data: terminarem de carregar
        const imagens = Array.from(artigo.querySelectorAll('img'));
        await Promise.all(
            imagens.map(
                (img) =>
                    new Promise((resolve) => {
                        if (img.complete) {
                            resolve();
                            return;
                        }
                        let resolvido = false;
                        const fim = () => {
                            if (resolvido) return;
                            resolvido = true;
                            resolve();
                        };
                        img.addEventListener('load', fim, { once: true });
                        img.addEventListener('error', fim, { once: true });
                        setTimeout(fim, 8000);
                    })
            )
        );
        verificarCancelado(sinal);

        const larguraCss = 794;
        const paddingCss = 56;
        const larguraConteudo = larguraCss - paddingCss * 2; // 682px
        const alturaPaginaCss = Math.round((larguraConteudo * 297) / 210); // ~965px
        const alturaTotal = container.scrollHeight;
        const conteudoAltura = Math.max(0, alturaTotal - paddingCss * 2);
        const paginaAltura = Math.max(1, Math.ceil(Math.max(1, conteudoAltura) / alturaPaginaCss));
        const maxPaginas = 80;
        if (paginaAltura > maxPaginas) {
            throw new ErroConversao(
                `O documento é longo demais para virar PDF por imagem (mais de ${maxPaginas} páginas). Divida o documento ou use TXT para PDF.`
            );
        }

        const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
        try {
            pdf.setProperties({ title: titulo || 'Documento', creator: 'Conversor de Arquivos (local)' });
        } catch (e) {
            /* versão sem setProperties */
        }

        const margemMm = 15;
        const larguraMm = 210 - margemMm * 2; // 180mm

        for (let i = 0; i < paginaAltura; i++) {
            verificarCancelado(sinal);
            avisar(
                20 + Math.round((i / paginaAltura) * 72),
                `Renderizando página ${i + 1} de ${paginaAltura}…`
            );

            const yCss = paddingCss + i * alturaPaginaCss;
            const restante = Math.max(0, conteudoAltura - i * alturaPaginaCss);
            const alturaCss = Math.max(1, Math.min(alturaPaginaCss, restante));

            let canvas;
            try {
                canvas = await html2canvas(container, {
                    x: paddingCss,
                    y: yCss,
                    width: larguraConteudo,
                    height: alturaCss,
                    scale: 2,
                    backgroundColor: '#ffffff',
                    logging: false,
                    useCORS: false,
                    allowTaint: false,
                    imageTimeout: 10000,
                    scrollX: 0,
                    scrollY: 0
                });
            } catch (e) {
                if (sinal?.aborted) throw new ErroCancelado();
                throw new ErroConversao(
                    'Não foi possível renderizar o documento como imagem para montar o PDF. Tente um documento menor ou outro formato de saída.'
                );
            }
            verificarCancelado(sinal);

            const imagem = canvas.toDataURL('image/jpeg', 0.92);
            canvas.width = 0;
            canvas.height = 0;

            if (i > 0) pdf.addPage();
            const alturaMm = (larguraMm * alturaCss) / larguraConteudo;
            pdf.addImage(imagem, 'JPEG', margemMm, margemMm, larguraMm, alturaMm, undefined, 'FAST');
        }

        avisar(96, 'Montando o PDF…');
        const blob = pdf.output('blob');
        avisar(100, 'PDF pronto.');
        return blob;
    } finally {
        // Remove o container e libera os nós
        try {
            container.remove();
        } catch (e) {
            /* opcional */
        }
    }
}

/* ==========================================================
   7. DISPATCHER - documentos e texto
   ========================================================== */

export async function converterTexto(ferramenta, arquivo, opcoes, { sinal, onProgresso } = {}) {
    const avisar = (p, texto) => {
        if (onProgresso) onProgresso(p, texto);
    };
    const entrada = ferramenta.entrada;
    const saida = opcoes.saida || ferramenta.saida;
    verificarCancelado(sinal);

    /* ---------- PDF como entrada ---------- */
    if (entrada === 'pdf') {
        const { paginas } = await extrairPdf(arquivo, { sinal, onProgresso: avisar });
        verificarCancelado(sinal);

        if (saida === 'txt') {
            avisar(95, 'Montando o TXT…');
            const texto = paginas
                .map((linhas) => linhas.join('\n'))
                .join('\n\n')
                .replace(/\n{3,}/g, '\n\n')
                .trim();
            const blob = new Blob([texto + '\n'], { type: 'text/plain;charset=utf-8' });
            avisar(100, 'TXT pronto.');
            return blob;
        }

        if (saida === 'docx') {
            avisar(92, 'Carregando fflate local…');
            const fflate = await carregarRecurso('fflate');
            verificarCancelado(sinal);
            avisar(95, 'Montando o DOCX…');
            const blocos = [];
            let paginasComTexto = 0;
            for (const linhas of paginas) {
                if (!linhas.length) continue;
                if (paginasComTexto > 0) {
                    blocos.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
                }
                paginasComTexto++;
                for (const linha of linhas) {
                    blocos.push(
                        `<w:p><w:r><w:t xml:space="preserve">${escaparXml(linha)}</w:t></w:r></w:p>`
                    );
                }
            }
            const blob = empacotarDocx(fflate, { paragrafos: blocos, rels: [], mapaRels: new Map() });
            avisar(100, 'DOCX pronto.');
            return blob;
        }
        throw new ErroConversao(`PDF para ${saida.toUpperCase()} não é suportado.`);
    }

    /* ---------- TXT como entrada ---------- */
    if (entrada === 'txt') {
        avisar(8, 'Lendo o texto…');
        const bytes = new Uint8Array(await arquivo.arrayBuffer());
        verificarCancelado(sinal);
        const texto = decodificarTexto(bytes, 'auto').replace(/\r\n?/g, '\n');
        if (!texto.trim()) {
            throw new ErroConversao('O arquivo TXT está vazio: não há conteúdo para converter.');
        }
        verificarCancelado(sinal);

        if (saida === 'html') {
            avisar(40, 'Montando o HTML…');
            const corpo = `<div class="texto-puro-wrap"><pre class="texto-puro">${escaparHtml(texto)}</pre></div>`;
            const html = montarDocumentoHtml(tituloDe(arquivo), corpo);
            avisar(100, 'HTML pronto.');
            return new Blob([html], { type: 'text/html;charset=utf-8' });
        }

        if (saida === 'pdf') {
            avisar(5, 'Carregando jsPDF local…');
            return pdfDeTexto(texto, tituloDe(arquivo), { sinal, onProgresso: avisar });
        }

        if (saida === 'docx') {
            avisar(35, 'Carregando fflate local…');
            const fflate = await carregarRecurso('fflate');
            verificarCancelado(sinal);
            avisar(55, 'Montando o DOCX…');
            const blocos = texto.split('\n').map(
                (linha) => `<w:p><w:r><w:t xml:space="preserve">${escaparXml(linha)}</w:t></w:r></w:p>`
            );
            const blob = empacotarDocx(fflate, { paragrafos: blocos, rels: [], mapaRels: new Map() });
            avisar(100, 'DOCX pronto.');
            return blob;
        }
        throw new ErroConversao(`TXT para ${saida.toUpperCase()} não é suportado.`);
    }

    /* ---------- HTML / Markdown / DOCX -> HTML intermediário ---------- */
    let htmlIntermediario = '';

    if (entrada === 'html') {
        avisar(8, 'Lendo o HTML…');
        const bytes = new Uint8Array(await arquivo.arrayBuffer());
        verificarCancelado(sinal);
        htmlIntermediario = decodificarTexto(bytes, 'auto');
    } else if (entrada === 'md') {
        avisar(8, 'Lendo o Markdown…');
        const bytes = new Uint8Array(await arquivo.arrayBuffer());
        verificarCancelado(sinal);
        const md = decodificarTexto(bytes, 'auto').replace(/\r\n?/g, '\n');
        if (!md.trim()) {
            throw new ErroConversao('O arquivo Markdown está vazio: não há conteúdo para converter.');
        }
        avisar(18, 'Convertendo Markdown…');
        const marked = await carregarRecurso('marked');
        verificarCancelado(sinal);
        try {
            htmlIntermediario = marked.parse(md, { gfm: true, breaks: false });
            if (htmlIntermediario && typeof htmlIntermediario.then === 'function') {
                htmlIntermediario = await htmlIntermediario;
            }
        } catch (e) {
            throw new ErroConversao('Não foi possível interpretar o Markdown.');
        }
    } else if (entrada === 'docx') {
        avisar(8, 'Lendo o DOCX…');
        const buffer = await arquivo.arrayBuffer();
        verificarCancelado(sinal);
        avisar(18, 'Carregando Mammoth local…');
        const mammoth = await carregarRecurso('mammoth');
        verificarCancelado(sinal);
        avisar(26, 'Extraindo o conteúdo do DOCX…');
        let resultado;
        try {
            resultado = await mammoth.convertToHtml({ arrayBuffer: buffer });
        } catch (e) {
            if (sinal?.aborted) throw new ErroCancelado();
            throw new ErroConversao(
                'Não foi possível ler o DOCX. O arquivo pode estar corrompido ou não ser um documento do Word válido.'
            );
        }
        verificarCancelado(sinal);
        htmlIntermediario = resultado?.value || '';
        if (!htmlIntermediario.trim()) {
            throw new ErroConversao('O DOCX não contém conteúdo convertível (documento vazio ou sem texto).');
        }
    } else {
        throw new ErroConversao(`Entrada de documento não suportada: ${entrada}.`);
    }

    avisar(35, 'Limpando e preparando o conteúdo…');
    const fragmento = sanitizarHtml(htmlIntermediario);
    verificarCancelado(sinal);

    /* ---------- Saída HTML ---------- */
    if (saida === 'html') {
        const container = document.createElement('div');
        container.appendChild(fragmento);
        if (!container.textContent.trim() && !container.querySelector('img')) {
            throw new ErroConversao('O documento não tem conteúdo para exportar em HTML.');
        }
        const corpo = `<article class="documento">${container.innerHTML}</article>`;
        const html = montarDocumentoHtml(tituloDe(arquivo), corpo);
        avisar(100, 'HTML pronto.');
        return new Blob([html], { type: 'text/html;charset=utf-8' });
    }

    /* ---------- Saída TXT ---------- */
    if (saida === 'txt') {
        const texto = extrairTexto(fragmento);
        if (!texto.trim()) {
            throw new ErroConversao('O documento não tem texto extraível para salvar em TXT.');
        }
        avisar(100, 'TXT pronto.');
        return new Blob([texto + '\n'], { type: 'text/plain;charset=utf-8' });
    }

    /* ---------- Saída Markdown ---------- */
    if (saida === 'md') {
        avisar(45, 'Carregando conversor Markdown local…');
        const TurndownService = await carregarRecurso('turndown');
        verificarCancelado(sinal);
        const container = document.createElement('div');
        container.appendChild(fragmento);
        if (!container.textContent.trim() && !container.querySelector('img')) {
            throw new ErroConversao('O documento não tem conteúdo para converter em Markdown.');
        }
        let md = '';
        try {
            const td = new TurndownService({
                headingStyle: 'atx',
                hr: '---',
                bulletListMarker: '-',
                codeBlockStyle: 'fenced',
                emDelimiter: '*',
                strongDelimiter: '**',
                linkStyle: 'inlined'
            });
            td.addRule('imagensComoTexto', {
                filter: 'img',
                replacement: (content, node) => {
                    const alt = node.getAttribute('alt');
                    return alt ? `[${alt}]` : '';
                }
            });
            td.addRule('tabelaGfm', {
                filter: 'table',
                replacement: (content, node) => {
                    const linhas = [...node.querySelectorAll('tr')]
                        .map((tr) =>
                            [...tr.children]
                                .filter((c) => c.tagName === 'TH' || c.tagName === 'TD')
                                .map((c) => {
                                    const texto = (c.textContent || '')
                                        .replace(/\s+/g, ' ')
                                        .trim()
                                        .replace(/\|/g, '\\|');
                                    return texto || ' ';
                                })
                        )
                        .filter((l) => l.length);
                    if (!linhas.length) return content || '';
                    const colunas = Math.max(...linhas.map((l) => l.length));
                    const norm = linhas.map((l) => {
                        const copia = l.slice();
                        while (copia.length < colunas) copia.push(' ');
                        return copia;
                    });
                    const separador = norm[0].map(() => '---');
                    const md = [norm[0], separador, ...norm.slice(1)].map(
                        (l) => `| ${l.join(' | ')} |`
                    );
                    return `\n\n${md.join('\n')}\n\n`;
                }
            });
            md = td.turndown(container.innerHTML);
        } catch (e) {
            throw new ErroConversao('Não foi possível converter o conteúdo para Markdown.');
        }
        if (!md.trim()) {
            throw new ErroConversao('O documento não tem texto extraível para salvar em Markdown.');
        }
        avisar(100, 'Markdown pronto.');
        return new Blob([md.trim() + '\n'], { type: 'text/markdown;charset=utf-8' });
    }

    /* ---------- Saída DOCX ---------- */
    if (saida === 'docx') {
        avisar(45, 'Carregando fflate local…');
        const fflate = await carregarRecurso('fflate');
        verificarCancelado(sinal);
        avisar(60, 'Montando o DOCX…');
        const ctx = { paragrafos: [], rels: [], mapaRels: new Map() };
        processarBlocosDocx(fragmento.childNodes, ctx);
        if (!ctx.paragrafos.length) {
            throw new ErroConversao('O documento não tem conteúdo para converter em DOCX.');
        }
        const blob = empacotarDocx(fflate, ctx);
        avisar(100, 'DOCX pronto.');
        return blob;
    }

    /* ---------- Saída PDF ---------- */
    if (saida === 'pdf') {
        return pdfDeFragmento(fragmento, tituloDe(arquivo), { sinal, onProgresso: avisar });
    }

    throw new ErroConversao(`Conversão de ${entrada.toUpperCase()} para ${saida.toUpperCase()} não suportada.`);
}

/* ==========================================================
   8. OUTROS - Base64 (texto)
   ========================================================== */

function bytesParaBase64(bytes) {
    let binario = '';
    const bloco = 0x8000;
    for (let i = 0; i < bytes.length; i += bloco) {
        binario += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + bloco, bytes.length)));
    }
    const b64 = btoa(binario);
    return b64.replace(/(.{76})/g, '$1\n').trim() + '\n';
}

export async function converterOutros(ferramenta, arquivo, opcoes, { sinal, onProgresso } = {}) {
    const avisar = (p, t) => {
        if (onProgresso) onProgresso(p, t);
    };
    const id = ferramenta.id;
    avisar(10, 'Lendo o arquivo…');
    verificarCancelado(sinal);
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    verificarCancelado(sinal);

    if (id === 'txt-para-base64') {
        if (!bytes.length) throw new ErroConversao('O arquivo está vazio.');
        avisar(40, 'Codificando em Base64…');
        const texto = bytesParaBase64(bytes);
        avisar(100, 'Base64 pronto.');
        return new Blob([texto], { type: 'text/plain;charset=utf-8' });
    }

    if (id === 'base64-para-txt') {
        let texto;
        try {
            texto = decodificarTexto(bytes, 'auto');
        } catch (e) {
            throw new ErroConversao('Não foi possível ler o arquivo como texto.');
        }
        const limpo = texto.replace(/\s+/g, '');
        if (!limpo) throw new ErroConversao('O arquivo está vazio: não há Base64 para decodificar.');
        if (!/^[A-Za-z0-9+/]*={0,2}$/.test(limpo) || limpo.length % 4 === 1) {
            throw new ErroConversao('O conteúdo não é um Base64 válido. Verifique se o arquivo foi copiado por completo e sem caracteres estranhos.');
        }
        const normalizado = limpo.length % 4 === 0 ? limpo : limpo + '='.repeat(4 - (limpo.length % 4));
        let binario;
        try {
            binario = atob(normalizado);
        } catch (e) {
            throw new ErroConversao('O conteúdo não é um Base64 válido.');
        }
        avisar(50, 'Decodificando Base64…');
        const saidaBytes = new Uint8Array(binario.length);
        for (let i = 0; i < binario.length; i++) saidaBytes[i] = binario.charCodeAt(i);
        let resultado;
        try {
            resultado = new TextDecoder('utf-8', { fatal: true }).decode(saidaBytes);
        } catch (e) {
            throw new ErroConversao(
                'O Base64 foi decodificado, mas o conteúdo não é texto UTF-8 válido (pode ser uma imagem ou arquivo binário).'
            );
        }
        avisar(100, 'Texto pronto.');
        return new Blob([resultado], { type: 'text/plain;charset=utf-8' });
    }

    throw new ErroConversao('Utilitário não suportado.');
}
