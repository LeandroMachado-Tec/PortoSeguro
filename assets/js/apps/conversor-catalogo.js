/* ==========================================================
   CONVERSOR DE ARQUIVOS - catálogo de conversões
   ==========================================================
   Fonte única de verdade para:
   - categorias e formatos (nomes, extensões, apelidos de busca)
   - ferramentas realmente implementadas (pares entrada -> saída)
   - avisos de perda de qualidade / recursos
   - bibliotecas locais carregadas sob demanda

   Nada aqui acessa a rede, o DOM ou armazenamento: é só dado.
   ========================================================== */

/* ==========================================================
   1. CATEGORIAS
   ========================================================== */

export const CATEGORIAS = [
    { id: 'imagens', nome: 'Imagens', icone: '🖼️', descricao: 'PNG, JPEG, WebP, AVIF, BMP, GIF e SVG' },
    { id: 'audio', nome: 'Áudio', icone: '🎵', descricao: 'WAV, MP3, OGG, FLAC e M4A/AAC' },
    { id: 'video', nome: 'Vídeo', icone: '🎬', descricao: 'MP4, WebM, MOV, AVI e MKV' },
    { id: 'documentos', nome: 'Documentos e texto', icone: '📄', descricao: 'TXT, HTML, Markdown, PDF e DOCX' },
    { id: 'planilhas', nome: 'Planilhas e dados', icone: '📊', descricao: 'CSV, XLSX, ODS e JSON' },
    { id: 'compactacao', nome: 'Compactação', icone: '🗜️', descricao: 'Criar e extrair ZIP' },
    { id: 'outros', nome: 'Outros', icone: '✨', descricao: 'Base64 e utilitários de texto' }
];

export const MAPA_CATEGORIAS = Object.fromEntries(
    CATEGORIAS.map((c) => [c.id, c])
);

/* ==========================================================
   2. FORMATOS
   ========================================================== */

