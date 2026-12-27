/* ==========================================================
   EDITOR E ORGANIZADOR DE PDF - controlador da interface
   ==========================================================
   - Organização de páginas com miniaturas reais (PDF.js),
     seleção, rotação, exclusão, arrastar e soltar e botões
     acessíveis de mover para cima/baixo.
   - Divisão (páginas escolhidas, intervalos, uma por arquivo)
     e junção de vários PDFs, com download local e ZIP (fflate).
   - Busca de ações que filtra e destaca os controles.
   - Diálogos de confirmação, painel inferior no celular,
     progresso real e anúncios para leitores de tela.
   Todo o trabalho fica em memória: nada é enviado nem gravado
   em localStorage/IndexedDB/cookies por este módulo.
   ========================================================== */

import {
    criarEstado,
    obterDocumento,
    obterDocumentoAtivo,
    adicionarDocumento,
    removerDocumento,
    definirDocumentoAtivo,
    moverDocumento,
    alternarSelecao,
    selecionarTodas,
    limparSelecao,
    estaTudoSelecionado,
    idsSelecionadosEmOrdem,
    descreverSelecao,
    descreverPaginas,
    normalizarAngulo,
    documentoEstaEditado,
    podeDesfazer,
    podeRefazer,
    girarPaginas,
    moverPagina,
    podeMoverSelecao,
    moverSelecao,
    excluirPaginas,
    desfazer,
    refazer,
    descartarAlteracoes,
    planejarDivisao,
    formatarTamanho,
    normalizarTexto,
    baseDoNome,
    nomeEditado,
    nomeUnido
} from './editor-pdf-estado.js?v=21';

import {
    lerPdf,
    liberarDocumento,
    renderizarMiniatura,
    obterMiniaturaCache,
    gerarPdfEditado,
    dividirPdf,
    juntarPdfs,
    criarZipPdf,
    mensagemErroPdf,
    liberarTudo
} from './editor-pdf-pdf.js?v=21';

const MAX_ARQUIVOS_SESSAO = 25;

/* ==========================================================
   1. ELEMENTOS DA PÁGINA
   ========================================================== */

