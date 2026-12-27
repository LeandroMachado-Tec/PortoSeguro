/* ==========================================================
   CONVERSOR DE ARQUIVOS - motor de planilhas e dados
   ==========================================================
   - CSV/JSON são lidos como texto no thread principal
     (detecção de BOM/UTF-8/Windows-1252 e delimitador)
   - XLSX/ODS são lidos como bytes
   - a conversão roda no Web Worker com SheetJS local
   ========================================================== */

import {
    ErroCancelado,
    ErroConversao,
    decodificarTexto
} from './conversor-validacao.js?v=21';
import { executarTarefa } from './conversor-trabalho.js?v=21';

function verificarCancelado(sinal) {
    if (sinal?.aborted) throw new ErroCancelado();
}

/**
 * @param {object} ferramenta
 * @param {File} arquivo
 * @param {object} opcoes {
 *   saida,
 *   codificacao: 'auto'|'utf-8'|'windows-1252',
 *   delimitadorEntrada: 'auto'|','|';'|'\t',
 *   delimitadorSaida: ','|';'|'\t',
 *   bom: boolean,
 *   cabecalho: boolean
 * }
 * @param {{sinal?: AbortSignal, onProgresso?: Function}} controle
 * @returns {Promise<Blob>}
 */
export async function converterPlanilha(ferramenta, arquivo, opcoes, { sinal, onProgresso } = {}) {
    const avisar = (p, texto) => {
        if (onProgresso) onProgresso(p, texto);
    };
    const entrada = ferramenta.entrada;
    const saida = opcoes.saida || ferramenta.saida;

    avisar(5, 'Lendo o arquivo…');
    verificarCancelado(sinal);

    const dadosTarefa = {
        entrada,
        saida,
        opcoes: {
            delimitadorEntrada: opcoes.delimitadorEntrada || 'auto',
            delimitadorSaida: opcoes.delimitadorSaida || ';',
            bom: opcoes.bom !== false,
            cabecalho: opcoes.cabecalho !== false
        }
    };
    const transferir = [];

    if (entrada === 'csv' || entrada === 'json') {
        const bytes = new Uint8Array(await arquivo.arrayBuffer());
        verificarCancelado(sinal);
        const codificacao = opcoes.codificacao || 'auto';
        let texto;
        try {
            texto = decodificarTexto(bytes, codificacao);
        } catch (e) {
            throw new ErroConversao(
                'Não foi possível ler o texto do arquivo com a codificação escolhida. Tente a codificação automática.'
            );
        }
        if (!texto.trim()) {
            throw new ErroConversao(`O arquivo ${entrada.toUpperCase()} está vazio: não há dados para converter.`);
        }
        dadosTarefa.texto = texto;
    } else {
        const buffer = await arquivo.arrayBuffer();
        verificarCancelado(sinal);
        dadosTarefa.dados = buffer;
        transferir.push(buffer);
    }

    avisar(15, 'Processando planilha no worker local…');
    let blob;
    try {
        const resultado = await executarTarefa('planilha', dadosTarefa, {
            transferir,
            sinal,
            onProgresso: (p, texto) => {
                if (p == null) avisar(null, texto || 'Processando planilha…');
                else avisar(Math.min(100, p), texto || 'Processando planilha…');
            }
        });
        blob = resultado instanceof Blob
            ? resultado
            : new Blob([resultado], { type: 'application/octet-stream' });
    } catch (e) {
        if (sinal?.aborted) throw new ErroCancelado();
        throw e;
    }

    if (!blob.size) {
        throw new ErroConversao('O processamento gerou um arquivo vazio. Verifique se a planilha tem dados.');
    }
    avisar(100, `${saida.toUpperCase()} pronto.`);
    return blob;
}
