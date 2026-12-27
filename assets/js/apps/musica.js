/* ==========================================================
   PLAYER DE MÚSICA - PortoSeguro
   ==========================================================
   Usa a YouTube IFrame Player API oficial para reproduzir o
   vídeo incorporado. Nenhum áudio/vídeo é baixado ou
   retransmitido: o próprio player do YouTube faz a reprodução.
   ========================================================== */

import {
    extrairVideoIdYoutube,
    MENSAGEM_SEM_VIDEO
} from '../core/musica.js?v=22';

const app = document.getElementById('musica-app');
const cartao = document.getElementById('musica-cartao');
const botaoVoltar = document.getElementById('player-voltar');
const overlayCarregando = document.getElementById('player-carregando');
const overlayErro = document.getElementById('player-erro');
const erroTitulo = document.getElementById('player-erro-titulo');
const erroMensagem = document.getElementById('player-erro-mensagem');
const erroLinkYoutube = document.getElementById('player-youtube-link');
const erroTentar = document.getElementById('player-tentar');

const capaImg = document.getElementById('player-capa');
const capaPlaceholder = document.getElementById('player-capa-placeholder');
const tituloEl = document.getElementById('player-titulo');
const artistaEl = document.getElementById('player-artista');
const descricaoEl = document.getElementById('player-descricao');

const statusEl = document.getElementById('player-status');
const statusTexto = document.getElementById('player-status-texto');

const botaoPlay = document.getElementById('player-play');
const botaoPlayTexto = document.getElementById('player-play-texto');
const progresso = document.getElementById('player-progresso');
const tempoAtualEl = document.getElementById('player-tempo-atual');
const tempoTotalEl = document.getElementById('player-tempo-total');
const botaoMudo = document.getElementById('player-mudo');
const volume = document.getElementById('player-volume');

const parametros = new URLSearchParams(window.location.search);
const videoId = extrairVideoIdYoutube(parametros.get('v') || '');
const tituloParam = (parametros.get('titulo') || '').trim();
const descricaoParam = (parametros.get('descricao') || '').trim();
const artistaParam = (parametros.get('artista') || '').trim();

const INTERVALO_PROGRESSO_MS = 250;
const TIMEOUT_API_MS = 15000;
const TIMEOUT_PLAYER_MS = 15000;

let player = null;
let playerPronto = false;
let estadoAtual = 'carregando';
let duracao = 0;
let timerProgresso = null;
let timerApi = null;
let timerPlayer = null;
let arrastandoProgresso = false;
let timerBusca = null;
let saindoDaPagina = false;
let jaTocou = false;
let finalizado = false;
let ultimoVolume = 100;
let controlesAtivos = false;
let tituloAtual = tituloParam || 'Música';
let tituloVeioDaUrl = Boolean(tituloParam);
let artistaVeioDaUrl = Boolean(artistaParam);

/* ==========================================================
   UTILIDADES
   ========================================================== */

function formatarTempo(segundos) {
    const total = Math.max(0, Math.floor(Number(segundos) || 0));
    const horas = Math.floor(total / 3600);
    const minutos = Math.floor((total % 3600) / 60);
    const segs = total % 60;

    if (horas > 0) {
        return `${horas}:${String(minutos).padStart(2, '0')}:${String(segs).padStart(2, '0')}`;
    }
    return `${minutos}:${String(segs).padStart(2, '0')}`;
}

function limitar(valor, minimo, maximo) {
    return Math.max(minimo, Math.min(maximo, valor));
}

function pintarSlider(input, percentual) {
    input.style.setProperty('--preenchimento', `${limitar(percentual, 0, 100)}%`);
}

function definirTitulo(titulo) {
    const limpo = String(titulo || '').trim();
    if (!limpo) return;

    tituloAtual = limpo;
    tituloEl.textContent = limpo;
    document.title = `${limpo} | Porto Seguro`;

    if (capaImg) {
        capaImg.alt = `Arte de capa da música ${limpo}`;
    }
    atualizarTituloIframe();
}