const $ = (seletor) => document.getElementById(String(seletor).replace(/^#/, ''));

const EL = {
    app: $('#pdf-app-raiz'),
    vazio: $('#pdf-vazio'),
    sessao: $('#pdf-sessao'),
    dropzone: $('#pdf-dropzone'),
    escolher: $('#pdf-escolher'),
    arquivoInput: $('#pdf-arquivo-input'),

    abaOrganizar: $('#pdf-aba-organizar'),
    abaJuntar: $('#pdf-aba-juntar'),
    badgeOrganizar: $('#pdf-aba-organizar-badge'),
    badgeJuntar: $('#pdf-aba-juntar-badge'),
    painelOrganizar: $('#pdf-painel-organizar'),
    painelJuntar: $('#pdf-painel-juntar'),

    resultado: $('#pdf-resultado'),
    resultadoResumo: $('#pdf-resultado-resumo'),
    resultadoDescricao: $('#pdf-resultado-descricao'),
    resultadoSelo: $('#pdf-resultado-selo'),
    resultadoAviso: $('#pdf-resultado-aviso'),
    resultadoAcoes: $('#pdf-resultado-acoes'),
    resultadoArquivos: $('#pdf-resultado-arquivos'),
    resultadoFechar: $('#pdf-resultado-fechar'),

    docNome: $('#pdf-doc-nome'),
    docResumo: $('#pdf-doc-resumo'),
    btnAdicionar: $('#pdf-adicionar'),
    btnBaixar: $('#pdf-baixar'),
    btnBaixarTexto: $('#pdf-baixar-texto'),

    btnGirarEsq: $('#pdf-girar-esq'),
    btnGirarDir: $('#pdf-girar-dir'),
    btnMoverCima: $('#pdf-mover-cima'),
    btnMoverBaixo: $('#pdf-mover-baixo'),
    btnExcluir: $('#pdf-excluir'),
    btnMaisToggle: $('#pdf-mais-toggle'),
    btnMaisFechar: $('#pdf-mais-fechar'),
    maisAcoes: $('#pdf-mais-acoes'),
    maisBackdrop: $('#pdf-mais-backdrop'),
    btnDesfazer: $('#pdf-desfazer'),
    btnRefazer: $('#pdf-refazer'),
    btnDescartar: $('#pdf-descartar'),

    btnSelecionarTodas: $('#pdf-selecionar-todas'),
    btnLimparSelecao: $('#pdf-limpar-selecao'),
    listaPaginas: $('#pdf-paginas'),

    selectDoc: $('#pdf-doc-select'),
    selectDocWrap: $('#pdf-doc-select-wrap'),
    infoNome: $('#pdf-info-nome'),
    infoTamanho: $('#pdf-info-tamanho'),
    infoPaginas: $('#pdf-info-paginas'),
    infoSelecionadas: $('#pdf-info-selecionadas'),
    infoEditado: $('#pdf-info-editado'),
    infoAviso: $('#pdf-info-aviso'),
    btnRemover: $('#pdf-remover'),

    formDividir: $('#pdf-form-dividir'),
    modoEscolhidas: $('#pdf-modo-escolhidas'),
    modoIntervalos: $('#pdf-modo-intervalos'),
    modoSeparadas: $('#pdf-modo-separadas'),
    campoPaginasWrap: $('#pdf-campo-paginas-wrap'),
    campoPaginasLabel: $('#pdf-campo-paginas-label'),
    campoPaginas: $('#pdf-campo-paginas'),
    campoPaginasErro: $('#pdf-campo-paginas-erro'),
    divPrevia: $('#pdf-dividir-previa'),
    btnDividir: $('#pdf-dividir-btn'),
    btnDividirTexto: $('#pdf-dividir-btn-texto'),

    btnJuntarAdd: $('#pdf-juntar-add'),
    listaJuntar: $('#pdf-juntar-lista'),
    resumoJuntar: $('#pdf-juntar-resumo'),
    descricaoJuntar: $('#pdf-juntar-descricao'),
    nomeJuntar: $('#pdf-juntar-nome'),
    btnJuntar: $('#pdf-juntar-btn'),

    busca: $('#pdf-busca'),
    buscaLimpar: $('#pdf-busca-limpar'),
    buscaResultados: $('#pdf-busca-resultados'),
    buscaStatus: $('#pdf-busca-status'),

    erroGlobal: $('#pdf-erro-global'),
    erroTexto: $('#pdf-erro-global-texto'),
    erroFechar: $('#pdf-erro-global-fechar'),
    progresso: $('#pdf-progresso'),
    progressoTexto: $('#pdf-progresso-texto'),
    progressoPct: $('#pdf-progresso-pct'),
    progressbar: $('#pdf-progressbar'),
    progressoFill: $('#pdf-progressbar-fill'),
    anuncio: $('#pdf-anuncio'),

    dialogo: $('#pdf-dialogo'),
    dialogoTitulo: $('#pdf-dialogo-titulo'),
    dialogoTexto: $('#pdf-dialogo-texto'),
    dialogoCancelar: $('#pdf-dialogo-cancelar'),
    dialogoConfirmar: $('#pdf-dialogo-confirmar'),

    overlayArraste: $('#pdf-overlay-arraste')
};

/* ==========================================================
   2. ESTADO DA SESSÃO E UTILITÁRIOS
   ========================================================== */

let estado = criarEstado();
let ocupado = false;
let maisAcoesAberto = false;
let dialogoPendente = null;
let dndArraste = null;
let buscaTimer = null;
let previaTimer = null;
let erroTimer = null;
let ultimoViewport = null;
let contadorDocs = 0;

const acoesDestacadas = new Set();
const mediaMobileAcoes = window.matchMedia('(max-width: 860px)');

function novoIdDocumento() {
    contadorDocs += 1;
    return `doc-${Date.now().toString(36)}-${contadorDocs.toString(36)}`;
}

function escaparHtml(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function escaparRegex(texto) {
    return String(texto).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function destacarTexto(texto, consulta) {
    const bruto = String(consulta || '').trim();
    if (!bruto) return escaparHtml(texto);
    const partes = bruto.split(/\s+/).filter(Boolean).map(escaparRegex).sort((a, b) => b.length - a.length);
    if (!partes.length) return escaparHtml(texto);
    let re;
    try { re = new RegExp(`(${partes.join('|')})`, 'gi'); } catch (e) { return escaparHtml(texto); }
    return String(texto ?? '').split(re).map((pedaco, indice) => (
        indice % 2 === 1
            ? `<span class="pdf-busca-item-destaque">${escaparHtml(pedaco)}</span>`
            : escaparHtml(pedaco)
    )).join('');
}

function anunciar(texto) {
    EL.anuncio.textContent = '';
    EL.anuncio.textContent = String(texto ?? '');
}

function mostrarErro(texto, duracaoMs = 0) {
    clearTimeout(erroTimer);
    erroTimer = null;
    EL.erroTexto.textContent = String(texto || 'Não foi possível concluir a ação.');
    EL.erroGlobal.hidden = false;
    try { EL.erroGlobal.focus({ preventScroll: false }); } catch (e) { EL.erroGlobal.focus(); }
    if (duracaoMs > 0) erroTimer = setTimeout(esconderErro, duracaoMs);
}

function esconderErro() {
    clearTimeout(erroTimer);
    erroTimer = null;
    EL.erroGlobal.hidden = true;
}

function mostrarProgresso(ativo, texto = 'Processando…', pct = 0) {
    if (!ativo) {
        EL.progresso.hidden = true;
        EL.progressoFill.style.width = '0%';
        EL.progressoPct.textContent = '0%';
        EL.progressbar.setAttribute('aria-valuenow', '0');
        EL.progressbar.setAttribute('aria-valuetext', '0%');
        EL.progressoTexto.textContent = 'Processando…';
        return;
    }
    const valor = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    EL.progresso.hidden = false;
    EL.progressoTexto.textContent = String(texto || 'Processando…');
    EL.progressoPct.textContent = `${valor}%`;
    EL.progressbar.setAttribute('aria-valuenow', String(valor));
    EL.progressbar.setAttribute('aria-valuetext', `${EL.progressoTexto.textContent} (${valor}%)`);
    EL.progressoFill.style.width = `${valor}%`;
}

function definirOcupado(valor) {
    ocupado = Boolean(valor);
    const doc = obterDocumentoAtivo(estado);
    atualizarInterfaceDocumento(doc);
    if (doc && estado.aba === 'organizar') renderSelecao(doc);
}

/* ==========================================================
   3. RESULTADO COMPARTILHADO E DOWNLOADS
   ========================================================== */

function limparResultado() {
    estado.resultado = null;
    EL.resultado.hidden = true;
    EL.resultadoAcoes.replaceChildren();
    EL.resultadoArquivos.replaceChildren();
    EL.resultadoArquivos.hidden = true;
    EL.resultadoSelo.hidden = true;
    EL.resultadoAviso.hidden = true;
    EL.resultadoResumo.textContent = 'Arquivo pronto';
    EL.resultadoDescricao.textContent = '';
}

function renderResultado() {
    const r = estado.resultado;
    if (!r) { limparResultado(); return; }

    EL.resultadoResumo.textContent = r.resumo;
    EL.resultadoDescricao.textContent = r.descricao;
    const desatualizado = Boolean(r.desatualizado);
    EL.resultadoSelo.hidden = !desatualizado;
    EL.resultadoAviso.hidden = !desatualizado;

    EL.resultadoAcoes.replaceChildren();
    const principal = r.zip || r.arquivos[0];
    if (principal) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pdf-btn pdf-btn--primario pdf-btn--grande';
        const icone = document.createElement('span');
        icone.setAttribute('aria-hidden', 'true');
        icone.textContent = r.zip ? '🗜️' : '⬇';
        btn.append(icone, document.createTextNode(r.zip
            ? ` Baixar ZIP (${r.arquivos.length} arquivos)`
            : ' Baixar PDF'));
        btn.addEventListener('click', () => baixarArquivo(principal));
        EL.resultadoAcoes.appendChild(btn);
    }

    const mostrarLista = r.arquivos.length > 1;
    EL.resultadoArquivos.replaceChildren();
    EL.resultadoArquivos.hidden = !mostrarLista;
    if (mostrarLista) {
        EL.resultadoArquivos.setAttribute('aria-label', `Arquivos gerados (${r.arquivos.length})`);
        for (const arq of r.arquivos) {
            const li = document.createElement('li');
            const info = document.createElement('div');
            info.className = 'pdf-resultado-arq-info';
            const nome = document.createElement('div');
            nome.className = 'pdf-resultado-arq-nome';
            nome.textContent = arq.nome;
            nome.title = arq.nome;
            const tam = document.createElement('div');
            tam.className = 'pdf-resultado-arq-tam';
            tam.textContent = formatarTamanho(arq.tamanho);
            info.append(nome, tam);
            const botoes = document.createElement('div');
            botoes.className = 'pdf-resultado-arq-btns';
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'pdf-btn pdf-btn--acao pdf-btn--mini';
            b.textContent = 'Baixar';
            b.setAttribute('aria-label', `Baixar ${arq.nome}`);
            b.addEventListener('click', () => baixarArquivo(arq));
            botoes.appendChild(b);
            li.append(info, botoes);
            EL.resultadoArquivos.appendChild(li);
        }
    }

    EL.resultado.hidden = false;
}

function mostrarResultado(dados) {
    estado.resultado = {
        tipo: dados.tipo || 'arquivo',
        docId: dados.docId || null,
        resumo: dados.resumo || 'Arquivo pronto',
        descricao: dados.descricao || '',
        arquivos: Array.isArray(dados.arquivos) ? dados.arquivos : [],
        zip: dados.zip || null,
        desatualizado: false
    };
    renderResultado();
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { EL.resultado.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'nearest' }); } catch (e) { /* sem scroll */ }
    anunciar(`Resultado pronto: ${estado.resultado.resumo}. ${estado.resultado.descricao}`);
}

function marcarResultadoDesatualizado(docId = null) {
    const r = estado.resultado;
    if (!r || r.desatualizado) return;
    const afeta = r.tipo === 'unido' || (Boolean(docId) && r.docId === docId);
    if (!afeta) return;
    r.desatualizado = true;
    EL.resultadoSelo.hidden = false;
    EL.resultadoAviso.hidden = false;
}

function baixarArquivo(arq) {
    if (!arq || !(arq.bytes instanceof Uint8Array) || !arq.bytes.length) {
        mostrarErro('O arquivo do resultado não está disponível. Gere novamente.', 5000);
        return false;
    }
    try {
        const blob = new Blob([arq.bytes], { type: arq.mime || 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = arq.nome || 'arquivo.pdf';
        a.rel = 'noopener';
        a.hidden = true;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 20000);
        anunciar(`Download iniciado: ${arq.nome || 'arquivo.pdf'}`);
        return true;
    } catch (e) {
        mostrarErro('Não foi possível iniciar o download. Verifique se o navegador permite baixar arquivos.', 6000);
        return false;
    }
}

/* ==========================================================
   4. INTERFACE DO DOCUMENTO, ABAS E SINCRONIZAÇÃO
   ========================================================== */

function atualizarBadges() {
    const doc = obterDocumentoAtivo(estado);
    EL.badgeOrganizar.textContent = String(doc ? doc.paginas.length : 0);
    EL.badgeJuntar.textContent = String(estado.documentos.length);
}

function preencherSelectDocumentos() {
    EL.selectDoc.replaceChildren();
    for (const doc of estado.documentos) {
        const opt = document.createElement('option');
        opt.value = doc.id;
        opt.textContent = `${doc.nome} — ${doc.paginas.length} pág.`;
        if (doc.id === estado.ativoId) opt.selected = true;
        EL.selectDoc.appendChild(opt);
    }
    EL.selectDoc.value = estado.ativoId || '';
    const varios = estado.documentos.length > 1;
    EL.selectDocWrap.hidden = !varios;
    EL.selectDoc.disabled = ocupado || !varios;
    EL.infoAviso.hidden = !varios;
    EL.infoAviso.textContent = varios
        ? 'Cada PDF tem a própria seleção, o próprio histórico e as próprias edições. Use o seletor acima para trocar o arquivo ativo.'
        : '';
}

function atualizarInterfaceDocumento(doc) {
    const tem = Boolean(doc);
    const nSel = tem ? doc.selecao.size : 0;
    const nPag = tem ? doc.paginas.length : 0;
    const ocup = ocupado;

    EL.escolher.disabled = ocup;
    EL.btnAdicionar.disabled = ocup || estado.documentos.length >= MAX_ARQUIVOS_SESSAO;
    EL.btnBaixar.disabled = ocup || !tem || nPag < 1;
    EL.btnBaixarTexto.textContent = 'Baixar PDF';
    EL.btnBaixar.title = tem
        ? `Baixar uma cópia editada de “${doc.nome}”`
        : 'Abra um PDF para baixar';

    EL.btnGirarEsq.disabled = ocup || !tem || !nSel;
    EL.btnGirarDir.disabled = ocup || !tem || !nSel;
    EL.btnMoverCima.disabled = ocup || !tem || !nSel || !podeMoverSelecao(doc, 'cima');
    EL.btnMoverBaixo.disabled = ocup || !tem || !nSel || !podeMoverSelecao(doc, 'baixo');
    EL.btnExcluir.disabled = ocup || !tem || !nSel;
    EL.btnDesfazer.disabled = ocup || !tem || !podeDesfazer(doc);
    EL.btnRefazer.disabled = ocup || !tem || !podeRefazer(doc);
    EL.btnDescartar.disabled = ocup || !tem || !documentoEstaEditado(doc);

    EL.btnSelecionarTodas.disabled = ocup || !tem || !nPag || estaTudoSelecionado(doc);
    EL.btnLimparSelecao.disabled = ocup || !tem || !nSel;
    EL.btnRemover.disabled = ocup || !tem;
    EL.btnDividir.disabled = ocup || !tem || !nPag;
    EL.btnJuntarAdd.disabled = ocup || estado.documentos.length >= MAX_ARQUIVOS_SESSAO;
    EL.btnJuntar.disabled = ocup || !estado.documentos.length;

    if (tem) {
        EL.docNome.textContent = doc.nome;
        EL.docNome.title = doc.nome;
        EL.docResumo.textContent = `${nPag} página${nPag !== 1 ? 's' : ''} · ${descreverSelecao(doc)}`;
        EL.infoNome.textContent = doc.nome;
        EL.infoNome.title = doc.nome;
        EL.infoTamanho.textContent = formatarTamanho(doc.tamanho);
        EL.infoPaginas.textContent = String(nPag);
        EL.infoSelecionadas.textContent = String(nSel);
        EL.infoEditado.hidden = !documentoEstaEditado(doc);
    } else {
        EL.docNome.textContent = 'Nenhum PDF aberto';
        EL.docNome.title = '';
        EL.docResumo.textContent = '0 páginas · nenhuma selecionada';
        EL.infoNome.textContent = '—';
        EL.infoNome.title = '';
        EL.infoTamanho.textContent = '—';
        EL.infoPaginas.textContent = '—';
        EL.infoSelecionadas.textContent = '—';
        EL.infoEditado.hidden = true;
    }

    EL.selectDoc.disabled = ocup || estado.documentos.length <= 1;
}

function aplicarAbasUI() {
    const org = estado.aba !== 'juntar';
    EL.abaOrganizar.classList.toggle('is-ativa', org);
    EL.abaJuntar.classList.toggle('is-ativa', !org);
    EL.abaOrganizar.setAttribute('aria-selected', String(org));
    EL.abaJuntar.setAttribute('aria-selected', String(!org));
    EL.abaOrganizar.tabIndex = org ? 0 : -1;
    EL.abaJuntar.tabIndex = org ? -1 : 0;
    EL.painelOrganizar.hidden = !org;
    EL.painelJuntar.hidden = org;
}

function atualizarPreviaDivisao() {
    const doc = obterDocumentoAtivo(estado);
    EL.campoPaginasErro.hidden = true;
    if (!doc) {
        EL.campoPaginasWrap.hidden = true;
        EL.campoPaginas.setAttribute('aria-invalid', 'false');
        EL.divPrevia.textContent = '';
        EL.btnDividirTexto.textContent = 'Dividir e baixar';
        return;
    }

    const modo = obterModoDivisao();
    const total = doc.paginas.length;
    if (modo === 'separadas') {
        EL.campoPaginasWrap.hidden = true;
        EL.campoPaginas.setAttribute('aria-invalid', 'false');
        EL.btnDividirTexto.textContent = total > 1 ? 'Dividir e baixar ZIP' : 'Dividir e baixar';
        EL.divPrevia.textContent = total === 1
            ? '1 arquivo PDF, com a única página.'
            : `${total} arquivos PDF, um por página, compactados em um ZIP local.`;
        return;
    }

    EL.campoPaginasWrap.hidden = false;
    EL.btnDividirTexto.textContent = 'Dividir e baixar';
    const intervalos = modo === 'intervalos';
    EL.campoPaginasLabel.textContent = intervalos ? 'Intervalos de páginas' : 'Páginas escolhidas';
    EL.campoPaginas.placeholder = intervalos ? 'Ex.: 1-3, 5, 8-10' : 'Ex.: 1, 3, 5-7';

    const texto = EL.campoPaginas.value.trim();
    if (!texto) {
        EL.campoPaginas.setAttribute('aria-invalid', 'false');
        EL.divPrevia.textContent = intervalos
            ? 'Informe os intervalos, por exemplo: 1-3, 5, 8-10.'
            : 'Informe as páginas, por exemplo: 1, 3, 5-7.';
        return;
    }

    const plano = planejarDivisao(doc, modo, texto);
    if (plano.ok) {
        EL.campoPaginas.setAttribute('aria-invalid', 'false');
        EL.divPrevia.textContent = plano.descricao;
    } else {
        EL.campoPaginas.setAttribute('aria-invalid', 'true');
        EL.divPrevia.textContent = `Revise as páginas: ${plano.erro}`;
    }
}

function obterModoDivisao() {
    if (EL.modoIntervalos.checked) return 'intervalos';
    if (EL.modoSeparadas.checked) return 'separadas';
    return 'escolhidas';
}

function sincronizarSessao({ renderizar = true } = {}) {
    const temDocs = estado.documentos.length > 0;
    EL.vazio.hidden = temDocs;
    EL.sessao.hidden = !temDocs;
    atualizarBadges();

    if (!temDocs) {
        estado.aba = 'organizar';
        aplicarAbasUI();
        if (ultimoViewport) { ultimoViewport.disconnect(); ultimoViewport = null; }
        EL.listaPaginas.replaceChildren();
        EL.listaJuntar.replaceChildren();
        EL.resumoJuntar.textContent = '';
        EL.descricaoJuntar.textContent = '';
        EL.nomeJuntar.textContent = 'documentos-unidos.pdf';
        EL.selectDoc.replaceChildren();
        EL.selectDocWrap.hidden = true;
        EL.infoAviso.hidden = true;
        EL.campoPaginasWrap.hidden = true;
        EL.campoPaginas.value = '';
        EL.campoPaginas.setAttribute('aria-invalid', 'false');
        EL.campoPaginasErro.textContent = '';
        EL.campoPaginasErro.hidden = true;
        EL.divPrevia.textContent = '';
        limparResultado();
        atualizarInterfaceDocumento(null);
        return;
    }

    if (!obterDocumentoAtivo(estado)) definirDocumentoAtivo(estado, estado.documentos[0].id);
    preencherSelectDocumentos();
    const doc = obterDocumentoAtivo(estado);
    atualizarInterfaceDocumento(doc);
    aplicarAbasUI();

    if (estado.aba === 'juntar') {
        renderJuntar();
    } else {
        if (renderizar) renderPaginas();
        else renderSelecao(doc);
        atualizarPreviaDivisao();
    }
}

function ativarAba(aba, { focar = false } = {}) {
    const destino = aba === 'juntar' ? 'juntar' : 'organizar';
    estado.aba = destino;
    aplicarAbasUI();
    if (estado.documentos.length) {
        const doc = obterDocumentoAtivo(estado);
        if (destino === 'organizar') {
            renderPaginas();
            renderSelecao(doc);
            atualizarInterfaceDocumento(doc);
            atualizarPreviaDivisao();
        } else {
            renderJuntar();
            atualizarInterfaceDocumento(doc);
        }
    }
    if (focar) (destino === 'organizar' ? EL.abaOrganizar : EL.abaJuntar).focus();
}

/* ==========================================================
   5. RENDERIZAÇÃO DE PÁGINAS E MINIATURAS
   ========================================================== */

function criarCartaoPagina(doc, pagina) {
    const li = document.createElement('li');
    li.className = 'pdf-pagina';
    li.dataset.id = pagina.id;
    li.draggable = true;

    const mini = document.createElement('button');
    mini.type = 'button';
    mini.className = 'pdf-pagina-mini';
    mini.dataset.acao = 'selecionar';
    mini.setAttribute('aria-pressed', 'false');

    const load = document.createElement('span');
    load.className = 'pdf-pagina-load';
    load.setAttribute('aria-hidden', 'true');
    load.textContent = 'carregando…';

    const img = document.createElement('img');
    img.className = 'pdf-pagina-img';
    img.alt = '';
    img.width = 240;
    img.height = 320;
    img.decoding = 'async';
    img.loading = 'lazy';
    img.draggable = false;

    const numero = document.createElement('span');
    numero.className = 'pdf-pagina-numero';
    numero.setAttribute('aria-hidden', 'true');
    numero.textContent = '0';

    const check = document.createElement('span');
    check.className = 'pdf-pagina-check';
    check.setAttribute('aria-hidden', 'true');

    const giro = document.createElement('span');
    giro.className = 'pdf-pagina-giro';
    giro.setAttribute('aria-hidden', 'true');
    giro.hidden = true;

    const origem = document.createElement('span');
    origem.className = 'pdf-pagina-origem';
    origem.setAttribute('aria-hidden', 'true');
    origem.hidden = true;

    mini.append(load, img, numero, check, giro, origem);

    const acoes = document.createElement('div');
    acoes.className = 'pdf-pagina-acoes';
    acoes.setAttribute('role', 'group');
    const definicoes = [
        { acao: 'girar-esq', texto: '↺', title: 'Girar 90° para a esquerda' },
        { acao: 'girar-dir', texto: '↻', title: 'Girar 90° para a direita' },
        { acao: 'mover-cima', texto: '↑', title: 'Mover para cima' },
        { acao: 'mover-baixo', texto: '↓', title: 'Mover para baixo' },
        { acao: 'excluir', texto: '🗑', title: 'Excluir esta página', extra: 'pdf-pagina-acao--excluir' }
    ];
    for (const def of definicoes) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `pdf-pagina-acao${def.extra ? ` ${def.extra}` : ''}`;
        b.dataset.acao = def.acao;
        b.title = def.title;
        b.textContent = def.texto;
        acoes.appendChild(b);
    }

    li.append(mini, acoes);

    let carregada = false;
    li._carregarMiniatura = async () => {
        if (carregada) return;
        carregada = true;
        try {
            let url = obterMiniaturaCache(doc.id, pagina.indiceOriginal, pagina.rotacao);
            if (!url) url = await renderizarMiniatura(doc.id, pagina.indiceOriginal, pagina.rotacao);
            img.src = url;
            li.classList.add('is-carregada');
            load.style.opacity = '0';
        } catch (erro) {
            load.textContent = 'prévia indisponível';
            load.classList.add('is-erro');
            console.warn('[EditorPdf] Não foi possível gerar a prévia:', erro);
        }
    };

    return li;
}

function renderPaginas() {
    const doc = obterDocumentoAtivo(estado);
    if (ultimoViewport) { ultimoViewport.disconnect(); ultimoViewport = null; }
    EL.listaPaginas.replaceChildren();
    if (!doc) return;
    for (const pagina of doc.paginas) EL.listaPaginas.appendChild(criarCartaoPagina(doc, pagina));
    renderSelecao(doc);
    observarMiniaturas();
}

function observarMiniaturas() {
    const cartoes = Array.from(EL.listaPaginas.children);
    if (!('IntersectionObserver' in window)) {
        for (const li of cartoes) if (li._carregarMiniatura) li._carregarMiniatura();
        return;
    }
    ultimoViewport = new IntersectionObserver((entradas) => {
        for (const entrada of entradas) {
            if (!entrada.isIntersecting) continue;
            const li = entrada.target;
            if (li._carregarMiniatura) li._carregarMiniatura();
            ultimoViewport?.unobserve(li);
        }
    }, { rootMargin: '200px', threshold: 0 });
    for (const li of cartoes) ultimoViewport.observe(li);
}

function renderSelecao(doc) {
    if (!doc) return;
    const total = doc.paginas.length;
    const porId = new Map(doc.paginas.map((p) => [p.id, p]));
    const cartoes = Array.from(EL.listaPaginas.children);
    cartoes.forEach((li, indice) => {
        const pagina = porId.get(li.dataset.id);
        if (!pagina) return;
        const pos = indice + 1;
        const selecionada = doc.selecao.has(pagina.id);
        const rot = normalizarAngulo(pagina.rotacao);
        const orig = pagina.indiceOriginal + 1;
        li.classList.toggle('is-selecionada', selecionada);
        li.dataset.selecionada = selecionada ? 'true' : 'false';

        const mini = li.querySelector('.pdf-pagina-mini');
        const giroTexto = rot === 90 ? '↻ 90°' : rot === 180 ? '↻ 180°' : rot === 270 ? '↺ 90°' : rot ? `↻ ${rot}°` : '';
        const giroDescr = rot === 90 ? 'girada 90 graus para a direita' : rot === 270 ? 'girada 90 graus para a esquerda' : rot ? `girada ${rot} graus` : '';
        if (mini) {
            mini.setAttribute('aria-pressed', String(selecionada));
            mini.setAttribute('aria-label', `Página ${pos} de ${total}, original ${orig}${rot ? `, ${giroDescr}` : ''}`);
            mini.title = `${doc.nome} — página ${pos}${rot ? ` (${giroTexto})` : ''}. Clique para ${selecionada ? 'desmarcar' : 'selecionar'}.`;
        }
        const numero = li.querySelector('.pdf-pagina-numero');
        if (numero) numero.textContent = String(pos);
        const giro = li.querySelector('.pdf-pagina-giro');
        if (giro) {
            giro.hidden = !rot;
            giro.textContent = giroTexto;
        }
        const origem = li.querySelector('.pdf-pagina-origem');
        if (origem) {
            origem.hidden = orig === pos;
            origem.textContent = `orig. ${orig}`;
            origem.title = `Página original ${orig}`;
        }
        const acoes = li.querySelector('.pdf-pagina-acoes');
        if (acoes) acoes.setAttribute('aria-label', `Ações da página ${pos}`);
        const configurar = (acao, desabilitado, rotulo) => {
            const b = li.querySelector(`.pdf-pagina-acao[data-acao="${acao}"]`);
            if (!b) return;
            b.disabled = ocupado || desabilitado;
            b.setAttribute('aria-label', rotulo);
        };
        configurar('girar-esq', false, `Girar página ${pos} 90 graus para a esquerda`);
        configurar('girar-dir', false, `Girar página ${pos} 90 graus para a direita`);
        configurar('mover-cima', pos <= 1, `Mover página ${pos} para cima`);
        configurar('mover-baixo', pos >= total, `Mover página ${pos} para baixo`);
        configurar('excluir', total <= 1, `Excluir página ${pos}`);
    });
}

function focarAcaoPagina(paginaId, acao) {
    const cartao = Array.from(EL.listaPaginas.children).find((li) => li.dataset.id === paginaId);
    if (!cartao) return;
    let alvo = acao ? cartao.querySelector(`.pdf-pagina-acao[data-acao="${acao}"]`) : null;
    if (!alvo || alvo.disabled) alvo = cartao.querySelector('.pdf-pagina-mini');
    if (alvo) {
        try { alvo.focus({ preventScroll: false }); } catch (e) { alvo.focus(); }
    }
}

/* ==========================================================
   6. SELEÇÃO, ROTAÇÃO, ORDENAÇÃO E EXCLUSÃO DE PÁGINAS
   ========================================================== */

function aposMudancaDePaginas(doc, mensagem, foco = null) {
    renderPaginas();
    atualizarInterfaceDocumento(doc);
    marcarResultadoDesatualizado(doc.id);
    anunciar(mensagem);
    if (foco) focarAcaoPagina(foco.paginaId, foco.acao);
}

function girarPaginasDoDoc(doc, ids, passo, foco = null) {
    if (ocupado || !doc) return;
    const r = girarPaginas(doc, ids, passo);
    if (!r.ok) { mostrarErro(r.erro, 5000); return; }
    const lado = passo > 0 ? 'para a direita' : 'para a esquerda';
    const plural = r.quantidade !== 1;
    aposMudancaDePaginas(doc, `${r.quantidade} página${plural ? 's' : ''} girada${plural ? 's' : ''} ${lado}.`, foco);
}

function moverUmaPaginaNoDoc(doc, paginaId, passo) {
    if (ocupado || !doc) return;
    const indice = doc.paginas.findIndex((p) => p.id === paginaId);
    if (indice < 0) return;
    const destino = indice + passo;
    if (destino < 0 || destino >= doc.paginas.length) return;
    if (!moverPagina(doc, paginaId, destino)) return;
    const acaoFoco = passo < 0 ? 'mover-cima' : 'mover-baixo';
    aposMudancaDePaginas(
        doc,
        `Página movida para a posição ${destino + 1} de ${doc.paginas.length}.`,
        { paginaId, acao: acaoFoco }
    );
}

function moverSelecionadas(doc, direcao) {
    if (ocupado || !doc) return;
    const q = moverSelecao(doc, direcao);
    if (!q) {
        mostrarErro(direcao === 'cima'
            ? 'As páginas selecionadas já estão no topo.'
            : 'As páginas selecionadas já estão no fim.', 4000);
        return;
    }
    renderPaginas();
    atualizarInterfaceDocumento(doc);
    marcarResultadoDesatualizado(doc.id);
    anunciar(`${q} página${q > 1 ? 's' : ''} movida${q > 1 ? 's' : ''} para ${direcao === 'cima' ? 'cima' : 'baixo'}.`);
}

EL.listaPaginas.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[data-acao]');
    if (!btn || btn.disabled || ocupado) return;
    const li = btn.closest('.pdf-pagina');
    const doc = obterDocumentoAtivo(estado);
    if (!li || !doc) return;
    const pagina = doc.paginas.find((p) => p.id === li.dataset.id);
    if (!pagina) return;
    const acao = btn.dataset.acao;

    if (acao === 'selecionar') {
        alternarSelecao(doc, pagina.id);
        renderSelecao(doc);
        atualizarInterfaceDocumento(doc);
        anunciar(descreverSelecao(doc));
        return;
    }
    if (acao === 'girar-esq') { girarPaginasDoDoc(doc, [pagina.id], -90, { paginaId: pagina.id, acao }); return; }
    if (acao === 'girar-dir') { girarPaginasDoDoc(doc, [pagina.id], 90, { paginaId: pagina.id, acao }); return; }
    if (acao === 'mover-cima') { moverUmaPaginaNoDoc(doc, pagina.id, -1); return; }
    if (acao === 'mover-baixo') { moverUmaPaginaNoDoc(doc, pagina.id, 1); return; }
    if (acao === 'excluir') { solicitarExcluirPaginas(doc, [pagina.id]); }
});

