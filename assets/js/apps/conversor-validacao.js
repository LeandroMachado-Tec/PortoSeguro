/* ==========================================================
   CONVERSOR DE ARQUIVOS - validação e utilitários
   ==========================================================
   - valida tamanho, extensão e assinatura (magic bytes)
   - decodifica texto com detecção de BOM / UTF-8 / Windows-1252
   - monta nomes de saída e caminhos de ZIP seguros
   - nunca grava nada em disco nem em armazenamento persistente
   ========================================================== */

import {
    FORMATOS,
    LIMITES,
    aceitarEntrada,
    limitesDaFerramenta,
    rotuloFormato
} from './conversor-catalogo.js?v=21';

/* ==========================================================
   1. ERROS
   ========================================================== */

export class ErroConversao extends Error {
    constructor(mensagem, codigo = 'erro') {
        super(mensagem);
        this.name = 'ErroConversao';
        this.codigo = codigo;
        this.amigavel = true;
    }
}

export class ErroCancelado extends Error {
    constructor() {
        super('Conversão cancelada.');
        this.name = 'ErroCancelado';
        this.cancelado = true;
    }
}

export function ehCancelado(erro) {
    return Boolean(
        erro &&
        (erro.cancelado === true ||
            erro.name === 'AbortError' ||
            erro.code === 20)
    );
}

export function mensagemDeErro(erro) {
    if (!erro) return 'Não foi possível concluir a conversão.';
    if (ehCancelado(erro)) return 'Conversão cancelada.';
    if (erro.amigavel && erro.message) return erro.message;

    const nome = String(erro.name || '');
    const texto = String(erro.message || '');

    if (nome === 'NotReadableError' || nome === 'NotFoundError') {
        return 'Não foi possível ler o arquivo selecionado. Ele pode ter sido movido, estar em uso ou sem permissão de leitura.';
    }
    if (nome === 'QuotaExceededError' || /quota|memory|allocation/i.test(texto)) {
        return 'Memória insuficiente para concluir a conversão. Tente um arquivo menor ou reduza as dimensões/duração.';
    }
    if (nome === 'DataCloneError') {
        return 'O navegador não conseguiu transferir os dados para o processamento local. Recarregue a página e tente novamente.';
    }
    if (/password/i.test(texto) || /senha/i.test(texto)) {
        return 'Este arquivo está protegido por senha e não pode ser convertido.';
    }
    if (/invalid|corrupt|malformed|unexpected end|bad zip|unsupported/i.test(texto)) {
        return 'O arquivo parece estar corrompido, incompleto ou em um formato não suportado.';
    }
    return 'Não foi possível concluir a conversão. Verifique se o arquivo está íntegro e tente novamente.';
}

/* ==========================================================
   2. FORMATAÇÃO DE TAMANHO E NOMES
   ========================================================== */

export function formatarTamanho(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) {
        return `${(n / 1024).toFixed(1).replace('.', ',')} KB`;
    }
    if (n < 1024 * 1024 * 1024) {
        const mb = n / (1024 * 1024);
        return `${mb.toFixed(mb >= 100 ? 0 : mb >= 10 ? 1 : 2).replace('.', ',')} MB`;
    }
    return `${(n / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',')} GB`;
}

export function extensaoDe(nome) {
    const base = String(nome || '').split(/[\\/]/).pop() || '';
    const i = base.lastIndexOf('.');
    if (i <= 0 || i === base.length - 1) return '';
    return base.slice(i + 1).toLowerCase();
}

export function nomeBase(nome) {
    const base = String(nome || '').split(/[\\/]/).pop() || '';
    const i = base.lastIndexOf('.');
    return i > 0 ? base.slice(0, i) : base;
}

export function limparNomeArquivo(nome) {
    const base = String(nome || '').split(/[\\/]/).pop() || '';
    const limpo = base
        .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_')
        .replace(/^\.+/, '')
        .replace(/\s+/g, ' ')
        .trim();
    return limpo || 'arquivo';
}

export function nomeSaidaPadrao(ferramenta, nomeOriginal, saida = ferramenta.saida) {
    const baseOriginal = limparNomeArquivo(nomeBase(nomeOriginal)) || 'arquivo';
    const extOriginal = extensaoDe(nomeOriginal);
    const ext = FORMATOS[saida]?.ext || 'bin';

    if (ferramenta.id === 'txt-para-base64') return `${baseOriginal}-base64.txt`;
    if (ferramenta.id === 'base64-para-txt') return `${baseOriginal}-decodificado.txt`;

    if (ferramenta.id === 'criar-zip') {
        return extOriginal === 'zip' ? `${baseOriginal}-compactado.zip` : `${baseOriginal}.zip`;
    }
    return `${baseOriginal}.${ext}`;
}

