/* ==========================================================
   CONVERSOR DE ARQUIVOS - Web Worker de processamento
   ==========================================================
   Tarefas pesadas rodam aqui (fora da thread da interface):
   - imagem-codificar  (OffscreenCanvas + gifenc)
   - zip-criar / zip-extrair (fflate)
   - planilha          (SheetJS)
   - audio-wav / audio-mp3 (PCM nativo / lamejs)
   - video             (FFmpeg.wasm single-thread)

   As bibliotecas são carregadas via importScripts SOMENTE quando
   a tarefa correspondente é executada, sempre de /lib/conversor
   (mesma origem do site, sem CDN). Nada é enviado para fora.
   ========================================================== */

'use strict';

const VERSAO = '21';
const carregados = new Set();

function carregarLib(nome) {
    if (carregados.has(nome)) return;
    const caminhos = {
        fflate: `../../../lib/conversor/fflate.js?v=${VERSAO}`,
        gifenc: `../../../lib/conversor/gifenc.global.js?v=${VERSAO}`,
        xlsx: `../../../lib/conversor/xlsx.full.min.js?v=${VERSAO}`,
        lamejs: `../../../lib/conversor/lame.min.js?v=${VERSAO}`
    };
    const caminho = caminhos[nome];
    if (!caminho) throw new Error(`Biblioteca desconhecida: ${nome}`);
    importScripts(caminho);
    carregados.add(nome);
}

function erroAmigavel(mensagem, codigo = 'erro') {
    const e = new Error(mensagem);
    e.amigavel = true;
    e.codigo = codigo;
    return e;
}

/* ==========================================================
   IMAGEM - codificação
   ========================================================== */

function flattenSobreBranco(pixels, largura, altura) {
    // Junta o canal alfa sobre branco (JPEG/BMP não têm transparência)
    const saida = new Uint8ClampedArray(pixels.length);
    for (let i = 0; i < pixels.length; i += 4) {
        const a = pixels[i + 3] / 255;
        saida[i] = Math.round(pixels[i] * a + 255 * (1 - a));
        saida[i + 1] = Math.round(pixels[i + 1] * a + 255 * (1 - a));
        saida[i + 2] = Math.round(pixels[i + 2] * a + 255 * (1 - a));
        saida[i + 3] = 255;
    }
    return saida;
}

function temTransparencia(pixels) {
    for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 255) return true;
    }
    return false;
}

function codificarBmp(pixels, largura, altura) {
    // BMP 24 bits, bottom-up, linhas alinhadas em 4 bytes
    const linhaBytes = largura * 3;
    const padding = (4 - (linhaBytes % 4)) % 4;
    const tamanhoImagem = (linhaBytes + padding) * altura;
    const tamanhoArquivo = 54 + tamanhoImagem;
    const buffer = new ArrayBuffer(tamanhoArquivo);
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);

    bytes[0] = 0x42; // 'B'
    bytes[1] = 0x4d; // 'M'
    view.setUint32(2, tamanhoArquivo, true);
    view.setUint32(10, 54, true); // offset dos pixels
    view.setUint32(14, 40, true); // BITMAPINFOHEADER
    view.setInt32(18, largura, true);
    view.setInt32(22, altura, true); // positivo = bottom-up
    view.setUint16(26, 1, true); // planos
    view.setUint16(28, 24, true); // bits por pixel
    view.setUint32(30, 0, true); // BI_RGB
    view.setUint32(34, tamanhoImagem, true);
    view.setInt32(38, 2835, true); // 72 dpi
    view.setInt32(42, 2835, true);

    let pos = 54;
    for (let y = altura - 1; y >= 0; y--) {
        let i = y * largura * 4;
        for (let x = 0; x < largura; x++) {
            bytes[pos++] = pixels[i + 2]; // B
            bytes[pos++] = pixels[i + 1]; // G
            bytes[pos++] = pixels[i]; // R
            i += 4;
        }
        pos += padding;
    }
    return new Blob([buffer], { type: 'image/bmp' });
}