export const FORMATOS = {
    // ----- Imagens -----
    png: { rotulo: 'PNG', ext: 'png', aceita: ['.png'], aliases: ['png', 'imagem png'] },
    jpg: { rotulo: 'JPEG', ext: 'jpg', aceita: ['.jpg', '.jpeg'], aliases: ['jpg', 'jpeg', 'imagem jpeg'] },
    webp: { rotulo: 'WebP', ext: 'webp', aceita: ['.webp'], aliases: ['webp', 'imagem webp'] },
    avif: { rotulo: 'AVIF', ext: 'avif', aceita: ['.avif'], aliases: ['avif', 'imagem avif'] },
    bmp: { rotulo: 'BMP', ext: 'bmp', aceita: ['.bmp'], aliases: ['bmp', 'bitmap'] },
    gif: { rotulo: 'GIF', ext: 'gif', aceita: ['.gif'], aliases: ['gif', 'imagem gif'] },
    svg: { rotulo: 'SVG', ext: 'svg', aceita: ['.svg'], aliases: ['svg', 'vetor', 'imagem svg'] },

    // ----- Áudio -----
    wav: { rotulo: 'WAV', ext: 'wav', aceita: ['.wav'], aliases: ['wav', 'wave', 'audio wav'] },
    mp3: { rotulo: 'MP3', ext: 'mp3', aceita: ['.mp3'], aliases: ['mp3', 'audio mp3'] },
    ogg: { rotulo: 'OGG', ext: 'ogg', aceita: ['.ogg', '.oga'], aliases: ['ogg', 'vorbis', 'audio ogg'] },
    flac: { rotulo: 'FLAC', ext: 'flac', aceita: ['.flac'], aliases: ['flac', 'audio flac'] },
    m4a: { rotulo: 'M4A/AAC', ext: 'm4a', aceita: ['.m4a', '.aac'], aliases: ['m4a', 'aac', 'mp4 audio', 'audio m4a'] },

    // ----- Vídeo -----
    mp4: { rotulo: 'MP4', ext: 'mp4', aceita: ['.mp4', '.m4v'], aliases: ['mp4', 'video mp4'] },
    webm: { rotulo: 'WebM', ext: 'webm', aceita: ['.webm'], aliases: ['webm', 'video webm'] },
    mov: { rotulo: 'MOV', ext: 'mov', aceita: ['.mov'], aliases: ['mov', 'quicktime', 'video mov'] },
    avi: { rotulo: 'AVI', ext: 'avi', aceita: ['.avi'], aliases: ['avi', 'video avi'] },
    mkv: { rotulo: 'MKV', ext: 'mkv', aceita: ['.mkv'], aliases: ['mkv', 'matroska', 'video mkv'] },

    // ----- Documentos e texto -----
    txt: { rotulo: 'TXT', ext: 'txt', aceita: ['.txt'], aliases: ['txt', 'texto', 'texto puro', 'text'] },
    html: { rotulo: 'HTML', ext: 'html', aceita: ['.html', '.htm'], aliases: ['html', 'htm', 'pagina web'] },
    md: { rotulo: 'Markdown', ext: 'md', aceita: ['.md', '.markdown'], aliases: ['md', 'markdown'] },
    pdf: { rotulo: 'PDF', ext: 'pdf', aceita: ['.pdf'], aliases: ['pdf'] },
    docx: { rotulo: 'DOCX', ext: 'docx', aceita: ['.docx'], aliases: ['docx', 'word', 'documento word'] },

    // ----- Planilhas e dados -----
    csv: { rotulo: 'CSV', ext: 'csv', aceita: ['.csv'], aliases: ['csv', 'planilha csv', 'tabela'] },
    xlsx: { rotulo: 'XLSX', ext: 'xlsx', aceita: ['.xlsx'], aliases: ['xlsx', 'excel', 'planilha excel'] },
    ods: { rotulo: 'ODS', ext: 'ods', aceita: ['.ods'], aliases: ['ods', 'libreoffice', 'openoffice', 'planilha ods'] },
    json: { rotulo: 'JSON', ext: 'json', aceita: ['.json'], aliases: ['json', 'dados'] },

    // ----- Compactação -----
    zip: { rotulo: 'ZIP', ext: 'zip', aceita: ['.zip'], aliases: ['zip', 'compactado', 'arquivo zip'] },
    varios: { rotulo: 'Vários arquivos', ext: '', aceita: [], aliases: ['varios', 'varios arquivos', 'qualquer arquivo', 'arquivos'] },
    arquivos: { rotulo: 'Arquivos extraídos', ext: '', aceita: [], aliases: ['arquivos', 'extraidos', 'descompactar', 'extrair'] },

    // ----- Outros -----
    base64: { rotulo: 'Base64 (texto)', ext: 'txt', aceita: ['.txt', '.b64', '.base64'], aliases: ['base64', 'b64', 'codificado'] }
};

export const FORMATOS_IMAGEM = ['png', 'jpg', 'webp', 'avif', 'bmp', 'gif', 'svg'];
export const FORMATOS_AUDIO = ['wav', 'mp3', 'ogg', 'flac', 'm4a'];
export const FORMATOS_VIDEO = ['mp4', 'webm', 'mov', 'avi', 'mkv'];

/* ==========================================================
   3. RECURSOS LOCAIS (bibliotecas servidas pelo próprio site)
   ==========================================================
   Tamanhos aproximados dos arquivos em lib/conversor/.
   Todas são carregadas sob demanda, só quando a ferramenta usa.
   ========================================================== */

export const RECURSOS = {
    fflate: { nome: 'fflate (ZIP)', tamanho: '33 KB', arquivos: ['fflate.js'] },
    gifenc: { nome: 'gifenc (GIF)', tamanho: '9 KB', arquivos: ['gifenc.global.js'] },
    lamejs: { nome: 'lamejs (MP3)', tamanho: '152 KB', arquivos: ['lame.min.js'] },
    pdfjs: { nome: 'PDF.js', tamanho: '1,4 MB', arquivos: ['pdf.min.js', 'pdf.worker.min.js'] },
    mammoth: { nome: 'Mammoth (DOCX)', tamanho: '627 KB', arquivos: ['mammoth.browser.min.js'] },
    jspdf: { nome: 'jsPDF', tamanho: '356 KB', arquivos: ['jspdf.umd.min.js'] },
    html2canvas: { nome: 'html2canvas', tamanho: '194 KB', arquivos: ['html2canvas.min.js'] },
    marked: { nome: 'marked (Markdown)', tamanho: '35 KB', arquivos: ['marked.min.js'] },
    turndown: { nome: 'Turndown (HTML para Markdown)', tamanho: '26 KB', arquivos: ['turndown.js'] },
    xlsx: { nome: 'SheetJS (planilhas)', tamanho: '861 KB', arquivos: ['xlsx.full.min.js'] },
    ffmpeg: { nome: 'FFmpeg.wasm (vídeo, single-thread)', tamanho: '31 MB', arquivos: ['ffmpeg-core.js', 'ffmpeg-core.wasm'] }
};