EL.btnSelecionarTodas.addEventListener('click', () => {
    if (ocupado) return;
    const doc = obterDocumentoAtivo(estado);
    if (!doc) return;
    const total = selecionarTodas(doc);
    renderSelecao(doc);
    atualizarInterfaceDocumento(doc);
    anunciar(`${total} página${total !== 1 ? 's' : ''} selecionada${total !== 1 ? 's' : ''}.`);
});

EL.btnLimparSelecao.addEventListener('click', () => {
    if (ocupado) return;
    const doc = obterDocumentoAtivo(estado);
    if (!doc) return;
    limparSelecao(doc);
    renderSelecao(doc);
    atualizarInterfaceDocumento(doc);
    anunciar('Seleção limpa.');
});

EL.btnGirarEsq.addEventListener('click', () => {
    const doc = obterDocumentoAtivo(estado);
    if (!doc) return;
    const ids = idsSelecionadosEmOrdem(doc);
    if (!ids.length) { mostrarErro('Selecione ao menos uma página para girar.', 4000); return; }
    girarPaginasDoDoc(doc, ids, -90);
});

EL.btnGirarDir.addEventListener('click', () => {
    const doc = obterDocumentoAtivo(estado);
    if (!doc) return;
    const ids = idsSelecionadosEmOrdem(doc);
    if (!ids.length) { mostrarErro('Selecione ao menos uma página para girar.', 4000); return; }
    girarPaginasDoDoc(doc, ids, 90);
});

