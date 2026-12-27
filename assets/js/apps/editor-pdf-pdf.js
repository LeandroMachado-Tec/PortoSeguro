/* ==========================================================
   EDITOR E ORGANIZADOR DE PDF - operações de PDF
   ==========================================================
   - Abre e valida PDFs com PDF.js (biblioteca local).
   - Gera miniaturas em canvas, sob demanda, sem sair da memória.
   - Copia, gira, reordena, divide e junta páginas com pdf-lib
     (biblioteca local em /lib/pdf-editor).
   - Compacta vários resultados com fflate (local).
   Nenhuma função aqui usa fetch/XHR para enviar arquivos:
   as bibliotecas são carregadas do próprio site e todo o
   processamento acontece no navegador.
   ========================================================== */

import {
    formatarTamanho,
    normalizarAngulo,
    garantirNomesUnicos
} from './editor-pdf-estado.js?v=21';

const VERSAO = '21';
const BASE_CONVERSOR = new URL('../../../lib/conversor/', import.meta.url);
const BASE_EDITOR = new URL('../../../lib/pdf-editor/', import.meta.url);

export const LIMITES_PDF = Object.freeze({
    maxArquivo: 80 * 1024 * 1024,
    maxPaginas: 500
});

const MAX_MINIATURAS = 400;
const LOTE_PAGINAS = 12;

export class ErroPdf extends Error {
    constructor(mensagem, codigo = 'erro') {
        super(mensagem);
        this.name = 'ErroPdf';
        this.codigo = codigo;
        this.amigavel = true;
    }
}

/* ==========================================================
   1. ERROS AMIGÁVEIS
   ========================================================== */

export function mensagemErroPdf(erro, contexto = 'operacao') {
    if (!erro) {
        return 'Não foi possível concluir a operação com o PDF.';
    }
    if (erro.amigavel && erro.message) return erro.message;

    const nome = String(erro.name || '');
    const texto = String(erro.message || '');

    if (nome === 'PasswordException' || /password|encrypted|criptograf/i.test(texto)) {
        return 'Este PDF está protegido por senha ou criptografado e não é suportado. Remova a proteção antes de editá-lo.';
    }
    if (
        nome === 'InvalidPDFException' ||
        /invalid pdf|no pdf|corrupt|malformed|xref|unexpected end|formaterror|bad pdf/i.test(texto)
    ) {
        return contexto === 'abrir'
            ? 'Não foi possível abrir o PDF. O arquivo parece estar corrompido, incompleto ou não é um PDF válido.'
            : 'Não foi possível gerar o PDF. O arquivo pode estar corrompido ou conter recursos não suportados.';
    }
    if (nome === 'RangeError' || /memory|allocation|too large|out of memory/i.test(texto)) {
        return 'Memória insuficiente para concluir a operação. Tente um PDF menor ou divida o trabalho em partes.';
    }
    if (/worker|importscripts|failed to fetch|network/i.test(texto)) {
        return 'Não foi possível carregar uma biblioteca local do editor. Verifique se os arquivos de lib/ estão disponíveis no servidor e recarregue a página.';
    }
    return contexto === 'abrir'
        ? 'Não foi possível abrir o PDF. Verifique se o arquivo está íntegro e tente novamente.'
        : 'Não foi possível concluir a operação com este PDF. Verifique se o arquivo está íntegro e tente novamente.';
}

function normalizarErro(erro, contexto = 'operacao') {
    if (erro instanceof ErroPdf) return erro;
    return new ErroPdf(mensagemErroPdf(erro, contexto));
}

/* ==========================================================
   2. CARREGAMENTO SOB DEMANDA DAS BIBLIOTECAS LOCAIS
   ========================================================== */

const scriptsCarregando = new Map();

function urlLocal(base, arquivo) {
    return new URL(`${arquivo}?v=${VERSAO}`, base).href;
}

