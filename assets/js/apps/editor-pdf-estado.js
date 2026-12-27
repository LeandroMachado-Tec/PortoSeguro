/* ==========================================================
   EDITOR E ORGANIZADOR DE PDF - estado da sessão
   ==========================================================
   Módulo puro (sem DOM e sem rede): mantém os documentos
   abertos, a seleção de páginas, o histórico de desfazer/
   refazer e os validadores de páginas. Nada aqui grava em
   localStorage, IndexedDB ou cookies — tudo vive só na
   memória enquanto a página estiver aberta.
   ========================================================== */

export const LIMITE_HISTORICO = 40;

/* ==========================================================
   1. ESTADO INICIAL
   ========================================================== */

export function criarEstado() {
    return {
        documentos: [],
        ativoId: null,
        aba: 'organizar',
        resultado: null
    };
}

export function obterDocumentoAtivo(estado) {
    if (!estado || !estado.ativoId) return null;
    return estado.documentos.find((doc) => doc.id === estado.ativoId) || null;
}

export function obterDocumento(estado, id) {
    if (!estado || !id) return null;
    return estado.documentos.find((doc) => doc.id === id) || null;
}

/* ==========================================================
   2. UTILITÁRIOS DE TEXTO, TAMANHO E NOMES
   ========================================================== */