EL.btnMoverCima.addEventListener('click', () => {
    const doc = obterDocumentoAtivo(estado);
    if (!doc) return;
    moverSelecionadas(doc, 'cima');
});

EL.btnMoverBaixo.addEventListener('click', () => {
    const doc = obterDocumentoAtivo(estado);
    if (!doc) return;
    moverSelecionadas(doc, 'baixo');
});

EL.btnExcluir.addEventListener('click', () => {
    if (ocupado) return;
    const doc = obterDocumentoAtivo(estado);
    if (!doc) return;
    const ids = idsSelecionadosEmOrdem(doc);
    if (!ids.length) { mostrarErro('Selecione ao menos uma página para excluir.', 4000); return; }
    solicitarExcluirPaginas(doc, ids);
});

/* ---------- Arrastar e soltar para reordenar ---------- */

function limparIndicadoresDnD() {
    for (const li of EL.listaPaginas.children) {
        li.classList.remove('is-arrastar-antes', 'is-arrastar-depois');
    }
}

function limparArrasto() {
    if (dndArraste) {
        dndArraste.li.classList.remove('is-arrastando');
        dndArraste = null;
    }
    limparIndicadoresDnD();
}

function ladoDoAlvo(liSobre, ev) {
    const rect = liSobre.getBoundingClientRect();
    return ev.clientX > rect.left + rect.width / 2 ? 'depois' : 'antes';
}

EL.listaPaginas.addEventListener('dragstart', (ev) => {
    if (ocupado) { ev.preventDefault(); return; }
    const li = ev.target.closest('.pdf-pagina');
    const doc = obterDocumentoAtivo(estado);
    if (!li || !doc) { ev.preventDefault(); return; }
    const indice = Array.from(EL.listaPaginas.children).indexOf(li);
    if (indice < 0) { ev.preventDefault(); return; }
    dndArraste = { li, paginaId: li.dataset.id, indice };
    li.classList.add('is-arrastando');
    try {
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', li.dataset.id);
    } catch (e) { /* alguns navegadores restringem dataTransfer */ }
});

EL.listaPaginas.addEventListener('dragover', (ev) => {
    if (!dndArraste) return;
    ev.preventDefault();
    try { ev.dataTransfer.dropEffect = 'move'; } catch (e) { /* opcional */ }
    const liSobre = ev.target.closest('.pdf-pagina');
    limparIndicadoresDnD();
    if (!liSobre || liSobre === dndArraste.li) return;
    liSobre.classList.add(ladoDoAlvo(liSobre, ev) === 'depois' ? 'is-arrastar-depois' : 'is-arrastar-antes');
});

EL.listaPaginas.addEventListener('drop', (ev) => {
    if (!dndArraste) return;
    ev.preventDefault();
    const arrastado = dndArraste;
    dndArraste = null;
    arrastado.li.classList.remove('is-arrastando');
    limparIndicadoresDnD();
    const doc = obterDocumentoAtivo(estado);
    if (!doc || ocupado) return;
    const origem = doc.paginas.findIndex((p) => p.id === arrastado.paginaId);
    if (origem < 0) return;
    let destino = origem;
    const liSobre = ev.target.closest('.pdf-pagina');
    if (liSobre && liSobre !== arrastado.li) {
        const alvoIdx = Array.from(EL.listaPaginas.children).indexOf(liSobre);
        if (alvoIdx < 0) return;
        const slot = alvoIdx + (ladoDoAlvo(liSobre, ev) === 'depois' ? 1 : 0);
        destino = slot - (origem < slot ? 1 : 0);
        destino = Math.max(0, Math.min(doc.paginas.length - 1, destino));
    }
    if (destino === origem) return;
    if (!moverPagina(doc, arrastado.paginaId, destino)) return;
    renderPaginas();
    atualizarInterfaceDocumento(doc);
    marcarResultadoDesatualizado(doc.id);
    anunciar(`Página movida para a posição ${destino + 1} de ${doc.paginas.length}.`);
    focarAcaoPagina(arrastado.paginaId, null);
});

EL.listaPaginas.addEventListener('dragend', limparArrasto);

/* ==========================================================
   7. DIÁLOGO DE CONFIRMAÇÃO
   ========================================================== */

function abrirDialogo({ titulo, texto, confirmarTexto = 'Confirmar', aoConfirmar, perigoso = true, focoInicial = null, retornoFoco = null }) {
    dialogoPendente = {
        aoConfirmar: typeof aoConfirmar === 'function' ? aoConfirmar : null,
        retornoFoco: retornoFoco || document.activeElement
    };
    EL.dialogoTitulo.textContent = titulo;
    EL.dialogoTexto.textContent = texto;
    EL.dialogoConfirmar.textContent = confirmarTexto;
    EL.dialogoConfirmar.className = perigoso ? 'pdf-btn pdf-btn--perigo-solido' : 'pdf-btn pdf-btn--primario';
    EL.dialogo.classList.toggle('is-remocao', perigoso);
    EL.dialogo.hidden = false;
    EL.app.inert = true;
    const alvo = focoInicial || EL.dialogoCancelar;
    try { alvo.focus(); } catch (e) { EL.dialogoCancelar.focus(); }
}

function fecharDialogo({ restaurar = true } = {}) {
    const pendente = dialogoPendente;
    dialogoPendente = null;
    EL.dialogo.hidden = true;
    EL.app.inert = false;
    if (!restaurar) return pendente;
    const foco = pendente && pendente.retornoFoco;
    if (foco && document.contains(foco) && !foco.disabled) {
        try { foco.focus(); } catch (e) { /* elemento antigo */ }
    }
    return pendente;
}

