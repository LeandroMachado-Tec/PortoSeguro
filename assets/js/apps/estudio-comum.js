/* ==========================================================
   ESTÚDIO DE FOTOS - utilitários compartilhados
   ==========================================================
   Funções puras/reativas usadas pelas duas áreas do estúdio
   (Editar foto e Criar colagem): carregamento de imagens,
   histórico (desfazer/refazer), filtros de canvas, download
   e formatação. Nada aqui fala com a rede: tudo é local.
   ========================================================== */

// ---------- Limites e constantes ----------

/** Tamanho máximo de arquivo aceito (30 MB) */
export const LIMITE_ARQUIVO = 30 * 1024 * 1024;

/** Tamanho máximo em pixels (60 megapixels) */
export const LIMITE_PIXELS = 60 * 1000 * 1000;

/** Maior lado da pré-visualização (mantém a edição fluida) */
export const LIMITE_PREVIA = 1400;

/** Maior lado na exportação (limite de segurança dos navegadores) */
export const LIMITE_EXPORT = 4096;

/** Formatos aceitos */
export const FORMATOS_ACEITOS = ['image/png', 'image/jpeg', 'image/webp'];

// ---------- Números e texto ----------

export function limitar(valor, min, max) {
    return Math.min(max, Math.max(min, valor));
}