/* ==========================================================
   4. LIMITES DE TAMANHO (avisados na interface)
   ========================================================== */

export const LIMITES = {
    imagem: { maxArquivo: 30 * 1024 * 1024, maxMegapixels: 50 },
    audio: { maxArquivo: 40 * 1024 * 1024, maxDuracaoSegundos: 600 },
    video: { maxArquivo: 150 * 1024 * 1024 },
    documento: { maxArquivo: 50 * 1024 * 1024 },
    planilha: { maxArquivo: 50 * 1024 * 1024 },
    outros: { maxArquivo: 10 * 1024 * 1024 },
    zipCriar: { maxTotal: 200 * 1024 * 1024, maxArquivos: 50 },
    zipExtrair: { maxArquivo: 100 * 1024 * 1024, maxDescompactado: 300 * 1024 * 1024, maxArquivos: 2000 }
};

/* ==========================================================
   5. AVISOS POR CONVERSÃO (entrada -> saída escolhida)
   ========================================================== */

function rotulo(chave) {
    return FORMATOS[chave]?.rotulo || chave;
}

function avisosImagem(entrada, saida) {
    const avisos = [];
    const nSaida = rotulo(saida);
    if (entrada === 'gif') {
        avisos.push('GIF animado: somente o primeiro quadro é usado.');
    }
    if (entrada === 'svg') {
        avisos.push('SVG é rasterizado; fontes e imagens externas não são carregadas e animações não são preservadas.');
    }
    if (entrada === 'avif' && saida !== 'avif') {
        avisos.push('AVIF é decodificado pelo navegador; o resultado é uma imagem rasterizada comum.');
    }
    if (saida === 'jpg' || saida === 'bmp') {
        avisos.push(`Transparência não é suportada em ${nSaida}: as áreas transparentes recebem fundo branco.`);
    }
    if (saida === 'gif') {
        avisos.push('GIF de saída é estático, com até 256 cores e transparência de 1 bit.');
    }
    if (saida === 'jpg' || saida === 'webp' || saida === 'avif') {
        avisos.push('A qualidade escolhida controla a compressão com perdas.');
    }
    if (saida === 'png') {
        avisos.push('PNG usa compressão sem perdas e preserva transparência; o arquivo pode ficar maior.');
    }
    avisos.push('Metadados (EXIF, GPS, perfil de cor etc.) não são copiados para o arquivo gerado.');
    return avisos;
}

function avisosAudio(entrada, saida) {
    const avisos = [
        'O áudio é decodificado pelo navegador e regravado em 44,1 kHz (ou na taxa suportada pelo navegador); canais acima de 2 são descartados.',
        'A decodificação depende do suporte do navegador ao formato de entrada. Limites: arquivos de até 40 MB e 10 minutos.'
    ];
    if (saida === 'mp3') {
        avisos.push('MP3 usa compressão com perdas — o bitrate escolhido afeta qualidade e tamanho.');
    } else {
        avisos.push('WAV gerado é PCM de 16 bits sem compressão (arquivo maior).');
    }
    return avisos;
}

function avisosVideo(entrada, saida) {
    const avisos = [
        'Vídeo usa o FFmpeg.wasm (~31 MB) carregado sob demanda do próprio site (nada vem de terceiros); a conversão pode demorar e oferece cancelamento.',
        'A conversão recodifica o vídeo com compressão com perdas; a qualidade final depende do arquivo original. Limite: 150 MB.',
        'O processamento roda em thread única e o progresso é indeterminado (o FFmpeg local não informa porcentagem confiável); em arquivos longos a memória do navegador pode ser insuficiente.'
    ];
    if (saida === 'mp3') {
        avisos.push('MP3 extrai apenas a faixa de áudio (o vídeo é descartado).');
    }
    return avisos;
}

