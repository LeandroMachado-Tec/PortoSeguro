/* ==========================================================
   FERRAMENTAS EXTRA - novas ferramentas do launcher
   ==========================================================
   Cada ferramenta tem sua própria tela (view-*), validação de
   campos, estados de erro/carregamento e é aberta pelo menu
   hambúrguer (desktop: barra lateral; celular: painel compacto).
   Funcionam sem internet, exceto o conversor de moedas, que consulta
   a API pública Frankfurter (sem chave de API exposta).
   ========================================================== */

/* ---------- Helpers compartilhados ---------- */

/* Aceita tanto "id" quanto "#id" para buscar o elemento. */
const $ = (id) => document.getElementById(String(id).replace(/^#/, ''));

/* Aguarda um elemento existir no DOM, cedendo ao navegador entre
   tentativas. Robusto para páginas onde o módulo pode ser avaliado
   antes de o documento terminar a análise. */
function quandoExiste(id, timeoutMs = 5000) {
    return new Promise((resolve) => {
        const tentarComLimite = () => {
            const el = document.getElementById(id);
            if (el) {
                resolve(el);
                return;
            }
            if (Date.now() - inicio >= timeoutMs) {
                resolve(null);
                return;
            }
            setTimeout(tentarComLimite, 20);
        };
        const inicio = Date.now();
        tentarComLimite();
    });
}

function aguardarElementos(ids, timeoutMs = 5000) {
    return new Promise((resolve) => {
        const checar = () => document.readyState === 'complete' && ids.every((id) => !!document.getElementById(id));
        if (checar()) return resolve();
        const temporizador = setInterval(() => {
            if (checar()) { clearInterval(temporizador); resolve(); }
        }, 30);
        setTimeout(() => { clearInterval(temporizador); resolve(); }, timeoutMs);
    });
}

function escapeHtml(texto) {
    const div = document.createElement('div');
    div.textContent = texto;
    return div.innerHTML;
}

function limparErro(idErro) {
    const el = $(idErro);
    if (el) { el.hidden = true; el.textContent = ''; }
}

function mostrarErro(idErro, texto) {
    const el = $(idErro);
    if (el) { el.textContent = texto; el.hidden = false; }
}

function esconderResultado(idResultado) {
    const el = $(idResultado);
    if (el) el.hidden = true;
}

function mostrarResultado(idResultado, texto, detalhe) {
    const el = $(idResultado);
    if (!el) return;
    const valor = $(idResultado + '-texto');
    const det = $(idResultado + '-detalhe');
    if (valor) valor.textContent = texto;
    if (det) det.textContent = detalhe || '';
    el.hidden = false;
}

/* Lê um número de um input com validação simples. Lança Erro se inválido. */
function lerNumero(id, { min = -Infinity, max = Infinity, obrigatorio = true, rotulo = 'valor' } = {}) {
    const el = $(id);
    const bruto = el ? el.value : '';
    if (obrigatorio && String(bruto).trim() === '') {
        throw new Error(`Preencha o campo "${rotulo}".`);
    }
    if (bruto === '') return null;
    const n = Number(bruto);
    if (!Number.isFinite(n)) {
        throw new Error(`O campo "${rotulo}" contém um valor inválido.`);
    }
    if (n < min) {
        throw new Error(`O campo "${rotulo}" deve ser maior ou igual a ${min}.`);
    }
    if (n > max) {
        throw new Error(`O campo "${rotulo}" deve ser menor ou igual a ${max}.`);
    }
    return n;
}

/* Executa um cálculo tratando erros e mostrando resultado ou erro. */
function executar(idErro, idResultado, fn) {
    limparErro(idErro);
    esconderResultado(idResultado);
    try {
        const r = fn();
        if (r) mostrarResultado(idResultado, r.texto, r.detalhe);
        return r;
    } catch (e) {
        mostrarErro(idErro, e.message);
        return null;
    }
}

/* Formata número no padrão pt-BR, cortando zeros à direita desnecessários. */
function formatarNumero(v, maximo = 6) {
    const arredondado = Math.round(Number(v) * 1e10) / 1e10;
    if (!Number.isFinite(arredondado)) return 'Erro';
    const partes = arredondado.toFixed(maximo).split('.');
    const inteiro = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    let decimal = partes[1].replace(/0+$/, '');
    if (decimal === '') return inteiro;
    return inteiro + ',' + decimal;
}

function fmtMoeda(v) {
    return 'R$ ' + formatarNumero(Number(v) || 0, 2);
}

/* ---------- 1. Catálogo de ferramentas extras ---------- */

const EXTRA_APPS = {
    unidades: { nome: 'Conversor de unidades', icone: '📏' },
    porcentagem: { nome: 'Calculadora de porcentagem', icone: '💸' },
    moedas: { nome: 'Conversor de moedas', icone: '💱' },
    financeiras: { nome: 'Calculadoras financeiras', icone: '💰' },
    datas: { nome: 'Calculadora de datas', icone: '📅' },
    imc: { nome: 'Calculadora de IMC', icone: '⚖️' },
    viagem: { nome: 'Estimativa de viagem', icone: '⛽' },
    divisao: { nome: 'Divisão de contas', icone: '🧾' },
    personalizacao: { nome: 'Personalização da interface', icone: '🎨' }
};

/* ---------- 2. Conversor de unidades ---------- */

const UNIDADES = {
    comprimento: {
        base: 'm',
        unidades: {
            mm: { fator: 0.001, nome: 'Milímetro' },
            cm: { fator: 0.01, nome: 'Centímetro' },
            m: { fator: 1, nome: 'Metro' },
            km: { fator: 1000, nome: 'Quilômetro' },
            polegada: { fator: 0.0254, nome: 'Polegada' },
            pe: { fator: 0.3048, nome: 'Pé' },
            jarda: { fator: 0.9144, nome: 'Jarda' },
            milha: { fator: 1609.344, nome: 'Milha' }
        }
    },
    peso: {
        base: 'kg',
        unidades: {
            mg: { fator: 0.000001, nome: 'Miligrama' },
            g: { fator: 0.001, nome: 'Grama' },
            kg: { fator: 1, nome: 'Quilograma' },
            tonelada: { fator: 1000, nome: 'Tonelada' },
            onca: { fator: 0.0283495, nome: 'Onça' },
            libra: { fator: 0.453592, nome: 'Libra' }
        }
    },
    temperatura: {
        unidades: {
            celsius: { nome: 'Celsius (°C)' },
            fahrenheit: { nome: 'Fahrenheit (°F)' },
            kelvin: { nome: 'Kelvin (K)' }
        }
    },
    volume: {
        base: 'l',
        unidades: {
            ml: { fator: 0.001, nome: 'Mililitro' },
            l: { fator: 1, nome: 'Litro' },
            galoEua: { fator: 3.78541, nome: 'Galão (EUA)' },
            galoReino: { fator: 4.54609, nome: 'Galão (Reino Unido)' },
            xícara: { fator: 0.236588, nome: 'Xícara (EUA)' }
        }
    },
    velocidade: {
        base: 'm/s',
        unidades: {
            mps: { fator: 1, nome: 'Metro por segundo (m/s)' },
            kmh: { fator: 0.277778, nome: 'Quilômetro por hora (km/h)' },
            mph: { fator: 0.44704, nome: 'Milha por hora (mph)' },
            no: { fator: 0.514444, nome: 'Nó' }
        }
    }
};

function converterTemperatura(valor, de, para) {
    let c;
    if (de === 'celsius') c = valor;
    else if (de === 'fahrenheit') c = (valor - 32) * 5 / 9;
    else if (de === 'kelvin') c = valor - 273.15;
    else throw new Error('Unidade de origem inválida.');

    if (para === 'celsius') return c;
    if (para === 'fahrenheit') return c * 9 / 5 + 32;
    if (para === 'kelvin') return c + 273.15;
    throw new Error('Unidade de destino inválida.');
}

function preencherSelectUnidades(selectId, categoria) {
    const select = $(selectId);
    if (!select) return;
    select.innerHTML = '';
    const info = UNIDADES[categoria];
    if (!info) return;
    const unidades = info.unidades;
    for (const [chave, dado] of Object.entries(unidades)) {
        const op = document.createElement('option');
        op.value = chave;
        op.textContent = dado.nome;
        select.appendChild(op);
    }
}

function converterUnidades(categoria, valor, de, para) {
    const info = UNIDADES[categoria];
    if (!info) throw new Error('Grandeza inválida.');
    let resultado;
    if (categoria === 'temperatura') {
        resultado = converterTemperatura(valor, de, para);
    } else {
        const fDe = info.unidades[de]?.fator;
        const fPara = info.unidades[para]?.fator;
        if (!fDe || !fPara) throw new Error('Unidade inválida.');
        resultado = valor * fDe / fPara;
    }
    return {
        texto: `${formatarNumero(resultado)} ${UNIDADES[categoria].unidades[para].nome}`,
        detalhe: `${formatarNumero(valor)} ${UNIDADES[categoria].unidades[de].nome} = ${formatarNumero(resultado)} ${UNIDADES[categoria].unidades[para].nome}`
    };
}

async function initUnidades() {
    const categoria = await quandoExiste('unidade-categoria');
    const de = await quandoExiste('unidade-de');
    const para = await quandoExiste('unidade-para');
    const valor = await quandoExiste('unidade-valor');

    function atualizar() {
        preencherSelectUnidades('unidade-de', categoria.value);
        preencherSelectUnidades('unidade-para', categoria.value);
        if (de.value === para.value && de.options.length > 1) {
            para.selectedIndex = (para.selectedIndex + 1) % de.options.length;
        }
    }
    categoria.addEventListener('change', atualizar);

    const inverter = await quandoExiste('unidade-inverter');
    inverter.addEventListener('click', () => {
        const tmp = de.value;
        de.value = para.value;
        para.value = tmp;
        calcular();
    });

    function calcular() {
        executar('unidade-erro', 'unidade-resultado', () => {
            const v = lerNumero('unidade-valor', { obrigatorio: true, rotulo: 'valor' });
            return converterUnidades(categoria.value, v, de.value, para.value);
        });
    }

    [valor, de, para].forEach((el) => el.addEventListener('input', calcular));
    const converter = await quandoExiste('unidade-converter');
    converter.addEventListener('click', calcular);
    atualizar();
}

/* ---------- 3. Calculadora de porcentagem ---------- */

function grupoVisib(id, modoAtivo) {
    const el = $(id);
    if (el) el.hidden = el.dataset.modo !== modoAtivo;
}

async function initPorcentagem() {
    const modo = await quandoExiste('porcentagem-modo');
    const grupos = [
        'porcentagem-grupo-desconto',
        'porcentagem-grupo-aumento',
        'porcentagem-grupo-gorjeta',
        'porcentagem-grupo-variacao'
    ];

    function atualizarGrupos() {
        grupos.forEach((id) => grupoVisib(id, modo.value));
    }
    modo.addEventListener('change', atualizarGrupos);

    async function calcular() {
        executar('porcentagem-erro', 'porcentagem-resultado', () => {
            const m = modo.value;
            if (m === 'desconto') {
                const preco = lerNumero('porcentagem-preco', { min: 0, rotulo: 'preço original' });
                const desc = lerNumero('porcentagem-desconto', { min: 0, max: 100, rotulo: 'desconto' });
                const valorDesc = preco * desc / 100;
                const final = preco - valorDesc;
                return {
                    texto: `Preço final: ${fmtMoeda(final)}`,
                    detalhe: `Desconto de ${formatarNumero(desc)}%: ${fmtMoeda(valorDesc)} | De ${fmtMoeda(preco)} por ${fmtMoeda(final)}`
                };
            }
            if (m === 'aumento') {
                const preco = lerNumero('porcentagem-preco-a', { min: 0, rotulo: 'preço original' });
                const aum = lerNumero('porcentagem-aumento', { min: 0, rotulo: 'aumento' });
                const valorAum = preco * aum / 100;
                const final = preco + valorAum;
                return {
                    texto: `Preço final: ${fmtMoeda(final)}`,
                    detalhe: `Aumento de ${formatarNumero(aum)}%: ${fmtMoeda(valorAum)} | De ${fmtMoeda(preco)} por ${fmtMoeda(final)}`
                };
            }
            if (m === 'gorjeta') {
                const conta = lerNumero('porcentagem-conta', { min: 0, rotulo: 'valor da conta' });
                const gorj = lerNumero('porcentagem-gorjeta', { min: 0, rotulo: 'gorjeta' });
                const pessoas = lerNumero('porcentagem-pessoas', { min: 1, rotulo: 'número de pessoas' });
                const valorGorj = conta * gorj / 100;
                const total = conta + valorGorj;
                const porPessoa = total / pessoas;
                return {
                    texto: `Gorjeta: ${fmtMoeda(valorGorj)} | Total: ${fmtMoeda(total)}`,
                    detalhe: `${formatarNumero(gorj)}% de gorjeta sobre ${fmtMoeda(conta)}. Dividido por ${pessoas} pessoa(s): ${fmtMoeda(porPessoa)} cada.`
                };
            }
            if (m === 'variacao') {
                const inicial = lerNumero('porcentagem-inicial', { rotulo: 'valor inicial' });
                const final = lerNumero('porcentagem-final', { rotulo: 'valor final' });
                if (inicial === 0) throw new Error('O valor inicial não pode ser zero.');
                const variacao = ((final - inicial) / inicial) * 100;
                const absoluto = final - inicial;
                const sentido = variacao >= 0 ? 'aumento' : 'redução';
                return {
                    texto: `Variação: ${formatarNumero(variacao)}% (${sentido})`,
                    detalhe: `De ${formatarNumero(inicial)} para ${formatarNumero(final)} = diferença de ${formatarNumero(absoluto)}.`
                };
            }
            throw new Error('Modo inválido.');
        });
    }

    const calcularBtn = await quandoExiste('porcentagem-calcular');
    calcularBtn.addEventListener('click', calcular);
    atualizarGrupos();
}

/* ---------- 4. Conversor de moedas ---------- */

const MOEDAS = [
    { codigo: 'USD', nome: 'Dólar dos Estados Unidos' },
    { codigo: 'EUR', nome: 'Euro' },
    { codigo: 'BRL', nome: 'Real brasileiro' },
    { codigo: 'GBP', nome: 'Libra esterlina' },
    { codigo: 'JPY', nome: 'Iene japonês' },
    { codigo: 'CAD', nome: 'Dólar canadense' },
    { codigo: 'AUD', nome: 'Dólar australiano' },
    { codigo: 'CHF', nome: 'Franco suíço' },
    { codigo: 'CNY', nome: 'Yuan chinês' },
    { codigo: 'MXN', nome: 'Peso mexicano' },
    { codigo: 'INR', nome: 'Rupia indiana' },
    { codigo: 'ZAR', nome: 'Rand sul-africano' }
];

const MOEDAS_URL = 'https://api.frankfurter.dev/v1/latest';

const estadoMoedas = {
    taxas: null,
    base: 'USD',
    atualizado: null
};

function simboloMoeda(codigo) {
    const s = { USD: 'US$', EUR: '€', BRL: 'R$', GBP: '£', JPY: '¥', CAD: 'CA$', AUD: 'AU$', CHF: 'CHF', CNY: '¥', MXN: 'MX$', INR: '₹', ZAR: 'R' };
    return s[codigo] || codigo;
}

/* Taxa de uma moeda em relação à moeda base (a base não vem em rates). */
function taxaMoeda(codigo) {
    if (!estadoMoedas.taxas) return null;
    if (codigo === estadoMoedas.base) return 1;
    const taxa = estadoMoedas.taxas[codigo];
    return typeof taxa === 'number' ? taxa : null;
}

function preencherSelectsMoedas() {
    const de = $('#moedas-de');
    const para = $('#moedas-para');
    if (!de || !para) return;
    [de, para].forEach((select) => {
        select.innerHTML = '';
        MOEDAS.forEach((m) => {
            const op = document.createElement('option');
            op.value = m.codigo;
            op.textContent = `${m.codigo} — ${m.nome}`;
            select.appendChild(op);
        });
    });
    de.value = estadoMoedas.base;
    para.value = 'BRL';
}

function atualizarTextoAtualizacao() {
    const el = $('#moedas-atualizacao');
    if (!el) return;
    if (estadoMoedas.atualizado) {
        el.textContent = `Taxas consultadas em ${estadoMoedas.atualizado} (base ${estadoMoedas.base}). Fonte: Frankfurter / BCE.`;
        el.hidden = false;
    } else {
        el.hidden = true;
    }
}

function carregarTaxasMoedas(base) {
    limparErro('moedas-erro');
    const loading = $('#moedas-loading');
    if (loading) loading.hidden = false;
    esconderResultado('moedas-resultado');
    const botao = $('#moedas-atualizar');
    if (botao) botao.disabled = true;

    const controlador = new AbortController();
    const temporizador = setTimeout(() => controlador.abort(), 12000);

    return fetch(`${MOEDAS_URL}?base=${encodeURIComponent(base)}`, { signal: controlador.signal })
        .then((resp) => {
            if (!resp.ok) throw new Error(`A API de câmbio respondeu com erro (${resp.status}).`);
            return resp.json();
        })
        .then((dados) => {
            if (!dados || !dados.rates || typeof dados.rates !== 'object') {
                throw new Error('A API de câmbio retornou dados inválidos.');
            }
            estadoMoedas.base = dados.base || base;
            estadoMoedas.taxas = dados.rates;
            estadoMoedas.atualizado = dados.date || null;
            preencherSelectsMoedas();
            $('#moedas-de').value = estadoMoedas.base;
            atualizarTextoAtualizacao();
            converterMoedas();
        })
        .catch((erro) => {
            const semRede = erro && (erro.name === 'TypeError' || /failed to fetch|networkerror|load failed/i.test(erro.message || ''));
            const tempoEsgotado = erro && erro.name === 'AbortError';
            const mensagem = tempoEsgotado
                ? 'Tempo esgotado ao consultar as taxas de câmbio. Verifique sua conexão e tente novamente.'
                : semRede
                    ? 'Não foi possível conectar ao serviço de câmbio. Verifique sua conexão com a internet e tente novamente.'
                    : (erro && erro.message) || 'Não foi possível consultar as taxas de câmbio. Tente novamente.';
            mostrarErro('moedas-erro', mensagem);
            console.error('Erro conversor de moedas:', erro);
        })
        .finally(() => {
            clearTimeout(temporizador);
            if (loading) loading.hidden = true;
            if (botao) botao.disabled = false;
        });
}

function converterMoedas() {
    executar('moedas-erro', 'moedas-resultado', () => {
        const valor = lerNumero('moedas-valor', { min: 0, obrigatorio: true, rotulo: 'valor' });
        const de = $('#moedas-de').value;
        const para = $('#moedas-para').value;

        if (!estadoMoedas.taxas) {
            return null; // ainda carregando; o banner comunica o estado
        }
        const taxaDe = taxaMoeda(de);
        const taxaPara = taxaMoeda(para);
        if (taxaDe === null || taxaPara === null) {
            throw new Error('Uma das moedas selecionadas não tem taxa disponível.');
        }

        const resultado = valor * (taxaPara / taxaDe);
        return {
            texto: `${formatarNumero(resultado, 4)} ${simboloMoeda(para)}`,
            detalhe: `${formatarNumero(valor, 4)} ${simboloMoeda(de)} = ${formatarNumero(resultado, 4)} ${simboloMoeda(para)} (1 ${de} = ${formatarNumero(taxaPara / taxaDe, 6)} ${para})`
        };
    });
}

async function initMoedas() {
    await quandoExiste('moedas-de');
    await quandoExiste('moedas-para');
    preencherSelectsMoedas();
    atualizarTextoAtualizacao();

    const inverter = await quandoExiste('moedas-inverter');
    inverter.addEventListener('click', () => {
        const tmp = $('#moedas-de').value;
        $('#moedas-de').value = $('#moedas-para').value;
        $('#moedas-para').value = tmp;
        converterMoedas();
    });

    const atualizar = await quandoExiste('moedas-atualizar');
    atualizar.addEventListener('click', () => {
        carregarTaxasMoedas($('#moedas-de').value);
    });

    const valorInp = await quandoExiste('moedas-valor');
    valorInp.addEventListener('input', converterMoedas);
    $('#moedas-de')?.addEventListener('change', converterMoedas);
    $('#moedas-para')?.addEventListener('change', converterMoedas);

    carregarTaxasMoedas('USD');
}

/* ---------- 5. Calculadoras financeiras ---------- */

async function initFinanceiras() {
    const modo = await quandoExiste('financeiras-modo');
    const grupos = [
        'financeiras-grupo-juros-simples',
        'financeiras-grupo-juros-compostos',
        'financeiras-grupo-parcelas',
        'financeiras-grupo-investimento'
    ];

    function atualizarGrupos() {
        grupos.forEach((id) => grupoVisib(id, modo.value));
    }
    modo.addEventListener('change', atualizarGrupos);

    async function calcular() {
        executar('financeiras-erro', 'financeiras-resultado', () => {
            const m = modo.value;
            if (m === 'juros-simples') {
                const c = lerNumero('financeiras-capital', { min: 0, rotulo: 'capital inicial' });
                const i = lerNumero('financeiras-taxa', { min: 0, rotulo: 'taxa de juros' }) / 100;
                const t = lerNumero('financeiras-tempo', { min: 0, rotulo: 'tempo em meses' });
                const juros = c * i * t;
                const montante = c + juros;
                return {
                    texto: `Montante: ${fmtMoeda(montante)}`,
                    detalhe: `Juros simples: ${fmtMoeda(juros)} de juros sobre ${fmtMoeda(c)} a ${formatarNumero(i * 100)}% ao mês por ${t === Math.floor(t) ? t : formatarNumero(t)} mês(es).`
                };
            }
            if (m === 'juros-compostos') {
                const c = lerNumero('financeiras-capital-c', { min: 0, rotulo: 'capital inicial' });
                const i = lerNumero('financeiras-taxa-c', { min: 0, rotulo: 'taxa de juros' }) / 100;
                const t = lerNumero('financeiras-tempo-c', { min: 0, rotulo: 'tempo em meses' });
                const montante = c * Math.pow(1 + i, t);
                const juros = montante - c;
                return {
                    texto: `Montante: ${fmtMoeda(montante)}`,
                    detalhe: `Juros compostos: ${fmtMoeda(juros)} de juros sobre ${fmtMoeda(c)} a ${formatarNumero(i * 100)}% ao mês por ${t === Math.floor(t) ? t : formatarNumero(t)} mês(es).`
                };
            }
            if (m === 'parcelas') {
                const valor = lerNumero('financeiras-valor-p', { min: 0, rotulo: 'valor do bem' });
                const i = lerNumero('financeiras-taxa-p', { min: 0, rotulo: 'taxa de juros' }) / 100;
                const n = lerNumero('financeiras-nparcelas', { min: 1, rotulo: 'número de parcelas' });
                let parcela;
                if (i === 0) parcela = valor / n;
                else parcela = valor * i / (1 - Math.pow(1 + i, -n));
                const total = parcela * n;
                const juros = total - valor;
                return {
                    texto: `Parcela: ${fmtMoeda(parcela)}`,
                    detalhe: `${n === Math.floor(n) ? n : formatarNumero(n)} parcela(s) de ${fmtMoeda(parcela)} | Total: ${fmtMoeda(total)} | Juros: ${fmtMoeda(juros)}`
                };
            }
            if (m === 'investimento') {
                const c = lerNumero('financeiras-aporte-inicial', { min: 0, rotulo: 'aporte inicial' });
                const a = lerNumero('financeiras-aporte-mes', { min: 0, rotulo: 'aporte mensal' });
                const i = lerNumero('financeiras-taxa-i', { min: 0, rotulo: 'rentabilidade' }) / 100;
                const t = lerNumero('financeiras-tempo-i', { min: 0, rotulo: 'tempo em meses' });
                let montante;
                if (i === 0) montante = c + a * t;
                else montante = c * Math.pow(1 + i, t) + a * ((Math.pow(1 + i, t) - 1) / i);
                const aportesTotais = c + a * t;
                const rendimento = montante - aportesTotais;
                return {
                    texto: `Montante futuro: ${fmtMoeda(montante)}`,
                    detalhe: `Aportes totais: ${fmtMoeda(aportesTotais)} | Rendimento estimado: ${fmtMoeda(rendimento)} | Rentabilidade ${formatarNumero(i * 100)}% ao mês por ${t === Math.floor(t) ? t : formatarNumero(t)} mês(es).`
                };
            }
            throw new Error('Tipo de cálculo inválido.');
        });
    }

    const calcularBtn = await quandoExiste('financeiras-calcular');
    calcularBtn.addEventListener('click', calcular);
    atualizarGrupos();
}

/* ---------- 6. Calculadora de datas ---------- */

function parseDataLocal(s) {
    const [a, m, d] = String(s).split('-').map(Number);
    return new Date(a, m - 1, d);
}

function diasEntre(d1, d2) {
    return Math.round((d2 - d1) / 86400000);
}

function diasNoMes(ano, mes) {
    return new Date(ano, mes + 1, 0).getDate();
}

function idadeCompleta(nasc) {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    let anos = hoje.getFullYear() - nasc.getFullYear();
    let meses = hoje.getMonth() - nasc.getMonth();
    let dias = hoje.getDate() - nasc.getDate();
    if (dias < 0) {
        meses -= 1;
        const mesAnt = hoje.getMonth() === 0 ? 11 : hoje.getMonth() - 1;
        const anoAnt = hoje.getMonth() === 0 ? hoje.getFullYear() - 1 : hoje.getFullYear();
        dias += diasNoMes(anoAnt, mesAnt);
    }
    if (meses < 0) {
        anos -= 1;
        meses += 12;
    }
    return { anos, meses, dias };
}

async function initDatas() {
    const modo = await quandoExiste('datas-modo');
    const grupos = [
        'datas-grupo-dias-entre',
        'datas-grupo-prazo',
        'datas-grupo-idade'
    ];

    function atualizarGrupos() {
        grupos.forEach((id) => grupoVisib(id, modo.value));
    }
    modo.addEventListener('change', atualizarGrupos);

    async function calcular() {
        executar('datas-erro', 'datas-resultado', () => {
            const m = modo?.value;
            if (m === 'dias-entre') {
                const di = document.getElementById('datas-inicio');
                const df = document.getElementById('datas-fim');
                if (!di?.value || !df?.value) throw new Error('Informe as duas datas.');
                const d1 = parseDataLocal(di.value);
                const d2 = parseDataLocal(df.value);
                const dias = diasEntre(d1, d2);
                return {
                    texto: `${Math.abs(dias)} dia(s)`,
                    detalhe: `Entre ${di.value} e ${df.value} (≈ ${formatarNumero(Math.abs(dias) / 7, 2)} semana(s)).`
                };
            }
            if (m === 'prazo') {
                const di = document.getElementById('datas-inicio-p');
                if (!di?.value) throw new Error('Informe a data inicial.');
                const d1 = parseDataLocal(di.value);
                const p = lerNumero('datas-prazo', { min: 0, rotulo: 'prazo em dias' });
                const final = new Date(d1);
                final.setDate(final.getDate() + p);
                return {
                    texto: `Data final: ${final.toLocaleDateString('pt-BR')}`,
                    detalhe: `A partir de ${di.value}, adicionando ${p === Math.floor(p) ? p : formatarNumero(p)} dia(s).`
                };
            }
            if (m === 'idade') {
                const nas = document.getElementById('datas-nascimento');
                if (!nas?.value) throw new Error('Informe a data de nascimento.');
                const nascimento = parseDataLocal(nas.value);
                const hoje = new Date();
                if (nascimento > hoje) throw new Error('A data de nascimento não pode ser no futuro.');
                const idade = idadeCompleta(nascimento);
                return {
                    texto: `Idade: ${idade.anos} ano(s)`,
                    detalhe: `${idade.anos} ano(s), ${idade.meses} mês(es) e ${idade.dias} dia(s).`
                };
            }
            throw new Error('Modo inválido.');
        });
    }

    const calcularBtn = await quandoExiste('datas-calcular');
    calcularBtn.addEventListener('click', calcular);
    atualizarGrupos();
}

/* ---------- 7. Calculadora de IMC ---------- */

function classificacaoIMC(imc) {
    if (imc < 18.5) return { classe: 'Abaixo do peso', nota: 'Procure orientação nutricional.' };
    if (imc < 25) return { classe: 'Peso normal', nota: 'Peso dentro do intervalo considerado saudável.' };
    if (imc < 30) return { classe: 'Sobrepeso', nota: 'Acima do intervalo considerado saudável.' };
    if (imc < 35) return { classe: 'Obesidade grau I', nota: 'Procure orientação de um profissional de saúde.' };
    if (imc < 40) return { classe: 'Obesidade grau II', nota: 'Procure orientação de um profissional de saúde.' };
    return { classe: 'Obesidade grau III', nota: 'Procure orientação de um profissional de saúde.' };
}

async function initIMC() {
    const calcularBtn = await quandoExiste('imc-calcular');
    calcularBtn.addEventListener('click', () => {
        executar('imc-erro', 'imc-resultado', () => {
            const peso = lerNumero('imc-peso', { min: 0, rotulo: 'peso' });
            const altura = lerNumero('imc-altura', { min: 0.01, rotulo: 'altura' });
            const imc = peso / (altura * altura);
            const cls = classificacaoIMC(imc);
            return {
                texto: `IMC: ${formatarNumero(imc, 2)}`,
                detalhe: `${cls.classe}. ${cls.nota}`
            };
        });
    });
}

/* ---------- 8. Estimativa de viagem ---------- */

async function initViagem() {
    const calcularBtn = await quandoExiste('viagem-calcular');
    calcularBtn.addEventListener('click', () => {
        executar('viagem-erro', 'viagem-resultado', () => {
            const distancia = lerNumero('viagem-distancia', { min: 0, rotulo: 'distância' });
            const consumo = lerNumero('viagem-consumo', { min: 0.0001, rotulo: 'consumo' });
            const preco = lerNumero('viagem-preco', { min: 0, rotulo: 'preço do combustível' });
            const pedagio = lerNumero('viagem-pedagio', { min: 0, rotulo: 'pedágios' });
            const pessoas = lerNumero('viagem-pessoas', { min: 1, rotulo: 'número de pessoas' });

            const litros = distancia / consumo;
            const custoCombustivel = litros * preco;
            const custoTotal = custoCombustivel + pedagio;
            const porPessoa = custoTotal / pessoas;

            return {
                texto: `Custo total: ${fmtMoeda(custoTotal)}`,
                detalhe: `${formatarNumero(litros, 2)} litro(s) de combustível (${fmtMoeda(custoCombustivel)}) + ${fmtMoeda(pedagio)} de pedágios. Por pessoa (${pessoas}): ${fmtMoeda(porPessoa)}.`
            };
        });
    });
}

/* ---------- 9. Divisão de contas ---------- */

async function initDivisao() {
    const calcularBtn = await quandoExiste('divisao-calcular');
    calcularBtn.addEventListener('click', () => {
        executar('divisao-erro', 'divisao-resultado', () => {
            const total = lerNumero('divisao-total', { min: 0, rotulo: 'total da conta' });
            const gorjeta = lerNumero('divisao-gorjeta', { min: 0, rotulo: 'gorjeta' });
            const pessoas = lerNumero('divisao-pessoas', { min: 1, rotulo: 'número de pessoas' });

            const valorGorjeta = total * gorjeta / 100;
            const totalComGorjeta = total + valorGorjeta;
            const porPessoa = totalComGorjeta / pessoas;

            return {
                texto: `Por pessoa: ${fmtMoeda(porPessoa)}`,
                detalhe: `Conta: ${fmtMoeda(total)} | Gorjeta ${formatarNumero(gorjeta)}%: ${fmtMoeda(valorGorjeta)} | Total com gorjeta: ${fmtMoeda(totalComGorjeta)} | ${pessoas === Math.floor(pessoas) ? pessoas : formatarNumero(pessoas)} pessoa(s).`
            };
        });
    });
}

/* ---------- 10. Personalização da interface ---------- */

const CHAVE_PERSONALIZACAO = 'porto-personalizacao';
const PADRAO_PERSONALIZACAO = {
    tema: 'auto',
    corAcento: '#8d3544',
    botoes: 'normal',
    exibicao: 'conforto'
};

function carregarPersonalizacao() {
    try {
        const bruto = localStorage.getItem(CHAVE_PERSONALIZACAO);
        if (!bruto) return null;
        const p = JSON.parse(bruto);
        return {
            tema: PADRAO_PERSONALIZACAO.tema,
            corAcento: PADRAO_PERSONALIZACAO.corAcento,
            botoes: PADRAO_PERSONALIZACAO.botoes,
            exibicao: PADRAO_PERSONALIZACAO.exibicao,
            ...p
        };
    } catch (e) {
        return null;
    }
}

function salvarPersonalizacao(p) {
    try {
        localStorage.setItem(CHAVE_PERSONALIZACAO, JSON.stringify(p));
    } catch (e) {
        /* armazenamento bloqueado - não salva, mas aplica */
    }
}

function aplicarPersonalizacaoUI(p) {
    p = p || PADRAO_PERSONALIZACAO;
    const raiz = document.documentElement;

    if (window.PortoTema) {
        try { window.PortoTema.definir(p.tema); } catch (e) { console.error('Erro ao aplicar tema:', e); }
    }

    raiz.style.setProperty('--accent', p.corAcento);
    raiz.setAttribute('data-botoes-tamanho', p.botoes);
    raiz.setAttribute('data-exibicao', p.exibicao);

    const temaSel = $('#personalizacao-tema');
    const corInp = $('#personalizacao-cor');
    const botoesSel = $('#personalizacao-botoes');
    const exibSel = $('#personalizacao-exibicao');
    if (temaSel) temaSel.value = p.tema;
    if (corInp) corInp.value = p.corAcento;
    if (botoesSel) botoesSel.value = p.botoes;
    if (exibSel) exibSel.value = p.exibicao;
}

async function initPersonalizacao() {
    const temaSel = await quandoExiste('personalizacao-tema');
    const corInp = await quandoExiste('personalizacao-cor');
    const botoesSel = await quandoExiste('personalizacao-botoes');
    const exibSel = await quandoExiste('personalizacao-exibicao');

    const salva = () => {
        const p = {
            tema: temaSel.value,
            corAcento: corInp.value,
            botoes: botoesSel.value,
            exibicao: exibSel.value
        };
        aplicarPersonalizacaoUI(p);
        salvarPersonalizacao(p);
        const aviso = $('#personalizacao-aviso');
        if (aviso) { aviso.textContent = 'Preferências salvas no seu navegador.'; aviso.hidden = false; }
        limparErro('personalizacao-erro');
    };

    const resetar = () => {
        aplicarPersonalizacaoUI(PADRAO_PERSONALIZACAO);
        salvarPersonalizacao(PADRAO_PERSONALIZACAO);
        const aviso = $('#personalizacao-aviso');
        if (aviso) { aviso.textContent = 'Preferências redefinidas para os padrões.'; aviso.hidden = false; }
        limparErro('personalizacao-erro');
    };

    corInp.addEventListener('input', () => {
        document.documentElement.style.setProperty('--accent', corInp.value);
    });

    const aplicarBtn = await quandoExiste('personalizacao-aplicar');
    const resetarBtn = await quandoExiste('personalizacao-resetar');
    aplicarBtn.addEventListener('click', salva);
    resetarBtn.addEventListener('click', resetar);

    aplicarPersonalizacaoUI(carregarPersonalizacao());
}

/* ---------- 11. Menu hambúrguer + registro das ferramentas ---------- */

export async function registrarFerramentasExtra({ APPS, abrirApp, fecharApp, URL_LANCADOR }) {
    Object.assign(APPS, EXTRA_APPS);

    const ids = [
        'menu-ferramentas', 'menu-fechar', 'painel-ferramentas',
        'unidade-categoria', 'unidade-de', 'unidade-valor', 'unidade-inverter', 'unidade-converter', 'unidade-para',
        'porcentagem-modo', 'porcentagem-calcular',
        'moedas-de', 'moedas-para', 'moedas-valor', 'moedas-inverter', 'moedas-atualizar',
        'financeiras-modo', 'financeiras-calcular',
        'datas-modo', 'datas-calcular',
        'imc-calcular',
        'viagem-calcular',
        'divisao-calcular',
        'personalizacao-tema', 'personalizacao-cor', 'personalizacao-botoes', 'personalizacao-exibicao',
        'personalizacao-aplicar', 'personalizacao-resetar'
    ];
    await aguardarElementos(ids);

    const menuBtn = document.getElementById('menu-ferramentas');
    const menuFechar = document.getElementById('menu-fechar');
    const menuPanel = document.getElementById('painel-ferramentas');
    const menuBackdrop = menuPanel?.querySelector('.menu-backdrop');
    const menuItems = menuPanel?.querySelector('.menu-items');

    function montarMenu() {
        if (!menuItems) return;
        menuItems.replaceChildren();
        for (const [chave, app] of Object.entries(APPS)) {
            const item = document.createElement('li');
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'menu-item';
            botao.setAttribute('data-app', chave);
            botao.innerHTML = `
                <span class="menu-item-icon" aria-hidden="true">${app.icone}</span>
                <span>${escapeHtml(app.nome)}</span>
                <span class="menu-item-arrow" aria-hidden="true">›</span>
            `;
            botao.addEventListener('click', () => {
                fecharMenu();
                // Mantém a URL/histórico em sincronia com o app aberto,
                // igual ao clique nos cards do lançador.
                history.replaceState({ app: null }, '', URL_LANCADOR);
                history.pushState({ app: chave }, '', `#${chave}`);
                abrirApp(chave);
            });
            item.appendChild(botao);
            menuItems.appendChild(item);
        }
    }

    function abrirMenu() {
        if (!menuPanel || !menuBtn) return;
        menuPanel.hidden = false;
        menuBtn.setAttribute('aria-expanded', 'true');
        const primeiro = menuPanel.querySelector('.menu-item');
        if (primeiro) primeiro.focus();
    }

    function fecharMenu() {
        if (!menuPanel || !menuBtn) return;
        menuPanel.hidden = true;
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.focus();
    }

    if (menuBtn) menuBtn.addEventListener('click', () => {
        const abrindo = menuPanel.hidden;
        abrindo ? abrirMenu() : fecharMenu();
    });
    if (menuFechar) menuFechar.addEventListener('click', fecharMenu);
    if (menuBackdrop) menuBackdrop.addEventListener('click', fecharMenu);

    document.addEventListener('keydown', (evento) => {
        if (evento.key === 'Escape' && menuPanel && !menuPanel.hidden) {
            evento.preventDefault();
            fecharMenu();
        }
    });

    montarMenu();

    const inits = [
        initUnidades, initPorcentagem, initMoedas, initFinanceiras,
        initDatas, initIMC, initViagem, initDivisao, initPersonalizacao
    ];
    for (const init of inits) {
        try {
            await init();
        } catch (e) {
            console.error('Erro ao inicializar ' + init.name + ':', e);
        }
    }
}