EL.dialogoCancelar.addEventListener('click', () => fecharDialogo());
EL.dialogoConfirmar.addEventListener('click', () => {
    const pendente = dialogoPendente;
    if (!pendente) return;
    fecharDialogo({ restaurar: false });
    if (pendente.aoConfirmar) pendente.aoConfirmar();
});
EL.dialogo.addEventListener('click', (ev) => {
    if (ev.target === EL.dialogo) fecharDialogo();
});

function solicitarExcluirPaginas(doc, ids) {
    if (ocupado || !doc) return;
    const alvos = new Set(ids || []);
    const numeros = [];
    doc.paginas.forEach((pagina, indice) => {
        if (alvos.has(pagina.id)) numeros.push(indice + 1);
    });
    if (!numeros.length) {
        mostrarErro('Selecione ao menos uma página para excluir.', 4500);
        return;
    }
    if (numeros.length >= doc.paginas.length) {
        mostrarErro('Não é possível excluir todas as páginas. Mantenha ao menos uma página no documento.', 6000);
        return;
    }
    const texto = `Isso removerá ${descreverPaginas(numeros)} de “${doc.nome}”. Você pode usar Desfazer logo depois se mudar de ideia.`;
    abrirDialogo({
        titulo: numeros.length === 1 ? 'Excluir esta página?' : `Excluir ${numeros.length} páginas?`,
        texto,
        confirmarTexto: 'Excluir páginas',
        perigoso: true,
        aoConfirmar: () => {
            const primeiraPos = doc.paginas.findIndex((p) => alvos.has(p.id));
            const r = excluirPaginas(doc, Array.from(alvos));
            if (!r.ok) { mostrarErro(r.erro, 6000); return; }
            renderPaginas();
            atualizarInterfaceDocumento(doc);
            marcarResultadoDesatualizado(doc.id);
            anunciar(`${r.quantidade} página${r.quantidade !== 1 ? 's' : ''} excluída${r.quantidade !== 1 ? 's' : ''}. Use Desfazer se precisar voltar.`);
            const cartoes = Array.from(EL.listaPaginas.children);
            const alvoIdx = Math.min(Math.max(primeiraPos, 0), cartoes.length - 1);
            const mini = cartoes[alvoIdx] ? cartoes[alvoIdx].querySelector('.pdf-pagina-mini') : null;
            (mini || EL.docNome).focus();
        }
    });
}

/* ==========================================================
   8. HISTÓRICO, DESCARTAR E REMOÇÃO DE DOCUMENTO
   ========================================================== */

EL.btnDescartar.addEventListener('click', () => {
    if (ocupado) return;
    const doc = obterDocumentoAtivo(estado);
    if (!doc || !documentoEstaEditado(doc)) return;
    const retorno = EL.btnDescartar;
    abrirDialogo({
        titulo: 'Descartar alterações?',
        texto: `“${doc.nome}” voltará ao PDF original (ordem, rotações e páginas excluídas). O arquivo no seu dispositivo não muda, mas estas edições serão perdidas.`,
        confirmarTexto: 'Descartar alterações',
        perigoso: true,
        retornoFoco: retorno,
        aoConfirmar: () => {
            const ok = descartarAlteracoes(doc);
            if (!ok) return;
            renderPaginas();
            atualizarInterfaceDocumento(doc);
            marcarResultadoDesatualizado(doc.id);
            anunciar('Alterações descartadas. O documento voltou ao PDF original.');
            EL.docNome.focus();
        }
    });
});

function aposDesfazerRefazer(doc, mensagem, botaoAcionado) {
    renderPaginas();
    atualizarInterfaceDocumento(doc);
    marcarResultadoDesatualizado(doc.id);
    anunciar(mensagem);
    if (botaoAcionado && botaoAcionado.disabled) {
        const outro = botaoAcionado === EL.btnDesfazer ? EL.btnRefazer : EL.btnDesfazer;
        if (outro && !outro.disabled) outro.focus();
        else if (estado.aba === 'organizar') EL.docNome.focus();
    }
}

EL.btnDesfazer.addEventListener('click', () => {
    if (ocupado) return;
    const doc = obterDocumentoAtivo(estado);
    if (!doc || !desfazer(doc)) return;
    aposDesfazerRefazer(doc, 'Última alteração desfeita.', EL.btnDesfazer);
});

EL.btnRefazer.addEventListener('click', () => {
    if (ocupado) return;
    const doc = obterDocumentoAtivo(estado);
    if (!doc || !refazer(doc)) return;
    aposDesfazerRefazer(doc, 'Última alteração refeita.', EL.btnRefazer);
});

function removerDocumentoDaSessao(doc) {
    if (!doc) return;
    marcarResultadoDesatualizado(doc.id);
    removerDocumento(estado, doc.id);
    liberarDocumento(doc.id);
    const restantes = estado.documentos.length;
    if (!restantes) {
        sincronizarSessao();
        try { EL.escolher.focus(); } catch (e) { /* opcional */ }
        anunciar(`PDF “${doc.nome}” removido. Nenhum PDF aberto.`);
        return;
    }
    sincronizarSessao();
    anunciar(`PDF “${doc.nome}” removido da sessão.`);
    if (estado.aba === 'juntar') EL.abaJuntar.focus();
    else EL.docNome.focus();
}

function solicitarRemoverDocumento(doc, retornoFoco = null) {
    if (ocupado || !doc) return;
    const editado = documentoEstaEditado(doc);
    abrirDialogo({
        titulo: 'Remover PDF da sessão?',
        texto: `“${doc.nome}” será retirado da memória deste app${editado ? ' e as edições não baixadas serão perdidas' : ''}. O arquivo original no seu dispositivo não é alterado.`,
        confirmarTexto: 'Remover PDF',
        perigoso: true,
        retornoFoco,
        aoConfirmar: () => removerDocumentoDaSessao(doc)
    });
}

EL.btnRemover.addEventListener('click', () => {
    const doc = obterDocumentoAtivo(estado);
    if (doc) solicitarRemoverDocumento(doc);
});

EL.selectDoc.addEventListener('change', () => {
    if (ocupado) return;
    if (!definirDocumentoAtivo(estado, EL.selectDoc.value)) return;
    const doc = obterDocumentoAtivo(estado);
    if (!doc) return;
    preencherSelectDocumentos();
    atualizarInterfaceDocumento(doc);
    if (estado.aba === 'organizar') {
        renderPaginas();
        atualizarPreviaDivisao();
    }
    anunciar(`Arquivo ativo: ${doc.nome}. ${doc.paginas.length} página${doc.paginas.length !== 1 ? 's' : ''}.`);
});

/* ==========================================================
   9. BAIXAR PDF EDITADO E ABRIR ARQUIVOS
   ========================================================== */

EL.btnBaixar.addEventListener('click', async () => {
    if (ocupado) return;
    const doc = obterDocumentoAtivo(estado);
    if (!doc) { mostrarErro('Abra um PDF antes de baixar.', 4500); return; }
    if (!doc.paginas.length) { mostrarErro('Não há páginas para baixar neste documento.', 4500); return; }

    esconderErro();
    definirOcupado(true);
    mostrarProgresso(true, 'Preparando o PDF…', 4);
    try {
        const resultado = await gerarPdfEditado(doc, {
            onProgresso: (pct, texto) => mostrarProgresso(true, texto, pct)
        });
        const nome = nomeEditado(doc.nome);
        const arquivo = { nome, bytes: resultado.bytes, tamanho: resultado.bytes.length, mime: 'application/pdf' };
        mostrarProgresso(false);
        definirOcupado(false);
        const editado = documentoEstaEditado(doc);
        mostrarResultado({
            tipo: 'editado',
            docId: doc.id,
            resumo: 'PDF editado pronto',
            descricao: `“${nome}” · ${doc.paginas.length} página${doc.paginas.length !== 1 ? 's' : ''}${editado ? ' com as edições atuais' : ' (sem alterações; cópia do original)'}.`,
            arquivos: [arquivo]
        });
        baixarArquivo(arquivo);
    } catch (erro) {
        mostrarProgresso(false);
        definirOcupado(false);
        mostrarErro(mensagemErroPdf(erro, 'operacao'), 8000);
    }
});

async function abrirArquivos(entrada, opcoes = {}) {
    const arquivos = Array.from(entrada || []);
    if (!arquivos.length) return;
    if (ocupado) {
        mostrarErro('Aguarde o processamento atual terminar antes de abrir outros PDFs.', 4500);
        return;
    }
    const espaco = MAX_ARQUIVOS_SESSAO - estado.documentos.length;
    if (espaco <= 0) {
        mostrarErro(`Limite de ${MAX_ARQUIVOS_SESSAO} PDFs por sessão. Remova algum arquivo antes de adicionar mais.`, 6500);
        return;
    }

    const excedentes = Math.max(0, arquivos.length - espaco);
    const lote = arquivos.slice(0, espaco);
    let ignorados = Math.max(0, Number(opcoes.ignorados) || 0);
    const erros = [];
    const adicionados = [];

    esconderErro();
    definirOcupado(true);
    mostrarProgresso(true, 'Preparando os arquivos…', 0);
    try {
        for (let i = 0; i < lote.length; i += 1) {
            const arquivo = lote[i];
            const nome = String(arquivo.name || 'documento.pdf');
            try {
                const meta = await lerPdf(arquivo, {
                    id: novoIdDocumento(),
                    onProgresso: (pct, texto) => mostrarProgresso(
                        true,
                        `${lote.length > 1 ? `Arquivo ${i + 1} de ${lote.length} · ` : ''}${texto}`,
                        pct
                    )
                });
                adicionarDocumento(estado, meta);
                adicionados.push(meta);
            } catch (erro) {
                erros.push({ nome, mensagem: mensagemErroPdf(erro, 'abrir'), detalhe: String(erro && erro.message || '') });
            }
        }
    } finally {
        mostrarProgresso(false);
    }

    if (adicionados.length) {
        definirDocumentoAtivo(estado, adicionados[0].id);
        marcarResultadoDesatualizado(adicionados[0].id);
        if (estado.aba === 'juntar') {
            sincronizarSessao({ renderizar: false });
        } else {
            sincronizarSessao({ renderizar: true });
        }
        if (adicionados.length === 1) {
            const meta = adicionados[0];
            anunciar(`PDF “${meta.nome}” adicionado: ${meta.totalPaginas} página${meta.totalPaginas !== 1 ? 's' : ''}. ${estado.documentos.length} de ${MAX_ARQUIVOS_SESSAO} PDFs na sessão.`);
        } else {
            anunciar(`${adicionados.length} PDFs adicionados à sessão. ${estado.documentos.length} de ${MAX_ARQUIVOS_SESSAO} PDFs na sessão.`);
        }
    }

    definirOcupado(false);
    if (!adicionados.length) sincronizarSessao({ renderizar: false });

    const partesAviso = [];
    if (erros.length === 1) {
        const erro = erros[0];
        partesAviso.push(erro.mensagem.includes(erro.nome) ? erro.mensagem : `“${erro.nome}”: ${erro.mensagem}`);
    } else if (erros.length > 1) {
        const nomes = erros.slice(0, 4).map((e) => `“${e.nome}”`).join(', ') + (erros.length > 4 ? '…' : '');
        partesAviso.push(`${erros.length} arquivos não foram abertos (${nomes}). Primeiro problema: ${erros[0].mensagem}`);
    }
    if (ignorados > 0) {
        partesAviso.push(ignorados === 1
            ? '1 arquivo que não era PDF foi ignorado.'
            : `${ignorados} arquivos que não eram PDF foram ignorados.`);
    }
    if (excedentes > 0) {
        partesAviso.push(excedentes === 1
            ? `1 arquivo excedente não foi adicionado por causa do limite de ${MAX_ARQUIVOS_SESSAO} PDFs por sessão.`
            : `${excedentes} arquivos excedentes não foram adicionados por causa do limite de ${MAX_ARQUIVOS_SESSAO} PDFs por sessão.`);
    }
    if (partesAviso.length) mostrarErro(partesAviso.join(' '), 9000);
}