function definirArtista(artista) {
    const limpo = String(artista || '').trim();
    if (!limpo) return;

    artistaEl.textContent = limpo;
    artistaEl.hidden = false;
}

function atualizarTituloIframe() {
    if (!player || typeof player.getIframe !== 'function') return;
    try {
        const iframe = player.getIframe();
        if (iframe) {
            iframe.setAttribute('title', `Player de vídeo do YouTube: ${tituloAtual}`);
        }
    } catch (erro) {
        /* iframe ainda não disponível */
    }
}

/* ==========================================================
   CAPA
   ========================================================== */

function configurarCapa() {
    if (!capaImg || !capaPlaceholder) return;

    capaImg.addEventListener('load', () => {
        capaImg.hidden = false;
        capaPlaceholder.hidden = true;
    });

    capaImg.addEventListener('error', () => {
        capaImg.hidden = true;
        capaPlaceholder.hidden = false;
    });

    if (!videoId) return;

    capaImg.alt = `Arte de capa da música ${tituloAtual}`;
    // mqdefault é 16:9 (sem as tarjas pretas da hqdefault) e existe para todos os vídeos
    capaImg.src = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}

/* ==========================================================
   ESTADOS VISUAIS
   ========================================================== */

function definirEstado(estado, texto, tipoVisual = estado) {
    estadoAtual = estado;
    app.dataset.estado = estado;
    cartao.dataset.estado = estado;
    statusEl.dataset.tipo = tipoVisual;
    statusTexto.textContent = texto;

    if (estado === 'reproduzindo') {
        botaoPlay.setAttribute('aria-label', 'Pausar');
        if (botaoPlayTexto) botaoPlayTexto.textContent = 'Pausar';
    } else if (estado === 'pausado') {
        botaoPlay.setAttribute(
            'aria-label',
            finalizado ? 'Reproduzir novamente' : 'Reproduzir'
        );
        if (botaoPlayTexto) botaoPlayTexto.textContent = 'Ouvir';
    } else if (estado === 'erro') {
        botaoPlay.setAttribute('aria-label', 'Reproduzir (indisponível)');
        if (botaoPlayTexto) botaoPlayTexto.textContent = 'Ouvir';
    } else {
        botaoPlay.setAttribute('aria-label', 'Carregando player');
        if (botaoPlayTexto) botaoPlayTexto.textContent = 'Ouvir';
    }
}

function mostrarStatusTemporario(texto, tipoVisual) {
    statusEl.dataset.tipo = tipoVisual;
    statusTexto.textContent = texto;
}

function definirControlesAtivos(ativo) {
    controlesAtivos = ativo;
    botaoPlay.disabled = !ativo;
    botaoMudo.disabled = !ativo;
    volume.disabled = !ativo;
    progresso.disabled = !ativo || !(duracao > 0);
}

function pararTimerProgresso() {
    if (timerProgresso) {
        clearInterval(timerProgresso);
        timerProgresso = null;
    }
}

function iniciarTimerProgresso() {
    pararTimerProgresso();
    timerProgresso = setInterval(atualizarProgresso, INTERVALO_PROGRESSO_MS);
}

function limparTimersDeApi() {
    if (timerApi) {
        clearTimeout(timerApi);
        timerApi = null;
    }
    if (timerPlayer) {
        clearTimeout(timerPlayer);
        timerPlayer = null;
    }
}

/* ==========================================================
   MENSAGENS DE ERRO
   ========================================================== */

function mostrarErroPlayer({
    titulo,
    mensagem,
    textoStatus = titulo,
    tentar = false,
    abrirNoYoutube = false
}) {
    pararTimerProgresso();
    limparTimersDeApi();
    playerPronto = false;
    controlesAtivos = false;

    definirControlesAtivos(false);
    app.setAttribute('aria-busy', 'false');
    cartao.setAttribute('aria-busy', 'false');

    if (overlayCarregando) overlayCarregando.hidden = true;
    if (overlayErro) overlayErro.hidden = false;
    if (erroTitulo) erroTitulo.textContent = titulo;
    if (erroMensagem) erroMensagem.textContent = mensagem;

    if (erroLinkYoutube) {
        if (abrirNoYoutube && videoId) {
            erroLinkYoutube.href = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
            erroLinkYoutube.hidden = false;
        } else {
            erroLinkYoutube.hidden = true;
            erroLinkYoutube.removeAttribute('href');
        }
    }

    if (erroTentar) {
        erroTentar.hidden = !tentar;
    }

    definirEstado('erro', textoStatus);

    // Move o foco para o aviso (leitores de tela anunciam o erro; teclado alcança as ações)
    if (overlayErro) {
        try {
            overlayErro.focus({ preventScroll: false });
        } catch (erro) {
            overlayErro.focus();
        }
    }
}