function avisosDocumento(entrada, saida) {
    const av = [];
    if (entrada === 'pdf') {
        av.push(`PDF para ${rotulo(saida)} faz extração de texto: o resultado não preserva layout, colunas, imagens ou fontes.`);
        av.push('PDF protegido por senha ou com texto em imagem (digitalizado) não é suportado.');
        av.push('O PDF original não é alterado.');
    }
    if (saida === 'docx') {
        if (entrada === 'pdf') {
            av.push('O DOCX gerado contém apenas o texto extraído, com quebras de página simples — sem imagens, tabelas ou formatação original.');
        } else if (entrada === 'txt') {
            av.push('Cada linha do TXT vira um parágrafo do DOCX; cores, fontes e imagens não existem no texto puro.');
        } else {
            av.push('O DOCX gerado preserva títulos, parágrafos, listas e links como formatação básica; imagens e layout não são preservados.');
        }
        av.push('O DOCX é criado localmente (OOXML + fflate) e não é compatível com o formato antigo .doc.');
    }
    if (saida === 'docx' && (entrada === 'html' || entrada === 'md')) {
        av.push('No DOCX, tabelas viram texto simples separado por "|" e imagens são descartadas; títulos, parágrafos, listas e links são preservados como formatação básica.');
    }
    if (saida === 'pdf') {
        if (entrada === 'txt') {
            av.push('O PDF é gerado com texto vetorial selecionável (jsPDF, fonte Helvetica), com quebras de linha e de página automáticas. Formatação rica não existe no TXT.');
            av.push('A fonte Helvetica usa codificação Latin-1: caracteres fora do Latin-1 (emojis, cirílico, japonês etc.) podem aparecer como "?" no PDF.');
        } else {
            av.push('O PDF é montado com html2canvas + jsPDF: as páginas são imagens (texto não pesquisável) e o layout é uma aproximação do HTML intermediário.');
            if (entrada === 'docx') {
                av.push('DOCX é lido pelo Mammoth (títulos, parágrafos, listas, tabelas e imagens básicas); caixas de texto, colunas e quebras avançadas podem variar. Quebras de página podem cortar elementos grandes.');
            } else if (entrada === 'html') {
                av.push('HTML externo não é carregado: scripts, estilos inline e imagens por URL são removidos; apenas imagens em data: são mantidas. O PDF usa o estilo simplificado do conversor.');
            } else if (entrada === 'md') {
                av.push('Markdown é interpretado com regras GFM (tabelas, listas, código); HTML embutido é sanitizado e o PDF usa o estilo simplificado do conversor.');
            }
        }
    }
    if (entrada === 'docx' && saida === 'html') {
        av.push('O HTML gerado é uma aproximação sem o CSS original do Word e inclui CSP própria para não carregar recursos externos.');
    }
    if (entrada === 'docx' && (saida === 'txt' || saida === 'md')) {
        av.push('O resultado é extração de texto/estrutura do DOCX: imagens e formatação avançada são descartadas.');
    }
    if (entrada === 'html' && (saida === 'txt' || saida === 'md')) {
        av.push('Scripts, estilos e tags perigosas são removidos antes da extração; o CSS original não é preservado.');
    }
    if (entrada === 'html' && saida === 'txt') {
        av.push('A extração preserva títulos, listas e quebras de linha básicas, em texto simples.');
    }
    if (entrada === 'md' && saida === 'html') {
        av.push('O HTML gerado tem estilo próprio, não carrega recursos externos e inclui CSP restritiva.');
    }
    if (entrada === 'md' && saida === 'txt') {
        av.push('A saída é o texto renderizado do Markdown, sem marcações de título, negrito ou links.');
    }
    if (entrada === 'txt' && saida === 'html') {
        av.push('O texto é escapado e exibido com as quebras de linha preservadas em um HTML com estilo próprio.');
    }
    if (saida === 'md') {
        av.push('A conversão para Markdown gera títulos, listas, links e tabelas em sintaxe Markdown; imagens e estilos são descartados.');
    }
    return av;
}

