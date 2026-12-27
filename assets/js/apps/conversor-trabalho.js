/* ==========================================================
   CONVERSOR DE ARQUIVOS - cliente do Web Worker
   ==========================================================
   Cria um worker novo para cada tarefa pesada e o encerra ao
   final (sucesso, erro ou cancelamento), liberando a memória.
   O cancelamento encerra o worker na hora (AbortController).
   ========================================================== */

import { ErroCancelado, ErroConversao } from './conversor-validacao.js?v=21';

const VERSAO = '21';
let sequencia = 0;

/**
 * Executa uma tarefa no Web Worker.
 *
 * @param {string} tarefa
 * @param {object} dados
 * @param {{
 *   transferir?: Transferable[],
 *   sinal?: AbortSignal,
 *   onProgresso?: (percentual: number|null, texto: string) => void
 * }} opcoes
 * @returns {Promise<any>}
 */
export function executarTarefa(tarefa, dados, { transferir = [], sinal, onProgresso } = {}) {
    return new Promise((resolve, reject) => {
        if (sinal?.aborted) {
            reject(new ErroCancelado());
            return;
        }

        let worker;
        try {
            const url = new URL(`./conversor-worker.js?v=${VERSAO}`, import.meta.url);
            worker = new Worker(url, { name: 'conversor-arquivos' });
        } catch (e) {
            reject(
                new ErroConversao(
                    'Não foi possível iniciar o processamento local (Web Worker indisponível). Tente um navegador atualizado.'
                )
            );
            return;
        }

        const id = ++sequencia;
        let finalizado = false;

        const limpar = () => {
            if (worker) {
                try {
                    worker.terminate();
                } catch (e) {
                    /* já encerrado */
                }
                worker = null;
            }
            if (sinal) sinal.removeEventListener('abort', aoAbortar);
        };

        function aoAbortar() {
            if (finalizado) return;
            finalizado = true;
            limpar();
            reject(new ErroCancelado());
        }

        if (sinal) sinal.addEventListener('abort', aoAbortar, { once: true });

        worker.onmessage = (evento) => {
            const msg = evento.data || {};
            if (msg.id !== id || finalizado) return;

            if (msg.tipo === 'progresso') {
                if (onProgresso) onProgresso(msg.percentual ?? null, msg.texto || '');
                return;
            }

            if (msg.tipo === 'resultado') {
                finalizado = true;
                limpar();
                resolve(msg.resultado);
                return;
            }

            if (msg.tipo === 'erro') {
                finalizado = true;
                limpar();
                const info = msg.erro || {};
                const erro = new Error(info.mensagem || 'Falha no processamento local.');
                if (info.amigavel) erro.amigavel = true;
                erro.codigo = info.codigo || 'erro';
                reject(erro);
            }
        };

        worker.onerror = (evento) => {
            if (finalizado) return;
            finalizado = true;
            limpar();
            if (evento && typeof evento.preventDefault === 'function') evento.preventDefault();
            reject(
                new ErroConversao(
                    'Falha no processamento local (Web Worker). O arquivo pode ser grande demais ou o navegador bloqueou o worker.'
                )
            );
        };

        try {
            worker.postMessage({ id, tarefa, dados }, transferir);
        } catch (e) {
            finalizado = true;
            limpar();
            reject(
                new ErroConversao(
                    'Não foi possível enviar os dados para o processamento local. Tente novamente com um arquivo menor.'
                )
            );
        }
    });
}