EL.escolher.addEventListener('click', () => { if (!ocupado) EL.arquivoInput.click(); });
EL.btnAdicionar.addEventListener('click', () => { if (!ocupado) EL.arquivoInput.click(); });
EL.btnJuntarAdd.addEventListener('click', () => { if (!ocupado) EL.arquivoInput.click(); });

EL.arquivoInput.addEventListener('change', (ev) => {
    const arquivos = Array.from(ev.target.files || []);
    ev.target.value = '';
    if (!arquivos.length) return;
    const pdfs = arquivos.filter(ehArquivoPdf);
    const ignorados = arquivos.length - pdfs.length;
    if (!pdfs.length) {
        mostrarErro('Escolha arquivos PDF. Nenhum arquivo compatível foi selecionado.', 5500);
        return;
    }
    abrirArquivos(pdfs, { ignorados });
});

/* ==========================================================
   10. DIVISÃO DO PDF
   ========================================================== */

EL.formDividir.addEventListener('change', (ev) => {
    if (ev.target === EL.campoPaginas) return;
    EL.campoPaginasErro.hidden = true;
    atualizarPreviaDivisao();
});

EL.campoPaginas.addEventListener('input', () => {
    EL.campoPaginasErro.hidden = true;
    clearTimeout(previaTimer);
    previaTimer = setTimeout(atualizarPreviaDivisao, 220);
});

EL.formDividir.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (ocupado) return;
    const doc = obterDocumentoAtivo(estado);
    if (!doc) { mostrarErro('Abra um PDF antes de dividir.', 4500); return; }

    const modo = obterModoDivisao();
    const texto = EL.campoPaginas.value.trim();
    const plano = planejarDivisao(doc, modo, texto);
    if (!plano.ok) {
        if (plano.usaCampo) {
            EL.campoPaginasErro.textContent = plano.erro;
            EL.campoPaginasErro.hidden = false;
            EL.campoPaginas.setAttribute('aria-invalid', 'true');
            try { EL.campoPaginas.focus(); } catch (e) { /* opcional */ }
        } else {
            mostrarErro(plano.erro, 6000);
        }
        return;
    }

    EL.campoPaginasErro.hidden = true;
    EL.campoPaginas.setAttribute('aria-invalid', 'false');
    esconderErro();
    definirOcupado(true);
    mostrarProgresso(true, 'Dividindo o PDF…', 4);
    try {
        const arquivos = await dividirPdf(doc, plano.grupos, plano.nomes, {
            onProgresso: (pct, txt) => mostrarProgresso(true, txt, pct)
        });
        const lista = arquivos.map((a) => ({
            nome: a.nome,
            bytes: a.bytes,
            tamanho: a.tamanho,
            mime: 'application/pdf'
        }));

        let zip = null;
        if (lista.length > 1) {
            const z = await criarZipPdf(lista, {
                onProgresso: (pct, txt) => mostrarProgresso(true, txt, pct)
            });
            zip = {
                nome: `${baseDoNome(doc.nome)}-dividido.zip`,
                bytes: z.bytes,
                tamanho: z.tamanho,
                mime: 'application/zip'
            };
        }

        mostrarProgresso(false);
        definirOcupado(false);
        const resumo = lista.length === 1 ? 'PDF dividido pronto' : `${lista.length} PDFs prontos`;
        const extra = lista.length > 1
            ? ' Os arquivos também estão disponíveis em um ZIP local, listado como resultado.'
            : '';
        mostrarResultado({
            tipo: 'dividido',
            docId: doc.id,
            resumo,
            descricao: `${plano.descricao}${extra}`,
            arquivos: lista,
            zip
        });
        baixarArquivo(zip || lista[0]);
    } catch (erro) {
        mostrarProgresso(false);
        definirOcupado(false);
        mostrarErro(mensagemErroPdf(erro, 'operacao'), 8000);
    }
});

/* ==========================================================
   11. JUNTAR PDFS
   ========================================================== */

function focarAcaoJuntar(docId, acao) {
    const item = Array.from(EL.listaJuntar.children).find((li) => li.dataset.id === docId);
    if (!item) return;
    let alvo = item.querySelector(`button[data-acao="${acao}"]`);
    if (!alvo || alvo.disabled) {
        alvo = item.querySelector('button[data-acao]:not([disabled])');
    }
    if (alvo) {
        try { alvo.focus(); } catch (e) { /* opcional */ }
    }
}

function renderJuntar() {
    const docs = estado.documentos;
    const total = docs.reduce((soma, doc) => soma + doc.paginas.length, 0);
    EL.listaJuntar.replaceChildren();

    docs.forEach((doc, indice) => {
        const li = document.createElement('li');
        li.className = 'pdf-juntar-item';
        li.dataset.id = doc.id;

        const info = document.createElement('div');
        info.className = 'pdf-juntar-info';
        const nome = document.createElement('div');
        nome.className = 'pdf-juntar-nome';
        nome.textContent = doc.nome;
        nome.title = doc.nome;
        const paginas = document.createElement('div');
        paginas.className = 'pdf-juntar-paginas';
        const n = doc.paginas.length;
        paginas.textContent = `${n} página${n !== 1 ? 's' : ''} · ${indice + 1}º na ordem${documentoEstaEditado(doc) ? ' · editado' : ''}`;
        info.append(nome, paginas);

        const acoes = document.createElement('div');
        acoes.className = 'pdf-juntar-acoes';
        acoes.setAttribute('role', 'group');
        acoes.setAttribute('aria-label', `Ações para ${doc.nome}`);
        const definicoes = [
            { acao: 'subir', texto: '↑', title: 'Mover documento para cima', rotulo: `Mover ${doc.nome} para cima`, desabilitado: ocupado || indice === 0 },
            { acao: 'descer', texto: '↓', title: 'Mover documento para baixo', rotulo: `Mover ${doc.nome} para baixo`, desabilitado: ocupado || indice === docs.length - 1 },
            { acao: 'remover', texto: '🗑', title: 'Remover documento da sessão', rotulo: `Remover ${doc.nome} da sessão`, desabilitado: ocupado, extra: 'pdf-juntar-acao--remover' }
        ];
        for (const def of definicoes) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `pdf-juntar-acao${def.extra ? ` ${def.extra}` : ''}`;
            b.dataset.acao = def.acao;
            b.title = def.title;
            b.setAttribute('aria-label', def.rotulo);
            b.textContent = def.texto;
            b.disabled = Boolean(def.desabilitado);
            acoes.appendChild(b);
        }

        li.append(info, acoes);
        EL.listaJuntar.appendChild(li);
    });

    EL.resumoJuntar.textContent = docs.length
        ? `${docs.length} documento${docs.length !== 1 ? 's' : ''} · ${total} página${total !== 1 ? 's' : ''} no total.`
        : 'Nenhum PDF na sessão.';
    EL.descricaoJuntar.textContent = docs.length
        ? `Os PDFs entram nesta ordem, já com as edições feitas no organizador. O arquivo final terá ${total} página${total !== 1 ? 's' : ''}.`
        : 'Adicione PDFs para juntar.';
    EL.nomeJuntar.textContent = docs.length ? nomeUnido(docs) : 'documentos-unidos.pdf';
    EL.btnJuntar.disabled = ocupado || !docs.length;
}

EL.listaJuntar.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[data-acao]');
    if (!btn || btn.disabled || ocupado) return;
    const li = btn.closest('.pdf-juntar-item');
    if (!li) return;
    const doc = obterDocumento(estado, li.dataset.id);
    if (!doc) return;
    const acao = btn.dataset.acao;

    if (acao === 'subir' || acao === 'descer') {
        const direcao = acao === 'subir' ? 'cima' : 'baixo';
        if (!moverDocumento(estado, doc.id, direcao)) return;
        marcarResultadoDesatualizado(doc.id);
        renderJuntar();
        const novaPos = estado.documentos.findIndex((d) => d.id === doc.id) + 1;
        anunciar(`“${doc.nome}” movido para a posição ${novaPos} de ${estado.documentos.length}.`);
        atualizarInterfaceDocumento(obterDocumentoAtivo(estado));
        focarAcaoJuntar(doc.id, acao);
        return;
    }
    if (acao === 'remover') solicitarRemoverDocumento(doc, btn);
});

EL.btnJuntar.addEventListener('click', async () => {
    if (ocupado) return;
    if (!estado.documentos.length) { mostrarErro('Adicione ao menos um PDF para juntar.', 4500); return; }

    esconderErro();
    definirOcupado(true);
    mostrarProgresso(true, 'Preparando a junção…', 3);
    try {
        const resultado = await juntarPdfs(estado.documentos, {
            onProgresso: (pct, txt) => mostrarProgresso(true, txt, pct)
        });
        const nome = nomeUnido(estado.documentos);
        const arquivo = {
            nome,
            bytes: resultado.bytes,
            tamanho: resultado.bytes.length,
            mime: 'application/pdf'
        };
        mostrarProgresso(false);
        definirOcupado(false);
        const nDocs = resultado.totalDocumentos;
        const nPag = resultado.totalPaginas;
        mostrarResultado({
            tipo: 'unido',
            resumo: 'PDFs juntados',
            descricao: `${nDocs} documento${nDocs !== 1 ? 's' : ''} em um único PDF com ${nPag} página${nPag !== 1 ? 's' : ''}. Arquivo: “${nome}”.`,
            arquivos: [arquivo]
        });
        baixarArquivo(arquivo);
    } catch (erro) {
        mostrarProgresso(false);
        definirOcupado(false);
        mostrarErro(mensagemErroPdf(erro, 'operacao'), 8000);
    }
});