function avisosPlanilha(entrada, saida) {
    const av = ['Fórmulas não são recalculadas: valores em cache são usados.'];
    if (saida === 'csv') {
        av.push('CSV usa apenas a primeira aba; formatação, fórmulas e as demais abas são perdidas.');
        av.push('O delimitador e o BOM UTF-8 podem ser ajustados nas opções.');
    } else if (saida === 'json') {
        av.push('JSON usa apenas a primeira aba; valores são exportados como texto formatado, sem fórmulas nem estilos.');
    } else if (saida === 'html') {
        av.push('HTML é uma tabela estática da primeira aba, sem estilos ou fórmulas originais.');
    } else if (saida === 'ods') {
        av.push('ODS preserva valores e abas básicas; formatação avançada, gráficos, macros e alguns recursos do Excel podem ser perdidos.');
    } else if (saida === 'xlsx') {
        av.push('XLSX preserva valores e abas básicas; formatação avançada e recursos específicos do ODS podem ser perdidos.');
    }
    if (entrada === 'csv') {
        av.push('Delimitador (vírgula, ponto e vírgula ou tabulação) e codificação podem ser ajustados nas opções.');
    }
    if (entrada === 'json') {
        av.push('O JSON deve ser uma lista de objetos (chaves viram cabeçalhos) ou uma lista de listas.');
    }
    return av;
}

/* ==========================================================
   6. CONSTRUÇÃO DAS FERRAMENTAS
   ========================================================== */

function ferramenta(base) {
    return {
        multiplo: false,
        avisos: [],
        recursos: [],
        palavrasChave: [],
        ...base
    };
}

function ferramentasImagem() {
    const lista = [];
    for (const entrada of FORMATOS_IMAGEM) {
        for (const saida of ['png', 'jpg', 'webp', 'avif', 'bmp', 'gif']) {
            if (entrada === saida) continue;
            const nEntrada = rotulo(entrada);
            const nSaida = rotulo(saida);
            lista.push(ferramenta({
                id: `${entrada}-para-${saida}`,
                nome: `${nEntrada} para ${nSaida}`,
                categoria: 'imagens',
                motor: 'imagem',
                entrada,
                saida,
                descricao: `Converta ${nEntrada} em ${nSaida} no navegador, com redimensionamento opcional${
                    ['jpg', 'webp', 'avif'].includes(saida) ? ' e ajuste de qualidade' : ''
                }.`,
                avisos: avisosImagem(entrada, saida),
                recursos: saida === 'gif' ? ['gifenc'] : [],
                palavrasChave: ['imagem', 'foto', 'figura', 'converter imagem']
            }));
        }
    }
    return lista;
}

function ferramentasAudio() {
    const lista = [];
    for (const entrada of FORMATOS_AUDIO) {
        for (const saida of ['mp3', 'wav']) {
            if (entrada === saida) continue;
            const nEntrada = rotulo(entrada);
            const nSaida = rotulo(saida);
            lista.push(ferramenta({
                id: `${entrada}-para-${saida}`,
                nome: `${nEntrada} para ${nSaida}`,
                categoria: 'audio',
                motor: 'audio',
                entrada,
                saida,
                descricao: `Converta ${nEntrada} em ${nSaida} localmente${
                    saida === 'mp3' ? ', escolhendo o bitrate' : ''
                }.`,
                avisos: avisosAudio(entrada, saida),
                recursos: saida === 'mp3' ? ['lamejs'] : [],
                palavrasChave: ['audio', 'som', 'musica', 'converter audio']
            }));
        }
    }
    return lista;
}

function ferramentasVideo() {
    const lista = [];
    for (const entrada of FORMATOS_VIDEO) {
        for (const saida of ['mp4', 'webm', 'mp3']) {
            if (entrada === saida) continue;
            const nEntrada = rotulo(entrada);
            const nSaida = rotulo(saida);
            lista.push(ferramenta({
                id: `${entrada}-para-${saida}`,
                nome: `${nEntrada} para ${nSaida}`,
                categoria: 'video',
                motor: 'video',
                entrada,
                saida,
                descricao: `Converta ${nEntrada} em ${nSaida} no navegador com FFmpeg.wasm local${saida === 'mp3' ? ', extraindo o áudio' : ''}.`,
                avisos: avisosVideo(entrada, saida),
                recursos: ['ffmpeg'],
                palavrasChave: ['video', 'filme', 'converter video', 'ffmpeg']
            }));
        }
    }
    return lista;
}