function carregarScript(chave, url, obterGlobal) {
    if (scriptsCarregando.has(chave)) return scriptsCarregando.get(chave);

    const promessa = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = url;
        script.async = true;
        script.dataset.recursoEditorPdf = chave;
        script.onload = () => {
            let valor = null;
            try {
                valor = obterGlobal();
            } catch (e) {
                valor = null;
            }
            if (valor) resolve(valor);
            else reject(new ErroPdf('Uma biblioteca local do editor não foi inicializada corretamente. Recarregue a página e tente novamente.'));
        };
        script.onerror = () => {
            scriptsCarregando.delete(chave);
            reject(new ErroPdf('Não foi possível carregar uma biblioteca local do editor. Verifique se os arquivos em lib/ estão disponíveis no servidor.'));
        };
        document.head.appendChild(script);
    });

    scriptsCarregando.set(chave, promessa);
    return promessa;
}

async function carregarPdfJs() {
    const pdfjs = await carregarScript(
        'pdfjs',
        urlLocal(BASE_CONVERSOR, 'pdf.min.js'),
        () => window.pdfjsLib
    );
    if (!pdfjs || typeof pdfjs.getDocument !== 'function') {
        throw new ErroPdf('O leitor local de PDF não está disponível. Recarregue a página e tente novamente.');
    }
    try {
        pdfjs.GlobalWorkerOptions.workerSrc = urlLocal(BASE_CONVERSOR, 'pdf.worker.min.js');
    } catch (e) {
        /* workerSrc já configurado */
    }
    return pdfjs;
}

async function carregarPdfLib() {
    const lib = await carregarScript(
        'pdf-lib',
        urlLocal(BASE_EDITOR, 'pdf-lib.min.js'),
        () => window.PDFLib
    );
    if (!lib || !lib.PDFDocument) {
        throw new ErroPdf('O editor local de PDF não está disponível. Recarregue a página e tente novamente.');
    }
    return lib;
}

async function carregarFflate() {
    const fflate = await carregarScript(
        'fflate',
        urlLocal(BASE_CONVERSOR, 'fflate.js'),
        () => window.fflate
    );
    if (!fflate || typeof fflate.zipSync !== 'function') {
        throw new ErroPdf('O compactador local de arquivos não está disponível. Recarregue a página e tente novamente.');
    }
    return fflate;
}

/* ==========================================================
   3. ABERTURA, VALIDAÇÃO E MINIATURAS (PDF.js)
   ========================================================== */

const documentosPdfjs = new Map();
const miniaturas = new Map();

function chaveMiniatura(id, indiceOriginal, rotacao) {
    return `${id}|${indiceOriginal}|${normalizarAngulo(rotacao)}`;
}

function guardarMiniatura(chave, url) {
    if (miniaturas.has(chave)) miniaturas.delete(chave);
    miniaturas.set(chave, url);
    while (miniaturas.size > MAX_MINIATURAS) {
        const primeira = miniaturas.keys().next().value;
        miniaturas.delete(primeira);
    }
}

export function obterMiniaturaCache(id, indiceOriginal, rotacao) {
    const chave = chaveMiniatura(id, indiceOriginal, rotacao);
    const url = miniaturas.get(chave);
    if (!url) return '';
    miniaturas.delete(chave);
    miniaturas.set(chave, url);
    return url;
}

function destruirDocumentoPdfjs(id) {
    const registro = documentosPdfjs.get(id);
    if (!registro) return;
    documentosPdfjs.delete(id);
    try {
        Promise.resolve(registro.doc.destroy()).catch(() => {});
    } catch (e) {
        /* já destruído */
    }
}

export function liberarDocumento(id) {
    destruirDocumentoPdfjs(id);
    const prefixo = `${id}|`;
    for (const chave of [...miniaturas.keys()]) {
        if (chave.startsWith(prefixo)) miniaturas.delete(chave);
    }
}

export function liberarTudo() {
    for (const id of [...documentosPdfjs.keys()]) destruirDocumentoPdfjs(id);
    miniaturas.clear();
}

/** Confere a assinatura %PDF- nos primeiros 1024 bytes (como a especificação permite). */
export function temAssinaturaPdf(bytes) {
    if (!(bytes instanceof Uint8Array)) return false;
    const limite = Math.min(bytes.length - 4, 1024);
    for (let i = 0; i < limite; i += 1) {
        if (
            bytes[i] === 0x25 &&
            bytes[i + 1] === 0x50 &&
            bytes[i + 2] === 0x44 &&
            bytes[i + 3] === 0x46 &&
            bytes[i + 4] === 0x2d
        ) {
            return true;
        }
    }
    return false;
}

