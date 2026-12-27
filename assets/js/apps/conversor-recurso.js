/* ==========================================================
   CONVERSOR DE ARQUIVOS - carregamento sob demanda
   ==========================================================
   Carrega scripts locais de /lib/conversor (mesma origem) e
   detecta capacidades reais do navegador. Nenhum CDN: todos os
   arquivos são servidos pelo próprio site.
   ========================================================== */

import { ErroConversao } from './conversor-validacao.js?v=21';

const VERSAO = '21';
const BASE = new URL('../../../lib/conversor/', import.meta.url);

const promessas = new Map();

const RECURSOS_SCRIPT = {
    fflate: { arquivo: 'fflate.js', global: () => window.fflate },
    gifenc: { arquivo: 'gifenc.global.js', global: () => window.Gifenc },
    jspdf: { arquivo: 'jspdf.umd.min.js', global: () => window.jspdf?.jsPDF },
    html2canvas: { arquivo: 'html2canvas.min.js', global: () => window.html2canvas },
    mammoth: { arquivo: 'mammoth.browser.min.js', global: () => window.mammoth },
    marked: { arquivo: 'marked.min.js', global: () => window.marked },
    turndown: { arquivo: 'turndown.js', global: () => window.TurndownService },
    pdfjs: { arquivo: 'pdf.min.js', global: () => window.pdfjsLib }
};

function urlDe(arquivo) {
    return new URL(`${arquivo}?v=${VERSAO}`, BASE).href;
}

function carregarScript(nome) {
    if (promessas.has(nome)) return promessas.get(nome);

    const info = RECURSOS_SCRIPT[nome];
    if (!info) {
        return Promise.reject(new ErroConversao(`Recurso local desconhecido: ${nome}.`));
    }

    const promessa = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = urlDe(info.arquivo);
        script.async = true;
        script.dataset.recursoConversor = nome;
        script.onload = () => {
            if (nome === 'pdfjs' && window.pdfjsLib) {
                try {
                    window.pdfjsLib.GlobalWorkerOptions.workerSrc = urlDe('pdf.worker.min.js');
                } catch (e) {
                    /* workerSrc será configurado de novo em obterPdfJs */
                }
            }
            const valor = info.global();
            if (valor) {
                resolve(valor);
            } else {
                reject(
                    new ErroConversao(
                        'O recurso local não foi inicializado corretamente. Recarregue a página e tente novamente.'
                    )
                );
            }
        };
        script.onerror = () => {
            promessas.delete(nome);
            reject(
                new ErroConversao(
                    'Não foi possível carregar uma biblioteca local do conversor. Verifique se os arquivos em lib/conversor/ estão disponíveis no servidor.'
                )
            );
        };
        document.head.appendChild(script);
    });

    promessas.set(nome, promessa);
    return promessa;
}

/**
 * Carrega (uma única vez) uma biblioteca local e devolve o global pronto.
 * @param {'fflate'|'gifenc'|'jspdf'|'html2canvas'|'mammoth'|'marked'|'turndown'|'pdfjs'} nome
 */
export async function carregarRecurso(nome) {
    const valor = await carregarScript(nome);
    if (nome === 'pdfjs') {
        try {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = urlDe('pdf.worker.min.js');
        } catch (e) {
            /* opcional */
        }
    }
    return valor;
}

/**
 * Detecta se o navegador realmente codifica AVIF via canvas.toBlob.
 * Se não codificar, as ferramentas com saída AVIF nem aparecem no catálogo.
 */
export async function detectarCapacidades() {
    const caps = {
        avifEncode: false,
        // FFmpeg.wasm single-thread roda em worker clássico com WebAssembly
        video:
            typeof WebAssembly === 'object' &&
            typeof Worker === 'function' &&
            typeof Blob === 'function' &&
            typeof URL === 'function'
    };

    try {
        const canvas = document.createElement('canvas');
        canvas.width = 2;
        canvas.height = 2;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.fillStyle = '#8d3544';
            ctx.fillRect(0, 0, 2, 2);
        }
        const blob = await new Promise((resolve) => {
            let resolvido = false;
            const fim = (b) => {
                if (resolvido) return;
                resolvido = true;
                resolve(b);
            };
            try {
                canvas.toBlob(fim, 'image/avif', 0.8);
            } catch (e) {
                fim(null);
            }
            setTimeout(() => fim(null), 2500);
        });
        caps.avifEncode = Boolean(blob && blob.type === 'image/avif' && blob.size > 0);
        canvas.width = 0;
        canvas.height = 0;
    } catch (e) {
        caps.avifEncode = false;
    }

    return caps;
}