function ferramentasDocumento() {
    const saidas = {
        txt: ['html', 'pdf', 'docx'],
        html: ['txt', 'md', 'pdf', 'docx'],
        md: ['html', 'txt', 'pdf', 'docx'],
        docx: ['pdf', 'html', 'txt', 'md'],
        pdf: ['docx', 'txt']
    };

    const recursosPor = (entrada, saida) => {
        const rec = new Set();
        if (entrada === 'pdf') rec.add('pdfjs');
        if (entrada === 'docx') rec.add('mammoth');
        if (entrada === 'md') rec.add('marked');
        if (saida === 'md') rec.add('turndown');
        if (saida === 'docx') rec.add('fflate');
        if (saida === 'pdf') {
            rec.add('jspdf');
            if (entrada !== 'txt') rec.add('html2canvas');
        }
        return [...rec];
    };

    const palavras = {
        txt: ['texto', 'documento', 'texto puro'],
        html: ['html', 'pagina web', 'documento'],
        md: ['markdown', 'documento'],
        docx: ['word', 'documento', 'texto'],
        pdf: ['pdf', 'documento']
    };

    const lista = [];
    for (const entrada of Object.keys(saidas)) {
        for (const saida of saidas[entrada]) {
            lista.push(ferramenta({
                id: `${entrada}-para-${saida}`,
                nome: `${rotulo(entrada)} para ${rotulo(saida)}`,
                categoria: 'documentos',
                motor: 'texto',
                entrada,
                saida,
                descricao: `Converta ${rotulo(entrada)} em ${rotulo(saida)} localmente${
                    entrada === 'pdf' && saida === 'docx' ? ' (extração de texto, sem layout)' : ''
                }.`,
                avisos: avisosDocumento(entrada, saida),
                recursos: recursosPor(entrada, saida),
                palavrasChave: [...palavras[entrada], ...palavras[saida], 'converter documento']
            }));
        }
    }
    return lista;
}

function ferramentasPlanilha() {
    const saidas = {
        xlsx: ['csv', 'ods', 'json', 'html'],
        ods: ['csv', 'xlsx', 'json', 'html'],
        csv: ['xlsx', 'ods', 'json', 'html'],
        json: ['csv', 'xlsx', 'ods']
    };

    const palavras = {
        xlsx: ['excel', 'planilha'],
        ods: ['libreoffice', 'openoffice', 'planilha'],
        csv: ['csv', 'planilha', 'tabela'],
        json: ['json', 'dados']
    };

    const lista = [];
    for (const entrada of Object.keys(saidas)) {
        for (const saida of saidas[entrada]) {
            lista.push(ferramenta({
                id: `${entrada}-para-${saida}`,
                nome: `${rotulo(entrada)} para ${rotulo(saida)}`,
                categoria: 'planilhas',
                motor: 'planilha',
                entrada,
                saida,
                descricao: `Converta ${rotulo(entrada)} em ${rotulo(saida)} localmente, com opções de delimitador, codificação e cabeçalhos.`,
                avisos: avisosPlanilha(entrada, saida),
                recursos: ['xlsx'],
                palavrasChave: [
                    ...(palavras[entrada] || [rotulo(entrada)]),
                    ...(palavras[saida] || [rotulo(saida)]),
                    'planilha',
                    'tabela',
                    'dados'
                ]
            }));
        }
    }
    return lista;
}

