/* ==========================================================
   MÚSICAS - utilidades compartilhadas
   ==========================================================
   - Extrai o ID de vídeos do YouTube a partir dos links já
     cadastrados no site (sem duplicar dados).
   - Monta a URL do player interno (pages/musica.html).
   - Mantém as mensagens padronizadas para quando não há vídeo.
   ========================================================== */

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/** Texto único para músicas sem vídeo do YouTube vinculado. */
export const MENSAGEM_SEM_VIDEO =
    'Esta música não tem um vídeo do YouTube vinculado para tocar no player.';

const URL_PLAYER = new URL('../../../pages/musica.html', import.meta.url);

/**
 * Identifica se a categoria é de músicas (aceita acentos e maiúsculas).
 * @param {string} categoria
 * @returns {boolean}
 */
export function ehCategoriaMusica(categoria) {
    return String(categoria || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .includes('music');
}

/**
 * Extrai o ID de 11 caracteres de um vídeo do YouTube.
 * Aceita URL completa, URL sem protocolo ou o próprio ID.
 * Retorna string vazia quando não há um ID válido.
 *
 * @param {string} valor
 * @returns {string}
 */
export function extrairVideoIdYoutube(valor) {
    if (typeof valor !== 'string') return '';

    const texto = valor.trim();
    if (!texto) return '';
    if (VIDEO_ID_REGEX.test(texto)) return texto;

    let url;
    try {
        url = new URL(texto.includes('://') ? texto : `https://${texto}`);
    } catch (erro) {
        return '';
    }

    const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
    const id = (candidato) => {
        const limpo = String(candidato || '').trim();
        return VIDEO_ID_REGEX.test(limpo) ? limpo : '';
    };

    if (host === 'youtu.be') {
        return id(url.pathname.split('/').filter(Boolean)[0]);
    }

    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
        if (url.pathname === '/watch') {
            return id(url.searchParams.get('v'));
        }

        const partes = url.pathname.split('/').filter(Boolean);
        if (['embed', 'shorts', 'live', 'v'].includes(partes[0])) {
            return id(partes[1]);
        }
    }

    return '';
}

/**
 * Monta a URL do player interno para o vídeo informado.
 * Retorna string vazia se o ID não for válido.
 *
 * @param {string} videoId
 * @param {{ titulo?: string, descricao?: string, artista?: string }} [dados]
 * @returns {string}
 */
export function criarUrlPlayerMusica(videoId, dados = {}) {
    const id = String(videoId || '').trim();
    if (!VIDEO_ID_REGEX.test(id)) return '';

    const url = new URL(URL_PLAYER.href);
    url.searchParams.set('v', id);

    const titulo = String(dados.titulo || '').trim();
    const descricao = String(dados.descricao || '').trim();
    const artista = String(dados.artista || '').trim();

    if (titulo) url.searchParams.set('titulo', titulo);
    if (descricao) url.searchParams.set('descricao', descricao);
    if (artista) url.searchParams.set('artista', artista);

    return url.href;
}