/* ==========================================================
   12. BUSCA DE AÇÕES (FILTRAR, DESTACAR E EXECUTAR)
   ========================================================== */

function rolarPara(el) {
    if (!el) return;
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { el.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'center' }); } catch (e) { /* opcional */ }
}

function focarElemento(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
}

let destaqueTimer = null;
function destacarTemporario(el) {
    if (!el) return;
    clearTimeout(destaqueTimer);
    document.querySelectorAll('.pdf-destacada-foco').forEach((n) => n.classList.remove('pdf-destacada-foco'));
    el.classList.add('pdf-destacada-foco');
    destaqueTimer = setTimeout(() => el.classList.remove('pdf-destacada-foco'), 2400);
}

function revelarDividir() {
    ativarAba('organizar');
    const card = EL.formDividir.closest('.pdf-card');
    rolarPara(card || EL.formDividir);
    destacarTemporario(EL.btnDividir);
    if (!EL.campoPaginasWrap.hidden) focarElemento(EL.campoPaginas);
    else focarElemento(EL.btnDividir);
}

function revelarJuntar() {
    ativarAba('juntar');
    rolarPara(EL.btnJuntar.closest('.pdf-card'));
    destacarTemporario(EL.btnJuntar);
    if (!EL.btnJuntar.disabled) focarElemento(EL.btnJuntar);
    else focarElemento(EL.btnJuntarAdd);
}

const ACOES_BUSCA = [
    {
        id: 'girar-esq',
        icone: '↺',
        rotulo: 'Girar selecionadas para a esquerda',
        dica: '90° anti-horário',
        termos: 'girar esquerda rotacionar pagina selecionadas',
        alvos: () => [EL.btnGirarEsq],
        disponivel: () => !EL.btnGirarEsq.disabled,
        motivoIndisponivel: 'Selecione ao menos uma página para girar.',
        executar: () => EL.btnGirarEsq.click()
    },
    {
        id: 'girar-dir',
        icone: '↻',
        rotulo: 'Girar selecionadas para a direita',
        dica: '90° horário',
        termos: 'girar direita rotacionar pagina selecionadas',
        alvos: () => [EL.btnGirarDir],
        disponivel: () => !EL.btnGirarDir.disabled,
        motivoIndisponivel: 'Selecione ao menos uma página para girar.',
        executar: () => EL.btnGirarDir.click()
    },
    {
        id: 'mover-cima',
        icone: '↑',
        rotulo: 'Mover selecionadas para cima',
        dica: 'Troca a ordem das páginas',
        termos: 'mover cima subir ordem pagina selecionadas',
        alvos: () => [EL.btnMoverCima],
        disponivel: () => !EL.btnMoverCima.disabled,
        motivoIndisponivel: 'Selecione páginas que ainda possam subir na ordem.',
        executar: () => EL.btnMoverCima.click()
    },
    {
        id: 'mover-baixo',
        icone: '↓',
        rotulo: 'Mover selecionadas para baixo',
        dica: 'Troca a ordem das páginas',
        termos: 'mover baixo descer ordem pagina selecionadas',
        alvos: () => [EL.btnMoverBaixo],
        disponivel: () => !EL.btnMoverBaixo.disabled,
        motivoIndisponivel: 'Selecione páginas que ainda possam descer na ordem.',
        executar: () => EL.btnMoverBaixo.click()
    },
    {
        id: 'excluir',
        icone: '🗑',
        rotulo: 'Excluir páginas selecionadas',
        dica: 'Pede confirmação antes de remover',
        termos: 'excluir apagar deletar remover pagina selecionadas',
        alvos: () => [EL.btnExcluir],
        disponivel: () => !EL.btnExcluir.disabled,
        motivoIndisponivel: 'Selecione ao menos uma página para excluir.',
        executar: () => EL.btnExcluir.click()
    },
    {
        id: 'selecionar',
        icone: '☑',
        rotulo: 'Selecionar todas as páginas',
        dica: 'Marca o documento inteiro',
        termos: 'selecionar todas marcar pagina',
        alvos: () => [EL.btnSelecionarTodas],
        disponivel: () => !EL.btnSelecionarTodas.disabled,
        motivoIndisponivel: 'Abra um PDF para selecionar as páginas.',
        executar: () => EL.btnSelecionarTodas.click()
    },
    {
        id: 'limpar',
        icone: '☐',
        rotulo: 'Limpar seleção de páginas',
        dica: 'Desmarca todas as páginas',
        termos: 'limpar selecao desmarcar pagina',
        alvos: () => [EL.btnLimparSelecao],
        disponivel: () => !EL.btnLimparSelecao.disabled,
        motivoIndisponivel: 'Não há páginas selecionadas para limpar.',
        executar: () => EL.btnLimparSelecao.click()
    },
    {
        id: 'dividir',
        icone: '✂️',
        rotulo: 'Dividir o PDF',
        dica: 'Páginas escolhidas, intervalos ou uma por página',
        termos: 'dividir separar partir recortar intervalo pagina arquivo',
        alvos: () => [EL.btnDividir],
        disponivel: () => !EL.btnDividir.disabled,
        motivoIndisponivel: 'Abra um PDF com páginas antes de dividir.',
        executar: revelarDividir
    },
    {
        id: 'juntar',
        icone: '🔗',
        rotulo: 'Juntar PDFs',
        dica: 'Unir documentos na ordem escolhida',
        termos: 'juntar unir combinar mesclar documentos pdf',
        alvos: () => [EL.btnJuntar],
        disponivel: () => Boolean(estado.documentos.length) && !ocupado,
        motivoIndisponivel: 'Adicione ao menos um PDF para abrir a área de junção.',
        executar: revelarJuntar
    },
    {
        id: 'baixar',
        icone: '⬇',
        rotulo: 'Baixar o PDF editado',
        dica: 'Gera uma cópia com as edições atuais',
        termos: 'baixar salvar exportar download resultado pdf editado',
        alvos: () => [EL.btnBaixar],
        disponivel: () => !EL.btnBaixar.disabled,
        motivoIndisponivel: 'Abra um PDF antes de baixar.',
        executar: () => EL.btnBaixar.click()
    },
    {
        id: 'adicionar',
        icone: '＋',
        rotulo: 'Adicionar PDFs',
        dica: 'Abrir mais arquivos na sessão',
        termos: 'adicionar abrir carregar escolher novo pdf arquivo',
        alvos: () => [estado.documentos.length ? EL.btnAdicionar : EL.escolher],
        disponivel: () => estado.documentos.length < MAX_ARQUIVOS_SESSAO && !ocupado,
        motivoIndisponivel: ocupado
            ? 'Aguarde o processamento atual terminar.'
            : `Limite de ${MAX_ARQUIVOS_SESSAO} PDFs por sessão atingido.`,
        executar: () => (estado.documentos.length ? EL.btnAdicionar : EL.escolher).click()
    },
    {
        id: 'remover',
        icone: '⏏',
        rotulo: 'Remover o PDF ativo da sessão',
        dica: 'Tira o arquivo da memória do app',
        termos: 'remover fechar documento pdf ativo sessao',
        alvos: () => [EL.btnRemover],
        disponivel: () => !EL.btnRemover.disabled,
        motivoIndisponivel: 'Abra um PDF antes de remover.',
        executar: () => EL.btnRemover.click()
    },
    {
        id: 'desfazer',
        icone: '↶',
        rotulo: 'Desfazer a última alteração',
        dica: 'Volta uma etapa do histórico',
        termos: 'desfazer voltar historico alteracao',
        alvos: () => [EL.btnDesfazer],
        disponivel: () => !EL.btnDesfazer.disabled,
        motivoIndisponivel: 'Não há alterações para desfazer.',
        executar: () => EL.btnDesfazer.click()
    },
    {
        id: 'refazer',
        icone: '↷',
        rotulo: 'Refazer a última alteração',
        dica: 'Avança uma etapa do histórico',
        termos: 'refazer avancar historico alteracao',
        alvos: () => [EL.btnRefazer],
        disponivel: () => !EL.btnRefazer.disabled,
        motivoIndisponivel: 'Não há alterações desfeitas para refazer.',
        executar: () => EL.btnRefazer.click()
    },
    {
        id: 'descartar',
        icone: '⟲',
        rotulo: 'Descartar alterações do PDF',
        dica: 'Voltar o documento ao original',
        termos: 'descartar resetar restaurar original alteracoes pdf',
        alvos: () => [EL.btnDescartar],
        disponivel: () => !EL.btnDescartar.disabled,
        motivoIndisponivel: 'O documento ativo não tem alterações para descartar.',
        executar: () => EL.btnDescartar.click()
    }
];

for (const acao of ACOES_BUSCA) {
    acao.textoBusca = normalizarTexto(`${acao.rotulo} ${acao.dica} ${acao.termos} ${acao.id}`);
}

function removerDestaquesAcoes() {
    for (const el of acoesDestacadas) el.classList.remove('pdf-destacada');
    acoesDestacadas.clear();
}

function acaoCorresponde(acao, tokens) {
    if (!tokens.length) return false;
    // Cada termo precisa começar no início de uma palavra (evita que "mover" case com "remover").
    return tokens.every((token) => {
        try {
            return new RegExp(`(^|[^\\p{L}\\p{N}])${escaparRegex(token)}`, 'u').test(acao.textoBusca);
        } catch (e) {
            return acao.textoBusca.includes(token);
        }
    });
}

function limparBusca({ focar = true, limparCampo = true } = {}) {
    clearTimeout(buscaTimer);
    buscaTimer = null;
    if (limparCampo) EL.busca.value = '';
    EL.buscaLimpar.hidden = true;
    EL.buscaResultados.hidden = true;
    EL.buscaResultados.replaceChildren();
    EL.buscaStatus.textContent = '';
    removerDestaquesAcoes();
    if (focar) focarElemento(EL.busca);
}

function executarAcaoBusca(acao) {
    if (!acao) return;
    const disponivel = typeof acao.disponivel === 'function' ? Boolean(acao.disponivel()) : true;
    limparBusca({ focar: true, limparCampo: true });
    if (!disponivel) {
        mostrarErro(acao.motivoIndisponivel || 'Esta ação não está disponível agora.', 5000);
        return;
    }
    try {
        acao.executar();
    } catch (erro) {
        console.error('[EditorPdf] Falha ao executar ação da busca:', erro);
        mostrarErro('Não foi possível executar a ação agora. Tente novamente.', 5500);
    }
}

