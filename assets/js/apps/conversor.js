/* ==========================================================
   CONVERSOR DE ARQUIVOS - controlador da página
   ==========================================================
   - Catálogo de conversões com busca (sem acento/maiúsculas),
     filtros por categoria, favoritas e mais usadas.
   - Tela de conversão com seleção por arrastar/soltar ou
     botão, opções específicas, avisos de perda, progresso
     real, cancelamento e resultado para download.
   - Tudo roda localmente (libs em /lib/conversor + workers).
     Arquivos ficam só na memória; o localStorage guarda
     somente IDs de favoritas e contagem de uso das
     ferramentas — nunca arquivos, nomes ou conteúdo.
   ========================================================== */

import { validarSessaoAtual } from '../core/auth-guard.js?v=21';
import { carregarMarcaComFoto, observarMarcaCompartilhada } from '../core/brand.js?v=21';
import {
    CATEGORIAS,
    MAPA_CATEGORIAS,
    FORMATOS,
    RECURSOS,
    construirCatalogo,
    filtrarFerramentas,
    normalizarTexto,
    rotuloFormato,
    aceitarEntrada,
    limitesDaFerramenta,
    saidasCompativeis,
    recursosDaConversao,
    avisosDaConversao
} from './conversor-catalogo.js?v=21';
import {
    ErroConversao,
    ehCancelado,
    mensagemDeErro,
    formatarTamanho,
    validarSelecao,
    nomeSaidaPadrao
} from './conversor-validacao.js?v=21';
import { detectarCapacidades } from './conversor-recurso.js?v=21';
import {
    iniciarMonitorRede,
    iniciarJanelaConversao,
    finalizarJanelaConversao,
    relatorioRede
} from './conversor-rede.js?v=21';
import { converterImagem } from './conversor-imagem.js?v=21';
import { converterAudio } from './conversor-audio.js?v=21';
import { converterVideo } from './conversor-video.js?v=21';
import { converterTexto, converterOutros } from './conversor-texto.js?v=21';
import { converterPlanilha } from './conversor-planilha.js?v=21';
import { criarZip, extrairZip } from './conversor-zip.js?v=21';

// Marca "R + PP" compartilhada
carregarMarcaComFoto();
observarMarcaCompartilhada();

// SEGURANÇA: encerra sessões fora da whitelist de e-mails
validarSessaoAtual({ redirecionarPara: 'Login.html' });

/* ==========================================================
   1. ELEMENTOS E CONSTANTES
   ========================================================== */

const el = (id) => document.getElementById(id);

const CHAVE_FAVORITOS = 'conversorFavoritos';
const CHAVE_PREFERENCIAS = 'conversorPreferencias';

const intro = el('conv-intro');
const telaCatalogo = el('tela-catalogo');
const telaConversao = el('tela-conversao');

const buscaInput = el('conv-busca');
const buscaLimpar = el('conv-busca-limpar');
const filtros = el('conv-filtros');
const secaoResultados = el('conv-secao-resultados');
const resultadosTitulo = el('conv-resultados-titulo');
const resultadosLista = el('conv-resultados-lista');
const vazio = el('conv-vazio');
const vazioTexto = el('conv-vazio-texto');
const vazioLimpar = el('conv-vazio-limpar');
const secaoFavoritas = el('conv-secao-favoritas');
const listaFavoritas = el('conv-lista-favoritas');
const secaoUsadas = el('conv-secao-usadas');
const listaUsadas = el('conv-lista-usadas');
const categoriasWrap = el('conv-categorias');

const statusRegiao = el('conv-status');

const btnVoltarCatalogo = el('conv-voltar-catalogo');
const favFerramenta = el('conv-favorito-ferramenta');
const catFerramenta = el('conv-categoria-ferramenta');
const tituloFerramenta = el('conv-titulo-ferramenta');
const descricaoFerramenta = el('conv-descricao-ferramenta');

const dropzone = el('conv-dropzone');
const dropTexto = el('conv-drop-texto');
const dropDica = el('conv-drop-dica');
const arquivoInput = el('conv-arquivo-input');
const arquivoInfo = el('conv-arquivo-info');
const arquivoNome = el('conv-arquivo-nome');
const arquivoDetalhes = el('conv-arquivo-detalhes');
const arquivoRemover = el('conv-arquivo-remover');
const arquivosLista = el('conv-arquivos-lista');

const campoSaida = el('conv-campo-saida');
const selectSaida = el('conv-saida');
const opcoesWrap = el('conv-opcoes');
const avisosWrap = el('conv-avisos');

const erroBox = el('conv-erro');
const btnConverter = el('conv-converter');
const btnCancelar = el('conv-cancelar');
const progressoWrap = el('conv-progresso-wrap');
const progressoTexto = el('conv-progresso-texto');
const progressoPct = el('conv-progresso-pct');
const progressbar = el('conv-progressbar');
const progressbarFill = el('conv-progressbar-fill');

const resultadoSecao = el('conv-resultado');
const resultadoTitulo = el('conv-resultado-titulo');
const resultadoDescricao = el('conv-resultado-descricao');
const resultadoLista = el('conv-resultado-lista');
const btnOutro = el('conv-outro');

const estado = {
    ferramentas: [],
    porId: new Map(),
    favoritos: new Set(),
    usos: {},
    consulta: '',
    categoria: 'todas',
    tela: 'catalogo',
    ferramenta: null,
    saida: '',
    arquivos: [],
    infos: [],
    opcoes: {},
    validando: false,
    convertendo: false,
    cancelando: false,
    abort: null,
    resultado: [],
    urls: [],
    ultimaConversao: null
};

/* ==========================================================
   2. PERSISTÊNCIA (somente preferências, nunca arquivos)
   ========================================================== */

function lerFavoritos() {
    try {
        const bruto = JSON.parse(localStorage.getItem(CHAVE_FAVORITOS) || '[]');
        if (!Array.isArray(bruto)) return new Set();
        return new Set(bruto.filter((id) => typeof id === 'string'));
    } catch (e) {
        return new Set();
    }
}

function salvarFavoritos() {
    try {
        localStorage.setItem(CHAVE_FAVORITOS, JSON.stringify([...estado.favoritos]));
    } catch (e) {
        /* armazenamento indisponível: favoritos valem só nesta sessão */
    }
}

function lerPreferencias() {
    try {
        const bruto = JSON.parse(localStorage.getItem(CHAVE_PREFERENCIAS) || '{}');
        const usos = {};
        if (bruto && typeof bruto.usos === 'object' && bruto.usos) {
            for (const [id, valor] of Object.entries(bruto.usos)) {
                const n = Number(valor);
                if (typeof id === 'string' && Number.isFinite(n) && n > 0) {
                    usos[id] = Math.min(9999, Math.floor(n));
                }
            }
        }
        return usos;
    } catch (e) {
        return {};
    }
}

function salvarPreferencias() {
    try {
        localStorage.setItem(CHAVE_PREFERENCIAS, JSON.stringify({ usos: estado.usos }));
    } catch (e) {
        /* armazenamento indisponível */
    }
}

function registrarUso(id) {
    if (!id || !estado.porId.has(id)) return;
    estado.usos[id] = Math.min(9999, (estado.usos[id] || 0) + 1);
    salvarPreferencias();
}

/* ==========================================================
   3. ANÚNCIOS ACESSÍVEIS E ERROS
   ========================================================== */