function tratarErroDoVideo(codigo) {
    let titulo = 'Não foi possível reproduzir';
    let mensagem = 'O player do YouTube encontrou um erro ao reproduzir este vídeo. Tente novamente em instantes.';
    let tentar = true;
    let abrirNoYoutube = false;

    if (codigo === 2) {
        titulo = 'Vídeo inválido';
        mensagem = 'O identificador deste vídeo não é válido. Volte e escolha outra música.';
        tentar = false;
    } else if (codigo === 5) {
        titulo = 'Erro no player';
        mensagem = 'O player do YouTube não conseguiu reproduzir este vídeo agora. Tente recarregar o player.';
        tentar = true;
    } else if (codigo === 100) {
        titulo = 'Vídeo indisponível';
        mensagem = 'Este vídeo não está mais disponível no YouTube (foi removido ou está como privado).';
        tentar = false;
    } else if (codigo === 101 || codigo === 150) {
        titulo = 'Vídeo sem incorporação';
        mensagem = 'Este vídeo não permite ser reproduzido em players incorporados. Ele continua disponível no YouTube.';
        tentar = false;
        abrirNoYoutube = true;
    }

    if (player) {
        try {
            player.stopVideo();
        } catch (erro) {
            /* player já indisponível */
        }
    }

    mostrarErroPlayer({
        titulo,
        mensagem,
        tentar,
        abrirNoYoutube
    });
}

function mostrarErroSemVideo(mensagem) {
    mostrarErroPlayer({
        titulo: 'Nenhum vídeo vinculado',
        mensagem,
        textoStatus: 'Vídeo não vinculado'
    });
}

/* ==========================================================
   YOUTUBE IFRAME PLAYER API
   ========================================================== */

function aoMudarEstado(evento) {
    if (estadoAtual === 'erro') return;

    const estadoYoutube = evento?.data;
    sincronizarDadosDoVideo();

    if (estadoYoutube === 1) { // PLAYING
        finalizado = false;
        jaTocou = true;
        if (overlayCarregando) overlayCarregando.hidden = true;
        definirEstado('reproduzindo', 'Reproduzindo');
        atualizarProgresso();
    } else if (estadoYoutube === 2) { // PAUSED
        if (!finalizado) {
            definirEstado('pausado', jaTocou ? 'Pausado' : 'Pronto para ouvir');
        }
        atualizarProgresso();
    } else if (estadoYoutube === 0) { // ENDED
        finalizado = true;
        definirEstado('pausado', 'Música encerrada');
        botaoPlay.setAttribute('aria-label', 'Reproduzir novamente');
        atualizarProgresso();
        if (duracao > 0) {
            progresso.value = String(Math.floor(duracao));
            pintarSlider(progresso, 100);
            tempoAtualEl.textContent = formatarTempo(duracao);
            progresso.setAttribute('aria-valuetext', `${formatarTempo(duracao)} de ${formatarTempo(duracao)}`);
        }
    } else if (estadoYoutube === 3) { // BUFFERING
        if (estadoAtual === 'reproduzindo' || estadoAtual === 'carregando') {
            mostrarStatusTemporario('Carregando...', 'carregando');
        }
    } else if ((estadoYoutube === -1 || estadoYoutube === 5) && !jaTocou) { // UNSTARTED / CUED
        if (playerPronto && estadoAtual !== 'reproduzindo') {
            definirEstado('pausado', 'Pronto para ouvir');
        }
    }
}

