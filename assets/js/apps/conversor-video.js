/* ==========================================================
   CONVERSOR DE ARQUIVOS - motor de vídeo
   ==========================================================
   - envia o arquivo ao Web Worker, que carrega o
     FFmpeg.wasm single-thread de /lib/conversor sob demanda
   - o worker é encerrado ao final (ou no cancelamento),
     liberando toda a memória do WebAssembly
   - progresso indeterminado (o core não informa % confiável)
   ========================================================== */

import { rotuloFormato } from './conversor-catalogo.js?v=21';
import { ErroCancelado, ErroConversao } from './conversor-validacao.js?v=21';
import { executarTarefa } from './conversor-trabalho.js?v=21';

function verificarCancelado(sinal) {
    if (sinal?.aborted) throw new ErroCancelado();
}

/**
 * @param {object} ferramenta
 * @param {File} arquivo
 * @param {object} opcoes { saida, qualidade: 'alta'|'equilibrada'|'compacta', bitrate }
 * @param {{sinal?: AbortSignal, onProgresso?: Function}} controle
 * @returns {Promise<Blob>}
 */
export async function converterVideo(ferramenta, arquivo, opcoes, { sinal, onProgresso } = {}) {
    const avisar = (p, texto) => {
        if (onProgresso) onProgresso(p, texto);
    };
    const saida = opcoes.saida || ferramenta.saida;

    avisar(null, 'Lendo o vídeo na memória…');
    verificarCancelado(sinal);
    const dados = await arquivo.arrayBuffer();
    verificarCancelado(sinal);

    avisar(null, 'Carregando FFmpeg.wasm (~31 MB) do próprio site…');
    const blob = await executarTarefa(
        'video',
        {
            entrada: ferramenta.entrada,
            saida,
            dados,
            opcoes: {
                qualidade: opcoes.qualidade || 'equilibrada',
                bitrate: opcoes.bitrate
            }
        },
        {
            transferir: [dados],
            sinal,
            onProgresso: (p, texto) => {
                if (p == null) avisar(null, texto || 'Convertendo vídeo…');
                else avisar(p, texto || 'Convertendo vídeo…');
            }
        }
    );

    if (!blob || !blob.size) {
        throw new ErroConversao('O processamento gerou um arquivo de vídeo vazio. Verifique se o arquivo tem o conteúdo esperado.');
    }
    avisar(100, `${rotuloFormato(saida)} pronto.`);
    return blob;
}