function renderBusca(consulta) {
    removerDestaquesAcoes();
    EL.buscaResultados.replaceChildren();
    EL.buscaResultados.hidden = true;
    EL.buscaStatus.textContent = '';

    const bruto = String(consulta ?? '').trim();
    EL.buscaLimpar.hidden = !bruto;
    if (!bruto) return;

    const tokens = normalizarTexto(bruto).split(/\s+/).filter(Boolean);
    const encontrados = ACOES_BUSCA.filter((acao) => acaoCorresponde(acao, tokens));

    for (const acao of encontrados) {
        for (const alvo of (typeof acao.alvos === 'function' ? acao.alvos() : [])) {
            if (alvo) {
                alvo.classList.add('pdf-destacada');
                acoesDestacadas.add(alvo);
            }
        }
    }

    if (!encontrados.length) {
        const vazio = document.createElement('p');
        vazio.className = 'pdf-busca-vazio';
        vazio.textContent = `Nenhuma ação encontrada para “${bruto}”. Tente girar, dividir, juntar, mover ou baixar.`;
        EL.buscaResultados.appendChild(vazio);
        EL.buscaResultados.hidden = false;
        EL.buscaStatus.textContent = 'Nenhuma ação encontrada.';
        return;
    }

    for (const acao of encontrados) {
        const disponivel = typeof acao.disponivel === 'function' ? Boolean(acao.disponivel()) : true;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'pdf-busca-item';
        if (!disponivel) {
            item.classList.add('is-indisponivel');
            item.setAttribute('aria-disabled', 'true');
        }
        const icone = document.createElement('span');
        icone.className = 'pdf-busca-item-icone';
        icone.setAttribute('aria-hidden', 'true');
        icone.textContent = acao.icone;
        const textos = document.createElement('span');
        textos.className = 'pdf-busca-item-textos';
        const titulo = document.createElement('span');
        titulo.className = 'pdf-busca-item-titulo';
        titulo.innerHTML = destacarTexto(acao.rotulo, bruto);
        const dica = document.createElement('span');
        dica.className = 'pdf-busca-item-dica';
        const textoDica = disponivel ? acao.dica : `${acao.dica} — indisponível agora`;
        dica.innerHTML = destacarTexto(textoDica, bruto);
        textos.append(titulo, dica);
        item.append(icone, textos);
        item.addEventListener('click', () => executarAcaoBusca(acao));
        EL.buscaResultados.appendChild(item);
    }

    EL.buscaResultados.hidden = false;
    EL.buscaStatus.textContent = encontrados.length === 1
        ? '1 ação encontrada. Use seta para baixo para navegar.'
        : `${encontrados.length} ações encontradas. Use seta para baixo para navegar.`;
}

EL.busca.addEventListener('input', () => {
    clearTimeout(buscaTimer);
    const consulta = EL.busca.value;
    EL.buscaLimpar.hidden = !consulta.trim();
    buscaTimer = setTimeout(() => renderBusca(consulta), 120);
});

EL.buscaLimpar.addEventListener('click', () => limparBusca());

EL.busca.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
        ev.preventDefault();
        limparBusca();
        return;
    }
    if (ev.key === 'ArrowDown') {
        const itens = Array.from(EL.buscaResultados.querySelectorAll('.pdf-busca-item'));
        if (!EL.buscaResultados.hidden && itens.length) {
            ev.preventDefault();
            itens[0].focus();
        }
        return;
    }
    if (ev.key === 'Enter') {
        const itens = Array.from(EL.buscaResultados.querySelectorAll('.pdf-busca-item'));
        if (!EL.buscaResultados.hidden && itens.length) {
            ev.preventDefault();
            itens[0].click();
        }
    }
});

EL.buscaResultados.addEventListener('keydown', (ev) => {
    const itens = Array.from(EL.buscaResultados.querySelectorAll('.pdf-busca-item'));
    const indice = itens.indexOf(document.activeElement);
    if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (itens.length) itens[Math.min(indice + 1, itens.length - 1)].focus();
    } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (indice <= 0) focarElemento(EL.busca);
        else itens[indice - 1].focus();
    } else if (ev.key === 'Home') {
        ev.preventDefault();
        if (itens.length) itens[0].focus();
    } else if (ev.key === 'End') {
        ev.preventDefault();
        if (itens.length) itens[itens.length - 1].focus();
    } else if (ev.key === 'Escape') {
        ev.preventDefault();
        limparBusca();
    }
});

/* ==========================================================
   13. ABAS, PAINEL INFERIOR (CELULAR) E TECLADO GLOBAL
   ========================================================== */

EL.abaOrganizar.addEventListener('click', () => ativarAba('organizar'));
EL.abaJuntar.addEventListener('click', () => ativarAba('juntar'));

EL.abaOrganizar.parentElement.addEventListener('keydown', (ev) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
    ev.preventDefault();
    let destino = estado.aba === 'organizar' ? 'juntar' : 'organizar';
    if (ev.key === 'Home') destino = 'organizar';
    else if (ev.key === 'End') destino = 'juntar';
    if (destino !== estado.aba) ativarAba(destino, { focar: true });
    else (destino === 'organizar' ? EL.abaOrganizar : EL.abaJuntar).focus();
});

function abrirMaisAcoes() {
    if (!mediaMobileAcoes.matches || maisAcoesAberto) return;
    maisAcoesAberto = true;
    EL.maisAcoes.classList.add('is-aberto');
    EL.maisBackdrop.hidden = false;
    EL.btnMaisToggle.setAttribute('aria-expanded', 'true');
    try { EL.btnMaisFechar.focus(); } catch (e) { /* opcional */ }
}

function fecharMaisAcoes({ restaurar = true } = {}) {
    if (!maisAcoesAberto) return;
    maisAcoesAberto = false;
    EL.maisAcoes.classList.remove('is-aberto');
    EL.maisBackdrop.hidden = true;
    EL.btnMaisToggle.setAttribute('aria-expanded', 'false');
    if (restaurar && mediaMobileAcoes.matches) focarElemento(EL.btnMaisToggle);
}

EL.btnMaisToggle.addEventListener('click', () => {
    if (maisAcoesAberto) fecharMaisAcoes();
    else abrirMaisAcoes();
});
EL.btnMaisFechar.addEventListener('click', () => fecharMaisAcoes());
EL.maisBackdrop.addEventListener('click', () => fecharMaisAcoes());

const aoMudarMidiaMaisAcoes = (ev) => { if (!ev.matches) fecharMaisAcoes({ restaurar: false }); };
if (typeof mediaMobileAcoes.addEventListener === 'function') mediaMobileAcoes.addEventListener('change', aoMudarMidiaMaisAcoes);
else if (typeof mediaMobileAcoes.addListener === 'function') mediaMobileAcoes.addListener(aoMudarMidiaMaisAcoes);

document.addEventListener('keydown', (ev) => {
    if (!EL.dialogo.hidden) {
        if (ev.key === 'Escape') {
            ev.preventDefault();
            fecharDialogo();
            return;
        }
        if (ev.key === 'Tab') {
            const focaveis = Array.from(EL.dialogo.querySelectorAll('button:not([disabled])'));
            if (!focaveis.length) { ev.preventDefault(); return; }
            const primeiro = focaveis[0];
            const ultimo = focaveis[focaveis.length - 1];
            const ativo = document.activeElement;
            const fora = !EL.dialogo.contains(ativo);
            if (ev.shiftKey && (ativo === primeiro || fora)) {
                ev.preventDefault();
                ultimo.focus();
            } else if (!ev.shiftKey && (ativo === ultimo || fora)) {
                ev.preventDefault();
                primeiro.focus();
            }
        }
        return;
    }
    if (ev.key === 'Escape' && maisAcoesAberto) {
        ev.preventDefault();
        fecharMaisAcoes();
    }
});

/* ==========================================================
   14. ARRASTE GLOBAL DE ARQUIVOS SOBRE A PÁGINA
   ========================================================== */

function ehArquivoPdf(arquivo) {
    if (!arquivo) return false;
    const tipo = String(arquivo.type || '').toLowerCase();
    const nome = String(arquivo.name || '').toLowerCase();
    return tipo === 'application/pdf' || nome.endsWith('.pdf');
}

function temArquivosArrastados(ev) {
    const dt = ev.dataTransfer;
    if (!dt || !dt.types) return false;
    try { return Array.from(dt.types).includes('Files'); } catch (e) { return false; }
}

function mostrarOverlayArraste(mostrar) {
    EL.overlayArraste.classList.toggle('is-visivel', Boolean(mostrar));
    EL.overlayArraste.setAttribute('aria-hidden', mostrar ? 'false' : 'true');
}

document.addEventListener('dragenter', (ev) => {
    if (!temArquivosArrastados(ev)) return;
    ev.preventDefault();
    if (!ocupado) mostrarOverlayArraste(true);
});

document.addEventListener('dragover', (ev) => {
    if (!temArquivosArrastados(ev)) return;
    ev.preventDefault();
    if (!ocupado) mostrarOverlayArraste(true);
});

document.addEventListener('dragleave', (ev) => {
    if (!temArquivosArrastados(ev)) return;
    if (!ev.relatedTarget) mostrarOverlayArraste(false);
});

document.addEventListener('drop', (ev) => {
    const dt = ev.dataTransfer;
    const arquivos = dt && dt.files ? Array.from(dt.files) : [];
    if (!arquivos.length) {
        mostrarOverlayArraste(false);
        return;
    }
    ev.preventDefault();
    mostrarOverlayArraste(false);
    if (!EL.dialogo.hidden) return;

    const pdfs = arquivos.filter(ehArquivoPdf);
    const ignorados = arquivos.length - pdfs.length;
    if (!pdfs.length) {
        mostrarErro('Solte arquivos PDF para abrir. Nenhum arquivo compatível foi encontrado.', 5500);
        return;
    }
    abrirArquivos(pdfs, { ignorados });
});

document.addEventListener('dragend', () => mostrarOverlayArraste(false));

/* ==========================================================
   15. FECHAMENTO, LIMPEZA E INICIALIZAÇÃO
   ========================================================== */

EL.erroFechar.addEventListener('click', esconderErro);

EL.resultadoFechar.addEventListener('click', () => {
    limparResultado();
    anunciar('Resultado fechado.');
    if (estado.documentos.length) {
        if (estado.aba === 'juntar') focarElemento(EL.abaJuntar);
        else focarElemento(EL.docNome);
    }
});

window.addEventListener('pagehide', (ev) => {
    if (!ev.persisted) liberarTudo();
});
window.addEventListener('beforeunload', liberarTudo);

function iniciar() {
    aplicarAbasUI();
    preencherSelectDocumentos();
    sincronizarSessao({ renderizar: false });
    mostrarProgresso(false);
    esconderErro();
    anunciar('Editor de PDF pronto. Escolha ou arraste PDFs para começar.');
}

iniciar();

