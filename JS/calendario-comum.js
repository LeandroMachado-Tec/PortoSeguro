/* ==========================================================
   CALENDÁRIO - utilitários compartilhados
   ==========================================================
   Datas no padrão brasileiro (pt-BR) com o fuso
   America/Sao_Paulo, categorias/cor dos compromissos,
   validação do formulário e ordenação. Sem rede aqui:
   só funções puras.
   ========================================================== */

/** Fuso horário padrão do calendário */
export const FUSO_PADRAO = 'America/Sao_Paulo';

export const DIAS_SEMANA_ABREV = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export const DIAS_SEMANA_LONGO = [
    'domingo', 'segunda-feira', 'terça-feira', 'quarta-feira',
    'quinta-feira', 'sexta-feira', 'sábado'
];

export const MESES = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
];

/** Categorias fixas do app (id + nome + cor padrão) */
export const CATEGORIAS = [
    { id: 'pessoal', nome: 'Pessoal', cor: '#c56d7c' },
    { id: 'trabalho', nome: 'Trabalho', cor: '#5c7cfa' },
    { id: 'saude', nome: 'Saúde', cor: '#2f9e6e' },
    { id: 'familia', nome: 'Família', cor: '#e0862f' },
    { id: 'estudos', nome: 'Estudos', cor: '#8b5cf6' },
    { id: 'outros', nome: 'Outros', cor: '#8a8378' }
];

export function categoriaPorId(id) {
    return CATEGORIAS.find((c) => c.id === id) || CATEGORIAS[CATEGORIAS.length - 1];
}

/* ==========================================================
   DATAS (strings ISO: AAAA-MM-DD — sem armadilhas de fuso)
   ========================================================== */

/** Data de hoje no fuso do calendário, em AAAA-MM-DD */
export function hojeIso(fuso = FUSO_PADRAO) {
    try {
        const partes = new Intl.DateTimeFormat('en-US', {
            timeZone: fuso,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(new Date());
        const valor = (tipo) => (partes.find((p) => p.type === tipo) || {}).value || '';
        return `${valor('year')}-${valor('month')}-${valor('day')}`;
    } catch (e) {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
}

/** 'AAAA-MM-DD' -> {ano, mes (0-11), dia} */
export function parseIso(iso) {
    const [ano, mes, dia] = String(iso).split('-').map(Number);
    return { ano, mes: mes - 1, dia };
}

/** {ano, mes (0-11), dia} -> 'AAAA-MM-DD' (normaliza transbordos) */
export function isoDe(ano, mes, dia) {
    const d = new Date(ano, mes, dia);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function ehIso(valor) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(valor || ''));
}

/** Soma (ou subtrai) dias a uma data ISO */
export function somarDias(iso, quantidade) {
    const { ano, mes, dia } = parseIso(iso);
    return isoDe(ano, mes, dia + quantidade);
}

/** Soma meses a uma data ISO, mantendo o dia (limitado ao mês) */
export function somarMeses(iso, quantidade) {
    const { ano, mes, dia } = parseIso(iso);
    const alvo = new Date(ano, mes + quantidade, 1);
    const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
    return isoDe(alvo.getFullYear(), alvo.getMonth(), Math.min(dia, ultimoDia));
}

/** Domingo da semana que contém a data */
export function inicioDaSemana(iso) {
    const { ano, mes, dia } = parseIso(iso);
    return isoDe(ano, mes, dia - new Date(ano, mes, dia).getDay());
}

/** As 42 datas (6 semanas) da grade do mês, começando no domingo */
export function diasDaGrade(ano, mes) {
    const inicio = inicioDaSemana(isoDe(ano, mes, 1));
    const dias = [];
    for (let i = 0; i < 42; i += 1) dias.push(somarDias(inicio, i));
    return dias;
}

/** Dia da semana (0 = domingo) de uma data ISO */
export function diaDaSemana(iso) {
    const { ano, mes, dia } = parseIso(iso);
    return new Date(ano, mes, dia).getDay();
}

export function mesmaData(a, b) {
    return Boolean(a) && a === b;
}

/** Formata 'AAAA-MM-DD' por extenso: "quinta-feira, 24 de dezembro de 2026" */
const fmtLonga = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
});