export function detectarFormatoPorNome(nome) {
    const ext = '.' + extensaoDe(nome);
    if (!ext || ext === '.') return '';
    for (const [chave, dados] of Object.entries(FORMATOS)) {
        if (dados.aceita?.includes(ext)) return chave;
    }
    return ext.slice(1);
}

/**
 * Sanitiza um caminho vindo de dentro de um ZIP: sem caminhos absolutos,
 * sem "..", sem caracteres proibidos no Windows. Nunca é usado como
 * caminho no disco — só como nome sugerido de download.
 */
export function normalizarCaminhoZip(caminho) {
    const partes = String(caminho || '')
        .replace(/\\/g, '/')
        .split('/');
    const seguras = [];
    for (let parte of partes) {
        let p = parte.trim();
        if (!p || p === '.' || p === '..') continue;
        p = p
            .replace(/[\u0000-\u001f<>:"|?*]+/g, '_')
            .replace(/[. ]+$/g, '')
            .replace(/^\.+/, '');
        if (!p) continue;
        seguras.push(p);
    }
    return seguras.length ? seguras.join('/') : 'arquivo';
}

export function nomeBaseZip(caminho) {
    const normalizado = normalizarCaminhoZip(caminho);
    const i = normalizado.lastIndexOf('/');
    return i >= 0 ? normalizado.slice(i + 1) : normalizado;
}

/* ==========================================================
   3. TEXTO: decodificação / codificação
   ========================================================== */

const BOM_UTF8 = [0xef, 0xbb, 0xbf];
const BOM_UTF16LE = [0xff, 0xfe];
const BOM_UTF16BE = [0xfe, 0xff];

function temBom(bytes, bom) {
    return bytes.length >= bom.length && bom.every((b, i) => bytes[i] === b);
}

export function decodificarTexto(bytes, codificacao = 'auto') {
    const dados = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const opcao = String(codificacao || 'auto').toLowerCase();

    try {
        if (opcao === 'utf-8' || opcao === 'utf8') {
            const inicio = temBom(dados, BOM_UTF8) ? 3 : 0;
            return new TextDecoder('utf-8', { fatal: true }).decode(dados.subarray(inicio));
        }
        if (opcao === 'windows-1252' || opcao === 'win-1252' || opcao === 'latin1') {
            return new TextDecoder('windows-1252').decode(dados);
        }
        if (opcao === 'utf-16le') {
            const inicio = temBom(dados, BOM_UTF16LE) ? 2 : 0;
            return new TextDecoder('utf-16le').decode(dados.subarray(inicio));
        }
        if (opcao === 'utf-16be') {
            const inicio = temBom(dados, BOM_UTF16BE) ? 2 : 0;
            return new TextDecoder('utf-16be').decode(dados.subarray(inicio));
        }

        // auto
        if (temBom(dados, BOM_UTF8)) {
            return new TextDecoder('utf-8', { fatal: true }).decode(dados.subarray(3));
        }
        if (temBom(dados, BOM_UTF16LE)) {
            return new TextDecoder('utf-16le').decode(dados.subarray(2));
        }
        if (temBom(dados, BOM_UTF16BE)) {
            return new TextDecoder('utf-16be').decode(dados.subarray(2));
        }
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(dados);
        } catch (e) {
            // Muito comum em CSV/HTML antigos salvos pelo Excel no Brasil
            return new TextDecoder('windows-1252').decode(dados);
        }
    } catch (e) {
        throw new ErroConversao(
            'Não foi possível decodificar o texto com a codificação escolhida.',
            'codificacao'
        );
    }
}

export function codificarTexto(texto, { bom = false } = {}) {
    const corpo = new TextEncoder().encode(String(texto ?? ''));
    if (!bom) return corpo;
    const comBom = new Uint8Array(corpo.length + 3);
    comBom.set(BOM_UTF8, 0);
    comBom.set(corpo, 3);
    return comBom;
}

export function bytesParecemTexto(bytes) {
    if (!bytes || !bytes.length) return false;
    const amostra = bytes.subarray(0, Math.min(bytes.length, 4096));
    if (temBom(amostra, BOM_UTF16LE) || temBom(amostra, BOM_UTF16BE)) return true;
    let nulos = 0;
    for (let i = 0; i < amostra.length; i++) {
        if (amostra[i] === 0) nulos++;
    }
    return nulos === 0;
}

/* ==========================================================
   4. ASSINATURAS (magic bytes)
   ========================================================== */

function ascii(bytes, inicio, tamanho) {
    let out = '';
    const fim = Math.min(bytes.length, inicio + tamanho);
    for (let i = inicio; i < fim; i++) out += String.fromCharCode(bytes[i]);
    return out;
}

function contemAscii(bytes, texto, inicio = 0, tamanho = 256) {
    const fim = Math.min(bytes.length, inicio + tamanho);
    let buf = '';
    for (let i = inicio; i < fim; i++) buf += String.fromCharCode(bytes[i]);
    return buf.includes(texto);
}

const assinaturas = {
    png: (b) =>
        b.length >= 8 &&
        b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
        b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a,
    jpg: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    webp: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP',
    avif: (b) =>
        ascii(b, 4, 4) === 'ftyp' &&
        (contemAscii(b, 'avif', 8, 64) || contemAscii(b, 'avis', 8, 64)),
    bmp: (b) => b.length >= 2 && b[0] === 0x42 && b[1] === 0x4d,
    gif: (b) => ['GIF87a', 'GIF89a'].includes(ascii(b, 0, 6)),
    svg: (b) => {
        if (!bytesParecemTexto(b)) return false;
        const texto = new TextDecoder('utf-8').decode(b.subarray(0, Math.min(b.length, 65536)));
        const limpo = texto.replace(/^\uFEFF/, '').trimStart().toLowerCase();
        return limpo.includes('<svg');
    },

    wav: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE',
    mp3: (b) =>
        ascii(b, 0, 3) === 'ID3' ||
        (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0),
    ogg: (b) => ascii(b, 0, 4) === 'OggS',
    flac: (b) =>
        ascii(b, 0, 4) === 'fLaC' ||
        (ascii(b, 0, 3) === 'ID3' && contemAscii(b, 'fLaC', 0, Math.min(b.length, 8192))),
    m4a: (b) =>
        (ascii(b, 4, 4) === 'ftyp' &&
            (contemAscii(b, 'M4A ', 8, 64) ||
                contemAscii(b, 'mp42', 8, 64) ||
                contemAscii(b, 'isom', 8, 64) ||
                contemAscii(b, 'iso5', 8, 64) ||
                contemAscii(b, 'iso6', 8, 64) ||
                contemAscii(b, 'dash', 8, 64) ||
                contemAscii(b, 'F4A ', 8, 64))) ||
        (b.length >= 2 && b[0] === 0xff && (b[1] & 0xf6) === 0xf0),

    mp4: (b) => ascii(b, 4, 4) === 'ftyp',
    webm: (b) => b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3,
    mov: (b) =>
        ascii(b, 4, 4) === 'ftyp' &&
        (contemAscii(b, 'qt  ', 8, 64) || contemAscii(b, 'moov', 0, 64)),
    avi: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'AVI ',
    mkv: (b) => b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3,

    pdf: (b) => contemAscii(b, '%PDF-', 0, Math.min(b.length, 1024)),
    docx: (b) => assinaturas.zip(b),
    xlsx: (b) => assinaturas.zip(b),
    ods: (b) => assinaturas.zip(b),
    zip: (b) =>
        (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b &&
            ((b[2] === 0x03 && b[3] === 0x04) ||
                (b[2] === 0x05 && b[3] === 0x06) ||
                (b[2] === 0x07 && b[3] === 0x08))) ||
        contemAscii(b, 'PK\u0003\u0004', 0, Math.min(b.length, 64)),

    html: (b) => {
        if (!bytesParecemTexto(b)) return false;
        try {
            const texto = decodificarTexto(b, 'auto');
            return /<(!doctype\s+html|html|head|body|[a-z][a-z0-9-]*(\s[^>]*)?)\b/i.test(texto);
        } catch (e) {
            return false;
        }
    },
    csv: (b) => bytesParecemTexto(b),
    json: (b) => bytesParecemTexto(b),
    txt: (b) => bytesParecemTexto(b),
    md: (b) => bytesParecemTexto(b),
    base64: (b) => bytesParecemTexto(b)
};

function dicaFormato(formato) {
    const rot = rotuloFormato(formato);
    if (formato === 'zip') return 'ZIP';
    if (formato === 'docx') return 'DOCX (documento do Word)';
    if (formato === 'xlsx') return 'XLSX (planilha do Excel)';
    if (formato === 'ods') return 'ODS (planilha do LibreOffice)';
    return rot;
}

export function verificarConteudo(formato, bytes, nome) {
    const verificador = assinaturas[formato];
    if (!verificador) return null;
    let ok = false;
    try {
        ok = verificador(bytes);
    } catch (e) {
        ok = false;
    }
    if (ok) return null;

    const esperado = dicaFormato(formato);
    if (['docx', 'xlsx', 'ods'].includes(formato)) {
        return `O conteúdo de "${nome}" não parece ser um ${esperado} válido (um ${formato.toUpperCase()} é um pacote ZIP/OOXML). Verifique se a extensão corresponde ao formato real do arquivo.`;
    }
    return `O conteúdo de "${nome}" não parece ser um arquivo ${esperado} válido. Verifique se a extensão corresponde ao formato real ou se o arquivo está corrompido.`;
}

/* ==========================================================
   5. VALIDAÇÃO DE SELEÇÃO
   ========================================================== */

/**
 * Lê apenas os primeiros bytes do arquivo para conferir a assinatura.
 * A leitura completa só acontece ao converter.
 */
export async function validarArquivo(ferramenta, arquivo, indice = 0) {
    if (!arquivo || typeof arquivo.size !== 'number' || !arquivo.name) {
        throw new ErroConversao('Arquivo inválido.');
    }

    if (arquivo.size === 0) {
        throw new ErroConversao(`O arquivo "${arquivo.name}" está vazio (0 bytes).`);
    }

    // ----- Criar ZIP: aceita qualquer arquivo, com limites de quantidade/tamanho -----
    if (ferramenta.id === 'criar-zip') {
        const lim = LIMITES.zipCriar;
        if (arquivo.size > lim.maxTotal) {
            throw new ErroConversao(
                `"${arquivo.name}" tem ${formatarTamanho(arquivo.size)}, acima do limite total de ${formatarTamanho(lim.maxTotal)} para criar ZIP.`
            );
        }
        return { formato: detectarFormatoPorNome(arquivo.name), info: {}, indice };
    }

    const limites = limitesDaFerramenta(ferramenta);
    const maxArquivo = limites.maxArquivo || limites.maxTotal;
    if (maxArquivo && arquivo.size > maxArquivo) {
        throw new ErroConversao(
            `"${arquivo.name}" tem ${formatarTamanho(arquivo.size)}, acima do limite de ${formatarTamanho(maxArquivo)} para esta ferramenta.`
        );
    }

    const formatoEsperado = ferramenta.entrada;
    const aceitas = FORMATOS[formatoEsperado]?.aceita || [];
    const ext = extensaoDe(arquivo.name);

    if (aceitas.length) {
        if (!ext) {
            throw new ErroConversao(
                `O arquivo não tem extensão. Esta ferramenta espera ${rotuloFormato(formatoEsperado)} (${aceitas.join(', ')}).`
            );
        }
        if (!aceitas.includes('.' + ext)) {
            const esperado = aceitarEntrada(ferramenta);
            throw new ErroConversao(
                `Este arquivo é .${ext}, mas a ferramenta "${ferramenta.nome}" espera ${rotuloFormato(formatoEsperado)} (${esperado}). Escolha uma ferramenta compatível ou verifique a extensão do arquivo.`
            );
        }
    }

    const tamanhoAmostra = Math.min(arquivo.size, 65536);
    const amostra = new Uint8Array(await arquivo.slice(0, tamanhoAmostra).arrayBuffer());
    const erroConteudo = verificarConteudo(formatoEsperado, amostra, arquivo.name);
    if (erroConteudo) throw new ErroConversao(erroConteudo);

    const info = {};

    if (ferramenta.motor === 'imagem') {
        if (formatoEsperado === 'svg') {
            try {
                const dims = await obterDimensoesImagem(arquivo);
                info.largura = dims.largura;
                info.altura = dims.altura;
            } catch (e) {
                // SVG sem dimensões intrínsecas: será tratado com fallback na conversão
                info.largura = 0;
                info.altura = 0;
            }
        } else {
            const dims = await obterDimensoesImagem(arquivo);
            info.largura = dims.largura;
            info.altura = dims.altura;
        }
        if (ferramenta.entrada === 'gif') {
            info.avisoGif = true;
        }
    }

    return { formato: formatoEsperado, info, indice };
}

/**
 * Valida a seleção completa de uma ferramenta (um ou vários arquivos).
 * Retorna a lista de informações por arquivo.
 */
export async function validarSelecao(ferramenta, arquivos) {
    const lista = Array.from(arquivos || []);
    if (!lista.length) {
        throw new ErroConversao('Selecione um arquivo para continuar.');
    }

    if (!ferramenta.multiplo && lista.length > 1) {
        throw new ErroConversao(
            'Escolha apenas um arquivo por vez nesta ferramenta. Para compactar vários arquivos, use "Criar ZIP".'
        );
    }

    if (ferramenta.id === 'criar-zip') {
        const lim = LIMITES.zipCriar;
        if (lista.length > lim.maxArquivos) {
            throw new ErroConversao(
                `Foram selecionados ${lista.length} arquivos; o limite para criar ZIP é de ${lim.maxArquivos} arquivos.`
            );
        }
        let total = 0;
        for (const f of lista) {
            total += f.size;
            if (f.size === 0) {
                throw new ErroConversao(`O arquivo "${f.name}" está vazio (0 bytes).`);
            }
        }
        if (total > lim.maxTotal) {
            throw new ErroConversao(
                `O total selecionado é ${formatarTamanho(total)}, acima do limite de ${formatarTamanho(lim.maxTotal)} para criar ZIP.`
            );
        }
    }

    const infos = [];
    for (let i = 0; i < lista.length; i++) {
        infos.push(await validarArquivo(ferramenta, lista[i], i));
    }
    return infos;
}

/* ==========================================================
   6. IMAGEM: dimensões via decodificação real
   ========================================================== */

/**
 * Garante o MIME correto de SVG: alguns sistemas/browsers entregam o
 * arquivo sem tipo, e o navegador não renderiza SVG sem "image/svg+xml".
 */
export function blobParaImagem(arquivo) {
    if (/\.svg$/i.test(arquivo.name || '') && arquivo.type !== 'image/svg+xml') {
        return new Blob([arquivo], { type: 'image/svg+xml' });
    }
    return arquivo;
}

export function carregarImagemDeArquivo(arquivo, { timeoutMs = 30000 } = {}) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blobParaImagem(arquivo));
        const img = new Image();
        let resolvido = false;
        const timer = setTimeout(() => {
            if (resolvido) return;
            resolvido = true;
            img.src = '';
            URL.revokeObjectURL(url);
            reject(new ErroConversao('A imagem demorou demais para ser lida. O arquivo pode estar corrompido ou ser grande demais.'));
        }, timeoutMs);

        const finalizar = (fn, valor) => {
            if (resolvido) return;
            resolvido = true;
            clearTimeout(timer);
            URL.revokeObjectURL(url);
            fn(valor);
        };

        img.decoding = 'async';
        img.onload = () => {
            const largura = img.naturalWidth || img.width;
            const altura = img.naturalHeight || img.height;
            if (!largura || !altura) {
                finalizar(reject, new ErroConversao('A imagem não tem dimensões válidas. O arquivo pode estar corrompido.'));
                return;
            }
            finalizar(resolve, { imagem: img, largura, altura });
        };
        img.onerror = () => {
            finalizar(
                reject,
                new ErroConversao(
                    'Não foi possível ler a imagem. O arquivo pode estar corrompido ou o formato não é suportado por este navegador (ex.: AVIF em navegador antigo).'
                )
            );
        };
        img.src = url;
    });
}

export async function obterDimensoesImagem(arquivo) {
    const { imagem, largura, altura } = await carregarImagemDeArquivo(arquivo);
    // Solta a referência da imagem antes de retornar (o objeto URL já foi revogado)
    imagem.onload = null;
    imagem.onerror = null;
    imagem.src = '';
    return { largura, altura };
}

/* ==========================================================
   7. ARQUIVOS DE TRABALHO
   ========================================================== */

export function blobParaBytes(blob) {
    if (blob instanceof Uint8Array) return Promise.resolve(blob);
    if (blob instanceof ArrayBuffer) return Promise.resolve(new Uint8Array(blob));
    if (typeof blob.arrayBuffer === 'function') {
        return blob.arrayBuffer().then((buf) => new Uint8Array(buf));
    }
    return new Promise((resolve, reject) => {
        const leitor = new FileReader();
        leitor.onload = () => resolve(new Uint8Array(leitor.result));
        leitor.onerror = () => reject(new ErroConversao('Não foi possível ler o arquivo selecionado.'));
        leitor.readAsArrayBuffer(blob);
    });
}

export function bytesParaBlob(bytes, tipo = 'application/octet-stream') {
    const dados = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    return new Blob([dados], { type: tipo });
}
