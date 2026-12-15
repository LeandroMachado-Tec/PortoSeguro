/* ==========================================================
   MARCA "R + PP" - COMPARTILHADA ENTRE TODAS AS PÁGINAS
   ==========================================================

   Garante que o círculo da marca (o "R + PP") seja:
     - visualmente IDÊNTICO em index, histórico, poemas, sobre e login;
     - substituído pela FOTO DE PERFIL salva (Supabase ou localStorage)
       sempre que existir, em qualquer tela.
   ========================================================== */

import { obterFotoPerfil } from './data.js?v=11';

const MARCA_PADRAO = 'R + PP';
const CHAVE_FOTO_LOCAL = 'profilePhoto';

function pegarMarca() {
    return document.querySelector('.brand-mark');
}

/**
 * Normaliza a URL da foto para uso seguro em CSS url().
 * (aspas e caracteres especiais precisam ser codificados)
 */
function normalizarUrlFoto(fotoUrl) {
    return String(fotoUrl)
        .replace(/"/g, '%22')
        .replace(/'/g, '%27')
        .replace(/</g, '%3C')
        .replace(/>/g, '%3E')
        .replace(/\s/g, '%20');
}

/**
 * Aplica a foto de perfil no lugar do texto "R + PP".
 * @param {string} fotoUrl - Data URL ou URL pública
 * @returns {boolean} true se a foto foi aplicada
 */
export function aplicarFotoPerfilNaMarca(fotoUrl) {
    const marca = pegarMarca();
    if (!marca || !fotoUrl) return false;

    marca.style.backgroundImage = `url("${normalizarUrlFoto(fotoUrl)}")`;
    marca.style.backgroundSize = 'cover';
    marca.style.backgroundPosition = 'center';
    marca.style.backgroundRepeat = 'no-repeat';
    marca.textContent = '';
    marca.dataset.fotoPerfil = 'true';
    return true;
}

/**
 * Restaura a marca padrão (círculo rosa com o texto "R + PP").
 */
export function restaurarMarcaPadrao() {
    const marca = pegarMarca();
    if (!marca) return;

    marca.style.backgroundImage = '';
    marca.style.backgroundSize = '';
    marca.style.backgroundPosition = '';
    marca.style.backgroundRepeat = '';
    marca.textContent = MARCA_PADRAO;
    delete marca.dataset.fotoPerfil;
}

/**
 * Carrega a foto de perfil salva e aplica na marca.
 * Deve ser chamada em TODAS as páginas ao iniciar.
 * @returns {Promise<string|null>} URL da foto aplicada (ou null)
 */
export async function carregarMarcaComFoto() {
    try {
        const fotoUrl = await obterFotoPerfil();
        if (fotoUrl) {
            aplicarFotoPerfilNaMarca(fotoUrl);
        }
        return fotoUrl || null;
    } catch (error) {
        console.warn('Não foi possível carregar a foto de perfil na marca:', error);
        return null;
    }
}

/**
 * Mantém a marca sincronizada entre abas: se a foto for alterada
 * (ou removida) em outra aba, esta atualiza automaticamente.
 */
export function observarMarcaCompartilhada() {
    window.addEventListener('storage', async (event) => {
        if (event.key !== CHAVE_FOTO_LOCAL) return;

        if (event.newValue) {
            aplicarFotoPerfilNaMarca(event.newValue);
        } else {
            const fotoUrl = await obterFotoPerfil();
            if (fotoUrl) {
                aplicarFotoPerfilNaMarca(fotoUrl);
            } else {
                restaurarMarcaPadrao();
            }
        }
    });
}