export function dataLonga(iso) {
    const { ano, mes, dia } = parseIso(iso);
    const texto = fmtLonga.format(new Date(ano, mes, dia));
    return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "24/12/2026" */
export function dataCurta(iso) {
    const { ano, mes, dia } = parseIso(iso);
    return `${String(dia).padStart(2, '0')}/${String(mes + 1).padStart(2, '0')}/${ano}`;
}

/** "24 de dezembro" */
export function diaDeMes(iso) {
    const { mes, dia } = parseIso(iso);
    return `${dia} de ${MESES[mes]}`;
}

/** "dezembro de 2026" */
export function tituloDoMes(ano, mes) {
    return `${MESES[mes]} de ${ano}`;
}

/** Faixa da semana: "21 – 27 de dezembro de 2026" (ou cruza de mês/ano) */
export function faixaDaSemana(inicioIso) {
    const fim = somarDias(inicioIso, 6);
    const a = parseIso(inicioIso);
    const b = parseIso(fim);

    if (a.ano === b.ano && a.mes === b.mes) {
        return `${a.dia} – ${b.dia} de ${MESES[a.mes]} de ${a.ano}`;
    }
    if (a.ano === b.ano) {
        return `${a.dia} de ${MESES[a.mes]} – ${b.dia} de ${MESES[b.mes]} de ${a.ano}`;
    }
    return `${dataCurta(inicioIso)} – ${dataCurta(fim)}`;
}

/* ==========================================================
   HORÁRIOS ("HH:MM")
   ========================================================== */

export function ehHora(valor) {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(valor || ''));
}

/** "08:00" -> "09:00" (vira 00:00 no dia seguinte, só como rótulo) */
export function proximaHora(hora) {
    if (!ehHora(hora)) return null;
    const [h, m] = hora.split(':').map(Number);
    const total = (h * 60 + m + 60) % (24 * 60);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Rótulo amigável: "8h" / "8h30" */
export function horaLegivel(hora) {
    if (!ehHora(hora)) return '';
    const [h, m] = hora.split(':').map(Number);
    return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

/* ==========================================================
   EVENTOS: ordenação, filtro e validação
   ========================================================== */

/** Ordena por data, depois horário (dia inteiro primeiro), depois título */
export function ordenarEventos(a, b) {
    if (a.data !== b.data) return a.data < b.data ? -1 : 1;
    const ha = a.dia_inteiro ? '' : String(a.inicio || '');
    const hb = b.dia_inteiro ? '' : String(b.inicio || '');
    if (ha !== hb) return ha < hb ? -1 : 1;
    return String(a.titulo).localeCompare(String(b.titulo), 'pt-BR');
}

/** Eventos que passam no filtro de categorias ativas */
export function filtrarPorCategorias(eventos, categoriasAtivas) {
    return eventos.filter((e) => categoriasAtivas.has(e.categoria));
}

/**
 * Agrupa eventos visíveis por data: Map<'AAAA-MM-DD', Array>.
 * @param {Array} eventos já ordenados
 */
export function agruparPorData(eventos) {
    const mapa = new Map();
    for (const evento of eventos) {
        if (!mapa.has(evento.data)) mapa.set(evento.data, []);
        mapa.get(evento.data).push(evento);
    }
    return mapa;
}

/**
 * Valida os campos do formulário de compromisso.
 * @returns {Object} erros por campo (objeto vazio quando válido)
 */
export function validarEventoCampos({ titulo, data, dia_inteiro, inicio, fim }) {
    const erros = {};
    const tituloLimpo = String(titulo || '').trim();

    if (!tituloLimpo) {
        erros.titulo = 'Informe um título para o compromisso.';
    } else if (tituloLimpo.length > 140) {
        erros.titulo = 'O título pode ter no máximo 140 caracteres.';
    }

    if (!ehIso(data)) {
        erros.data = 'Escolha a data do compromisso.';
    }

    if (!dia_inteiro) {
        if (!ehHora(inicio)) {
            erros.inicio = 'Informe o horário de início (ex.: 14:30).';
        }
        if (!ehHora(fim)) {
            erros.fim = 'Informe o horário de término (ex.: 15:30).';
        }
        if (!erros.inicio && !erros.fim && fim < inicio) {
            erros.fim = 'O horário de término não pode ser anterior ao início.';
        }
    }

    return erros;
}

/** Monta o payload normalizado a partir dos campos do formulário */
export function montarEvento(form) {
    const diaInteiro = Boolean(form.dia_inteiro);
    return {
        id: form.id || null,
        titulo: String(form.titulo || '').trim(),
        data: String(form.data || ''),
        dia_inteiro: diaInteiro,
        inicio: diaInteiro ? null : String(form.inicio || ''),
        fim: diaInteiro ? null : String(form.fim || ''),
        descricao: String(form.descricao || '').trim(),
        categoria: String(form.categoria || 'pessoal'),
        cor: String(form.cor || '#c56d7c')
    };
}

/** Garante uma cor hex de 6 dígitos */
export function corValida(cor) {
    const valor = String(cor || '');
    return /^#[0-9a-fA-F]{6}$/.test(valor) ? valor : '#c56d7c';
}