function aoPlayerPronto() {
    if (estadoAtual === 'erro') return;

    playerPronto = true;
    limparTimersDeApi();
    if (overlayCarregando) overlayCarregando.hidden = true;
    app.setAttribute('aria-busy', 'false');
    cartao.setAttribute('aria-busy', 'false');

    definirControlesAtivos(true);
    sincronizarDadosDoVideo();
    atualizarTituloIframe();
    sincronizarVolume();
    atualizarProgresso();
    definirEstado('pausado', 'Pronto para ouvir');
    iniciarTimerProgresso();

    // O getVideoData pode levar alguns instantes para preencher autor/título
    setTimeout(sincronizarDadosDoVideo, 600);
    setTimeout(sincronizarDadosDoVideo, 1800);
}

function aoApiDoYoutubePronta() {
    if (estadoAtual === 'erro') return;

    if (timerApi) {
        clearTimeout(timerApi);
        timerApi = null;
    }

    if (!window.YT || typeof window.YT.Player !== 'function') {
        mostrarErroPlayer({
            titulo: 'Player indisponível',
            mensagem: 'Não foi possível carregar o player do YouTube. Verifique sua conexão e tente novamente.',
            textoStatus: 'Player indisponível',
            tentar: true
        });
        return;
    }

    try {
        player = new window.YT.Player('player-iframe', {
            width: '100%',
            height: '100%',
            videoId,
            playerVars: {
                origin: window.location.origin,
                enablejsapi: 1,
                playsinline: 1,
                controls: 0,
                disablekb: 1,
                fs: 0,
                iv_load_policy: 3,
                modestbranding: 1,
                rel: 0,
                autoplay: 0
            },
            events: {
                onReady: aoPlayerPronto,
                onStateChange: aoMudarEstado,
                onError: (evento) => tratarErroDoVideo(evento?.data)
            }
        });
    } catch (erro) {
        mostrarErroPlayer({
            titulo: 'Player indisponível',
            mensagem: 'Não foi possível iniciar o player do YouTube. Tente recarregar a página.',
            textoStatus: 'Player indisponível',
            tentar: true
        });
        return;
    }

    timerPlayer = setTimeout(() => {
        if (!playerPronto && estadoAtual !== 'erro') {
            mostrarErroPlayer({
                titulo: 'Player indisponível',
                mensagem: 'O player do YouTube demorou para carregar o vídeo. Verifique sua conexão e tente novamente.',
                textoStatus: 'Player indisponível',
                tentar: true
            });
        }
    }, TIMEOUT_PLAYER_MS);
}

function carregarApiDoYoutube() {
    if (estadoAtual === 'erro' || !videoId) return;

    window.onYouTubeIframeAPIReady = aoApiDoYoutubePronta;

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
        if (estadoAtual === 'erro') return;
        mostrarErroPlayer({
            titulo: 'Player indisponível',
            mensagem: 'Não foi possível carregar o player do YouTube. Verifique sua conexão e tente novamente.',
            textoStatus: 'Player indisponível',
            tentar: true
        });
    };
    document.head.appendChild(script);

    timerApi = setTimeout(() => {
        if (!playerPronto && estadoAtual !== 'erro') {
            mostrarErroPlayer({
                titulo: 'Player indisponível',
                mensagem: 'O player do YouTube demorou para responder. Verifique sua conexão e tente novamente.',
                textoStatus: 'Player indisponível',
                tentar: true
            });
        }
    }, TIMEOUT_API_MS);
}

/* ==========================================================
   DADOS DO VÍDEO (título/artista fornecidos pelo player)
   ========================================================== */

function sincronizarDadosDoVideo() {
    if (!player || typeof player.getVideoData !== 'function') return;

    let dados = null;
    try {
        dados = player.getVideoData();
    } catch (erro) {
        return;
    }
    if (!dados) return;

    const tituloVideo = String(dados.title || '').trim();
    const autorVideo = String(dados.author || '').trim();

    if (!tituloVeioDaUrl && tituloVideo) {
        tituloVeioDaUrl = true;
        definirTitulo(tituloVideo);
    }
    if (!artistaVeioDaUrl && autorVideo) {
        artistaVeioDaUrl = true;
        definirArtista(autorVideo);
    }
}