function ferramentasZip() {
    return [
        ferramenta({
            id: 'criar-zip',
            nome: 'Criar ZIP (compactar arquivos)',
            categoria: 'compactacao',
            motor: 'zip',
            entrada: 'varios',
            saida: 'zip',
            multiplo: true,
            descricao: 'Compacte vários arquivos em um único ZIP, com nível de compressão ajustável.',
            avisos: [
                'Os arquivos são lidos e compactados apenas na memória; nada é enviado nem executado.',
                'Arquivos já compactados (JPG, MP4, ZIP etc.) costumam encolher pouco.',
                'Limites: até 50 arquivos e 200 MB no total.'
            ],
            recursos: ['fflate'],
            palavrasChave: ['zip', 'compactar', 'comprimir', 'arquivar', 'criar zip']
        }),
        ferramenta({
            id: 'extrair-zip',
            nome: 'Extrair ZIP (descompactar)',
            categoria: 'compactacao',
            motor: 'zip',
            entrada: 'zip',
            saida: 'arquivos',
            descricao: 'Descompacte um ZIP e baixe os arquivos extraídos individualmente.',
            avisos: [
                'Os arquivos extraídos ficam apenas na memória e não são executados automaticamente.',
                'ZIPs protegidos por senha ou com métodos exóticos não são suportados.',
                'Nomes são sanitizados (sem caminhos absolutos ou ".."). Limites: 100 MB compactados, 300 MB descompactados e 2.000 arquivos.'
            ],
            recursos: ['fflate'],
            palavrasChave: ['zip', 'extrair', 'descompactar', 'unzip', 'abrir zip']
        })
    ];
}

function ferramentasOutros() {
    return [
        ferramenta({
            id: 'txt-para-base64',
            nome: 'Texto para Base64',
            categoria: 'outros',
            motor: 'outros',
            entrada: 'txt',
            saida: 'base64',
            descricao: 'Codifique um arquivo de texto em Base64 (UTF-8), seguro para copiar e colar.',
            avisos: [
                'A saída é um arquivo .txt contendo o texto em Base64; o arquivo original não é alterado.',
                'Base64 não é criptografia: qualquer pessoa pode decodificar.'
            ],
            recursos: [],
            palavrasChave: ['base64', 'codificar', 'codificar texto', 'b64']
        }),
        ferramenta({
            id: 'base64-para-txt',
            nome: 'Base64 para texto',
            categoria: 'outros',
            motor: 'outros',
            entrada: 'base64',
            saida: 'txt',
            descricao: 'Decodifique um texto em Base64 e salve o resultado como texto UTF-8.',
            avisos: [
                'O conteúdo decodificado é interpretado como texto UTF-8; bytes inválidos geram erro.',
                'Só decodifique dados de origem conhecida.'
            ],
            recursos: [],
            palavrasChave: ['base64', 'decodificar', 'decodificar texto', 'b64']
        })
    ];
}

/* ==========================================================
   7. CATÁLOGO FINAL (com capacidades do navegador)
   ========================================================== */

/**
 * Monta a lista de ferramentas disponíveis conforme as capacidades
 * detectadas no navegador (nada é prometido sem suporte real).
 *
 * @param {{avifEncode?: boolean, video?: boolean}} capacidades
 */
export function construirCatalogo(capacidades = {}) {
    const caps = { avifEncode: false, video: false, ...capacidades };
    const todas = [
        ...ferramentasImagem(),
        ...ferramentasAudio(),
        ...ferramentasDocumento(),
        ...ferramentasPlanilha(),
        ...ferramentasZip(),
        ...ferramentasOutros()
    ];

    // AVIF como SAÍDA só entra se o navegador realmente codificar AVIF
    const filtradas = todas.filter((f) => f.saida !== 'avif' || caps.avifEncode);

    if (caps.video) {
        const pos = filtradas.findIndex((f) => f.categoria === 'planilhas');
        filtradas.splice(pos < 0 ? filtradas.length : pos, 0, ...ferramentasVideo());
    }

    return filtradas;
}

/* ==========================================================
   8. BUSCA (sem acento e sem diferenciar maiúsculas)
   ========================================================== */