function anunciar(texto) {
    if (!statusRegiao) return;
    statusRegiao.textContent = '';
    // Pequeno atraso garante que leitores de tela repitam a mesma mensagem
    setTimeout(() => {
        statusRegiao.textContent = texto;
    }, 30);
}

function mostrarErro(texto) {
    erroBox.textContent = texto;
    erroBox.hidden = false;
}

function esconderErro() {
    erroBox.textContent = '';
    erroBox.hidden = true;
}

/* ==========================================================
   4. CATÁLOGO - CARDS, BUSCA E FILTROS
   ========================================================== */

function rotuloFormatoCurto(chave) {
    return FORMATOS[chave]?.rotulo || chave;
}

function criarCardFerramenta(f, { compacto = false } = {}) {
    const categoria = MAPA_CATEGORIAS[f.categoria];
    const card = document.createElement('article');
    card.className = 'conv-tool' + (compacto ? ' conv-tool--compacto' : '');

    const principal = document.createElement('button');
    principal.type = 'button';
    principal.className = 'conv-tool-main';
    principal.dataset.abrir = f.id;
    principal.setAttribute('aria-label', `Abrir conversor ${f.nome}`);

    const topo = document.createElement('span');
    topo.className = 'conv-tool-topo';

    const formato = document.createElement('span');
    formato.className = 'conv-tool-formato';
    const de = document.createElement('span');
    de.textContent = rotuloFormatoCurto(f.entrada);
    const seta = document.createElement('span');
    seta.className = 'conv-tool-seta';
    seta.setAttribute('aria-hidden', 'true');
    seta.textContent = '→';
    const para = document.createElement('span');
    para.textContent = rotuloFormatoCurto(f.saida);
    formato.append(de, seta, para);

    const icone = document.createElement('span');
    icone.className = 'conv-tool-icone';
    icone.setAttribute('aria-hidden', 'true');
    icone.textContent = categoria?.icone || '✨';

    topo.append(formato, icone);

    const nome = document.createElement('span');
    nome.className = 'conv-tool-nome';
    nome.textContent = f.nome;

    principal.append(topo, nome);

    if (!compacto) {
        const desc = document.createElement('span');
        desc.className = 'conv-tool-desc';
        desc.textContent = f.descricao;
        principal.appendChild(desc);
    }

    const favorito = document.createElement('button');
    favorito.type = 'button';
    favorito.className = 'conv-tool-fav';
    favorito.dataset.favoritar = f.id;
    const ehFavorita = estado.favoritos.has(f.id);
    favorito.setAttribute('aria-pressed', ehFavorita ? 'true' : 'false');
    favorito.setAttribute('aria-label', ehFavorita
        ? `Remover ${f.nome} das favoritas`
        : `Adicionar ${f.nome} às favoritas`);
    favorito.title = ehFavorita ? 'Remover das favoritas' : 'Adicionar às favoritas';
    const estrela = document.createElement('span');
    estrela.setAttribute('aria-hidden', 'true');
    estrela.textContent = ehFavorita ? '★' : '☆';
    favorito.appendChild(estrela);

    card.append(principal, favorito);
    return card;
}

function renderFiltros(resultadosBusca) {
    filtros.innerHTML = '';
    const totalTodas = resultadosBusca.length;
    const contagem = new Map();
    for (const f of resultadosBusca) {
        contagem.set(f.categoria, (contagem.get(f.categoria) || 0) + 1);
    }

    const criarChip = (id, rotulo, quantidade, selecionada) => {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'conv-chip' + (selecionada ? ' conv-chip--ativa' : '');
        botao.dataset.categoria = id;
        botao.setAttribute('aria-pressed', selecionada ? 'true' : 'false');
        botao.innerHTML = '';
        const nome = document.createElement('span');
        nome.textContent = rotulo;
        const num = document.createElement('span');
        num.className = 'conv-chip-num';
        num.textContent = String(quantidade);
        botao.append(nome, num);
        if (quantidade === 0 && !selecionada) botao.disabled = true;
        return botao;
    };

    const chipTodas = criarChip('todas', 'Todas', totalTodas, estado.categoria === 'todas');
    chipTodas.setAttribute('aria-label', `Todas as categorias (${totalTodas} conversões)`);
    filtros.appendChild(chipTodas);

    for (const cat of CATEGORIAS) {
        const qtd = contagem.get(cat.id) || 0;
        if (qtd === 0 && estado.categoria !== cat.id) continue;
        const chip = criarChip(cat.id, `${cat.icone} ${cat.nome}`, qtd, estado.categoria === cat.id);
        chip.setAttribute('aria-label', `${cat.nome} (${qtd} conversões)`);
        filtros.appendChild(chip);
    }
}

function preencherGrade(container, lista, opcoesCard) {
    container.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const f of lista) frag.appendChild(criarCardFerramenta(f, opcoesCard));
    container.appendChild(frag);
}

function renderCatalogo() {
    const consulta = estado.consulta;
    const buscaAtiva = normalizarTexto(consulta).length > 0;
    const filtrandoCategoria = estado.categoria !== 'todas';
    const resultadosBusca = filtrarFerramentas(estado.ferramentas, { consulta, categoria: 'todas' });

    buscaLimpar.hidden = !consulta;

    renderFiltros(resultadosBusca);

    if (buscaAtiva || filtrandoCategoria) {
        secaoFavoritas.hidden = true;
        secaoUsadas.hidden = true;
        categoriasWrap.hidden = true;

        const lista = filtrarFerramentas(estado.ferramentas, {
            consulta,
            categoria: estado.categoria
        });

        if (!lista.length) {
            secaoResultados.hidden = true;
            vazio.hidden = false;
            const cat = MAPA_CATEGORIAS[estado.categoria];
            let onde = '';
            if (buscaAtiva && filtrandoCategoria && cat) {
                onde = ` para a busca “${consulta.trim()}” na categoria ${cat.nome}`;
            } else if (buscaAtiva) {
                onde = ` para a busca “${consulta.trim()}”`;
            } else if (filtrandoCategoria && cat) {
                onde = ` na categoria ${cat.nome}`;
            }
            vazioTexto.textContent = `Nenhuma conversão encontrada${onde}. Tente outro formato (ex.: docx, pdf, png) ou limpe os filtros.`;
            return;
        }

        vazio.hidden = true;
        secaoResultados.hidden = false;

        const cat = MAPA_CATEGORIAS[estado.categoria];
        if (buscaAtiva && filtrandoCategoria && cat) {
            resultadosTitulo.textContent = `Resultados em ${cat.icone} ${cat.nome} para “${consulta.trim()}” (${lista.length})`;
        } else if (buscaAtiva) {
            resultadosTitulo.textContent = `Resultados para “${consulta.trim()}” (${lista.length})`;
        } else {
            resultadosTitulo.textContent = `${cat?.icone || ''} ${cat?.nome || 'Categoria'} (${lista.length})`.trim();
        }
        preencherGrade(resultadosLista, lista, { compacto: false });
        return;
    }

    // Sem busca e sem filtro de categoria: visão completa
    secaoResultados.hidden = true;
    vazio.hidden = true;
    categoriasWrap.hidden = false;

    const favoritas = estado.ferramentas.filter((f) => estado.favoritos.has(f.id));
    secaoFavoritas.hidden = favoritas.length === 0;
    if (favoritas.length) preencherGrade(listaFavoritas, favoritas, { compacto: false });

    const usadas = Object.entries(estado.usos)
        .filter(([id, n]) => n > 0 && estado.porId.has(id))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([id]) => estado.porId.get(id));
    secaoUsadas.hidden = usadas.length === 0;
    if (usadas.length) preencherGrade(listaUsadas, usadas, { compacto: true });

    categoriasWrap.innerHTML = '';
    const fragCategorias = document.createDocumentFragment();
    for (const cat of CATEGORIAS) {
        const lista = estado.ferramentas.filter((f) => f.categoria === cat.id);
        if (!lista.length) continue;

        const secao = document.createElement('section');
        secao.className = 'conv-secao conv-secao--categoria';
        secao.dataset.categoria = cat.id;

        const cabecalho = document.createElement('div');
        cabecalho.className = 'conv-secao-cabecalho';
        const titulo = document.createElement('h2');
        titulo.className = 'conv-secao-titulo';
        titulo.id = `conv-cat-${cat.id}`;
        const icone = document.createElement('span');
        icone.setAttribute('aria-hidden', 'true');
        icone.textContent = cat.icone;
        titulo.append(icone, document.createTextNode(` ${cat.nome}`));

        const meta = document.createElement('span');
        meta.className = 'conv-secao-meta';
        meta.textContent = `${lista.length} conversõe${lista.length > 1 ? 's' : ''} · ${cat.descricao}`;

        cabecalho.append(titulo, meta);

        const grade = document.createElement('div');
        grade.className = 'conv-cards';
        preencherGrade(grade, lista, { compacto: false });

        secao.setAttribute('aria-labelledby', titulo.id);
        secao.append(cabecalho, grade);
        fragCategorias.appendChild(secao);
    }
    categoriasWrap.appendChild(fragCategorias);
}