/* ==========================================================
   CONTROLES PERSONALIZADOS
   ========================================================== */

function atualizarProgresso() {
    if (!player || !playerPronto || estadoAtual === 'erro') return;

    let atual = 0;
    let total = 0;
    try {
        atual = Number(player.getCurrentTime()) || 0;
        total = Number(player.getDuration()) || 0;
    } catch (erro) {
        return;
    }

    if (!Number.isFinite(atual)) atual = 0;
    if (Number.isFinite(total) && total > 0 && Math.abs(total - duracao) > 0.25) {
        duracao = total;
        progresso.max = String(Math.floor(duracao));
    }

    if (duracao > 0) {
        tempoTotalEl.textContent = formatarTempo(duracao);
        if (controlesAtivos) progresso.disabled = false;
    }

    if (arrastandoProgresso) return;

    const posicao = limitar(atual, 0, duracao > 0 ? duracao : atual);
    const percentual = duracao > 0 ? (posicao / duracao) * 100 : 0;
    progresso.value = String(Math.floor(posicao));
    pintarSlider(progresso, percentual);
    tempoAtualEl.textContent = formatarTempo(posicao);
    progresso.setAttribute(
        'aria-valuetext',
        `${formatarTempo(posicao)} de ${formatarTempo(duracao)}`
    );
}

function alternarPlay() {
    if (!player || !playerPronto || estadoAtual === 'erro') return;

    let estadoYoutube = -1;
    try {
        estadoYoutube = player.getPlayerState();
    } catch (erro) {
        return;
    }

    if (estadoYoutube === 1 || estadoYoutube === 3) {
        player.pauseVideo();
        return;
    }

    if (finalizado) {
        finalizado = false;
        try {
            player.seekTo(0, true);
        } catch (erro) {
            /* segue para o play */
        }
    }

    mostrarStatusTemporario('Carregando...', 'carregando');
    player.playVideo();
}

function atualizarUIVolume(valor, mudo) {
    const v = limitar(Math.round(Number(valor) || 0), 0, 100);
    const semSom = Boolean(mudo) || v === 0;

    volume.value = String(v);
    pintarSlider(volume, v);
    volume.setAttribute(
        'aria-valuetext',
        `${v}%${mudo ? ' (silenciado)' : ''}`
    );

    botaoMudo.setAttribute('aria-pressed', String(semSom));
    botaoMudo.setAttribute('aria-label', semSom ? 'Ativar som' : 'Silenciar');
}

function sincronizarVolume() {
    if (!player || !playerPronto) return;

    try {
        const valor = player.getVolume();
        const mudo = player.isMuted();
        if (!mudo && valor > 0) ultimoVolume = valor;
        atualizarUIVolume(valor, mudo);
    } catch (erro) {
        /* mantém a UI atual */
    }
}

function aoMudarVolume() {
    if (!player || !playerPronto) return;

    const valor = limitar(Number(volume.value) || 0, 0, 100);
    try {
        if (valor > 0 && player.isMuted()) {
            player.unMute();
        }
        player.setVolume(valor);
        if (valor > 0) ultimoVolume = valor;
        // Atualiza a UI de forma otimista (a API pode levar um instante para refletir)
        atualizarUIVolume(valor, valor === 0 ? true : false);
    } catch (erro) {
        /* mantém a UI atual */
    }
}

function alternarMudo() {
    if (!player || !playerPronto) return;

    // Baseia-se no estado exibido no botão (evita corrida com o iframe do YouTube)
    const estaMudo = botaoMudo.getAttribute('aria-pressed') === 'true';

    try {
        if (estaMudo) {
            player.unMute();
            const valor = Number(player.getVolume()) || 0;
            if (valor === 0) {
                const restaurado = limitar(ultimoVolume || 100, 1, 100);
                player.setVolume(restaurado);
                atualizarUIVolume(restaurado, false);
            } else {
                atualizarUIVolume(valor, false);
            }
        } else {
            const valor = Number(player.getVolume()) || 0;
            if (valor > 0) ultimoVolume = valor;
            player.mute();
            atualizarUIVolume(valor || ultimoVolume || 100, true);
        }
    } catch (erro) {
        /* mantém a UI atual */
    }
}