export function normalizarTexto(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function textoDeBusca(ferramenta) {
    const partes = [
        ferramenta.id.replace(/-/g, ' '),
        ferramenta.nome,
        MAPA_CATEGORIAS[ferramenta.categoria]?.nome || ferramenta.categoria,
        MAPA_CATEGORIAS[ferramenta.categoria]?.id || '',
        ...(ferramenta.palavrasChave || []),
        ...(FORMATOS[ferramenta.entrada]?.aliases || []),
        ...(FORMATOS[ferramenta.saida]?.aliases || []),
        rotulo(ferramenta.entrada),
        rotulo(ferramenta.saida),
        'converter conversao'
    ];
    return normalizarTexto(partes.join(' '));
}

/**
 * A consulta é dividida em palavras: todas precisam aparecer no texto
 * de busca da ferramenta (nome, categoria, formatos de entrada/saída e apelidos).
 */
export function ferramentaCorresponde(ferramenta, consulta) {
    const alvo = normalizarTexto(consulta);
    if (!alvo) return true;
    const texto = textoDeBusca(ferramenta);
    return alvo.split(' ').every((palavra) => texto.includes(palavra));
}

export function filtrarFerramentas(ferramentas, { consulta = '', categoria = 'todas' } = {}) {
    const alvo = normalizarTexto(consulta);
    return ferramentas.filter((f) => {
        if (categoria !== 'todas' && f.categoria !== categoria) return false;
        if (!alvo) return true;
        const texto = textoDeBusca(f);
        return alvo.split(' ').every((palavra) => texto.includes(palavra));
    });
}

/* ==========================================================
   9. AJUDANTES DE APRESENTAÇÃO
   ========================================================== */

export function rotuloFormato(chave) {
    return FORMATOS[chave]?.rotulo || chave || '';
}

export function aceitarEntrada(ferramenta) {
    const formato = FORMATOS[ferramenta.entrada];
    return formato?.aceita?.length ? formato.aceita.join(',') : '';
}

export function limitesDaFerramenta(ferramenta) {
    if (ferramenta.motor === 'zip') {
        return ferramenta.id === 'criar-zip' ? LIMITES.zipCriar : LIMITES.zipExtrair;
    }
    return LIMITES[ferramenta.motor] || LIMITES.outros;
}

/**
 * Saídas compatíveis com o formato de entrada da ferramenta (inclui a
 * saída padrão da ferramenta). A saída AVIF já vem filtrada pelo catálogo.
 */
export function saidasCompativeis(ferramenta, ferramentas) {
    if (ferramenta.motor === 'zip') return [ferramenta.saida];
    const doMesmoMotor = ferramentas.filter(
        (f) => f.motor === ferramenta.motor && f.entrada === ferramenta.entrada
    );
    const unicas = [];
    for (const f of doMesmoMotor) {
        if (!unicas.includes(f.saida)) unicas.push(f.saida);
    }
    if (!unicas.includes(ferramenta.saida)) unicas.unshift(ferramenta.saida);
    return unicas;
}

/**
 * Recursos (bibliotecas locais) usados por uma ferramenta + saída escolhida.
 */
export function recursosDaConversao(ferramenta, saida = ferramenta.saida) {
    const rec = new Set(ferramenta.recursos || []);
    if (ferramenta.motor === 'texto') {
        if (ferramenta.entrada === 'pdf') rec.add('pdfjs');
        if (ferramenta.entrada === 'docx') rec.add('mammoth');
        if (ferramenta.entrada === 'md') rec.add('marked');
        if (saida === 'md') rec.add('turndown');
        if (saida === 'docx') rec.add('fflate');
        if (saida === 'pdf') {
            rec.add('jspdf');
            if (ferramenta.entrada !== 'txt') rec.add('html2canvas');
        }
    }
    if (ferramenta.motor === 'imagem' && saida === 'gif') rec.add('gifenc');
    if (ferramenta.motor === 'audio' && saida === 'mp3') rec.add('lamejs');
    if (ferramenta.motor === 'planilha') rec.add('xlsx');
    if (ferramenta.motor === 'zip') rec.add('fflate');
    return [...rec];
}

/**
 * Avisos completos para a combinação ferramenta + saída escolhida.
 */
export function avisosDaConversao(ferramenta, saida = ferramenta.saida) {
    switch (ferramenta.motor) {
        case 'imagem':
            return avisosImagem(ferramenta.entrada, saida);
        case 'audio':
            return avisosAudio(ferramenta.entrada, saida);
        case 'video':
            return avisosVideo(ferramenta.entrada, saida);
        case 'texto':
            return avisosDocumento(ferramenta.entrada, saida);
        case 'planilha':
            return avisosPlanilha(ferramenta.entrada, saida);
        default:
            return [...(ferramenta.avisos || [])];
    }
}
