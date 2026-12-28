/**
 * DADOS DA ÁREA ADMIN - PortoSeguro
 * =============================================================
 *
 * Acesso DIRETO ao Supabase para as tabelas de conteúdo
 * (`encontros` e `poemas`).
 *
 * Diferente de `JS/data.js`, aqui NÃO existe fallback para JSON/localStorage:
 * se o banco recusar a operação, o admin precisa saber (senão ele acharia
 * que salvou algo que não salvou).
 *
 * Quem realmente grava é o banco: as policies exigem `public.is_admin()`
 * (veja supabase/admin.sql). Se o SQL de admin não tiver sido rodado,
 * o insert/update/delete volta com "violates row-level security policy".
 */

import {
    getSupabaseClient,
    isSupabaseConfigured
} from '../core/supabase-config.js?v=21';

// ============================================================
// UTILITÁRIOS
// ============================================================

/** Cliente do Supabase (erro claro quando o CDN não carregou) */
function cliente() {
    if (!isSupabaseConfigured()) {
        throw new Error('Supabase não configurado (JS/supabase-config.js).');
    }

    const supabase = getSupabaseClient();

    if (!supabase) {
        throw new Error('Biblioteca do Supabase indisponível (CDN).');
    }

    return supabase;
}

/**
 * Traduz os erros do Supabase para uma mensagem que faz sentido na tela.
 * @param {any} erro
 * @returns {string}
 */
export function traduzirErroAdmin(erro) {
    const msg = String(erro?.message || erro || '').toLowerCase();

    if (msg.includes('row-level security') || msg.includes('permission denied')) {
        return 'Permissão negada: sua conta não é administradora (ou o SQL de admin ainda não foi rodado).';
    }
    if (msg.includes('could not find the table') || msg.includes('does not exist') || msg.includes('pgrst205')) {
        return 'A tabela ainda não existe no banco. Rode o supabase/admin.sql no Supabase.';
    }
    if (msg.includes('could not find the function') || msg.includes('pgrst202')) {
        return 'A função is_admin() ainda não existe no banco. Rode supabase/admin.sql.';
    }
    if (msg.includes('duplicate key')) {
        return 'Já existe um registro com esse título.';
    }
    if (msg.includes('violates check constraint')) {
        return 'Algum campo ficou fora do limite permitido.';
    }
    if (msg.includes('failed to fetch') || msg.includes('network')) {
        return 'Erro de conexão. Verifique a internet e tente de novo.';
    }

    return erro?.message || 'Não foi possível concluir a operação.';
}

/** Normaliza texto (trim + espaços duplicados no meio) */
function limpar(texto) {
    return String(texto || '').trim().replace(/\s+/g, ' ');
}

/** Normaliza o texto do poema em uma lista de versos */
export function versosDoTexto(texto) {
    return String(texto || '')
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((linha) => linha.trim())
        .filter((linha) => linha.length > 0);
}

// ============================================================
// TIPOS DE ENCONTRO
// ============================================================

/** Campos que um tipo pode liberar */
export const CAMPOS_TIPO = [
    { chave: 'duracao', rotulo: 'Duração' },
    { chave: 'custo', rotulo: 'Custo' },
    { chave: 'link', rotulo: 'Link' },
    { chave: 'link_texto', rotulo: 'Texto do link' }
];

/** Todos os campos liberados (usado quando o tipo é novo) */
export function todosOsCampos() {
    const campos = {};
    CAMPOS_TIPO.forEach((campo) => { campos[campo.chave] = true; });
    return campos;
}

/**
 * Normaliza o jsonb `campos` (aceita null/ausente) */
export function normalizarCampos(campos) {
    const base = todosOsCampos();
    const origem = (campos && typeof campos === 'object') ? campos : {};

    return CAMPOS_TIPO.reduce((acc, campo) => {
        acc[campo.chave] = origem[campo.chave] !== false;
        return acc;
    }, {});
}

