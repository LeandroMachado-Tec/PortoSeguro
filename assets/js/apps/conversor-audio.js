/* ==========================================================
   CONVERSOR DE ARQUIVOS - motor de áudio
   ==========================================================
   - decodifica o arquivo com Web Audio (decodeAudioData)
   - converte os canais para Float32 e envia ao worker
   - worker gera WAV PCM 16 bits ou MP3 (lamejs local)
   - nada sai do navegador; contexto de áudio é fechado ao fim
   ========================================================== */

import { LIMITES } from './conversor-catalogo.js?v=21';
import { ErroCancelado, ErroConversao } from './conversor-validacao.js?v=21';
import { executarTarefa } from './conversor-trabalho.js?v=21';

function verificarCancelado(sinal) {
    if (sinal?.aborted) throw new ErroCancelado();
}

function obterContexto() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) {
        throw new ErroConversao('Este navegador não oferece Web Audio, necessário para converter áudio localmente.');
    }
    try {
        return new Ctor({ sampleRate: 44100 });
    } catch (e) {
        return new Ctor();
    }
}

function decodificar(ctx, arrayBuffer) {
    return new Promise((resolve, reject) => {
        let resolvido = false;
        const ok = (buffer) => {
            if (resolvido) return;
            resolvido = true;
            resolve(buffer);
        };
        const falha = (erro) => {
            if (resolvido) return;
            resolvido = true;
            reject(erro);
        };
        try {
            const promessa = ctx.decodeAudioData(arrayBuffer, ok, falha);
            if (promessa && typeof promessa.then === 'function') {
                promessa.then(ok, falha);
            }
        } catch (e) {
            falha(e);
        }
    });
}

/**
 * Prepara os canais conforme a opção "canais":
 * manter (até 2), mono (média dos canais) ou estereo.
 */
function prepararCanais(bufferAudio, opcaoCanais) {
    const totalCanais = bufferAudio.numberOfChannels;
    const comprimento = bufferAudio.length;
    const opcao = opcaoCanais || 'manter';

    if (opcao === 'mono') {
        const mono = new Float32Array(comprimento);
        for (let c = 0; c < totalCanais; c++) {
            const dados = bufferAudio.getChannelData(c);
            for (let i = 0; i < comprimento; i++) mono[i] += dados[i];
        }
        if (totalCanais > 1) {
            const div = totalCanais;
            for (let i = 0; i < comprimento; i++) mono[i] /= div;
        }
        return [mono];
    }

    const esquerdo = new Float32Array(bufferAudio.getChannelData(0));
    if (opcao === 'estereo') {
        const direito = totalCanais > 1
            ? new Float32Array(bufferAudio.getChannelData(1))
            : new Float32Array(esquerdo);
        return [esquerdo, direito];
    }

    // manter: no máximo 2 canais (canais extras são descartados)
    if (totalCanais > 1) {
        return [esquerdo, new Float32Array(bufferAudio.getChannelData(1))];
    }
    return [esquerdo];
}

/**
 * Converte um arquivo de áudio para WAV ou MP3.
 *
 * @param {object} ferramenta
 * @param {File} arquivo
 * @param {object} opcoes { saida, bitrate (kbps), canais: 'manter'|'mono'|'estereo' }
 * @param {{sinal?: AbortSignal, onProgresso?: Function}} controle
 * @returns {Promise<Blob>}
 */
export async function converterAudio(ferramenta, arquivo, opcoes, { sinal, onProgresso } = {}) {
    const avisar = (p, texto) => {
        if (onProgresso) onProgresso(p, texto);
    };
    const saida = opcoes.saida || ferramenta.saida;

    avisar(4, 'Lendo o arquivo de áudio…');
    verificarCancelado(sinal);
    const arrayBuffer = await arquivo.arrayBuffer();
    verificarCancelado(sinal);

    avisar(null, 'Decodificando o áudio no navegador…');
    let ctx = null;
    try {
        ctx = obterContexto();
        let bufferAudio;
        try {
            bufferAudio = await decodificar(ctx, arrayBuffer);
        } catch (e) {
            if (sinal?.aborted) throw new ErroCancelado();
            throw new ErroConversao(
                'Não foi possível decodificar o áudio. O arquivo pode estar corrompido ou o codec não é suportado por este navegador (experimente MP3, WAV, OGG ou FLAC).'
            );
        }
        verificarCancelado(sinal);

        const limiteDuracao = LIMITES.audio.maxDuracaoSegundos || 600;
        if (bufferAudio.duration > limiteDuracao) {
            throw new ErroConversao(
                `O áudio tem ${Math.round(bufferAudio.duration)} segundos (${Math.floor(bufferAudio.duration / 60)} min), acima do limite de ${Math.floor(limiteDuracao / 60)} minutos para processar com segurança na memória do navegador.`
            );
        }
        if (!bufferAudio.length) {
            throw new ErroConversao('O áudio não tem amostras para converter.');
        }

        const taxa = Math.round(ctx.sampleRate || bufferAudio.sampleRate || 44100);
        const canais = prepararCanais(bufferAudio, opcoes.canais);
        bufferAudio = null;

        avisar(20, `Áudio decodificado (${canais.length} canal${canais.length > 1 ? 'is' : ''}, ${taxa} Hz). Preparando codificação…`);
        verificarCancelado(sinal);

        const buffers = canais.map((canal) => canal.buffer);
        const transferir = [...buffers];
        const bitrate = [128, 192, 256, 320].includes(Number(opcoes.bitrate))
            ? Number(opcoes.bitrate)
            : 192;

        const tarefa = saida === 'mp3' ? 'audio-mp3' : 'audio-wav';
        const blob = await executarTarefa(
            tarefa,
            {
                canais: buffers,
                taxa,
                bitrate
            },
            {
                transferir,
                sinal,
                onProgresso: (p, texto) => {
                    if (p == null) {
                        avisar(null, texto || 'Codificando áudio…');
                    } else {
                        // faixa de 20% a 100% para o worker
                        avisar(20 + Math.round(p * 0.8), texto || 'Codificando áudio…');
                    }
                }
            }
        );

        if (!blob || !blob.size) {
            throw new ErroConversao('O processamento gerou um arquivo de áudio vazio.');
        }
        avisar(100, `${saida.toUpperCase()} pronto.`);
        return blob;
    } finally {
        if (ctx) {
            try {
                await ctx.close();
            } catch (e) {
                /* contexto já fechado */
            }
        }
    }
}