function codificarGif(pixels, largura, altura, progresso) {
    carregarLib('gifenc');
    const Gifenc = self.Gifenc;
    if (!Gifenc) throw new Error('gifenc não carregou');

    progresso(20, 'Quantizando cores do GIF…');
    const temAlfa = temTransparencia(pixels);
    let palette;
    let index;
    let opcoesFrame;

    if (temAlfa) {
        palette = Gifenc.quantize(pixels, 256, {
            format: 'rgba4444',
            oneBitAlpha: true,
            clearAlpha: true,
            clearAlphaColor: 0,
            clearAlphaThreshold: 0
        });
        index = Gifenc.applyPalette(pixels, palette, 'rgba4444');
        const transparente = palette.findIndex((cor) => cor.length > 3 && cor[3] === 0);
        opcoesFrame = {
            palette,
            transparent: transparente >= 0,
            transparentIndex: transparente >= 0 ? transparente : 0
        };
    } else {
        palette = Gifenc.quantize(pixels, 256);
        index = Gifenc.applyPalette(pixels, palette);
        opcoesFrame = { palette };
    }

    progresso(75, 'Codificando GIF…');
    const gif = Gifenc.GIFEncoder();
    gif.writeFrame(index, largura, altura, opcoesFrame);
    gif.finish();
    const bytes = gif.bytes();
    return new Blob([bytes], { type: 'image/gif' });
}

async function tarefaImagem(dados, progresso) {
    const { largura, altura, pixels, formato, qualidade } = dados;
    const rgba = new Uint8ClampedArray(pixels);
    const mimes = {
        png: 'image/png',
        jpg: 'image/jpeg',
        webp: 'image/webp',
        avif: 'image/avif',
        bmp: 'image/bmp',
        gif: 'image/gif'
    };
    const mime = mimes[formato];
    if (!mime) throw erroAmigavel(`Formato de saída de imagem não suportado: ${formato}.`);

    // JPEG e BMP não suportam transparência: achata sobre branco
    const pixelsFinal = formato === 'jpg' || formato === 'bmp'
        ? flattenSobreBranco(rgba, largura, altura)
        : rgba;

    if (formato === 'bmp') {
        progresso(40, 'Codificando BMP…');
        return codificarBmp(pixelsFinal, largura, altura);
    }
    if (formato === 'gif') {
        return codificarGif(pixelsFinal, largura, altura, progresso);
    }

    if (typeof OffscreenCanvas === 'undefined') {
        throw erroAmigavel('OffscreenCanvas indisponível neste navegador.', 'sem-offscreen');
    }

    progresso(35, `Codificando ${formato.toUpperCase()}…`);
    const tela = new OffscreenCanvas(largura, altura);
    const ctx = tela.getContext('2d');
    if (!ctx) throw erroAmigavel('Não foi possível preparar a tela de codificação.');
    ctx.putImageData(new ImageData(pixelsFinal, largura, altura), 0, 0);

    const blob = await tela.convertToBlob({
        type: mime,
        quality: ['jpg', 'webp', 'avif'].includes(formato) ? qualidade : undefined
    });

    if (!blob || !blob.size) {
        throw erroAmigavel('O navegador não conseguiu gerar o arquivo de imagem.');
    }
    if (formato === 'avif' && blob.type !== 'image/avif') {
        throw erroAmigavel(
            'Este navegador não codifica AVIF (a API de canvas não gerou image/avif). Escolha PNG, JPEG, WebP, BMP ou GIF.',
            'avif-nao-suportado'
        );
    }
    if (formato === 'webp' && blob.type !== 'image/webp') {
        throw erroAmigavel(
            'Este navegador não codifica WebP. Escolha outro formato de saída.',
            'webp-nao-suportado'
        );
    }
    return blob;
}

/* ==========================================================
   ZIP - criar / extrair (fflate)
   ========================================================== */

function tarefaZipCriar(dados) {
    carregarLib('fflate');
    const fflate = self.fflate;
    const nivelPedido = Number(dados.nivel);
    const nivel = Number.isFinite(nivelPedido) ? Math.max(0, Math.min(9, Math.round(nivelPedido))) : 6;
    const entradas = {};
    for (const item of dados.arquivos) {
        const bytes = new Uint8Array(item.dados);
        entradas[item.nome] = [bytes, { level: nivel }];
    }
    return new Promise((resolve, reject) => {
        fflate.zip(entradas, { level: nivel }, (erro, resultado) => {
            if (erro) {
                reject(erroAmigavel('Não foi possível criar o ZIP. Verifique se os arquivos estão íntegros e dentro dos limites.'));
                return;
            }
            resolve(new Blob([resultado], { type: 'application/zip' }));
        });
    });
}