/* ==========================================================
   5. NAVEGAÇÃO ENTRE TELAS E HASH
   ========================================================== */

function atualizarHash(id, modo) {
    const url = id ? `#/${id}` : `${location.pathname}${location.search}`;
    try {
        if (modo === 'push') history.pushState({ tela: id ? 'conversao' : 'catalogo', id }, '', url);
        else history.replaceState({ tela: id ? 'conversao' : 'catalogo', id }, '', url);
    } catch (e) {
        /* file:// ou histórico restrito */
    }
}

function mostrarCatalogo({ push = false, focar = true } = {}) {
    if (estado.convertendo) return;
    estado.tela = 'catalogo';
    estado.ferramenta = null;
    telaConversao.hidden = true;
    telaCatalogo.hidden = false;
    intro.hidden = false;
    document.title = 'Conversor de Arquivos | Porto Seguro';
    renderCatalogo();
    atualizarHash(null, push ? 'push' : 'replace');
    if (focar) {
        const alvo = el('conv-titulo-pagina');
        if (alvo) {
            alvo.setAttribute('tabindex', '-1');
            alvo.focus({ preventScroll: false });
        }
    }
}

function abrirFerramenta(id, { push = false, focar = true } = {}) {
    const f = estado.porId.get(id);
    if (!f) {
        mostrarCatalogo({ push: false });
        return;
    }
    if (estado.convertendo) {
        anunciar('Aguarde a conversão terminar ou cancele antes de trocar de ferramenta.');
        return;
    }
    limparResultado();
    limparSelecaoInterna();
    esconderErro();
    esconderProgresso();

    estado.tela = 'conversao';
    estado.ferramenta = f;
    estado.saida = f.saida;
    estado.opcoes = {};

    telaCatalogo.hidden = true;
    telaConversao.hidden = false;
    intro.hidden = true;

    document.title = `${f.nome} | Conversor de Arquivos`;
    renderFerramenta();
    atualizarBotoesConversao();
    atualizarHash(f.id, push ? 'push' : 'replace');

    if (focar) {
        tituloFerramenta.setAttribute('tabindex', '-1');
        tituloFerramenta.focus({ preventScroll: false });
    }
}