export function formatarTamanho(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace('.', ',')} KB`;
    if (n < 1024 * 1024 * 1024) {
        const mb = n / (1024 * 1024);
        return `${mb.toFixed(mb >= 100 ? 0 : mb >= 10 ? 1 : 2).replace('.', ',')} MB`;
    }
    return `${(n / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',')} GB`;
}

/** Minúsculas, sem acentos e com espaços normalizados (busca e comparação). */
export function normalizarTexto(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

export function extensaoDe(nome) {
    const base = String(nome || '').split(/[\\/]/).pop() || '';
    const i = base.lastIndexOf('.');
    if (i <= 0 || i === base.length - 1) return '';
    return base.slice(i + 1).toLowerCase();
}

function sanitizarBase(base) {
    let limpo = String(base || '')
        .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[.\s]+/, '')
        .replace(/[.\s]+$/, '');

    limpo = Array.from(limpo).slice(0, 80).join('').replace(/[.\s]+$/, '');

    if (!limpo) limpo = 'documento';
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(limpo)) {
        limpo = `_${limpo}`;
    }
    return limpo;
}

/** Nome base seguro (sem extensão, sem caminhos e sem caracteres proibidos). */
export function baseDoNome(nome) {
    const base = String(nome || '').split(/[\\/]/).pop() || '';
    const i = base.lastIndexOf('.');
    return sanitizarBase(i > 0 ? base.slice(0, i) : base);
}

export function nomeEditado(nomeOriginal) {
    return `${baseDoNome(nomeOriginal)}-editado.pdf`;
}

export function nomeUnido(documentos) {
    const base = documentos && documentos.length ? baseDoNome(documentos[0].nome) : 'documentos';
    return `${base}-${documentos && documentos.length > 1 ? 'unido' : 'organizado'}.pdf`;
}

export function nomePdfDePagina(base, numero, total) {
    const digitos = Math.max(2, String(Math.max(1, Number(total) || 1)).length);
    return `${base}-pagina-${String(numero).padStart(digitos, '0')}.pdf`;
}

/** Compacta páginas (1-based) em intervalos: [1,2,3,5,7,8] -> "1-3, 5, 7-8". */
export function compactarPaginas(paginas) {
    const lista = Array.isArray(paginas) ? paginas : [];
    const partes = [];
    let i = 0;
    while (i < lista.length) {
        let j = i;
        while (j + 1 < lista.length && lista[j + 1] === lista[j] + 1) j += 1;
        partes.push(i === j ? String(lista[i]) : `${lista[i]}-${lista[j]}`);
        i = j + 1;
    }
    return partes.join(', ');
}

export function nomeRecorte(base, paginas) {
    const compacto = compactarPaginas(paginas);
    if (!compacto) return `${base}-paginas-escolhidas.pdf`;
    if (compacto.length > 40) return `${base}-${paginas.length}-paginas.pdf`;
    return `${base}-paginas-${compacto.replace(/,\s*/g, '-')}.pdf`;
}

export function nomeIntervalo(base, inicio, fim) {
    if (inicio === fim) return `${base}-pagina-${inicio}.pdf`;
    return `${base}-paginas-${inicio}-${fim}.pdf`;
}

function separarExtensao(nome) {
    const texto = String(nome || 'arquivo');
    const i = texto.lastIndexOf('.');
    if (i <= 0) return [texto, ''];
    return [texto.slice(0, i), texto.slice(i)];
}

/** Renomeia duplicados de forma determinística: a.pdf, a-2.pdf, a-3.pdf... */
export function garantirNomesUnicos(nomes) {
    const usados = new Set();
    return (nomes || []).map((nome) => {
        const [base, ext] = separarExtensao(nome);
        let candidato = `${base}${ext}`;
        let n = 2;
        while (usados.has(candidato.toLowerCase())) {
            candidato = `${base}-${n}${ext}`;
            n += 1;
        }
        usados.add(candidato.toLowerCase());
        return candidato;
    });
}

/* ==========================================================
   3. DOCUMENTOS E SELEÇÃO
   ========================================================== */

export function criarDocumento(meta) {
    const total = Math.max(1, Number(meta.totalPaginas) || 0);
    const id = String(meta.id);
    const paginas = Array.from({ length: total }, (_, indice) => ({
        id: `${id}-p${indice}`,
        indiceOriginal: indice,
        rotacao: 0
    }));

    return {
        id,
        nome: String(meta.nome || 'documento.pdf'),
        tamanho: Number(meta.tamanho) || 0,
        bytes: meta.bytes,
        totalOriginal: total,
        dimensoes: Array.isArray(meta.dimensoes) ? meta.dimensoes : [],
        paginas,
        selecao: new Set(),
        historico: [],
        futuro: []
    };
}

export function adicionarDocumento(estado, meta) {
    const doc = criarDocumento(meta);
    estado.documentos.push(doc);
    if (!estado.ativoId) estado.ativoId = doc.id;
    return doc;
}

export function removerDocumento(estado, id) {
    const indice = estado.documentos.findIndex((doc) => doc.id === id);
    if (indice < 0) return null;

    const [removido] = estado.documentos.splice(indice, 1);

    if (estado.ativoId === id) {
        const proximo = estado.documentos[Math.min(indice, estado.documentos.length - 1)];
        estado.ativoId = proximo ? proximo.id : null;
    }

    if (!estado.documentos.length) {
        estado.resultado = null;
        estado.aba = 'organizar';
    }

    return removido;
}

export function definirDocumentoAtivo(estado, id) {
    if (!estado.documentos.some((doc) => doc.id === id)) return false;
    estado.ativoId = id;
    return true;
}

export function moverDocumento(estado, id, direcao) {
    const indice = estado.documentos.findIndex((doc) => doc.id === id);
    if (indice < 0) return false;

    const delta = direcao === 'cima' ? -1 : direcao === 'baixo' ? 1 : 0;
    const destino = indice + delta;
    if (!delta || destino < 0 || destino >= estado.documentos.length) return false;

    const [doc] = estado.documentos.splice(indice, 1);
    estado.documentos.splice(destino, 0, doc);
    return true;
}

export function alternarSelecao(doc, paginaId) {
    if (!doc) return false;
    const existe = doc.paginas.some((pagina) => pagina.id === paginaId);
    if (!existe) return false;

    if (doc.selecao.has(paginaId)) {
        doc.selecao.delete(paginaId);
        return false;
    }
    doc.selecao.add(paginaId);
    return true;
}

export function selecionarTodas(doc) {
    if (!doc) return 0;
    doc.selecao = new Set(doc.paginas.map((pagina) => pagina.id));
    return doc.selecao.size;
}

export function limparSelecao(doc) {
    if (!doc) return;
    doc.selecao = new Set();
}

export function estaTudoSelecionado(doc) {
    return Boolean(doc && doc.paginas.length > 0 && doc.selecao.size === doc.paginas.length);
}

export function idsSelecionadosEmOrdem(doc) {
    if (!doc) return [];
    return doc.paginas.filter((pagina) => doc.selecao.has(pagina.id)).map((pagina) => pagina.id);
}

export function numerosSelecionados(doc) {
    if (!doc) return [];
    const numeros = [];
    doc.paginas.forEach((pagina, indice) => {
        if (doc.selecao.has(pagina.id)) numeros.push(indice + 1);
    });
    return numeros;
}

export function descreverSelecao(doc, maximo = 8) {
    const numeros = numerosSelecionados(doc);
    if (!numeros.length) return 'Nenhuma página selecionada';
    const visiveis = numeros.slice(0, maximo).join(', ');
    const resto = numeros.length - maximo;
    const sufixo = resto > 0 ? ` e mais ${resto}` : '';
    const rotulo = numeros.length === 1 ? '1 página selecionada' : `${numeros.length} páginas selecionadas`;
    return `${rotulo}: ${visiveis}${sufixo}`;
}

export function descreverPaginas(numeros) {
    const lista = Array.isArray(numeros) ? numeros : [];
    if (!lista.length) return 'nenhuma';
    if (lista.length === 1) return `página ${lista[0]}`;
    if (lista.length === 2) return `páginas ${lista[0]} e ${lista[1]}`;
    return `páginas ${compactarPaginas(lista)}`;
}

/* ==========================================================
   4. HISTÓRICO E EDIÇÕES
   ========================================================== */

function copiarPaginas(paginas) {
    return paginas.map((pagina) => ({
        id: pagina.id,
        indiceOriginal: pagina.indiceOriginal,
        rotacao: pagina.rotacao
    }));
}

function empurrarHistorico(doc) {
    doc.historico.push({ paginas: copiarPaginas(doc.paginas) });
    if (doc.historico.length > LIMITE_HISTORICO) doc.historico.shift();
    doc.futuro = [];
}

function podarSelecao(doc) {
    const existentes = new Set(doc.paginas.map((pagina) => pagina.id));
    doc.selecao = new Set([...doc.selecao].filter((id) => existentes.has(id)));
}

export function normalizarAngulo(angulo) {
    return ((Number(angulo) % 360) + 360) % 360;
}

/** Ainda é o PDF original (mesma ordem, mesmas páginas e nenhuma rotação)? */
export function documentoEstaEditado(doc) {
    if (!doc) return false;
    if (doc.paginas.length !== doc.totalOriginal) return true;
    return doc.paginas.some(
        (pagina, indice) => pagina.indiceOriginal !== indice || normalizarAngulo(pagina.rotacao) !== 0
    );
}

export function podeDesfazer(doc) {
    return Boolean(doc && doc.historico.length > 0);
}

export function podeRefazer(doc) {
    return Boolean(doc && doc.futuro.length > 0);
}

export function girarPaginas(doc, ids, passo) {
    if (!doc) return { ok: false, erro: 'Nenhum documento aberto.' };
    const alvos = new Set(Array.isArray(ids) ? ids : []);
    if (!alvos.size) {
        return { ok: false, erro: 'Selecione ao menos uma página para girar.' };
    }

    const sentido = Number(passo) === 90 ? 90 : Number(passo) === -90 ? -90 : 0;
    if (!sentido) return { ok: false, erro: 'A rotação deve ser de 90° por vez.' };

    let quantidade = 0;
    for (const pagina of doc.paginas) {
        if (alvos.has(pagina.id)) quantidade += 1;
    }
    if (!quantidade) {
        return { ok: false, erro: 'As páginas escolhidas não estão mais no documento.' };
    }

    empurrarHistorico(doc);
    for (const pagina of doc.paginas) {
        if (alvos.has(pagina.id)) {
            pagina.rotacao = normalizarAngulo(pagina.rotacao + sentido);
        }
    }
    return { ok: true, quantidade, passo: sentido };
}

export function moverPagina(doc, paginaId, novoIndice) {
    if (!doc) return false;
    const de = doc.paginas.findIndex((pagina) => pagina.id === paginaId);
    if (de < 0) return false;

    const para = Math.max(0, Math.min(doc.paginas.length - 1, Math.trunc(Number(novoIndice))));
    if (!Number.isFinite(para) || de === para) return false;

    empurrarHistorico(doc);
    const [pagina] = doc.paginas.splice(de, 1);
    doc.paginas.splice(para, 0, pagina);
    return true;
}

function simularMovimentoSelecao(paginas, selecao, passo) {
    const copia = paginas.slice();
    let movidas = 0;

    if (passo === 1) {
        for (let i = copia.length - 2; i >= 0; i -= 1) {
            if (selecao.has(copia[i].id) && !selecao.has(copia[i + 1].id)) {
                [copia[i], copia[i + 1]] = [copia[i + 1], copia[i]];
                movidas += 1;
            }
        }
    } else if (passo === -1) {
        for (let i = 1; i < copia.length; i += 1) {
            if (selecao.has(copia[i].id) && !selecao.has(copia[i - 1].id)) {
                [copia[i], copia[i - 1]] = [copia[i - 1], copia[i]];
                movidas += 1;
            }
        }
    }

    return { paginas: copia, movidas };
}

export function podeMoverSelecao(doc, direcao) {
    if (!doc || !doc.selecao.size) return false;
    const passo = direcao === 'cima' ? -1 : direcao === 'baixo' ? 1 : 0;
    if (!passo) return false;
    return simularMovimentoSelecao(doc.paginas, doc.selecao, passo).movidas > 0;
}

export function moverSelecao(doc, direcao) {
    if (!doc || !doc.selecao.size) return 0;
    const passo = direcao === 'cima' ? -1 : direcao === 'baixo' ? 1 : 0;
    if (!passo) return 0;

    const simulacao = simularMovimentoSelecao(doc.paginas, doc.selecao, passo);
    if (!simulacao.movidas) return 0;

    empurrarHistorico(doc);
    doc.paginas = simulacao.paginas;
    return simulacao.movidas;
}

export function excluirPaginas(doc, ids) {
    if (!doc) return { ok: false, erro: 'Nenhum documento aberto.' };
    const alvos = new Set(Array.isArray(ids) ? ids : []);
    if (!alvos.size) {
        return { ok: false, erro: 'Selecione ao menos uma página para excluir.' };
    }

    const numeros = [];
    doc.paginas.forEach((pagina, indice) => {
        if (alvos.has(pagina.id)) numeros.push(indice + 1);
    });
    if (!numeros.length) {
        return { ok: false, erro: 'As páginas escolhidas não estão mais no documento.' };
    }
    if (numeros.length >= doc.paginas.length) {
        return {
            ok: false,
            erro: 'Não é possível excluir todas as páginas. Mantenha ao menos uma página no documento.'
        };
    }

    empurrarHistorico(doc);
    doc.paginas = doc.paginas.filter((pagina) => !alvos.has(pagina.id));
    podarSelecao(doc);
    return { ok: true, quantidade: numeros.length, numeros };
}

export function desfazer(doc) {
    if (!doc || !doc.historico.length) return false;
    const atual = copiarPaginas(doc.paginas);
    const anterior = doc.historico.pop();
    doc.futuro.push({ paginas: atual });
    doc.paginas = copiarPaginas(anterior.paginas);
    podarSelecao(doc);
    return true;
}

export function refazer(doc) {
    if (!doc || !doc.futuro.length) return false;
    const atual = copiarPaginas(doc.paginas);
    const proximo = doc.futuro.pop();
    doc.historico.push({ paginas: atual });
    if (doc.historico.length > LIMITE_HISTORICO) doc.historico.shift();
    doc.paginas = copiarPaginas(proximo.paginas);
    podarSelecao(doc);
    return true;
}

export function descartarAlteracoes(doc) {
    if (!doc) return false;
    if (!documentoEstaEditado(doc) && !doc.historico.length && !doc.futuro.length) return false;

    doc.paginas = Array.from({ length: doc.totalOriginal }, (_, indice) => ({
        id: `${doc.id}-p${indice}`,
        indiceOriginal: indice,
        rotacao: 0
    }));
    doc.selecao = new Set();
    doc.historico = [];
    doc.futuro = [];
    return true;
}

/* ==========================================================
   5. DIVISÃO: VALIDAÇÃO E PLANEJAMENTO
   ========================================================== */

/**
 * Lê uma lista como "1, 3, 5-7" e valida cada página/intervalo contra o total.
 * Aceita vírgula, ponto e vírgula ou espaço como separadores.
 * @returns {{ok: true, intervalos: Array<{inicio: number, fim: number}>, paginas: number[]} | {ok: false, erro: string}}
 */
export function analisarEntradasPaginas(texto, totalPaginas) {
    const total = Number(totalPaginas) || 0;
    if (total < 1) {
        return { ok: false, erro: 'Não há páginas para dividir neste documento.' };
    }

    const bruto = String(texto ?? '')
        .replace(/[–—−]/g, '-')
        .trim();

    if (!bruto) {
        return {
            ok: false,
            erro: 'Informe pelo menos uma página ou intervalo. Exemplo: 1, 3, 5-7.'
        };
    }

    const tokens = bruto
        .replace(/\s*-\s*/g, '-')
        .split(/[\s,;]+/)
        .filter(Boolean);

    if (!tokens.length) {
        return {
            ok: false,
            erro: 'Informe pelo menos uma página ou intervalo. Exemplo: 1, 3, 5-7.'
        };
    }

    const intervalos = [];
    const paginas = [];

    for (const token of tokens) {
        const partes = /^(\d+)(?:-(\d+))?$/.exec(token);
        if (!partes) {
            return {
                ok: false,
                erro: `Não entendi “${token}”. Use números e intervalos, como 1, 3 ou 5-7.`
            };
        }

        if (partes[1].length > 6 || (partes[2] && partes[2].length > 6)) {
            return {
                ok: false,
                erro: `A página informada está fora do documento, que tem ${total} ${total === 1 ? 'página' : 'páginas'}.`
            };
        }

        const inicio = Number(partes[1]);
        const fim = partes[2] === undefined ? inicio : Number(partes[2]);

        if (inicio < 1 || fim < 1) {
            return {
                ok: false,
                erro: `A página 0 não existe. Use números de 1 a ${total}.`
            };
        }

        if (inicio > total || fim > total) {
            const fora = inicio > total ? inicio : fim;
            return {
                ok: false,
                erro: `A página ${fora} está fora do documento, que tem ${total} ${total === 1 ? 'página' : 'páginas'}.`
            };
        }

        if (inicio > fim) {
            return {
                ok: false,
                erro: `O intervalo ${inicio}-${fim} está invertido. Use ${fim}-${inicio}.`
            };
        }

        intervalos.push({ inicio, fim });
        for (let n = inicio; n <= fim; n += 1) paginas.push(n);
    }

    return { ok: true, intervalos, paginas: [...new Set(paginas)] };
}

/**
 * Monta o plano de divisão usando a ordem e as rotações atuais do organizador.
 * @returns {{ok: true, modo: string, grupos: Array<Array<object>>, nomes: string[], descricao: string, usaCampo: boolean} | {ok: false, erro: string, usaCampo?: boolean}}
 */
export function planejarDivisao(doc, modo, texto) {
    if (!doc || !doc.paginas.length) {
        return { ok: false, erro: 'Abra um PDF antes de dividir.' };
    }

    const base = baseDoNome(doc.nome);
    const total = doc.paginas.length;

    if (modo === 'separadas') {
        return {
            ok: true,
            modo,
            grupos: doc.paginas.map((pagina) => [pagina]),
            nomes: doc.paginas.map((_, indice) => nomePdfDePagina(base, indice + 1, total)),
            descricao:
                total === 1
                    ? '1 arquivo PDF, com a única página.'
                    : `${total} arquivos PDF, um por página.`,
            usaCampo: false
        };
    }

    const analise = analisarEntradasPaginas(texto, total);
    if (!analise.ok) {
        return { ok: false, erro: analise.erro, usaCampo: true };
    }

    if (modo === 'escolhidas') {
        const indices = analise.paginas;
        return {
            ok: true,
            modo,
            grupos: [indices.map((numero) => doc.paginas[numero - 1])],
            nomes: [nomeRecorte(base, indices)],
            descricao: `1 arquivo PDF com ${indices.length} ${indices.length === 1 ? 'página' : 'páginas'}: ${compactarPaginas(indices)}.`,
            usaCampo: true
        };
    }

    if (modo === 'intervalos') {
        const intervalos = analise.intervalos;
        return {
            ok: true,
            modo,
            grupos: intervalos.map((intervalo) => doc.paginas.slice(intervalo.inicio - 1, intervalo.fim)),
            nomes: garantirNomesUnicos(
                intervalos.map((intervalo) => nomeIntervalo(base, intervalo.inicio, intervalo.fim))
            ),
            descricao: `${intervalos.length} ${intervalos.length === 1 ? 'arquivo PDF' : 'arquivos PDF'}: ${intervalos
                .map((intervalo) =>
                    intervalo.inicio === intervalo.fim
                        ? `página ${intervalo.inicio}`
                        : `páginas ${intervalo.inicio}-${intervalo.fim}`
                )
                .join('; ')}.`,
            usaCampo: true
        };
    }

    return { ok: false, erro: 'Escolha uma forma de divisão.', usaCampo: false };
}