function confirmarBuscaNoProgresso() {
    if (!player || !playerPronto || estadoAtual === 'erro') {
        arrastandoProgresso = false;
        return;
    }

    const valor = limitar(Number(progresso.value) || 0, 0, duracao > 0 ? duracao : 0);

    // Mantém o slider na posição escolhida enquanto o player aplica o seek
    arrastandoProgresso = true;
    tempoAtualEl.textContent = formatarTempo(valor);
    progresso.setAttribute(
        'aria-valuetext',
        `${formatarTempo(valor)} de ${formatarTempo(duracao)}`
    );

    try {
        player.seekTo(valor, true);
    } catch (erro) {
        /* ignora e o timer volta a sincronizar */
    }

    if (timerBusca) clearTimeout(timerBusca);
    timerBusca = setTimeout(() => {
        arrastandoProgresso = false;
        timerBusca = null;
        atualizarProgresso();
    }, 450);
}

function voltarParaPaginaAnterior() {
    // Usa o histórico anterior sempre que existir uma página para voltar
    if (window.history.length > 1) {
        window.history.back();

        // Se não havia mesmo uma página anterior no histórico, vai para o início do site
        setTimeout(() => {
            if (!saindoDaPagina && document.visibilityState === 'visible') {
                window.location.href = '../index.html';
            }
        }, 700);
        return;
    }

    window.location.href = '../index.html';
}

/* ==========================================================
   EVENTOS E INICIALIZAÇÃO
   ========================================================== */

if (erroTentar) {
    erroTentar.addEventListener('click', () => window.location.reload());
}

botaoVoltar?.addEventListener('click', voltarParaPaginaAnterior);
botaoPlay?.addEventListener('click', alternarPlay);
botaoMudo?.addEventListener('click', alternarMudo);

volume?.addEventListener('input', aoMudarVolume);

progresso?.addEventListener('input', () => {
    if (!playerPronto || estadoAtual === 'erro') return;
    arrastandoProgresso = true;
    const valor = limitar(Number(progresso.value) || 0, 0, duracao > 0 ? duracao : 0);
    const percentual = duracao > 0 ? (valor / duracao) * 100 : 0;
    pintarSlider(progresso, percentual);
    tempoAtualEl.textContent = formatarTempo(valor);
    progresso.setAttribute(
        'aria-valuetext',
        `${formatarTempo(valor)} de ${formatarTempo(duracao)}`
    );
});

progresso?.addEventListener('change', confirmarBuscaNoProgresso);

window.addEventListener('pagehide', () => {
    saindoDaPagina = true;
    pararTimerProgresso();
    limparTimersDeApi();
    if (timerBusca) {
        clearTimeout(timerBusca);
        timerBusca = null;
    }
});

function iniciar() {
    app.setAttribute('aria-busy', 'true');
    cartao.setAttribute('aria-busy', 'true');
    app.dataset.estado = 'carregando';
    cartao.dataset.estado = 'carregando';

    // Título/descrição da música vinda do site
    tituloEl.textContent = tituloAtual;
    if (tituloParam) {
        document.title = `${tituloParam} | Porto Seguro`;
    }
    if (descricaoParam) {
        descricaoEl.textContent = descricaoParam;
        descricaoEl.hidden = false;
    }
    if (artistaParam) {
        definirArtista(artistaParam);
    }

    configurarCapa();

    if (!videoId) {
        const temParametroV = parametros.has('v') && String(parametros.get('v') || '').trim();
        if (temParametroV) {
            mostrarErroSemVideo(
                'O identificador do vídeo informado não é válido. Volte e escolha outra música.'
            );
        } else {
            mostrarErroSemVideo(
                `${MENSAGEM_SEM_VIDEO} Volte e escolha outra música.`
            );
        }
        return;
    }

    definirControlesAtivos(false);
    definirEstado('carregando', 'Carregando player...');
    carregarApiDoYoutube();
}

iniciar();
