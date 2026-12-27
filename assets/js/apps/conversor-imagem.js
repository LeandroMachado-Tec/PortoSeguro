/* ==========================================================
   CONVERSOR DE ARQUIVOS - motor de imagens
   ==========================================================
   - decodifica a imagem no thread principal (Image + URL
     temporária, revogada ao final)
   - redimensiona em canvas preservando proporção
   - codifica no Web Worker (OffscreenCanvas, BMP manual ou
     gifenc local)
   - nunca envia dados para fora; metadados não são copiados
   ========================================================== */

import { LIMITES, rotuloFormato } from './conversor-catalogo.js?v=21';
import {
    blobParaImagem,
    ErroCancelado,
    ErroConversao,
    formatarTamanho
} from './conversor-validacao.js?v=21';
import { executarTarefa } from './conversor-trabalho.js?v=21';

function verificarCancelado(sinal) {
    if (sinal?.aborted) throw new ErroCancelado();
}

function limitarInteiro(valor, minimo, maximo) {
    const n = Math.round(Number(valor));
    if (!Number.isFinite(n)) return null;
    return Math.max(minimo, Math.min(maximo, n));
}

/**
 * Calcula as dimensões finais (sem distorcer) a partir das opções.
 * largura/altura vazias = tamanho original.
 */
export function calcularDimensoes(larguraOriginal, alturaOriginal, opcoes = {}) {
    const pedidaL = opcoes.largura ? limitarInteiro(opcoes.largura, 1, 16384) : null;
    const pedidaA = opcoes.altura ? limitarInteiro(opcoes.altura, 1, 16384) : null;

    if (opcoes.largura !== '' && opcoes.largura != null && Number(opcoes.largura) > 0 && !pedidaL) {
        throw new ErroConversao('A largura precisa ser um número entre 1 e 16.384 pixels.');
    }
    if (opcoes.altura !== '' && opcoes.altura != null && Number(opcoes.altura) > 0 && !pedidaA) {
        throw new ErroConversao('A altura precisa ser um número entre 1 e 16.384 pixels.');
    }

    let largura = larguraOriginal;
    let altura = alturaOriginal;

    if (pedidaL && !pedidaA) {
        largura = pedidaL;
        altura = Math.max(1, Math.round((larguraOriginal ? alturaOriginal * (pedidaL / larguraOriginal) : pedidaL)));
    } else if (!pedidaL && pedidaA) {
        altura = pedidaA;
        largura = Math.max(1, Math.round((alturaOriginal ? larguraOriginal * (pedidaA / alturaOriginal) : pedidaA)));
    } else if (pedidaL && pedidaA) {
        const escala = Math.min(pedidaL / larguraOriginal, pedidaA / alturaOriginal);
        largura = Math.max(1, Math.round(larguraOriginal * escala));
        altura = Math.max(1, Math.round(alturaOriginal * escala));
    }

    const maxPixels = LIMITES.imagem.maxMegapixels * 1000000;
    if (largura * altura > maxPixels) {
        const mp = (largura * altura / 1000000).toFixed(1).replace('.', ',');
        throw new ErroConversao(
            `A imagem ficaria com ${mp} megapixels (limite de ${LIMITES.imagem.maxMegapixels} MP). Informe largura ou altura menor nas opções para redimensionar.`
        );
    }
    if (largura > 16384 || altura > 16384) {
        throw new ErroConversao('As dimensões máximas são 16.384 × 16.384 pixels. Reduza o tamanho nas opções.');
    }
    return { largura, altura };
}

function carregarImagem(arquivo, sinal) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blobParaImagem(arquivo));
        const img = new Image();
        let resolvido = false;

        const finalizar = (fn, valor) => {
            if (resolvido) return;
            resolvido = true;
            clearTimeout(timer);
            if (sinal) sinal.removeEventListener('abort', aoAbortar);
            fn(valor);
        };

        function aoAbortar() {
            img.onload = null;
            img.onerror = null;
            img.src = '';
            URL.revokeObjectURL(url);
            finalizar(reject, new ErroCancelado());
        }

        const timer = setTimeout(() => {
            img.onload = null;
            img.onerror = null;
            img.src = '';
            URL.revokeObjectURL(url);
            finalizar(
                reject,
                new ErroConversao('A imagem demorou demais para ser lida. O arquivo pode estar corrompido ou ser grande demais.')
            );
        }, 30000);

        img.decoding = 'async';
        img.onload = () => finalizar(resolve, { img, url });
        img.onerror = () => {
            URL.revokeObjectURL(url);
            finalizar(
                reject,
                new ErroConversao(
                    'Não foi possível ler a imagem. O arquivo pode estar corrompido ou o formato não é suportado por este navegador.'
                )
            );
        };
        if (sinal) {
            if (sinal.aborted) {
                aoAbortar();
                return;
            }
            sinal.addEventListener('abort', aoAbortar, { once: true });
        }
        img.src = url;
    });
}

/**
 * Tenta descobrir as dimensões de um SVG sem width/height (usa viewBox).
 */