function informar(onProgresso, pct, texto) {
    if (typeof onProgresso === 'function') onProgresso(pct, texto);
}

/**
 * Valida bytes de PDF com PDF.js, mede as páginas e mantém o documento
 * pronto para gerar miniaturas. Os bytes originais não são transferidos
 * para o worker (é enviada uma cópia), então continuam utilizáveis.
 */
export async function analisarBytesPdf(bytesEntrada, { id, nome, onProgresso } = {}) {
    const bytes = bytesEntrada instanceof Uint8Array ? bytesEntrada : new Uint8Array(bytesEntrada || []);
    const nomeArquivo = String(nome || 'documento.pdf');
    const idDoc = String(id || '');

    if (!idDoc) throw new ErroPdf('Não foi possível identificar o documento na sessão.');
    if (!bytes.length) throw new ErroPdf(`O arquivo “${nomeArquivo}” está vazio.`);
    if (bytes.length > LIMITES_PDF.maxArquivo) {
        throw new ErroPdf(
            `O arquivo “${nomeArquivo}” tem ${formatarTamanho(bytes.length)}, acima do limite de ${formatarTamanho(LIMITES_PDF.maxArquivo)} por PDF.`
        );
    }
    if (!temAssinaturaPdf(bytes)) {
        throw new ErroPdf(`O arquivo “${nomeArquivo}” não parece ser um PDF válido (assinatura %PDF- não encontrada).`);
    }

    liberarDocumento(idDoc);

    informar(onProgresso, 6, 'Carregando o leitor local de PDF…');
    const pdfjs = await carregarPdfJs();

    informar(onProgresso, 12, `Abrindo “${nomeArquivo}”…`);
    let tarefa = null;
    let doc = null;

    try {
        tarefa = pdfjs.getDocument({
            data: bytes.slice(),
            isEvalSupported: false,
            disableFontFace: true,
            useSystemFonts: true,
            disableAutoFetch: true,
            disableStream: true
        });
        doc = await tarefa.promise;

        const total = Number(doc.numPages) || 0;
        if (total < 1) {
            throw new ErroPdf('O PDF não tem páginas legíveis.');
        }
        if (total > LIMITES_PDF.maxPaginas) {
            throw new ErroPdf(
                `O PDF tem ${total} páginas, acima do limite de ${LIMITES_PDF.maxPaginas} páginas deste editor. Divida o arquivo em partes antes de abri-lo.`
            );
        }

        const dimensoes = [];
        for (let numero = 1; numero <= total; numero += 1) {
            const pagina = await doc.getPage(numero);
            const viewport = pagina.getViewport({ scale: 1 });
            dimensoes.push({
                largura: Math.max(1, Number(viewport.width) || 1),
                altura: Math.max(1, Number(viewport.height) || 1)
            });
            if (numero === total || numero % 12 === 0) {
                informar(
                    onProgresso,
                    16 + Math.round((numero / total) * 78),
                    `Analisando página ${numero} de ${total}…`
                );
            }
        }

        documentosPdfjs.set(idDoc, { doc });
        informar(onProgresso, 100, 'PDF aberto.');
        return { totalPaginas: total, dimensoes };
    } catch (erro) {
        if (doc) {
            try {
                Promise.resolve(doc.destroy()).catch(() => {});
            } catch (e) {
                /* já destruído */
            }
        } else if (tarefa) {
            try {
                Promise.resolve(tarefa.destroy()).catch(() => {});
            } catch (e) {
                /* já destruído */
            }
        }
        throw normalizarErro(erro, 'abrir');
    }
}