function tarefaZipExtrair(dados, progresso) {
    carregarLib('fflate');
    const fflate = self.fflate;
    const { maxDescompactado, maxArquivos } = dados.limites;
    const bytes = new Uint8Array(dados.dados);

    return new Promise((resolve, reject) => {
        let total = 0;
        let contagem = 0;
        let motivo = '';

        progresso(null, 'Lendo e descompactando ZIP…');
        try {
            fflate.unzip(
                bytes,
                {
                    filter(arquivo) {
                        const nome = String(arquivo.name || '');
                        if (nome.endsWith('/')) return false;
                        if (contagem + 1 > maxArquivos) {
                            motivo = `O ZIP contém mais de ${maxArquivos} arquivos, acima do limite de segurança.`;
                            return false;
                        }
                        if (arquivo.originalSize > maxDescompactado || total + arquivo.originalSize > maxDescompactado) {
                            motivo = `O conteúdo descompactado passa do limite de ${Math.round(maxDescompactado / (1024 * 1024))} MB.`;
                            return false;
                        }
                        contagem += 1;
                        total += arquivo.originalSize;
                        return true;
                    }
                },
                (erro, resultado) => {
                    if (motivo) {
                        reject(erroAmigavel(motivo, 'limite'));
                        return;
                    }
                    if (erro) {
                        const msg = String(erro.message || erro);
                        if (/encrypt|password/i.test(msg)) {
                            reject(erroAmigavel('Este ZIP está protegido por senha e não é suportado.', 'senha'));
                        } else {
                            reject(erroAmigavel('Não foi possível extrair o ZIP. Ele pode estar corrompido ou usar um método de compressão não suportado.'));
                        }
                        return;
                    }
                    const arquivos = [];
                    const transferir = [];
                    for (const [nome, conteudo] of Object.entries(resultado || {})) {
                        if (String(nome).endsWith('/')) continue;
                        let buffer;
                        if (conteudo.byteOffset === 0 && conteudo.byteLength === conteudo.buffer.byteLength) {
                            buffer = conteudo.buffer;
                        } else {
                            buffer = conteudo.slice().buffer;
                        }
                        arquivos.push({ nome, dados: buffer });
                        transferir.push(buffer);
                    }
                    resolve({ arquivos, transferir });
                }
            );
        } catch (e) {
            reject(erroAmigavel('Não foi possível extrair o ZIP. Ele pode estar corrompido ou não ser um ZIP válido.'));
        }
    });
}

/* ==========================================================
   PLANILHA - SheetJS
   ========================================================== */