async function dimensoesSvgFallback(arquivo, sinal) {
    verificarCancelado(sinal);
    try {
        const texto = await arquivo.slice(0, Math.min(arquivo.size, 65536)).text();
        const vb = texto.match(/viewBox\s*=\s*["']\s*[-\d.eE+]+[ ,]+[-\d.eE+]+[ ,]+([\d.eE+]+)[ ,]+([\d.eE+]+)\s*["']/i);
        if (vb) {
            const w = parseFloat(vb[1]);
            const h = parseFloat(vb[2]);
            if (w > 0 && h > 0) return { largura: Math.round(w), altura: Math.round(h) };
        }
    } catch (e) {
        /* usa padrão abaixo */
    }
    return { largura: 1024, altura: 1024 };
}

/**
 * Converte uma imagem.
 *
 * @param {object} ferramenta ferramenta do catálogo (motor 'imagem')
 * @param {File} arquivo
 * @param {object} opcoes { largura, altura, qualidade (0-100) }
 * @param {{sinal?: AbortSignal, onProgresso?: Function}} controle
 * @returns {Promise<Blob>}
 */
export async function converterImagem(ferramenta, arquivo, opcoes, { sinal, onProgresso } = {}) {
    const avisar = (p, texto) => {
        if (onProgresso) onProgresso(p, texto);
    };
    const saida = opcoes.saida || ferramenta.saida;

    avisar(4, 'Preparando a imagem…');
    verificarCancelado(sinal);

    let carregada = null;
    let canvas = null;
    try {
        carregada = await carregarImagem(arquivo, sinal);
        verificarCancelado(sinal);
        const { img, url } = carregada;

        let larguraOriginal = img.naturalWidth || img.width || 0;
        let alturaOriginal = img.naturalHeight || img.height || 0;

        if ((!larguraOriginal || !alturaOriginal) && ferramenta.entrada === 'svg') {
            const fallback = await dimensoesSvgFallback(arquivo, sinal);
            larguraOriginal = limitarDimensaoSvg(fallback.largura);
            alturaOriginal = limitarDimensaoSvg(fallback.altura);
        }
        if (!larguraOriginal || !alturaOriginal) {
            throw new ErroConversao('A imagem não tem dimensões válidas. O arquivo pode estar corrompido.');
        }

        const { largura, altura } = calcularDimensoes(larguraOriginal, alturaOriginal, opcoes);
        avisar(
            10,
            `Imagem ${larguraOriginal}×${alturaOriginal}${largura !== larguraOriginal || altura !== alturaOriginal
                ? ` → ${largura}×${altura}`
                : ''}`
        );

        // Desenha a imagem no canvas já no tamanho final
        canvas = document.createElement('canvas');
        canvas.width = largura;
        canvas.height = altura;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
            throw new ErroConversao('Não foi possível preparar a tela para processar a imagem neste navegador.');
        }
        if (saida === 'jpg' || saida === 'bmp' || saida === 'gif') {
            // GIF usa transparência de 1 bit; JPEG/BMP não têm transparência
            if (saida !== 'gif') {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, largura, altura);
            }
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, largura, altura);

        // Solta a imagem e o URL temporário antes de processar os pixels
        img.onload = null;
        img.onerror = null;
        img.src = '';
        URL.revokeObjectURL(url);
        carregada = null;

        verificarCancelado(sinal);
        avisar(18, 'Lendo os pixels da imagem…');
        const dadosImagem = ctx.getImageData(0, 0, largura, altura);
        const pixels = dadosImagem.data;

        canvas.width = 0;
        canvas.height = 0;
        canvas = null;

        verificarCancelado(sinal);

        let qualidade = Number(opcoes.qualidade);
        if (!Number.isFinite(qualidade)) qualidade = 90;
        qualidade = Math.max(1, Math.min(100, qualidade));

        avisar(24, 'Processando no worker local…');
        const blob = await executarTarefa(
            'imagem-codificar',
            {
                largura,
                altura,
                pixels: pixels.buffer,
                formato: saida,
                qualidade: qualidade / 100
            },
            {
                transferir: [pixels.buffer],
                sinal,
                onProgresso: (p, texto) => {
                    if (p == null) {
                        avisar(null, texto || 'Processando imagem…');
                    } else {
                        avisar(24 + Math.round(p * 0.76), texto || 'Codificando imagem…');
                    }
                }
            }
        );

        if (!blob || !blob.size) {
            throw new ErroConversao('O processamento gerou uma imagem vazia. Tente outro formato de saída.');
        }
        avisar(100, `${rotuloFormato(saida)} pronto.`);
        return blob;
    } catch (erro) {
        if (carregada) {
            try {
                carregada.img.src = '';
                URL.revokeObjectURL(carregada.url);
            } catch (e) {
                /* limpeza best-effort */
            }
        }
        if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
        }
        throw erro;
    }
}

function limitarDimensaoSvg(valor) {
    return Math.max(1, Math.min(16384, Math.round(Number(valor) || 1024)));
}

/**
 * Mensagem de limites exibida na interface.
 */
export function limiteImagemTexto() {
    const lim = LIMITES.imagem;
    return `até ${formatarTamanho(lim.maxArquivo)} e ${lim.maxMegapixels} megapixels`;
}