function rotear() {
    if (estado.convertendo) return;
    const h = location.hash || '';
    const m = h.match(/^#\/([a-z0-9-]+)$/i);
    if (m) {
        const id = decodeURIComponent(m[1]).toLowerCase();
        if (estado.porId.has(id)) {
            if (estado.tela === 'conversao' && estado.ferramenta?.id === id) return;
            abrirFerramenta(id, { push: false, focar: false });
            return;
        }
    }
    if (estado.tela !== 'catalogo') {
        mostrarCatalogo({ push: false, focar: false });
    }
}

/* ==========================================================
   6. FERRAMENTA - CABEÇALHO, ARQUIVOS, OPÇÕES E AVISOS
   ========================================================== */

function limparSelecaoInterna() {
    estado.arquivos = [];
    estado.infos = [];
    estado.opcoes = {};
    if (arquivoInput) arquivoInput.value = '';
}

function descricaoLimite(f) {
    const lim = limitesDaFerramenta(f);
    if (f.id === 'criar-zip') {
        return `Qualquer tipo de arquivo · até ${lim.maxArquivos} arquivos e ${formatarTamanho(lim.maxTotal)} no total`;
    }
    if (f.id === 'extrair-zip') {
        return `Arquivo .zip · até ${formatarTamanho(lim.maxArquivo)} compactado`;
    }
    if (f.motor === 'imagem') {
        return `Aceita: ${aceitarEntrada(f)} · até ${formatarTamanho(lim.maxArquivo)} e ${lim.maxMegapixels} megapixels`;
    }
    if (f.motor === 'audio') {
        return `Aceita: ${aceitarEntrada(f)} · até ${formatarTamanho(lim.maxArquivo)} e ${Math.floor(lim.maxDuracaoSegundos / 60)} minutos`;
    }
    if (f.motor === 'video') {
        return `Aceita: ${aceitarEntrada(f)} · até ${formatarTamanho(lim.maxArquivo)}`;
    }
    return `Aceita: ${aceitarEntrada(f)} · até ${formatarTamanho(lim.maxArquivo)}`;
}

function renderFerramenta() {
    const f = estado.ferramenta;
    if (!f) return;
    const cat = MAPA_CATEGORIAS[f.categoria];

    catFerramenta.textContent = `${cat?.icone || ''} ${cat?.nome || 'Conversor'}`.trim();
    tituloFerramenta.textContent = f.nome;
    descricaoFerramenta.textContent = f.descricao;

    atualizarBotaoFavoritoFerramenta();

    // Entrada de arquivo
    const multiplo = Boolean(f.multiplo);
    arquivoInput.multiple = multiplo;
    const aceita = aceitarEntrada(f);
    arquivoInput.accept = multiplo ? '' : aceita;
    arquivoInput.setAttribute('aria-label', multiplo ? 'Escolher arquivos para compactar' : `Escolher arquivo ${rotuloFormato(f.entrada)}`);
    if (multiplo) {
        dropTexto.innerHTML = '';
        dropTexto.append('Arraste os arquivos aqui ou ');
        const forte = document.createElement('strong');
        forte.textContent = 'clique para escolher (vários)';
        dropTexto.appendChild(forte);
        dropzone.setAttribute('aria-label', 'Arraste arquivos aqui ou pressione Enter para escolher vários arquivos');
    } else {
        dropTexto.innerHTML = '';
        dropTexto.append('Arraste o arquivo aqui ou ');
        const forte = document.createElement('strong');
        forte.textContent = 'clique para escolher';
        dropTexto.appendChild(forte);
        dropzone.setAttribute('aria-label', `Arraste um arquivo ${rotuloFormato(f.entrada)} aqui ou pressione Enter para escolher`);
    }
    dropDica.textContent = descricaoLimite(f);

    // Saída
    const saidas = saidasCompativeis(f, estado.ferramentas);
    selectSaida.innerHTML = '';
    for (const s of saidas) {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = `${rotuloFormato(s)} (.${FORMATOS[s]?.ext || '?'})`;
        selectSaida.appendChild(opt);
    }
    if (!saidas.includes(estado.saida)) estado.saida = saidas[0] || f.saida;
    selectSaida.value = estado.saida;
    selectSaida.disabled = saidas.length <= 1;
    campoSaida.hidden = false;

    renderOpcoes();
    renderAvisos();
    renderArquivoSelecionado();
}

function atualizarBotaoFavoritoFerramenta() {
    const f = estado.ferramenta;
    if (!f) return;
    const fav = estado.favoritos.has(f.id);
    favFerramenta.setAttribute('aria-pressed', fav ? 'true' : 'false');
    favFerramenta.setAttribute('aria-label', fav
        ? `Remover ${f.nome} das favoritas`
        : `Adicionar ${f.nome} às favoritas`);
    favFerramenta.title = fav ? 'Remover das favoritas' : 'Adicionar às favoritas';
    favFerramenta.innerHTML = '';
    const estrela = document.createElement('span');
    estrela.setAttribute('aria-hidden', 'true');
    estrela.textContent = fav ? '★' : '☆';
    const texto = document.createElement('span');
    texto.textContent = fav ? 'Favorita' : 'Favoritar';
    favFerramenta.append(estrela, texto);
}

function definicoesOpcoes(f, saida) {
    const defs = [];
    const info = estado.infos[0]?.info || {};

    if (f.motor === 'imagem') {
        defs.push({
            tipo: 'number',
            nome: 'largura',
            rotulo: 'Largura (px)',
            placeholder: info.largura ? `Original: ${info.largura}` : 'Original',
            min: 1,
            max: 16384,
            ajuda: 'Opcional. Em branco mantém o tamanho original; se preencher só um lado, o outro é proporcional.'
        });
        defs.push({
            tipo: 'number',
            nome: 'altura',
            rotulo: 'Altura (px)',
            placeholder: info.altura ? `Original: ${info.altura}` : 'Original',
            min: 1,
            max: 16384
        });
        if (['jpg', 'webp', 'avif'].includes(saida)) {
            defs.push({
                tipo: 'range',
                nome: 'qualidade',
                rotulo: `Qualidade (${rotuloFormato(saida)})`,
                min: 50,
                max: 100,
                step: 1,
                padrao: 90,
                sufixo: '%',
                ajuda: 'Valores maiores preservam mais detalhes e geram arquivos maiores.'
            });
        }
    } else if (f.motor === 'audio') {
        defs.push({
            tipo: 'select',
            nome: 'canais',
            rotulo: 'Canais de saída',
            padrao: 'manter',
            opcoes: [
                ['manter', 'Manter os canais originais (até 2)'],
                ['mono', 'Mono (mistura os canais)'],
                ['estereo', 'Estéreo (duplica se for mono)']
            ]
        });
        if (saida === 'mp3') {
            defs.push({
                tipo: 'select',
                nome: 'bitrate',
                rotulo: 'Bitrate do MP3',
                padrao: '192',
                opcoes: [
                    ['128', '128 kbps — menor arquivo'],
                    ['192', '192 kbps — equilibrado (recomendado)'],
                    ['256', '256 kbps — alta qualidade'],
                    ['320', '320 kbps — máxima qualidade']
                ],
                ajuda: 'Afeta apenas o MP3 (compressão com perdas).'
            });
        }
    } else if (f.motor === 'video') {
        if (saida === 'mp4' || saida === 'webm') {
            defs.push({
                tipo: 'select',
                nome: 'qualidade',
                rotulo: 'Qualidade do vídeo',
                padrao: 'equilibrada',
                opcoes: [
                    ['alta', 'Alta — mais lenta, arquivo maior'],
                    ['equilibrada', 'Equilibrada — recomendada'],
                    ['compacta', 'Compacta — mais rápida e leve']
                ]
            });
        }
        if (saida === 'mp3') {
            defs.push({
                tipo: 'select',
                nome: 'bitrate',
                rotulo: 'Bitrate do MP3',
                padrao: '192',
                opcoes: [
                    ['128', '128 kbps'],
                    ['192', '192 kbps — recomendado'],
                    ['256', '256 kbps'],
                    ['320', '320 kbps']
                ]
            });
        }
    } else if (f.motor === 'planilha') {
        if (f.entrada === 'csv') {
            defs.push({
                tipo: 'select',
                nome: 'codificacao',
                rotulo: 'Codificação do texto',
                padrao: 'auto',
                opcoes: [
                    ['auto', 'Automática (BOM / UTF-8 / Windows-1252)'],
                    ['utf-8', 'UTF-8'],
                    ['windows-1252', 'Windows-1252 / Latin-1']
                ]
            });
            defs.push({
                tipo: 'select',
                nome: 'delimitadorEntrada',
                rotulo: 'Delimitador do CSV de entrada',
                padrao: 'auto',
                opcoes: [
                    ['auto', 'Detectar automaticamente'],
                    [';', 'Ponto e vírgula (;)'],
                    [',', 'Vírgula (,)'],
                    ['\t', 'Tabulação']
                ]
            });
        }
        if (saida === 'csv') {
            defs.push({
                tipo: 'select',
                nome: 'delimitadorSaida',
                rotulo: 'Delimitador do CSV de saída',
                padrao: ';',
                opcoes: [
                    [';', 'Ponto e vírgula (;)'],
                    [',', 'Vírgula (,)'],
                    ['\t', 'Tabulação']
                ]
            });
            defs.push({
                tipo: 'checkbox',
                nome: 'bom',
                rotulo: 'Incluir BOM UTF-8 (ajuda o Excel a reconhecer acentos)',
                padrao: true
            });
        }
        if ((saida === 'json' || saida === 'html') && f.entrada !== 'json') {
            defs.push({
                tipo: 'checkbox',
                nome: 'cabecalho',
                rotulo: saida === 'json'
                    ? 'Usar a primeira linha como nomes das colunas (chaves do JSON)'
                    : 'Usar a primeira linha como cabeçalho da tabela',
                padrao: true
            });
        }
    } else if (f.id === 'criar-zip') {
        defs.push({
            tipo: 'select',
            nome: 'nivel',
            rotulo: 'Nível de compressão',
            padrao: '6',
            opcoes: [
                ['0', '0 — Sem compressão (mais rápido)'],
                ['1', '1 — Mínima'],
                ['3', '3 — Baixa'],
                ['6', '6 — Normal (recomendado)'],
                ['9', '9 — Máxima (mais lenta)']
            ]
        });
    }
    return defs;
}

function renderOpcoes() {
    const f = estado.ferramenta;
    if (!f) return;
    const defs = definicoesOpcoes(f, estado.saida);
    opcoesWrap.innerHTML = '';

    if (!defs.length) {
        const p = document.createElement('p');
        p.className = 'conv-opcoes-vazio';
        p.textContent = 'Nenhuma opção extra para esta conversão.';
        opcoesWrap.appendChild(p);
        return;
    }

    for (const def of defs) {
        const idCampo = `conv-opt-${def.nome}`;
        const campo = document.createElement('div');
        campo.className = 'conv-campo conv-campo--' + def.tipo;

        const linha = document.createElement('div');
        linha.className = 'conv-campo-topo';

        const label = document.createElement('label');
        label.setAttribute('for', idCampo);
        label.textContent = def.rotulo;
        linha.appendChild(label);

        if (def.tipo === 'range') {
            const saidaValor = document.createElement('output');
            saidaValor.className = 'conv-range-valor';
            saidaValor.setAttribute('for', idCampo);
            saidaValor.textContent = `${def.padrao}${def.sufixo || ''}`;
            linha.appendChild(saidaValor);

            const input = document.createElement('input');
            input.type = 'range';
            input.id = idCampo;
            input.className = 'conv-range';
            input.min = String(def.min);
            input.max = String(def.max);
            input.step = String(def.step || 1);
            input.value = String(def.padrao);
            input.setAttribute('aria-describedby', def.ajuda ? `${idCampo}-ajuda` : '');
            estado.opcoes[def.nome] = def.padrao;
            input.addEventListener('input', () => {
                estado.opcoes[def.nome] = Number(input.value);
                saidaValor.textContent = `${input.value}${def.sufixo || ''}`;
            });
            campo.append(linha, input);
        } else if (def.tipo === 'select') {
            const select = document.createElement('select');
            select.id = idCampo;
            select.className = 'conv-select';
            for (const [valor, texto] of def.opcoes) {
                const opt = document.createElement('option');
                opt.value = valor;
                opt.textContent = texto;
                select.appendChild(opt);
            }
            select.value = def.padrao;
            estado.opcoes[def.nome] = def.padrao;
            select.addEventListener('change', () => {
                estado.opcoes[def.nome] = select.value;
            });
            if (def.ajuda) select.setAttribute('aria-describedby', `${idCampo}-ajuda`);
            campo.append(linha, select);
        } else if (def.tipo === 'number') {
            const input = document.createElement('input');
            input.type = 'number';
            input.id = idCampo;
            input.className = 'conv-input';
            input.min = String(def.min ?? 1);
            input.max = String(def.max ?? 16384);
            input.inputMode = 'numeric';
            input.placeholder = def.placeholder || '';
            input.autocomplete = 'off';
            estado.opcoes[def.nome] = '';
            input.addEventListener('input', () => {
                estado.opcoes[def.nome] = input.value.trim();
            });
            if (def.ajuda) input.setAttribute('aria-describedby', `${idCampo}-ajuda`);
            campo.append(linha, input);
        } else if (def.tipo === 'checkbox') {
            const wrapCheck = document.createElement('label');
            wrapCheck.className = 'conv-check';
            wrapCheck.setAttribute('for', idCampo);
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.id = idCampo;
            input.checked = Boolean(def.padrao);
            estado.opcoes[def.nome] = Boolean(def.padrao);
            input.addEventListener('change', () => {
                estado.opcoes[def.nome] = input.checked;
            });
            const span = document.createElement('span');
            span.textContent = def.rotulo;
            wrapCheck.append(input, span);
            linha.remove();
            campo.appendChild(wrapCheck);
        }

        if (def.ajuda && def.tipo !== 'checkbox') {
            const ajuda = document.createElement('p');
            ajuda.className = 'conv-ajuda';
            ajuda.id = `${idCampo}-ajuda`;
            ajuda.textContent = def.ajuda;
            campo.appendChild(ajuda);
        }
        opcoesWrap.appendChild(campo);
    }
}

function renderAvisos() {
    const f = estado.ferramenta;
    if (!f) return;
    const saida = estado.saida;
    const avisos = avisosDaConversao(f, saida);
    const recursos = recursosDaConversao(f, saida);

    avisosWrap.innerHTML = '';

    const titulo = document.createElement('h3');
    titulo.className = 'conv-subtitulo';
    titulo.textContent = 'Avisos importantes';
    avisosWrap.appendChild(titulo);

    if (avisos.length) {
        const ul = document.createElement('ul');
        ul.className = 'conv-avisos-lista';
        for (const aviso of avisos) {
            const li = document.createElement('li');
            li.textContent = aviso;
            ul.appendChild(li);
        }
        avisosWrap.appendChild(ul);
    }

    const p = document.createElement('p');
    p.className = 'conv-recursos';
    if (recursos.length) {
        const nomes = recursos
            .map((r) => `${RECURSOS[r]?.nome || r} (${RECURSOS[r]?.tamanho || '?'})`)
            .join(', ');
        p.textContent = `Bibliotecas locais carregadas do próprio site, só ao converter: ${nomes}.`;
        const selo = document.createElement('span');
        selo.className = 'conv-selo-local';
        selo.textContent = 'Sem CDN externo';
        p.appendChild(document.createTextNode(' '));
        p.appendChild(selo);
    } else {
        p.textContent = 'Sem bibliotecas extras: esta conversão usa apenas recursos nativos do navegador.';
    }
    avisosWrap.appendChild(p);
}

function renderArquivoSelecionado() {
    const f = estado.ferramenta;
    if (!f) return;
    const possui = estado.arquivos.length > 0;
    const multiplo = Boolean(f.multiplo);

    if (!possui) {
        arquivoInfo.hidden = true;
        arquivosLista.hidden = true;
        arquivosLista.innerHTML = '';
        dropzone.hidden = false;
        dropzone.classList.remove('conv-dropzone--adicionar');
        return;
    }

    if (!multiplo) {
        const arquivo = estado.arquivos[0];
        const info = estado.infos[0]?.info || {};
        const formato = FORMATOS[f.entrada]?.rotulo || f.entrada.toUpperCase();
        let detalhes = `${formato} · ${formatarTamanho(arquivo.size)}`;
        if (info.largura && info.altura) {
            detalhes += ` · ${info.largura}×${info.altura} px`;
        }
        arquivoNome.textContent = arquivo.name;
        arquivoDetalhes.textContent = detalhes;
        dropzone.hidden = true;
        arquivoInfo.hidden = false;
        arquivosLista.hidden = true;
        arquivosLista.innerHTML = '';
        return;
    }

    // Vários arquivos (Criar ZIP): mantém o dropzone para adicionar mais
    dropzone.hidden = false;
    dropzone.classList.add('conv-dropzone--adicionar');
    arquivoInfo.hidden = true;

    arquivosLista.hidden = false;
    arquivosLista.innerHTML = '';

    const total = estado.arquivos.reduce((soma, a) => soma + a.size, 0);
    const cabecalho = document.createElement('li');
    cabecalho.className = 'conv-arquivos-total';
    const textoTotal = document.createElement('span');
    textoTotal.textContent = `${estado.arquivos.length} arquivo${estado.arquivos.length > 1 ? 's' : ''} selecionado${estado.arquivos.length > 1 ? 's' : ''} · ${formatarTamanho(total)}`;
    cabecalho.appendChild(textoTotal);
    arquivosLista.appendChild(cabecalho);

    estado.arquivos.forEach((arquivo, indice) => {
        const li = document.createElement('li');
        li.className = 'conv-arquivo-item';

        const nome = document.createElement('span');
        nome.className = 'conv-lista-nome';
        nome.textContent = arquivo.name;

        const tam = document.createElement('span');
        tam.className = 'conv-lista-tam';
        tam.textContent = formatarTamanho(arquivo.size);

        const remover = document.createElement('button');
        remover.type = 'button';
        remover.className = 'conv-lista-remover';
        remover.dataset.removerArquivo = String(indice);
        remover.setAttribute('aria-label', `Remover ${arquivo.name} da lista`);
        remover.textContent = '✕';

        li.append(nome, tam, remover);
        arquivosLista.appendChild(li);
    });
}

/* ==========================================================
   7. SELEÇÃO E VALIDAÇÃO
   ========================================================== */

async function selecionarArquivos(listaOriginal) {
    if (estado.convertendo || estado.validando) return;
    const f = estado.ferramenta;
    if (!f) return;

    const novos = Array.from(listaOriginal || []);
    if (!novos.length) return;

    limparResultado();
    esconderErro();
    esconderProgresso();

    const combinados = f.multiplo && estado.arquivos.length
        ? [...estado.arquivos, ...novos]
        : novos;

    estado.validando = true;
    atualizarBotoesConversao();
    anunciar('Validando arquivo…');

    try {
        const infos = await validarSelecao(f, combinados);
        if (estado.ferramenta !== f) return;
        estado.arquivos = combinados;
        estado.infos = infos;
        estado.opcoes = {};
        renderOpcoes();
        renderArquivoSelecionado();
        const msg = combinados.length === 1
            ? `Arquivo ${combinados[0].name} selecionado (${formatarTamanho(combinados[0].size)}).`
            : `${combinados.length} arquivos selecionados (${formatarTamanho(combinados.reduce((s, a) => s + a.size, 0))}).`;
        anunciar(msg);
    } catch (erro) {
        if (estado.ferramenta !== f) return;
        estado.arquivos = [];
        estado.infos = [];
        estado.opcoes = {};
        mostrarErro(mensagemDeErro(erro));
        renderOpcoes();
        renderArquivoSelecionado();
        anunciar('Não foi possível selecionar o arquivo.');
    } finally {
        estado.validando = false;
        if (arquivoInput) arquivoInput.value = '';
        atualizarBotoesConversao();
    }
}

function removerArquivo(indice) {
    if (estado.convertendo) return;
    if (indice < 0 || indice >= estado.arquivos.length) return;
    limparResultado();
    esconderErro();
    esconderProgresso();
    const removido = estado.arquivos[indice];
    estado.arquivos.splice(indice, 1);
    estado.infos.splice(indice, 1);
    renderArquivoSelecionado();
    atualizarBotoesConversao();
    anunciar(`${removido.name} removido da lista.`);
}

/* ==========================================================
   8. PROGRESSO, BOTÕES E RESULTADO
   ========================================================== */

function atualizarBotoesConversao() {
    const podeConverter =
        estado.tela === 'conversao' &&
        !estado.convertendo &&
        !estado.validando &&
        estado.arquivos.length > 0 &&
        erroBox.hidden;

    btnConverter.disabled = !podeConverter;
    btnConverter.hidden = estado.convertendo;
    btnCancelar.hidden = !estado.convertendo;
    btnCancelar.disabled = Boolean(estado.cancelando);
    btnCancelar.textContent = estado.cancelando ? 'Cancelando…' : 'Cancelar';

    const saidas = estado.ferramenta
        ? saidasCompativeis(estado.ferramenta, estado.ferramentas)
        : [];
    if (estado.tela === 'conversao') {
        const travado = estado.convertendo || estado.validando;
        dropzone.classList.toggle('conv-dropzone--travado', travado);
        dropzone.setAttribute('aria-disabled', travado ? 'true' : 'false');
        if (arquivoRemover) arquivoRemover.disabled = travado;
        for (const campo of opcoesWrap.querySelectorAll('input, select, button')) {
            campo.disabled = travado;
        }
        selectSaida.disabled = travado || saidas.length <= 1;
    }
}

function atualizarProgresso(percentual, texto) {
    if (!progressoWrap) return;
    progressoWrap.hidden = false;
    progressoTexto.textContent = texto || 'Processando…';

    if (percentual == null || !Number.isFinite(Number(percentual))) {
        progressbar.classList.add('conv-progressbar--indeterminada');
        progressbar.removeAttribute('aria-valuenow');
        progressbar.setAttribute('aria-valuetext', texto || 'Em andamento');
        progressoPct.textContent = '';
        progressbarFill.style.width = '';
        return;
    }

    const p = Math.max(0, Math.min(100, Math.round(Number(percentual))));
    progressbar.classList.remove('conv-progressbar--indeterminada');
    progressbar.setAttribute('aria-valuenow', String(p));
    progressbar.setAttribute('aria-valuetext', `${p}% — ${texto || ''}`.trim());
    progressoPct.textContent = `${p}%`;
    progressbarFill.style.width = `${p}%`;
}

function esconderProgresso() {
    if (!progressoWrap) return;
    progressoWrap.hidden = true;
    progressbar.classList.remove('conv-progressbar--indeterminada');
    progressbar.removeAttribute('aria-valuenow');
    progressbar.removeAttribute('aria-valuetext');
    progressoTexto.textContent = 'Preparando…';
    progressoPct.textContent = '';
    progressbarFill.style.width = '0%';
}

function limparResultado() {
    for (const url of estado.urls) {
        try {
            URL.revokeObjectURL(url);
        } catch (e) {
            /* opcional */
        }
    }
    estado.urls = [];
    estado.resultado = [];
    if (!resultadoSecao) return;
    resultadoSecao.hidden = true;
    resultadoLista.innerHTML = '';
    resultadoDescricao.textContent = '';
}

function renderResultado(resultados, { extraido = false } = {}) {
    resultadoLista.innerHTML = '';
    estado.urls = [];

    for (const item of resultados) {
        const url = URL.createObjectURL(item.blob);
        estado.urls.push(url);
        item.url = url;
        item.tamanho = item.blob.size;
    }
    estado.resultado = resultados;

    if (extraido) {
        resultadoTitulo.textContent = `✅ ${resultados.length} arquivo${resultados.length > 1 ? 's' : ''} extraído${resultados.length > 1 ? 's' : ''}`;
        resultadoDescricao.textContent = 'Os arquivos foram descompactados apenas na memória. Baixe cada um individualmente — nada foi executado e o ZIP original não foi alterado.';
    } else {
        const item = resultados[0];
        resultadoTitulo.textContent = '✅ Conversão concluída';
        resultadoDescricao.textContent = `Arquivo gerado: ${item.nome} (${formatarTamanho(item.tamanho)}). O arquivo original não foi alterado.`;
    }

    const frag = document.createDocumentFragment();
    for (const item of resultados) {
        const linha = document.createElement('div');
        linha.className = 'conv-resultado-item';

        const meta = document.createElement('div');
        meta.className = 'conv-resultado-meta';
        const nome = document.createElement('span');
        nome.className = 'conv-resultado-nome';
        nome.textContent = item.nome;
        const tam = document.createElement('span');
        tam.className = 'conv-resultado-tam';
        tam.textContent = formatarTamanho(item.tamanho);
        meta.append(nome, tam);

        const baixar = document.createElement('a');
        baixar.className = 'conv-btn conv-btn--baixar';
        baixar.href = item.url;
        baixar.download = item.nome;
        baixar.setAttribute('aria-label', `Baixar ${item.nome} (${formatarTamanho(item.tamanho)})`);
        baixar.textContent = '⬇ Baixar';

        linha.append(meta, baixar);
        frag.appendChild(linha);
    }
    resultadoLista.appendChild(frag);
    resultadoSecao.hidden = false;
    try {
        resultadoSecao.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (e) {
        /* opcional */
    }
}

/* ==========================================================
   9. CONVERSÃO
   ========================================================== */

function coletarOpcoes() {
    const opcoes = { ...estado.opcoes };
    opcoes.saida = estado.saida;
    return opcoes;
}

async function executarMotor(ferramenta, saida, opcoes, sinal, progresso) {
    const arquivos = estado.arquivos;

    if (ferramenta.motor === 'imagem') {
        const blob = await converterImagem(ferramenta, arquivos[0], { ...opcoes, saida }, { sinal, onProgresso: progresso });
        return [{ nome: nomeSaidaPadrao(ferramenta, arquivos[0].name, saida), blob }];
    }
    if (ferramenta.motor === 'audio') {
        const blob = await converterAudio(ferramenta, arquivos[0], { ...opcoes, saida }, { sinal, onProgresso: progresso });
        return [{ nome: nomeSaidaPadrao(ferramenta, arquivos[0].name, saida), blob }];
    }
    if (ferramenta.motor === 'video') {
        const blob = await converterVideo(ferramenta, arquivos[0], { ...opcoes, saida }, { sinal, onProgresso: progresso });
        return [{ nome: nomeSaidaPadrao(ferramenta, arquivos[0].name, saida), blob }];
    }
    if (ferramenta.motor === 'texto') {
        const blob = await converterTexto(ferramenta, arquivos[0], { ...opcoes, saida }, { sinal, onProgresso: progresso });
        return [{ nome: nomeSaidaPadrao(ferramenta, arquivos[0].name, saida), blob }];
    }
    if (ferramenta.motor === 'planilha') {
        const blob = await converterPlanilha(ferramenta, arquivos[0], { ...opcoes, saida }, { sinal, onProgresso: progresso });
        return [{ nome: nomeSaidaPadrao(ferramenta, arquivos[0].name, saida), blob }];
    }
    if (ferramenta.motor === 'outros') {
        const blob = await converterOutros(ferramenta, arquivos[0], { ...opcoes, saida }, { sinal, onProgresso: progresso });
        return [{ nome: nomeSaidaPadrao(ferramenta, arquivos[0].name, saida), blob }];
    }
    if (ferramenta.motor === 'zip') {
        if (ferramenta.id === 'criar-zip') {
            const blob = await criarZip(arquivos, opcoes, { sinal, onProgresso: progresso });
            const base = arquivos.length === 1 ? arquivos[0].name : 'arquivos';
            return [{ nome: nomeSaidaPadrao(ferramenta, base), blob }];
        }
        const extraidos = await extrairZip(arquivos[0], { sinal, onProgresso: progresso });
        return extraidos.map((a) => ({ nome: a.nome, blob: a.blob, tamanho: a.tamanho }));
    }
    throw new ErroConversao('Motor de conversão desconhecido.');
}

async function converter() {
    if (estado.convertendo || estado.validando) return;
    const ferramenta = estado.ferramenta;
    if (!ferramenta || !estado.arquivos.length) return;

    const saida = estado.saida;
    const opcoes = coletarOpcoes();
    if (ferramenta.motor === 'imagem') {
        // valida números antes de começar (mensagens claras)
        const l = opcoes.largura;
        const a = opcoes.altura;
        if ((l !== '' && l != null && (!Number.isFinite(Number(l)) || Number(l) < 1)) ||
            (a !== '' && a != null && (!Number.isFinite(Number(a)) || Number(a) < 1))) {
            mostrarErro('Informe largura e/ou altura válidas (número positivo em pixels) ou deixe em branco para manter o tamanho original.');
            atualizarBotoesConversao();
            return;
        }
    }

    limparResultado();
    esconderErro();
    estado.convertendo = true;
    estado.cancelando = false;
    estado.abort = new AbortController();
    const sinal = estado.abort.signal;
    const t0 = performance.now();
    const arquivosInfo = estado.arquivos.map((a) => ({ nome: a.name, tamanho: a.size }));

    atualizarBotoesConversao();
    atualizarProgresso(null, 'Preparando a conversão local…');
    iniciarJanelaConversao(ferramenta.id);
    anunciar(`Convertendo ${arquivosInfo.length === 1 ? arquivosInfo[0].nome : arquivosInfo.length + ' arquivos'} para ${rotuloFormato(saida)}…`);

    let resultados = [];
    let sucesso = false;
    let mensagemErro = '';
    let cancelada = false;

    try {
        resultados = await executarMotor(
            ferramenta,
            saida,
            opcoes,
            sinal,
            (p, texto) => {
                if (!estado.convertendo || estado.cancelando) return;
                if (p != null && Number(p) >= 100) {
                    atualizarProgresso(100, texto || 'Concluído.');
                } else {
                    atualizarProgresso(p, texto);
                }
            }
        );
        if (sinal.aborted) throw new ErroConversao('Conversão cancelada.');
        if (!resultados.length) throw new ErroConversao('A conversão não gerou nenhum arquivo.');
        atualizarProgresso(100, 'Concluído.');
        sucesso = true;
    } catch (erro) {
        if (ehCancelado(erro) || sinal.aborted) {
            cancelada = true;
            mensagemErro = 'Conversão cancelada.';
        } else {
            mensagemErro = mensagemDeErro(erro);
        }
    } finally {
        const rede = finalizarJanelaConversao();
        estado.convertendo = false;
        estado.cancelando = false;
        estado.abort = null;

        estado.ultimaConversao = {
            ferramenta: ferramenta.id,
            ferramentaNome: ferramenta.nome,
            entrada: ferramenta.entrada,
            saida,
            arquivos: arquivosInfo,
            sucesso,
            cancelada,
            erro: mensagemErro || null,
            duracaoMs: Math.round(performance.now() - t0),
            resultados: resultados.map((r) => ({ nome: r.nome, tamanho: r.blob?.size || r.tamanho || 0 })),
            rede
        };

        if (sucesso) {
            esconderProgresso();
            renderResultado(resultados, { extraido: ferramenta.id === 'extrair-zip' });
            registrarUso(ferramenta.id);
            atualizarBotoesConversao();
            anunciar(
                resultados.length === 1
                    ? `Conversão concluída: ${resultados[0].nome}, ${formatarTamanho(resultados[0].blob.size)}.`
                    : `${resultados.length} arquivos extraídos e prontos para baixar.`
            );
            renderCatalogo(); // atualiza "Mais usadas" para a próxima visita ao catálogo
        } else {
            esconderProgresso();
            if (cancelada) {
                anunciar('Conversão cancelada. Nenhum arquivo foi alterado.');
                // Feedback persistente e não agressivo no espaço de status do erro
                statusRegiao.textContent = 'Conversão cancelada.';
            } else {
                mostrarErro(mensagemErro);
                anunciar('A conversão falhou.');
            }
            atualizarBotoesConversao();
        }
    }
}

function cancelarConversao() {
    if (!estado.convertendo || !estado.abort || estado.cancelando) return;
    estado.cancelando = true;
    atualizarBotoesConversao();
    atualizarProgresso(null, 'Cancelando…');
    try {
        estado.abort.abort();
    } catch (e) {
        /* opcional */
    }
}

/* ==========================================================
   10. FAVORITOS
   ========================================================== */

function alternarFavorito(id) {
    const f = estado.porId.get(id);
    if (!f) return;
    if (estado.favoritos.has(id)) {
        estado.favoritos.delete(id);
        anunciar(`${f.nome} removida das favoritas.`);
    } else {
        estado.favoritos.add(id);
        anunciar(`${f.nome} adicionada às favoritas.`);
    }
    salvarFavoritos();
    if (estado.tela === 'catalogo') renderCatalogo();
    if (estado.ferramenta && estado.ferramenta.id === id) atualizarBotaoFavoritoFerramenta();
}

/* ==========================================================
   11. EVENTOS
   ========================================================== */

function trocarSaida(novaSaida) {
    const atual = estado.ferramenta;
    if (!atual) return;
    const equivalente = estado.ferramentas.find(
        (f) =>
            f.motor === atual.motor &&
            f.motor !== 'zip' &&
            f.entrada === atual.entrada &&
            f.saida === novaSaida
    );
    if (!equivalente) return;
    limparResultado();
    esconderErro();
    esconderProgresso();
    estado.ferramenta = equivalente;
    estado.saida = novaSaida;
    estado.opcoes = {};
    document.title = `${equivalente.nome} | Conversor de Arquivos`;
    renderFerramenta();
    atualizarBotoesConversao();
    atualizarHash(equivalente.id, 'replace');
    anunciar(`Saída alterada para ${rotuloFormato(novaSaida)}: ${equivalente.nome}.`);
}

function ligarEventos() {
    // Busca
    buscaInput.addEventListener('input', () => {
        estado.consulta = buscaInput.value;
        renderCatalogo();
    });
    buscaInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && estado.consulta) {
            e.preventDefault();
            limparBuscaEFiltros();
        }
    });
    buscaLimpar.addEventListener('click', () => {
        estado.consulta = '';
        buscaInput.value = '';
        renderCatalogo();
        buscaInput.focus();
    });
    vazioLimpar.addEventListener('click', () => {
        limparBuscaEFiltros();
        buscaInput.focus();
    });

    // Filtros por categoria
    filtros.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-categoria]');
        if (!chip || chip.disabled) return;
        const id = chip.dataset.categoria;
        estado.categoria = estado.categoria === id && id !== 'todas' ? 'todas' : id;
        renderCatalogo();
    });

    // Cards do catálogo (abrir / favoritar)
    el('conv-catalogo').addEventListener('click', (e) => {
        const fav = e.target.closest('[data-favoritar]');
        if (fav) {
            alternarFavorito(fav.dataset.favoritar);
            return;
        }
        const abrir = e.target.closest('[data-abrir]');
        if (abrir) {
            abrirFerramenta(abrir.dataset.abrir, { push: true });
        }
    });

    // Tela de conversão
    btnVoltarCatalogo.addEventListener('click', () => mostrarCatalogo({ push: true }));

    favFerramenta.addEventListener('click', () => {
        if (estado.ferramenta) alternarFavorito(estado.ferramenta.id);
    });

    selectSaida.addEventListener('change', () => {
        if (estado.convertendo) return;
        trocarSaida(selectSaida.value);
    });

    // Dropzone
    dropzone.addEventListener('click', () => {
        if (estado.convertendo || estado.validando) return;
        arquivoInput.click();
    });
    dropzone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (estado.convertendo || estado.validando) return;
            arquivoInput.click();
        }
    });
    let contadorArrasto = 0;
    dropzone.addEventListener('dragenter', (e) => {
        e.preventDefault();
        if (estado.convertendo || estado.validando) return;
        contadorArrasto++;
        dropzone.classList.add('conv-dropzone--ativa');
    });
    dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = estado.convertendo ? 'none' : 'copy';
    });
    dropzone.addEventListener('dragleave', (e) => {
        e.preventDefault();
        contadorArrasto = Math.max(0, contadorArrasto - 1);
        if (contadorArrasto === 0) dropzone.classList.remove('conv-dropzone--ativa');
    });
    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        contadorArrasto = 0;
        dropzone.classList.remove('conv-dropzone--ativa');
        if (estado.convertendo || estado.validando) return;
        const arquivos = e.dataTransfer?.files;
        if (arquivos && arquivos.length) selecionarArquivos(arquivos);
    });

    arquivoInput.addEventListener('change', () => {
        if (arquivoInput.files && arquivoInput.files.length) {
            selecionarArquivos(arquivoInput.files);
        }
    });

    arquivoRemover.addEventListener('click', () => {
        if (estado.convertendo || estado.validando) return;
        limparResultado();
        esconderErro();
        esconderProgresso();
        limparSelecaoInterna();
        renderOpcoes();
        renderArquivoSelecionado();
        atualizarBotoesConversao();
        anunciar('Arquivo removido. Escolha outro arquivo para converter.');
        dropzone.focus();
    });

    arquivosLista.addEventListener('click', (e) => {
        const botao = e.target.closest('[data-remover-arquivo]');
        if (!botao) return;
        removerArquivo(Number(botao.dataset.removerArquivo));
    });

    btnConverter.addEventListener('click', () => {
        converter();
    });
    btnCancelar.addEventListener('click', () => {
        cancelarConversao();
    });

    btnOutro.addEventListener('click', () => {
        if (estado.convertendo) return;
        limparResultado();
        esconderErro();
        esconderProgresso();
        limparSelecaoInterna();
        renderOpcoes();
        renderArquivoSelecionado();
        atualizarBotoesConversao();
        anunciar('Pronto para converter outro arquivo.');
        dropzone.focus();
    });

    // Navegação por histórico (voltar/avançar do navegador e mudança de hash)
    window.addEventListener('popstate', rotear);
    window.addEventListener('hashchange', rotear);

    // Limpeza de memória ao sair da página
    window.addEventListener('pagehide', () => {
        limparResultado();
    });
}