/** Lê um File/Blob do dispositivo (sem enviar nada para lugar nenhum). */
export async function lerPdf(arquivo, { id, onProgresso } = {}) {
    const nome = String(arquivo?.name || 'documento.pdf');
    const tamanhoInformado = Number(arquivo?.size) || 0;

    if (!arquivo) throw new ErroPdf('Nenhum arquivo foi escolhido.');
    if (tamanhoInformado === 0) throw new ErroPdf(`O arquivo “${nome}” está vazio.`);
    if (tamanhoInformado > LIMITES_PDF.maxArquivo) {
        throw new ErroPdf(
            `O arquivo “${nome}” tem ${formatarTamanho(tamanhoInformado)}, acima do limite de ${formatarTamanho(LIMITES_PDF.maxArquivo)} por PDF.`
        );
    }

    informar(onProgresso, 3, `Lendo “${nome}”…`);
    let bytes;
    try {
        bytes = new Uint8Array(await arquivo.arrayBuffer());
    } catch (e) {
        throw new ErroPdf(`Não foi possível ler o arquivo “${nome}”. Ele pode ter sido movido, estar em uso ou sem permissão de leitura.`);
    }

    const analise = await analisarBytesPdf(bytes, { id, nome, onProgresso });
    return {
        id,
        nome,
        tamanho: bytes.length,
        bytes,
        totalPaginas: analise.totalPaginas,
        dimensoes: analise.dimensoes
    };
}

/**
 * Gera (ou devolve do cache) a miniatura JPEG de uma página com a rotação
 * aplicada pelo usuário. A página original nunca é alterada.
 */
