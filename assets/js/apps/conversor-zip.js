/* ==========================================================
   CONVERSOR DE ARQUIVOS - motor de compactação (ZIP)
   ==========================================================
   - criar ZIP: vários arquivos -> um .zip (fflate no worker)
   - extrair ZIP: .zip -> lista de arquivos em memória
   - nada é gravado em disco nem executado; caminhos são
     sanitizados antes de virar nome de download
   ========================================================== */

import { LIMITES } from './conversor-catalogo.js?v=21';
import {
    ErroCancelado,
    ErroConversao,
    formatarTamanho,
    normalizarCaminhoZip,
    nomeBaseZip,
    blobParaBytes
} from './conversor-validacao.js?v=21';
import { executarTarefa } from './conversor-trabalho.js?v=21';

function verificarCancelado(sinal) {
    if (sinal?.aborted) throw new ErroCancelado();
}

/** Gera nomes únicos dentro do ZIP (evita sobrescrever entradas iguais). */
function nomesUnicos(itens) {
    const usados = new Map();
    return itens.map((item) => {
        const base = normalizarCaminhoZip(item.nome) || 'arquivo';
        const chave = base.toLowerCase();
        const contagem = (usados.get(chave) || 0) + 1;
        usados.set(chave, contagem);
        if (contagem === 1) return base;
        const ponto = base.lastIndexOf('.');
        const nome = ponto > 0 ? base.slice(0, ponto) : base;
        const ext = ponto > 0 ? base.slice(ponto) : '';
        return `${nome} (${contagem})${ext}`;
    });
}

/**
 * Compacta vários arquivos em um único ZIP.
 *
 * @param {File[]} arquivos
 * @param {object} opcoes { nivel: 0-9 }
 * @param {{sinal?: AbortSignal, onProgresso?: Function}} controle
 * @returns {Promise<Blob>}
 */
export async function criarZip(arquivos, opcoes, { sinal, onProgresso } = {}) {
    const avisar = (p, texto) => {
        if (onProgresso) onProgresso(p, texto);
    };
    const lista = Array.from(arquivos || []);
    if (!lista.length) throw new ErroConversao('Selecione ao menos um arquivo para compactar.');

    const nivel = Math.max(0, Math.min(9, Math.round(Number(opcoes?.nivel ?? 6))));
    const nomes = nomesUnicos(lista.map((f) => ({ nome: f.name })));

    const entradas = [];
    const transferir = [];
    let lidos = 0;

    for (let i = 0; i < lista.length; i++) {
        verificarCancelado(sinal);
        const arquivo = lista[i];
        avisar(Math.round((i / lista.length) * 45), `Lendo arquivo ${i + 1} de ${lista.length}: ${arquivo.name}`);
        const bytes = await blobParaBytes(arquivo);
        const copia = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
            ? bytes.buffer
            : bytes.slice().buffer;
        entradas.push({ nome: nomes[i], dados: copia });
        transferir.push(copia);
        lidos += arquivo.size;
        verificarCancelado(sinal);
    }

    // O compactador não informa progresso confiável: a interface mostra estado indeterminado
    avisar(null, `Compactando ${lista.length} arquivo${lista.length > 1 ? 's' : ''} (${formatarTamanho(lidos)})…`);
    const blob = await executarTarefa(
        'zip-criar',
        { arquivos: entradas, nivel },
        {
            transferir,
            sinal,
            onProgresso: (p, texto) => {
                if (p == null) avisar(null, texto || 'Compactando arquivos…');
                else avisar(Math.min(100, p), texto || 'Compactando arquivos…');
            }
        }
    );

    if (!blob || !blob.size) {
        throw new ErroConversao('Não foi possível gerar o ZIP (resultado vazio).');
    }
    avisar(100, 'ZIP pronto.');
    return blob;
}

/**
 * Extrai um ZIP e devolve a lista de arquivos em memória.
 *
 * @param {File} arquivo
 * @param {{sinal?: AbortSignal, onProgresso?: Function}} controle
 * @returns {Promise<Array<{nome: string, tamanho: number, blob: Blob}>>}
 */
export async function extrairZip(arquivo, { sinal, onProgresso } = {}) {
    const avisar = (p, texto) => {
        if (onProgresso) onProgresso(p, texto);
    };

    avisar(5, 'Lendo o ZIP…');
    verificarCancelado(sinal);
    const bytes = await blobParaBytes(arquivo);
    const copia = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
        ? bytes.buffer
        : bytes.slice().buffer;
    verificarCancelado(sinal);

    avisar(null, 'Descompactando no worker local…');
    const resultado = await executarTarefa(
        'zip-extrair',
        {
            dados: copia,
            limites: {
                maxDescompactado: LIMITES.zipExtrair.maxDescompactado,
                maxArquivos: LIMITES.zipExtrair.maxArquivos
            }
        },
        {
            transferir: [copia],
            sinal,
            onProgresso: (p, texto) => {
                if (p == null) avisar(null, texto || 'Descompactando…');
                else avisar(Math.min(100, p), texto || 'Descompactando…');
            }
        }
    );

    verificarCancelado(sinal);
    const brutos = resultado?.arquivos || [];
    if (!brutos.length) {
        throw new ErroConversao('O ZIP não contém arquivos (pastas vazias ou pacote sem conteúdo).');
    }

    const usados = new Map();
    const arquivos = [];
    let total = 0;
    const blobs = [];

    for (const item of brutos) {
        const caminho = normalizarCaminhoZip(item.nome);
        const base = nomeBaseZip(caminho);
        const chave = base.toLowerCase();
        const contagem = (usados.get(chave) || 0) + 1;
        usados.set(chave, contagem);
        let nome = base;
        if (contagem > 1) {
            const ponto = nome.lastIndexOf('.');
            nome = ponto > 0
                ? `${nome.slice(0, ponto)} (${contagem})${nome.slice(ponto)}`
                : `${nome} (${contagem})`;
        }
        const dados = item.dados instanceof ArrayBuffer ? item.dados : new Uint8Array(item.dados).buffer;
        const tamanho = dados.byteLength;
        total += tamanho;
        const blob = new Blob([dados], { type: 'application/octet-stream' });
        blobs.push(blob);
        arquivos.push({ nome, tamanho, blob });
    }

    // Mantém a referência apenas dos blobs usados (dados brutos podem ser coletados)
    blobs.length = 0;

    avisar(100, `${arquivos.length} arquivo${arquivos.length > 1 ? 's' : ''} extraído${arquivos.length > 1 ? 's' : ''} (${formatarTamanho(total)}).`);
    return arquivos;
}