function limparBuscaEFiltros() {
    estado.consulta = '';
    estado.categoria = 'todas';
    buscaInput.value = '';
    renderCatalogo();
}

/* ==========================================================
   12. INICIALIZAÇÃO E API DE DEPURAÇÃO (testes)
   ========================================================== */

function exporDebug() {
    window.__conversorDebug = {
        get ultimaConversao() {
            return estado.ultimaConversao;
        },
        relatorioRede,
        ferramentas: () =>
            estado.ferramentas.map((f) => ({
                id: f.id,
                nome: f.nome,
                categoria: f.categoria,
                motor: f.motor,
                entrada: f.entrada,
                saida: f.saida
            })),
        favoritos: () => [...estado.favoritos],
        preferencias: () => JSON.parse(JSON.stringify(estado.usos)),
        estado: () => ({
            tela: estado.tela,
            ferramenta: estado.ferramenta?.id || null,
            saida: estado.saida,
            arquivos: estado.arquivos.map((a) => ({ nome: a.name, tamanho: a.size })),
            convertendo: estado.convertendo
        }),
        abrirFerramenta: (id) => abrirFerramenta(String(id), { push: true }),
        voltarCatalogo: () => mostrarCatalogo({ push: true })
    };
}

async function iniciar() {
    iniciarMonitorRede();

    const capacidades = await detectarCapacidades();
    estado.ferramentas = construirCatalogo(capacidades);
    estado.porId = new Map(estado.ferramentas.map((f) => [f.id, f]));

    // Valida favoritos Salvos contra o catálogo atual
    const favoritosSalvos = lerFavoritos();
    estado.favoritos = new Set([...favoritosSalvos].filter((id) => estado.porId.has(id)));
    estado.usos = lerPreferencias();

    ligarEventos();
    exporDebug();

    // Rota inicial pelo hash (#/docx-para-pdf, etc.)
    const h = location.hash || '';
    const m = h.match(/^#\/([a-z0-9-]+)$/i);
    const idInicial = m ? decodeURIComponent(m[1]).toLowerCase() : '';
    if (idInicial && estado.porId.has(idInicial)) {
        abrirFerramenta(idInicial, { push: false, focar: false });
    } else {
        mostrarCatalogo({ push: false, focar: false });
    }
}

iniciar();