export async function renderizarMiniatura(id, indiceOriginal, rotacaoUsuario, opcoes = {}) {
    const rotacao = normalizarAngulo(rotacaoUsuario);
    const chave = chaveMiniatura(id, indiceOriginal, rotacao);
    const emCache = obterMiniaturaCache(id, indiceOriginal, rotacao);
    if (emCache) return emCache;

    const registro = documentosPdfjs.get(id);
    if (!registro) throw new ErroPdf('O documento não está mais aberto.');

    const larguraMax = Number(opcoes.larguraMax) || 240;
    const alturaMax = Number(opcoes.alturaMax) || 300;

    const pagina = await registro.doc.getPage(indiceOriginal + 1);
    const rotacaoBase = Number(pagina.rotate) || 0;
    const rotacaoFinal = normalizarAngulo(rotacaoBase + rotacao);

    const base = pagina.getViewport({ scale: 1, rotation: rotacaoFinal });
    const escala = Math.min(larguraMax / Math.max(1, base.width), alturaMax / Math.max(1, base.height));
    const viewport = pagina.getViewport({ scale: Math.max(0.01, escala), rotation: rotacaoFinal });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new ErroPdf('O navegador não conseguiu preparar a prévia desta página.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let tarefa = null;
    try {
        tarefa = pagina.render({
            canvasContext: ctx,
            viewport,
            background: '#ffffff'
        });
        await tarefa.promise;

        const url = canvas.toDataURL('image/jpeg', 0.84);
        if (!url || url === 'data:,') throw new Error('prévia vazia');
        guardarMiniatura(chave, url);
        return url;
    } catch (erro) {
        if (tarefa && typeof tarefa.cancel === 'function') {
            try {
                tarefa.cancel();
            } catch (e) {
                /* já concluída */
            }
        }
        throw normalizarErro(erro, 'abrir');
    } finally {
        canvas.width = 0;
        canvas.height = 0;
    }
}

/* ==========================================================
   4. OPERAÇÕES DE ESCRITA (pdf-lib + fflate)
   ========================================================== */

const cederControle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function carregarDocumentoPdfLib(bytes) {
    const { PDFDocument } = await carregarPdfLib();
    try {
        return await PDFDocument.load(bytes, {
            ignoreEncryption: false,
            updateMetadata: false,
            throwOnInvalidObject: false
        });
    } catch (erro) {
        throw normalizarErro(erro, 'operacao');
    }
}

function aplicarMetadados(docPdfLib, titulo) {
    try {
        docPdfLib.setTitle(String(titulo || 'Documento'));
    } catch (e) {
        /* metadado opcional */
    }
    try {
        docPdfLib.setProducer('Porto Seguro - Editor de PDF (local)');
        docPdfLib.setCreator('Porto Seguro - Editor de PDF (local)');
    } catch (e) {
        /* metadado opcional */
    }
    try {
        const agora = new Date();
        docPdfLib.setCreationDate(agora);
        docPdfLib.setModificationDate(agora);
    } catch (e) {
        /* metadado opcional */
    }
}

async function copiarPaginasParaSaida(saida, origem, paginas, aoLote) {
    const { degrees } = await carregarPdfLib();
    for (let i = 0; i < paginas.length; i += LOTE_PAGINAS) {
        const lote = paginas.slice(i, i + LOTE_PAGINAS);
        const copiadas = await saida.copyPages(
            origem,
            lote.map((pagina) => pagina.indiceOriginal)
        );

        for (let j = 0; j < copiadas.length; j += 1) {
            const paginaCopiada = copiadas[j];
            const rotacaoOriginal = Number(paginaCopiada.getRotation().angle) || 0;
            const rotacaoUsuario = Number(lote[j].rotacao) || 0;
            paginaCopiada.setRotation(degrees(normalizarAngulo(rotacaoOriginal + rotacaoUsuario)));
            saida.addPage(paginaCopiada);
        }

        if (typeof aoLote === 'function') aoLote(lote.length);
        await cederControle();
    }
}

function tituloDeArquivo(nome) {
    return String(nome || 'Documento').replace(/\.pdf$/i, '');
}

/** Monta um novo PDF com as páginas atuais do documento (ordem, rotações e exclusões). */
export async function gerarPdfEditado(doc, { onProgresso } = {}) {
    if (!doc || !Array.isArray(doc.paginas) || !doc.paginas.length) {
        throw new ErroPdf('Nenhum documento aberto para baixar.');
    }

    try {
        informar(onProgresso, 4, 'Carregando o editor local de PDF…');
        const { PDFDocument } = await carregarPdfLib();
        informar(onProgresso, 10, 'Montando o PDF…');

        const origem = await carregarDocumentoPdfLib(doc.bytes);
        const saida = await PDFDocument.create();
        const total = doc.paginas.length;
        let feitas = 0;

        await copiarPaginasParaSaida(saida, origem, doc.paginas, (quantidade) => {
            feitas += quantidade;
            informar(
                onProgresso,
                10 + Math.round((Math.min(feitas, total) / total) * 78),
                `Copiando página ${Math.min(feitas, total)} de ${total}…`
            );
        });

        aplicarMetadados(saida, `${tituloDeArquivo(doc.nome)} (editado)`);
        informar(onProgresso, 94, 'Salvando o PDF…');
        const bytes = await saida.save({ useObjectStreams: true });
        informar(onProgresso, 100, 'PDF pronto.');
        return { bytes, totalPaginas: total };
    } catch (erro) {
        throw normalizarErro(erro, 'operacao');
    }
}

/**
 * Gera um PDF por grupo de páginas. Todos os grupos usam a ordem e as
 * rotações atuais do documento; a origem é carregada uma única vez.
 */
export async function dividirPdf(doc, grupos, nomes, { onProgresso } = {}) {
    if (!doc || !Array.isArray(grupos) || !grupos.length) {
        throw new ErroPdf('Nenhum grupo de páginas foi informado para dividir.');
    }
    if (grupos.some((grupo) => !Array.isArray(grupo) || !grupo.length)) {
        throw new ErroPdf('Cada arquivo da divisão precisa ter ao menos uma página.');
    }

    try {
        informar(onProgresso, 3, 'Carregando o editor local de PDF…');
        const { PDFDocument } = await carregarPdfLib();
        informar(onProgresso, 8, 'Abrindo o PDF para dividir…');

        const origem = await carregarDocumentoPdfLib(doc.bytes);
        const totalPaginas = grupos.reduce((soma, grupo) => soma + grupo.length, 0);
        const totalArquivos = grupos.length;
        const arquivos = [];
        let feitas = 0;

        for (let i = 0; i < grupos.length; i += 1) {
            const grupo = grupos[i];
            const nomeArquivo = String(nomes?.[i] || `parte-${i + 1}.pdf`);
            informar(
                onProgresso,
                8 + Math.round((feitas / totalPaginas) * 84),
                totalArquivos > 1
                    ? `Gerando arquivo ${i + 1} de ${totalArquivos}…`
                    : 'Gerando o PDF escolhido…'
            );

            const saida = await PDFDocument.create();
            await copiarPaginasParaSaida(saida, origem, grupo, (quantidade) => {
                feitas += quantidade;
                informar(
                    onProgresso,
                    8 + Math.round((Math.min(feitas, totalPaginas) / totalPaginas) * 84),
                    totalArquivos > 1
                        ? `Gerando arquivo ${i + 1} de ${totalArquivos} (página ${Math.min(feitas, totalPaginas)} de ${totalPaginas})…`
                        : `Copiando página ${Math.min(feitas, totalPaginas)} de ${totalPaginas}…`
                );
            });

            aplicarMetadados(saida, tituloDeArquivo(nomeArquivo));
            const bytes = await saida.save({ useObjectStreams: true });
            arquivos.push({ nome: nomeArquivo, bytes, tamanho: bytes.length });
            await cederControle();
        }

        informar(onProgresso, 100, totalArquivos > 1 ? 'Arquivos prontos.' : 'Arquivo pronto.');
        return arquivos;
    } catch (erro) {
        throw normalizarErro(erro, 'operacao');
    }
}

/** Junta os documentos na ordem recebida, respeitando as edições de cada um. */
export async function juntarPdfs(documentos, { onProgresso } = {}) {
    if (!Array.isArray(documentos) || !documentos.length) {
        throw new ErroPdf('Abra ao menos um PDF para juntar.');
    }
    if (documentos.some((doc) => !doc || !doc.paginas || !doc.paginas.length)) {
        throw new ErroPdf('Um dos documentos não tem páginas para juntar.');
    }

    try {
        informar(onProgresso, 4, 'Carregando o editor local de PDF…');
        const { PDFDocument } = await carregarPdfLib();
        informar(onProgresso, 8, 'Preparando a junção…');

        const totalPaginas = documentos.reduce((soma, doc) => soma + doc.paginas.length, 0);
        const saida = await PDFDocument.create();
        let feitas = 0;

        for (let i = 0; i < documentos.length; i += 1) {
            const doc = documentos[i];
            informar(
                onProgresso,
                8 + Math.round((feitas / totalPaginas) * 80),
                `Abrindo “${doc.nome}” (${i + 1} de ${documentos.length})…`
            );
            const origem = await carregarDocumentoPdfLib(doc.bytes);

            await copiarPaginasParaSaida(saida, origem, doc.paginas, (quantidade) => {
                feitas += quantidade;
                informar(
                    onProgresso,
                    8 + Math.round((Math.min(feitas, totalPaginas) / totalPaginas) * 80),
                    `Unindo “${doc.nome}” — página ${Math.min(feitas, totalPaginas)} de ${totalPaginas}…`
                );
            });
        }

        aplicarMetadados(saida, 'PDFs unidos');
        informar(onProgresso, 92, 'Salvando o PDF unido…');
        const bytes = await saida.save({ useObjectStreams: true });
        informar(onProgresso, 100, 'PDF unido pronto.');
        return { bytes, totalPaginas, totalDocumentos: documentos.length };
    } catch (erro) {
        throw normalizarErro(erro, 'operacao');
    }
}

/** Cria um ZIP local (sem compressão extra: PDFs já são compactados). */
export async function criarZipPdf(arquivos, { onProgresso } = {}) {
    if (!Array.isArray(arquivos) || !arquivos.length) {
        throw new ErroPdf('Não há arquivos para compactar.');
    }
    try {
        informar(onProgresso, 92, 'Compactando os arquivos em ZIP…');
        const fflate = await carregarFflate();
        const nomes = garantirNomesUnicos(arquivos.map((arquivo) => arquivo.nome));
        const entradas = {};
        arquivos.forEach((arquivo, indice) => {
            entradas[nomes[indice]] = arquivo.bytes;
        });
        const bytes = fflate.zipSync(entradas, { level: 0 });
        if (!(bytes instanceof Uint8Array) || !bytes.length) {
            throw new ErroPdf('Não foi possível criar o arquivo ZIP.');
        }
        informar(onProgresso, 100, 'ZIP pronto.');
        return { bytes, tamanho: bytes.length };
    } catch (erro) {
        throw normalizarErro(erro, 'operacao');
    }
}