/** Remove acentos e deixa minúsculo (para comparar nomes) */
export function chaveDeNome(nome) {
    return String(nome || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
}

/**
 * Tipos "derivados" dos encontros que já existem no site.
 * Usado só como fallback enquanto a tabela `encontro_tipos` não existe
 * no banco (ou seja, antes de rodar o supabase/admin.sql).
 *
 * @param {Array} encontros
 * @returns {Array}
 */
export function tiposDerivadosDeEncontros(encontros) {
    const mapa = new Map();

    (encontros || []).forEach((encontro) => {
        const nome = String(encontro?.categoria || '').trim();
        if (!nome || mapa.has(nome)) return;

        const musical = chaveDeNome(nome).includes('music');

        mapa.set(nome, {
            id: null,
            nome,
            icone: encontro?.icone || '✨',
            descricao: '',
            derivado: true,
            campos: normalizarCampos({
                duracao: true,
                custo: !musical,
                link: musical,
                link_texto: musical
            })
        });
    });

    return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * Lista os tipos de encontro (públicos).
 * @returns {Promise<Array>}
 */
export async function listarTipos() {
    const supabase = cliente();

    const { data, error } = await supabase
        .from('encontro_tipos')
        .select('*')
        .order('ordem', { ascending: true })
        .order('nome', { ascending: true });

    if (error) throw error;

    return (data || []).map((tipo) => ({
        ...tipo,
        campos: normalizarCampos(tipo.campos)
    }));
}

/**
 * Cria (ou atualiza) um tipo de encontro.
 * @param {{nome: string, icone: string, descricao: string, campos: Object, ordem: number}} dados
 * @returns {Promise<Object>}
 */
export async function salvarTipo(dados) {
    const supabase = cliente();

    const payload = {
        nome: limpar(dados.nome),
        icone: limpar(dados.icone) || '✨',
        descricao: String(dados.descricao || '').trim(),
        campos: normalizarCampos(dados.campos),
        ativo: dados.ativo !== false
    };

    if (dados.id) {
        const { data, error } = await supabase
            .from('encontro_tipos')
            .update(payload)
            .eq('id', dados.id)
            .select()
            .single();

        if (error) throw error;
        return data;
    }

    const { data, error } = await supabase
        .from('encontro_tipos')
        .insert(payload)
        .select()
        .single();

    if (error) throw error;
    return data;
}

/**
 * Exclui um tipo de encontro.
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function removerTipo(id) {
    const supabase = cliente();

    const { error } = await supabase
        .from('encontro_tipos')
        .delete()
        .eq('id', id);

    if (error) throw error;
}

/**
 * Renomeia a categoria dos encontros que usam um tipo
 * (quando o admin edita o nome do tipo, os encontros acompanham).
 * @param {string} nomeAntigo
 * @param {string} nomeNovo
 * @returns {Promise<number>} quantos encontros foram atualizados
 */
export async function renomearCategoriaDosEncontros(nomeAntigo, nomeNovo) {
    const supabase = cliente();

    const { data, error } = await supabase
        .from('encontros')
        .update({ categoria: nomeNovo })
        .eq('categoria', nomeAntigo)
        .select('id');

    if (error) throw error;
    return (data || []).length;
}

// ============================================================
// ENCONTROS
// ============================================================

/**
 * Lista todos os encontros (sem cache: o admin precisa ver o estado real).
 * @returns {Promise<Array>}
 */
export async function listarEncontrosAdmin() {
    const supabase = cliente();

    const { data, error } = await supabase
        .from('encontros')
        .select('*')
        .order('categoria', { ascending: true })
        .order('titulo', { ascending: true });

    if (error) throw error;

    return data || [];
}

/**
 * Categorias existentes (para o combobox do formulário).
 * @param {Array} encontros
 * @returns {Array<string>}
 */
export function categoriasDe(encontros) {
    const set = new Set();

    (encontros || []).forEach((encontro) => {
        const categoria = limpar(encontro?.categoria);
        if (categoria) set.add(categoria);
    });

    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** Monta o payload de um encontro (criação e edição) */
function payloadEncontro(dados) {
    return {
        categoria: limpar(dados.categoria),
        icone: limpar(dados.icone) || '💌',
        titulo: limpar(dados.titulo),
        descricao: String(dados.descricao || '').trim(),
        duracao: limpar(dados.duracao) || 'Indeterminado',
        custo: limpar(dados.custo) || null,
        link: limpar(dados.link) || null,
        link_texto: limpar(dados.linkTexto) || null
    };
}

/**
 * Cria um novo encontro.
 * @param {{categoria: string, icone: string, titulo: string, descricao: string,
 *          duracao: string, custo: string, link: string, linkTexto: string}} dados
 * @returns {Promise<Object>}
 */
export async function criarEncontroAdmin(dados) {
    const supabase = cliente();

    const { data, error } = await supabase
        .from('encontros')
        .insert(payloadEncontro(dados))
        .select()
        .single();

    if (error) throw error;

    return data;
}

/**
 * Atualiza um encontro existente pelo id.
 * @param {string} id
 * @param {{categoria: string, icone: string, titulo: string, descricao: string,
 *          duracao: string, custo: string, link: string, linkTexto: string}} dados
 * @returns {Promise<Object>}
 */
export async function atualizarEncontroAdmin(id, dados) {
    if (!id) throw new Error('Encontro sem identificador para atualizar.');

    const supabase = cliente();

    const { data, error } = await supabase
        .from('encontros')
        .update(payloadEncontro(dados))
        .eq('id', id)
        .select()
        .single();

    if (error) throw error;

    return data;
}

/**
 * Exclui um encontro pelo id.
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function removerEncontroAdmin(id) {
    const supabase = cliente();

    const { error } = await supabase
        .from('encontros')
        .delete()
        .eq('id', id);

    if (error) throw error;
}

// ============================================================
// POEMAS
// ============================================================

/**
 * Lista todos os poemas.
 * @returns {Promise<Array>}
 */
export async function listarPoemasAdmin() {
    const supabase = cliente();

    const { data, error } = await supabase
        .from('poemas')
        .select('*')
        .order('titulo', { ascending: true });

    if (error) throw error;

    return data || [];
}

/**
 * Cria um novo poema.
 * @param {{titulo: string, texto: string, fraseFinal: string}} dados
 * @returns {Promise<Object>}
 */
export async function criarPoemaAdmin(dados) {
    const supabase = cliente();

    const versos = versosDoTexto(dados.texto);

    const payload = {
        titulo: limpar(dados.titulo),
        texto: versos,
        frase_final: limpar(dados.fraseFinal) || null
    };

    const { data, error } = await supabase
        .from('poemas')
        .insert(payload)
        .select()
        .single();

    if (error) throw error;

    return data;
}

/**
 * Exclui um poema pelo id.
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function removerPoemaAdmin(id) {
    const supabase = cliente();

    const { error } = await supabase
        .from('poemas')
        .delete()
        .eq('id', id);

    if (error) throw error;
}