export function formatarBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(1).replace('.', ',')} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Nome de arquivo com a data de hoje: prefixo-AAAA-MM-DD */
export function nomeComData(prefixo) {
    const hoje = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${prefixo}-${hoje.getFullYear()}-${p(hoje.getMonth() + 1)}-${p(hoje.getDate())}`;
}

/** Clonagem profunda de estado (structuredClone com fallback JSON) */
export function clonar(valor) {
    try {
        return structuredClone(valor);
    } catch (e) {
        return JSON.parse(JSON.stringify(valor));
    }
}

// ---------- Carregamento de imagens ----------

/**
 * Valida um arquivo antes de decodificar.
 * @returns {string|null} mensagem de erro (ou null se estiver ok)
 */
export function validarArquivoImagem(file) {
    if (!file) return 'Nenhum arquivo recebido.';

    const tipo = (file.type || '').toLowerCase();
    if (tipo && !FORMATOS_ACEITOS.includes(tipo)) {
        return 'Formato não suportado. Escolha uma imagem PNG, JPEG ou WebP.';
    }

    if (file.size > LIMITE_ARQUIVO) {
        return `Imagem muito grande (${formatarBytes(file.size)}). O limite é de 30 MB.`;
    }

    return null;
}

/** Fallback para navegadores sem createImageBitmap: decodifica via <img> */
function decodificarPorImg(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();

        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Não foi possível ler a imagem. O arquivo pode estar corrompido.'));
        };

        img.src = url;
    });
}

/**
 * Carrega e decodifica uma imagem de um arquivo, validando formato,
 * tamanho e dimensões. Nada é enviado para servidor algum.
 *
 * @param {File} file
 * @returns {Promise<{fonte: CanvasImageSource, largura: number, altura: number, nome: string}>}
 * @throws {Error} com mensagem em português pronta para exibir
 */
export async function carregarImagemDeArquivo(file) {
    const erroValidacao = validarArquivoImagem(file);
    if (erroValidacao) throw new Error(erroValidacao);

    let fonte = null;

    try {
        fonte = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
        fonte = await decodificarPorImg(file);
    }

    const largura = fonte.naturalWidth || fonte.width;
    const altura = fonte.naturalHeight || fonte.height;

    if (!largura || !altura) {
        if (typeof fonte.close === 'function') fonte.close();
        throw new Error('Não foi possível ler as dimensões da imagem.');
    }

    if (largura * altura > LIMITE_PIXELS) {
        if (typeof fonte.close === 'function') fonte.close();
        throw new Error(
            `Imagem grande demais (${largura}×${altura} px). ` +
            'Escolha uma foto de até 60 megapixels.'
        );
    }

    return { fonte, largura, altura, nome: file.name || 'imagem' };
}

/** Libera a memória de um bitmap quando a foto é descartada */
export function liberarImagem(imagem) {
    if (imagem && imagem.fonte && typeof imagem.fonte.close === 'function') {
        try {
            imagem.fonte.close();
        } catch (e) {
            /* bitmap já liberado */
        }
    }
}

// ---------- Histórico (desfazer / refazer) ----------

/**
 * Histórico por snapshots do estado (JSON-ável).
 * O fluxo é: `guardar(estado)` ANTES de mutar; depois `desfazer(atual)`
 * devolve o estado anterior e guarda o atual no "futuro".
 */
export function criarHistorico({ limite = 60 } = {}) {
    const passado = [];
    const futuro = [];

    return {
        guardar(estado) {
            passado.push(clonar(estado));
            if (passado.length > limite) passado.shift();
            futuro.length = 0;
        },
        desfazer(atual) {
            if (passado.length === 0) return null;
            futuro.push(clonar(atual));
            return passado.pop();
        },
        refazer(atual) {
            if (futuro.length === 0) return null;
            passado.push(clonar(atual));
            return futuro.pop();
        },
        podeDesfazer: () => passado.length > 0,
        podeRefazer: () => futuro.length > 0,
        limpar() {
            passado.length = 0;
            futuro.length = 0;
        }
    };
}

// ---------- Renderização (canvas) ----------

/** Monta a string de filtro do canvas a partir dos ajustes + extra do filtro */
export function montarFiltroCss(ajustes, extra = '') {
    const brilho = 1 + (ajustes.brilho || 0) / 160;
    const contraste = 1 + (ajustes.contraste || 0) / 140;
    const saturacao = Math.max(0, 1 + (ajustes.saturacao || 0) / 100);

    const partes = [
        `brightness(${brilho.toFixed(3)})`,
        `contrast(${contraste.toFixed(3)})`,
        `saturate(${saturacao.toFixed(3)})`
    ];

    if (extra) partes.push(extra);
    return partes.join(' ');
}

/**
 * Aplica a temperatura de cor como uma leve camada quente/fria
 * (composite "soft-light", suporte em todos os navegadores atuais).
 */
export function aplicarTemperatura(ctx, largura, altura, temperatura) {
    if (!temperatura) return;

    const quente = temperatura > 0;
    const alpha = Math.min(Math.abs(temperatura) / 100, 1) * 0.55;

    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = quente ? '#ff9a3d' : '#4d9dff';
    ctx.fillRect(0, 0, largura, altura);
    ctx.restore();
}

/**
 * Nitidez por máscara de realce (diferença entre a imagem e uma
 * versão borrada). Roda só em pré-visualizações (limite de pixels).
 */
export function aplicarNitidez(canvas, intensidade, limite = 17_000_000) {
    if (!intensidade || intensidade <= 0) return;

    const { width: w, height: h } = canvas;
    if (!w || !h || w * h > limite) return;

    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.getImageData !== 'function') return;

    const original = ctx.getImageData(0, 0, w, h);

    const copia = document.createElement('canvas');
    copia.width = w;
    copia.height = h;
    const copiaCtx = copia.getContext('2d');
    if (!copiaCtx) return;

    try {
        copiaCtx.filter = `blur(${Math.max(0.4, intensidade / 55).toFixed(2)}px)`;
    } catch (e) {
        return; // sem suporte a filtro no canvas: nitidez fica de fora
    }
    copiaCtx.drawImage(canvas, 0, 0);

    const borrado = copiaCtx.getImageData(0, 0, w, h);
    const dados = original.data;
    const borradoDados = borrado.data;
    const forca = Math.min(intensidade / 100, 1) * 1.4;

    for (let i = 0; i < dados.length; i += 4) {
        for (let k = 0; k < 3; k += 1) {
            const valor = dados[i + k] + forca * (dados[i + k] - borradoDados[i + k]);
            dados[i + k] = valor < 0 ? 0 : valor > 255 ? 255 : valor;
        }
    }

    ctx.putImageData(original, 0, 0);
}

/** Retângulo com cantos arredondados (caminho, não preenche) */
export function desenharRoundedRect(ctx, x, y, largura, altura, raio) {
    const r = Math.max(0, Math.min(raio, largura / 2, altura / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + largura, y, x + largura, y + altura, r);
    ctx.arcTo(x + largura, y + altura, x, y + altura, r);
    ctx.arcTo(x, y + altura, x, y, r);
    ctx.arcTo(x, y, x + largura, y, r);
    ctx.closePath();
}

/** Coalescing de renderizações: várias chamadas no mesmo frame = 1 desenho */
export function criarAgendador(funcao) {
    let pendente = false;
    return function agendar() {
        if (pendente) return;
        pendente = true;
        requestAnimationFrame(() => {
            pendente = false;
            funcao();
        });
    };
}

// ---------- Exportação ----------

/**
 * Baixa um canvas como arquivo (PNG ou JPEG).
 * @returns {Promise<void>} resolve ao disparar o download, rejeita com
 *   mensagem em português pronta para exibir
 */
export function baixarCanvas(canvas, { formato = 'png', qualidade = 0.92, nome = 'imagem' } = {}) {
    return new Promise((resolve, reject) => {
        if (!canvas || !canvas.width || !canvas.height) {
            reject(new Error('Não há imagem para baixar.'));
            return;
        }

        const ehJpeg = formato === 'jpeg';
        const tipo = ehJpeg ? 'image/jpeg' : 'image/png';
        const extensao = ehJpeg ? 'jpg' : 'png';

        const concluir = (blob) => {
            if (!blob) {
                reject(new Error('Não foi possível gerar o arquivo. Tente uma imagem menor.'));
                return;
            }

            try {
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = `${nome}.${extensao}`;
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 5000);
                resolve();
            } catch (erro) {
                reject(new Error('O navegador bloqueou o download. Tente de novo.'));
            }
        };

        try {
            canvas.toBlob(concluir, tipo, ehJpeg ? qualidade : undefined);
        } catch (erro) {
            reject(new Error('Não foi possível gerar o arquivo. Tente uma imagem menor.'));
        }
    });
}