function escaparHtml(texto) {
    return String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function planilhaParaHtml(aoa, comCabecalho) {
    const linhas = aoa.map((linha, indice) => {
        const tag = comCabecalho && indice === 0 ? 'th' : 'td';
        const celulas = linha
            .map((valor) => `<${tag}>${escaparHtml(valor)}</${tag}>`)
            .join('');
        return `<tr>${celulas}</tr>`;
    });
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>Planilha convertida</title>
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;margin:24px;color:#1f1b1a;background:#fff}
table{border-collapse:collapse;width:100%;font-size:14px}
th,td{border:1px solid #d8d0c8;padding:8px 10px;text-align:left;vertical-align:top;white-space:pre-wrap}
th{background:#f3ede8;font-weight:700}
tr:nth-child(even) td{background:#fbf8f5}
</style>
</head>
<body>
<table>
${linhas.join('\n')}
</table>
</body>
</html>`;
}

function jsonParaAoa(texto) {
    let dados;
    try {
        dados = JSON.parse(texto);
    } catch (e) {
        throw erroAmigavel('JSON inválido: não foi possível interpretar o arquivo. Verifique a sintaxe (aspas, vírgulas e chaves).', 'json');
    }
    if (!Array.isArray(dados)) {
        throw erroAmigavel('O JSON precisa ser uma lista (array) de objetos ou de listas para virar planilha.', 'json');
    }
    if (!dados.length) {
        throw erroAmigavel('O JSON está vazio: não há linhas para converter.', 'json');
    }
    if (dados.every((item) => Array.isArray(item))) {
        const largura = Math.max(...dados.map((l) => l.length));
        return dados.map((linha) => {
            const saida = [];
            for (let i = 0; i < largura; i++) saida.push(linha[i] ?? '');
            return saida;
        });
    }
    if (dados.every((item) => item && typeof item === 'object' && !Array.isArray(item))) {
        const chaves = [];
        for (const item of dados) {
            for (const chave of Object.keys(item)) {
                if (!chaves.includes(chave)) chaves.push(chave);
            }
        }
        const aoa = [chaves];
        for (const item of dados) {
            aoa.push(chaves.map((chave) => {
                const valor = item[chave];
                if (valor == null) return '';
                if (typeof valor === 'object') return JSON.stringify(valor);
                return valor;
            }));
        }
        return aoa;
    }
    return [['valor'], ...dados.map((item) => [item == null ? '' : typeof item === 'object' ? JSON.stringify(item) : item])];
}

function tarefaPlanilha(dados, progresso) {
    carregarLib('xlsx');
    const XLSX = self.XLSX;
    if (!XLSX) throw new Error('SheetJS não carregou');

    const { entrada, saida, opcoes = {} } = dados;
    const delimitadorEntrada = opcoes.delimitadorEntrada || 'auto';
    const delimitadorSaida = opcoes.delimitadorSaida || ';';
    const bom = opcoes.bom !== false;
    const cabecalho = opcoes.cabecalho !== false;

    progresso(null, 'Lendo planilha…');

    let wb;
    if (entrada === 'csv') {
        const texto = String(dados.texto ?? '');
        if (!texto.trim()) {
            throw erroAmigavel('O CSV está vazio: não há linhas para converter.');
        }
        try {
            const leitura = { type: 'string', raw: true };
            if (delimitadorEntrada !== 'auto') leitura.FS = delimitadorEntrada;
            wb = XLSX.read(texto, leitura);
        } catch (e) {
            throw erroAmigavel('Não foi possível interpretar o CSV. Verifique o delimitador escolhido e o conteúdo do arquivo.');
        }
    } else if (entrada === 'json') {
        const aoa = jsonParaAoa(String(dados.texto ?? ''));
        wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Dados');
    } else {
        try {
            wb = XLSX.read(new Uint8Array(dados.dados), { type: 'array' });
        } catch (e) {
            const msg = String(e && e.message ? e.message : e);
            if (/password|encrypt/i.test(msg)) {
                throw erroAmigavel('Esta planilha está protegida por senha e não é suportada.');
            }
            throw erroAmigavel(
                `Não foi possível ler a planilha ${entrada.toUpperCase()}. O arquivo pode estar corrompido, protegido por senha ou não ser um ${entrada.toUpperCase()} válido.`
            );
        }
    }

    if (!wb || !Array.isArray(wb.SheetNames) || !wb.SheetNames.length) {
        throw erroAmigavel('A planilha não contém nenhuma aba legível.');
    }

    const primeiraAba = wb.SheetNames[0];
    const ws = wb.Sheets[primeiraAba];
    if (!ws) throw erroAmigavel('A primeira aba da planilha está vazia ou ilegível.');

    progresso(null, `Gravando ${saida.toUpperCase()}…`);

    if (saida === 'csv') {
        let csv;
        try {
            csv = XLSX.utils.sheet_to_csv(ws, {
                FS: delimitadorSaida,
                blankrows: false,
                strip: true
            });
        } catch (e) {
            throw erroAmigavel('Não foi possível gerar o CSV a partir desta planilha.');
        }
        if (!csv.trim()) {
            throw erroAmigavel('A primeira aba está vazia: não há dados para exportar em CSV.');
        }
        if (!csv.endsWith('\n')) csv += '\n';
        const textoFinal = (bom ? '\uFEFF' : '') + csv;
        return new Blob([textoFinal], { type: 'text/csv;charset=utf-8' });
    }

    if (saida === 'json') {
        let dadosJson;
        try {
            const opcoesJson = { defval: '', raw: false, blankrows: false };
            // Com cabeçalho: primeira linha vira as chaves dos objetos.
            // Sem cabeçalho: matriz de arrays com todos os valores.
            if (!cabecalho) opcoesJson.header = 1;
            dadosJson = XLSX.utils.sheet_to_json(ws, opcoesJson);
        } catch (e) {
            throw erroAmigavel('Não foi possível converter a planilha em JSON.');
        }
        if (!dadosJson.length) {
            throw erroAmigavel('A primeira aba está vazia: não há dados para exportar em JSON.');
        }
        return new Blob([JSON.stringify(dadosJson, null, 2)], { type: 'application/json;charset=utf-8' });
    }

    if (saida === 'html') {
        let aoa;
        try {
            aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, blankrows: false });
        } catch (e) {
            throw erroAmigavel('Não foi possível montar a tabela HTML.');
        }
        if (!aoa.length) {
            throw erroAmigavel('A primeira aba está vazia: não há dados para exportar em HTML.');
        }
        const largura = Math.max(...aoa.map((l) => l.length));
        const normalizada = aoa.map((linha) => {
            const nova = [];
            for (let i = 0; i < largura; i++) nova.push(linha[i] ?? '');
            return nova;
        });
        return new Blob([planilhaParaHtml(normalizada, cabecalho)], { type: 'text/html;charset=utf-8' });
    }

    if (saida === 'xlsx' || saida === 'ods') {
        try {
            const bytes = XLSX.write(wb, {
                bookType: saida,
                type: 'array',
                compression: true
            });
            const mime = saida === 'xlsx'
                ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                : 'application/vnd.oasis.opendocument.spreadsheet';
            return new Blob([bytes], { type: mime });
        } catch (e) {
            throw erroAmigavel(`Não foi possível gravar a planilha em ${saida.toUpperCase()}.`);
        }
    }

    throw erroAmigavel(`Formato de saída de planilha não suportado: ${saida}.`);
}

/* ==========================================================
   ÁUDIO - WAV PCM / MP3 (lamejs)
   ========================================================== */

function floatParaInt16(amostras) {
    const saida = new Int16Array(amostras.length);
    for (let i = 0; i < amostras.length; i++) {
        let s = amostras[i];
        if (s > 1) s = 1;
        else if (s < -1) s = -1;
        saida[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    }
    return saida;
}

function tarefaAudioWav(dados, progresso) {
    const canais = dados.canais.map((buffer) => floatParaInt16(new Float32Array(buffer)));
    const numCanais = canais.length;
    const taxa = dados.taxa || 44100;
    const amostrasPorCanal = canais[0]?.length || 0;
    if (!amostrasPorCanal) throw erroAmigavel('O áudio não tem amostras para converter.');
    const totalAmostras = amostrasPorCanal * numCanais;
    const tamanhoDados = totalAmostras * 2;
    const buffer = new ArrayBuffer(44 + tamanhoDados);
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);

    const escreverTexto = (pos, texto) => {
        for (let i = 0; i < texto.length; i++) bytes[pos + i] = texto.charCodeAt(i);
    };

    escreverTexto(0, 'RIFF');
    view.setUint32(4, 36 + tamanhoDados, true);
    escreverTexto(8, 'WAVE');
    escreverTexto(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numCanais, true);
    view.setUint32(24, taxa, true);
    view.setUint32(28, taxa * numCanais * 2, true);
    view.setUint16(32, numCanais * 2, true);
    view.setUint16(34, 16, true);
    escreverTexto(36, 'data');
    view.setUint32(40, tamanhoDados, true);

    progresso(15, 'Montando WAV…');
    let pos = 44;
    const passo = Math.max(1, Math.floor(amostrasPorCanal / 40));
    let ultimoPercentual = 15;
    for (let i = 0; i < amostrasPorCanal; i++) {
        for (let c = 0; c < numCanais; c++) {
            view.setInt16(pos, canais[c][i], true);
            pos += 2;
        }
        if (i % passo === 0) {
            const percentual = 15 + Math.floor((i / amostrasPorCanal) * 80);
            if (percentual !== ultimoPercentual) {
                ultimoPercentual = percentual;
                progresso(percentual, 'Montando WAV…');
            }
        }
    }
    progresso(100, 'WAV pronto.');
    return new Blob([buffer], { type: 'audio/wav' });
}

function tarefaAudioMp3(dados, progresso) {
    carregarLib('lamejs');
    const lame = self.lamejs;
    if (!lame || !lame.Mp3Encoder) throw new Error('lamejs não carregou');

    const canais = dados.canais.map((buffer) => floatParaInt16(new Float32Array(buffer)));
    const numCanais = canais.length;
    const taxa = dados.taxa || 44100;
    const bitrate = Number(dados.bitrate) || 192;
    const amostras = canais[0]?.length || 0;
    if (!amostras) throw erroAmigavel('O áudio não tem amostras para converter.');
    if (![8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000].includes(taxa)) {
        throw erroAmigavel(`O MP3 não suporta a taxa de amostragem de ${taxa} Hz oferecida por este navegador.`, 'taxa');
    }

    const encoder = new lame.Mp3Encoder(numCanais, taxa, bitrate);
    const bloco = 1152;
    const pedacos = [];
    let totalBytes = 0;
    let ultimoPercentual = -1;

    progresso(0, 'Codificando MP3…');
    for (let i = 0; i < amostras; i += bloco) {
        const fim = Math.min(i + bloco, amostras);
        let pedaco;
        if (numCanais === 1) {
            pedaco = encoder.encodeBuffer(canais[0].subarray(i, fim));
        } else {
            pedaco = encoder.encodeBuffer(canais[0].subarray(i, fim), canais[1].subarray(i, fim));
        }
        if (pedaco && pedaco.length) {
            const copia = new Int8Array(pedaco.length);
            copia.set(pedaco);
            pedacos.push(copia);
            totalBytes += copia.length;
        }
        const percentual = Math.floor((fim / amostras) * 98);
        if (percentual !== ultimoPercentual) {
            ultimoPercentual = percentual;
            progresso(percentual, 'Codificando MP3…');
        }
    }
    const final = encoder.flush();
    if (final && final.length) {
        const copia = new Int8Array(final.length);
        copia.set(final);
        pedacos.push(copia);
        totalBytes += copia.length;
    }

    const saida = new Uint8Array(totalBytes);
    let pos = 0;
    for (const pedaco of pedacos) {
        saida.set(new Uint8Array(pedaco.buffer, pedaco.byteOffset, pedaco.byteLength), pos);
        pos += pedaco.length;
    }
    progresso(100, 'MP3 pronto.');
    return new Blob([saida], { type: 'audio/mpeg' });
}

/* ==========================================================
   VÍDEO - FFmpeg.wasm (single-thread, carregado sob demanda)
   ========================================================== */

async function tarefaVideo(dados, progresso) {
    const base = new URL('../../../lib/conversor/', self.location.href).href;
    const logs = [];
    const anotar = (texto) => {
        const msg = String(texto || '').trim();
        if (!msg) return;
        logs.push(msg);
        if (logs.length > 150) logs.shift();
    };

    progresso(null, 'Carregando FFmpeg.wasm (~31 MB) do próprio site…');
    importScripts(`../../../lib/conversor/ffmpeg-core.js?v=${VERSAO}`);
    if (typeof self.createFFmpegCore !== 'function') {
        throw erroAmigavel('Não foi possível carregar o FFmpeg local. Recarregue a página e tente novamente.');
    }

    const core = await self.createFFmpegCore({
        mainScriptUrlOrBlob: `${base}ffmpeg-core.js#${btoa(
            JSON.stringify({ wasmURL: `${base}ffmpeg-core.wasm`, workerURL: '' })
        )}`,
        logger: (msg) => anotar(msg && msg.message),
        progress: () => {
            /* o core single-thread não emite progresso confiável: a interface usa progresso indeterminado */
        }
    });
    // O prelúdio do core sobrescreve as opções logger/progress com no-ops;
    // é preciso registrá-los via setLogger/setProgress para receber os logs do FFmpeg.
    if (typeof core.setLogger === 'function') {
        core.setLogger((msg) => anotar(msg && msg.message));
    }

    const FS = core.FS;
    const entrada = `entrada.${dados.entrada}`;
    const saida = `saida.${dados.saida}`;
    const opcoes = dados.opcoes || {};

    progresso(null, 'Preparando o vídeo na memória…');
    FS.writeFile(entrada, new Uint8Array(dados.dados));

    let args;
    if (dados.saida === 'mp4') {
        const qualidades = {
            alta: { crf: '20', preset: 'fast' },
            equilibrada: { crf: '23', preset: 'veryfast' },
            compacta: { crf: '28', preset: 'ultrafast' }
        };
        const q = qualidades[opcoes.qualidade] || qualidades.equilibrada;
        args = [
            '-i', entrada,
            '-c:v', 'libx264',
            '-preset', q.preset,
            '-crf', q.crf,
            '-pix_fmt', 'yuv420p',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-movflags', 'faststart',
            saida
        ];
    } else if (dados.saida === 'webm') {
        const qualidades = {
            alta: { crf: '24', teto: '4M' },
            equilibrada: { crf: '32', teto: '2M' },
            compacta: { crf: '40', teto: '1M' }
        };
        const q = qualidades[opcoes.qualidade] || qualidades.equilibrada;
        args = [
            '-i', entrada,
            '-c:v', 'libvpx',
            '-crf', q.crf,
            '-b:v', q.teto,
            '-c:a', 'libvorbis',
            '-q:a', '4',
            saida
        ];
    } else if (dados.saida === 'mp3') {
        const bitrate = [128, 192, 256, 320].includes(Number(opcoes.bitrate))
            ? Number(opcoes.bitrate)
            : 192;
        args = [
            '-i', entrada,
            '-vn',
            '-c:a', 'libmp3lame',
            '-b:a', `${bitrate}k`,
            saida
        ];
    } else {
        throw erroAmigavel(`Formato de saída de vídeo não suportado: ${dados.saida}.`);
    }

    progresso(null, 'Convertendo com FFmpeg local… (pode demorar em vídeos longos)');
    const retorno = core.exec(...args);

    if (retorno !== 0) {
        const texto = logs.join('\n');
        if (/does not contain any stream|matches no streams|Output file .* does not contain any stream/i.test(texto)) {
            throw erroAmigavel('Este vídeo não tem faixa de áudio para extrair em MP3.', 'sem-audio');
        }
        if (/Decoder .* not found|Unknown decoder|no decoder|unsupported codec/i.test(texto)) {
            throw erroAmigavel(
                'O FFmpeg local não reconhece o codec deste vídeo. Tente convertê-lo antes em outro programa ou use outro arquivo.',
                'codec'
            );
        }
        if (/Invalid data found|moov atom not found|End of file/i.test(texto)) {
            throw erroAmigavel('O arquivo de vídeo parece estar corrompido ou incompleto.', 'corrompido');
        }
        throw erroAmigavel(
            'O FFmpeg não conseguiu converter este vídeo. O arquivo pode estar corrompido, usar um codec não suportado ou ser grande demais para a memória do navegador.',
            'ffmpeg'
        );
    }

    let bytes;
    try {
        bytes = FS.readFile(saida).slice();
    } catch (e) {
        throw erroAmigavel('O FFmpeg terminou sem gerar o arquivo de saída. Verifique se o vídeo tem faixa de áudio/vídeo válida.', 'sem-saida');
    }
    try {
        FS.unlink(entrada);
        FS.unlink(saida);
    } catch (e) {
        /* limpeza best-effort do MEMFS */
    }
    if (!bytes.length) {
        throw erroAmigavel('O FFmpeg gerou um arquivo vazio. O vídeo pode não ter o conteúdo esperado.', 'vazio');
    }

    const mimes = {
        mp4: 'video/mp4',
        webm: 'video/webm',
        mp3: 'audio/mpeg'
    };
    progresso(100, 'Vídeo pronto.');
    return new Blob([bytes], { type: mimes[dados.saida] || 'application/octet-stream' });
}

/* ==========================================================
   ROTEADOR DE MENSAGENS
   ========================================================== */

self.onmessage = async (evento) => {
    const { id, tarefa, dados } = evento.data || {};
    const progresso = (percentual, texto) => {
        self.postMessage({ id, tipo: 'progresso', percentual, texto });
    };

    try {
        let resultado;
        let transferir = [];

        if (tarefa === 'imagem-codificar') {
            resultado = await tarefaImagem(dados, progresso);
        } else if (tarefa === 'zip-criar') {
            resultado = await tarefaZipCriar(dados);
        } else if (tarefa === 'zip-extrair') {
            const saida = await tarefaZipExtrair(dados, progresso);
            resultado = { arquivos: saida.arquivos };
            transferir = saida.transferir;
        } else if (tarefa === 'planilha') {
            resultado = tarefaPlanilha(dados, progresso);
        } else if (tarefa === 'audio-wav') {
            resultado = tarefaAudioWav(dados, progresso);
        } else if (tarefa === 'audio-mp3') {
            resultado = tarefaAudioMp3(dados, progresso);
        } else if (tarefa === 'video') {
            resultado = await tarefaVideo(dados, progresso);
        } else {
            throw erroAmigavel(`Tarefa desconhecida: ${tarefa}`);
        }

        self.postMessage({ id, tipo: 'resultado', resultado }, transferir);
    } catch (erro) {
        self.postMessage({
            id,
            tipo: 'erro',
            erro: {
                mensagem: erro && erro.message ? erro.message : 'Falha no processamento local.',
                amigavel: Boolean(erro && erro.amigavel),
                codigo: (erro && erro.codigo) || 'erro'
            }
        });
    }
};
