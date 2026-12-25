/* ==========================================================
   ESTÚDIO DE FOTOS - área "Editar foto"
   ==========================================================
   Recorte com proporções, rotação, ajustes (brilho, contraste,
   saturação, temperatura, nitidez), filtros com prévia, texto,
   formas/adesivos/moldura, zoom, "antes e depois" e histórico
   de desfazer/refazer. Tudo local, no canvas do navegador.

   Exporta uma fábrica: criarAreaEditar(contexto) devolve a API
   que o controlador da página (estudio-fotos.js) usa.
   ========================================================== */

import {
    LIMITE_PREVIA,
    LIMITE_EXPORT,
    carregarImagemDeArquivo,
    validarArquivoImagem,
    liberarImagem,
    criarHistorico,
    criarAgendador,
    montarFiltroCss,
    aplicarTemperatura,
    aplicarNitidez,
    desenharRoundedRect,
    baixarCanvas,
    nomeComData,
    limitar,
    clonar
} from './estudio-comum.js?v=21';

// ============================================================
// CATÁLOGOS
// ============================================================

/** Filtros = atalhos de ajuste (+ filtro extra do canvas) */
const FILTROS = [
    { chave: 'original', nome: 'Original', extra: '', ajustes: { brilho: 0, contraste: 0, saturacao: 0, temperatura: 0, nitidez: 0 } },
    { chave: 'suave', nome: 'Suave', extra: '', ajustes: { brilho: 8, contraste: -14, saturacao: -6, temperatura: 6, nitidez: 0 } },
    { chave: 'quente', nome: 'Quente', extra: '', ajustes: { brilho: 4, contraste: 6, saturacao: 12, temperatura: 45, nitidez: 0 } },
    { chave: 'frio', nome: 'Frio', extra: '', ajustes: { brilho: 2, contraste: 4, saturacao: -8, temperatura: -45, nitidez: 0 } },
    { chave: 'sepia', nome: 'Sépia', extra: 'sepia(0.45)', ajustes: { brilho: 4, contraste: 10, saturacao: -90, temperatura: 25, nitidez: 0 } },
    { chave: 'pb', nome: 'Preto e branco', extra: '', ajustes: { brilho: 2, contraste: 16, saturacao: -100, temperatura: 0, nitidez: 0 } },
    { chave: 'vibrante', nome: 'Vibrante', extra: '', ajustes: { brilho: 2, contraste: 12, saturacao: 70, temperatura: 5, nitidez: 0 } },
    { chave: 'filme', nome: 'Filme', extra: 'sepia(0.22)', ajustes: { brilho: -2, contraste: 14, saturacao: -18, temperatura: 14, nitidez: 0 } },
    { chave: 'noir', nome: 'Noir', extra: '', ajustes: { brilho: -6, contraste: 30, saturacao: -100, temperatura: 0, nitidez: 0 } },
    { chave: 'doce', nome: 'Doce', extra: 'saturate(1.12)', ajustes: { brilho: 10, contraste: -6, saturacao: 16, temperatura: 12, nitidez: 0 } }
];

const ADESIVOS = ['❤️', '🌹', '✨', '🌙', '⭐', '🎵', '📸', '🍰', '🍕', '💐', '🎉', '😍'];

const PROPORCOES = {
    livre: null,
    '1:1': 1,
    '4:3': 4 / 3,
    '3:4': 3 / 4,
    '3:2': 3 / 2,
    '16:9': 16 / 9,
    '9:16': 9 / 16
};

const AJUSTES_PADRAO = { brilho: 0, contraste: 0, saturacao: 0, temperatura: 0, nitidez: 0 };

const FONTE_TEXTO = (px) => `700 ${px}px Georgia, "Times New Roman", serif`;
const FONTE_ADESIVO = (px) => `${px}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;

// ============================================================
// FÁBRICA
// ============================================================

export function criarAreaEditar(contexto) {
    // ---------- Referências ----------
    const vazio = document.getElementById('editar-vazio');
    const app = document.getElementById('editar-app');
    const mensagem = document.getElementById('editar-mensagem');
    const btnEscolher = document.getElementById('editar-escolher');
    const inputArquivo = document.getElementById('editar-arquivo');
    const mini = document.getElementById('editar-mini');
    const nomeFoto = document.getElementById('editar-nome');
    const btnTrocar = document.getElementById('editar-trocar');
    const btnRemover = document.getElementById('editar-remover');

    const painel = document.getElementById('painel-editar');
    const abasFerramenta = Array.from(painel.querySelectorAll('[data-tool]'));
    const secoesFerramenta = Array.from(painel.querySelectorAll('.estudio-tool-secao'));

    const scroll = document.getElementById('editar-scroll');
    const canvas = document.getElementById('editar-canvas');
    const overlayRecorte = document.getElementById('recorte-overlay');
    const caixaRecorte = document.getElementById('recorte-caixa');

    const zoomValor = document.getElementById('zoom-valor');
    const btnAntes = document.getElementById('btn-antes');

    const entradaTexto = document.getElementById('texto-conteudo');
    const btnAddTexto = document.getElementById('texto-adicionar');
    const blocoTexto = document.getElementById('texto-selecao');
    const campoTexto = document.getElementById('texto-editar');
    const sliderTamTexto = document.getElementById('texto-tamanho');
    const valTamTexto = document.getElementById('val-texto-tamanho');
    const corTexto = document.getElementById('texto-cor');
    const radiosAlinhamento = Array.from(document.querySelectorAll('input[name="alinhamento"]'));
    const btnRemoverTexto = document.getElementById('texto-remover');

    const blocoElemento = document.getElementById('elemento-selecao');
    const sliderTamElemento = document.getElementById('elemento-tamanho');
    const valTamElemento = document.getElementById('val-elemento-tamanho');
    const corElemento = document.getElementById('elemento-cor');
    const linhaCorElemento = document.getElementById('elemento-cor-linha');
    const btnRemoverElemento = document.getElementById('elemento-remover');

    const chkMoldura = document.getElementById('moldura-ativa');
    const controlesMoldura = document.getElementById('moldura-controles');
    const sliderMoldura = document.getElementById('moldura-espessura');
    const valMoldura = document.getElementById('val-moldura-espessura');
    const corMoldura = document.getElementById('moldura-cor');

    const gradeFiltros = document.getElementById('filtros-grade');
    const btnsAcoes = () =>
        document.querySelectorAll('#panel-editar [data-acao], #estudio-barra [data-acao]');

    // Canvas auxiliar só para medir textos
    const medicao = document.createElement('canvas').getContext('2d');

    // ---------- Estado ----------
    let imagem = null;          // { fonte, largura, altura, nome }
    let estado = null;          // estado da edição (JSON-ável)
    let historico = criarHistorico();
    let sujo = false;
    let ferramenta = 'recortar';
    let zoom = 1;
    let antes = false;
    let selecao = null;         // id do item selecionado
    let rotacionado = null;     // cache da imagem rotacionada
    let rotacionadoChave = null;
    let proximoId = 1;

    // ---------- Estado padrão ----------

    function estadoPadrao() {
        return {
            rotacao: 0,
            recorte: null,
            proporcao: 'livre',
            ajustes: { ...AJUSTES_PADRAO },
            filtro: 'original',
            itens: [],
            moldura: { ativa: false, espessura: 14, cor: '#ffffff' }
        };
    }

    function temFoto() {
        return Boolean(imagem && estado);
    }

    function novoId() {
        proximoId += 1;
        return `item-${proximoId}`;
    }

    // ---------- Geometria ----------

    function dimsRotacionadas() {
        if (!imagem) return { l: 1, a: 1 };
        const r = ((estado ? estado.rotacao : 0) % 360 + 360) % 360;
        if (r === 90 || r === 270) {
            return { l: imagem.altura, a: imagem.largura };
        }
        return { l: imagem.largura, a: imagem.altura };
    }

    function recorteCheio() {
        const d = dimsRotacionadas();
        return { x: 0, y: 0, l: d.l, a: d.a };
    }

    function dimsResultado() {
        const r = (estado && estado.recorte) || recorteCheio();
        return { l: r.l, a: r.a };
    }

    function obterRotacionado() {
        if (!imagem) return null;
        const rot = estado ? estado.rotacao : 0;
        if (rot === 0) return imagem.fonte;
        if (rotacionado && rotacionadoChave === String(rot)) return rotacionado;

        const { largura: w, altura: h } = imagem;
        const c = document.createElement('canvas');
        const ctx = c.getContext('2d');
        const r = ((rot % 360) + 360) % 360;

        if (r === 90) {
            c.width = h;
            c.height = w;
            ctx.translate(h, 0);
            ctx.rotate(Math.PI / 2);
        } else if (r === 180) {
            c.width = w;
            c.height = h;
            ctx.translate(w, h);
            ctx.rotate(Math.PI);
        } else {
            c.width = h;
            c.height = w;
            ctx.translate(0, w);
            ctx.rotate(-Math.PI / 2);
        }

        ctx.drawImage(imagem.fonte, 0, 0);
        rotacionado = c;
        rotacionadoChave = String(rot);
        return c;
    }

    function invalidarRotacionado() {
        rotacionado = null;
        rotacionadoChave = null;
    }

    /** Proporção aplicada ao recorte atual (mantém o centro) */
    function ajustarRecorteProporcao(rec, ratio, dims) {
        let l = rec.l;
        let a = rec.a;
        const atual = l / a;

        if (atual > ratio) l = a * ratio;
        else a = l / ratio;

        // Não pode extrapolar a imagem
        if (l > dims.l) {
            l = dims.l;
            a = l / ratio;
        }
        if (a > dims.a) {
            a = dims.a;
            l = a * ratio;
        }

        const cx = rec.x + rec.l / 2;
        const cy = rec.y + rec.a / 2;

        return {
            x: limitar(cx - l / 2, 0, dims.l - l),
            y: limitar(cy - a / 2, 0, dims.a - a),
            l,
            a
        };
    }

    // ---------- Renderização ----------

    function extraDoFiltro() {
        const filtro = FILTROS.find((f) => f.chave === estado.filtro);
        return filtro ? filtro.extra : '';
    }

    function desenharMoldura(ctx, W, H) {
        const m = estado.moldura;
        if (!m.ativa) return;
        const e = Math.min(m.espessura, W / 4, H / 4);
        ctx.save();
        ctx.lineWidth = e;
        ctx.strokeStyle = m.cor;
        ctx.strokeRect(e / 2, e / 2, W - e, H - e);
        ctx.restore();
    }

    function fonteDoItem(item, W) {
        const px = item.tam * W;
        return item.tipo === 'adesivo' ? FONTE_ADESIVO(px) : FONTE_TEXTO(px);
    }

    /** BBox do item em pixels do canvas de saída */
    function medirItem(item, W, H) {
        if (item.tipo === 'forma') {
            return { x: item.x * W, y: item.y * H, w: item.l * W, h: item.a * H };
        }

        const px = item.tam * W;
        medicao.font = fonteDoItem(item, W);
        const texto = item.tipo === 'adesivo' ? item.emoji : item.texto;
        const largura = medicao.measureText(texto || ' ').width;
        const altura = px * (item.tipo === 'adesivo' ? 1.15 : 1.25);

        let x0;
        if (item.tipo === 'adesivo' || item.alinhamento === 'centro') {
            x0 = item.x * W - largura / 2;
        } else if (item.alinhamento === 'direita') {
            x0 = item.x * W - largura;
        } else {
            x0 = item.x * W;
        }

        const y0 = item.tipo === 'adesivo'
            ? item.y * H - altura / 2
            : item.y * H;

        return { x: x0, y: y0, w: largura, h: altura };
    }

    function desenharItens(ctx, W, H, comSelecao) {
        for (const item of estado.itens) {
            ctx.save();

            if (item.tipo === 'forma') {
                const x = item.x * W;
                const y = item.y * H;
                const w = item.l * W;
                const h = item.a * H;
                ctx.fillStyle = item.cor;

                if (item.forma === 'elipse') {
                    ctx.beginPath();
                    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
                    ctx.fill();
                } else if (item.forma === 'triangulo') {
                    ctx.beginPath();
                    ctx.moveTo(x + w / 2, y);
                    ctx.lineTo(x + w, y + h);
                    ctx.lineTo(x, y + h);
                    ctx.closePath();
                    ctx.fill();
                } else {
                    ctx.fillRect(x, y, w, h);
                }
            } else {
                // Texto e adesivos: sombra sutil para não perder a leitura
                const px = item.tam * W;
                ctx.font = fonteDoItem(item, W);
                ctx.textBaseline = item.tipo === 'adesivo' ? 'middle' : 'top';
                ctx.textAlign = item.tipo === 'adesivo'
                    ? 'center'
                    : (item.alinhamento === 'centro' ? 'center'
                        : item.alinhamento === 'direita' ? 'right' : 'left');
                ctx.fillStyle = item.tipo === 'adesivo' ? '#ffffff' : item.cor;
                ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
                ctx.shadowBlur = Math.max(2, px * 0.14);
                ctx.shadowOffsetY = Math.max(1, px * 0.05);

                if (item.tipo === 'adesivo') {
                    ctx.fillText(item.emoji, item.x * W, item.y * H);
                } else {
                    ctx.fillText(item.texto || '', item.x * W, item.y * H);
                }
            }

            ctx.restore();
        }

        // Moldura por cima da foto, mas atrás dos itens? (desenhada antes)
        if (comSelecao && selecao) {
            const item = estado.itens.find((i) => i.id === selecao);
            if (item) desenharSelecao(ctx, item, W, H);
        }
    }

    function desenharSelecao(ctx, item, W, H) {
        const b = medirItem(item, W, H);
        const alca = 13;

        ctx.save();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6);

        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#e8657f';
        ctx.strokeRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6);
        ctx.setLineDash([]);

        // Alça de redimensionar (canto inferior direito)
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#e8657f';
        ctx.lineWidth = 2;
        ctx.fillRect(b.x + b.w - alca / 2 + 3, b.y + b.h - alca / 2 + 3, alca, alca);
        ctx.strokeRect(b.x + b.w - alca / 2 + 3, b.y + b.h - alca / 2 + 3, alca, alca);
        ctx.restore();
    }

    /**
     * Desenha a imagem no canvas de saída.
     * @param {Object} opcoes - { original, modoRecorte, selecao }
     */
    function desenharNoCanvas(canvasAlvo, W, H, opcoes = {}) {
        const ctx = canvasAlvo.getContext('2d');
        if (!ctx) return;

        ctx.save();
        ctx.clearRect(0, 0, W, H);

        if (opcoes.original || !temFoto()) {
            if (imagem) ctx.drawImage(imagem.fonte, 0, 0, W, H);
            ctx.restore();
            return;
        }

        const rec = opcoes.modoRecorte ? recorteCheio() : (estado.recorte || recorteCheio());
        const fonte = obterRotacionado();

        try {
            ctx.filter = montarFiltroCss(estado.ajustes, extraDoFiltro());
        } catch (e) {
            /* navegador sem ctx.filter: segue sem ajustes */
        }
        ctx.drawImage(fonte, rec.x, rec.y, rec.l, rec.a, 0, 0, W, H);
        ctx.filter = 'none';
        ctx.restore();

        aplicarTemperatura(ctx, W, H, estado.ajustes.temperatura);
        aplicarNitidez(canvasAlvo, estado.ajustes.nitidez);

        if (!opcoes.modoRecorte) {
            desenharMoldura(ctx, W, H);
            desenharItens(ctx, W, H, Boolean(opcoes.selecao));
        }
    }

    function dimsPrevia() {
        const base = ferramenta === 'recortar' && !antes
            ? dimsRotacionadas()
            : dimsResultado();
        const fator = Math.min(1, LIMITE_PREVIA / Math.max(base.l, base.a));
        return {
            W: Math.max(1, Math.round(base.l * fator)),
            H: Math.max(1, Math.round(base.a * fator))
        };
    }

    function renderizar() {
        if (!temFoto()) return;

        const { W, H } = dimsPrevia();
        if (canvas.width !== W || canvas.height !== H) {
            canvas.width = W;
            canvas.height = H;
        }

        const modoRecorte = ferramenta === 'recortar' && !antes;

        desenharNoCanvas(canvas, W, H, {
            original: antes,
            modoRecorte,
            selecao: !antes && !modoRecorte
        });

        ajustarExibicao();
        atualizarOverlayRecorte();
        atualizarBotoes();
    }

    const renderAgendado = criarAgendador(renderizar);

    // ---------- Exibição (zoom / ajuste à tela) ----------

    function ajustarExibicao() {
        if (!canvas.width || !canvas.height) return;

        const cw = scroll.clientWidth - 28;
        const ch = scroll.clientHeight - 28;
        if (cw <= 0 || ch <= 0) return;

        const caber = Math.min(cw / canvas.width, ch / canvas.height);
        const escala = (Number.isFinite(caber) && caber > 0 ? caber : 1) * zoom;

        canvas.style.width = `${Math.max(1, Math.round(canvas.width * escala))}px`;
        canvas.style.height = `${Math.max(1, Math.round(canvas.height * escala))}px`;
    }

    function definirZoom(novo) {
        zoom = limitar(novo, 0.25, 4);
        zoomValor.textContent = `${Math.round(zoom * 100)}%`;
        ajustarExibicao();
    }

    // ---------- Recorte (overlay) ----------

    function atualizarOverlayRecorte() {
        const mostrar = temFoto() && ferramenta === 'recortar' && !antes;
        overlayRecorte.hidden = !mostrar;
        if (!mostrar) return;

        const d = dimsRotacionadas();
        const r = estado.recorte || recorteCheio();

        caixaRecorte.style.left = `${(r.x / d.l) * 100}%`;
        caixaRecorte.style.top = `${(r.y / d.a) * 100}%`;
        caixaRecorte.style.width = `${(r.l / d.l) * 100}%`;
        caixaRecorte.style.height = `${(r.a / d.a) * 100}%`;
    }

    function iguais(a, b) {
        return JSON.stringify(a) === JSON.stringify(b);
    }

    function finalizarRecorte() {
        const d = dimsRotacionadas();
        const r = estado.recorte;
        if (r && Math.abs(r.x) < 0.5 && Math.abs(r.y) < 0.5
            && Math.abs(r.l - d.l) < 0.5 && Math.abs(r.a - d.a) < 0.5) {
            estado.recorte = null; // voltou ao recorte cheio
        }
    }

    let gestoRecorte = null;

    overlayRecorte.addEventListener('pointerdown', (evento) => {
        if (!temFoto() || antes) return;
        evento.preventDefault();

        const alca = evento.target.dataset ? evento.target.dataset.alca : null;
        gestoRecorte = {
            modo: alca ? 'redimensionar' : 'mover',
            alca,
            px: evento.clientX,
            py: evento.clientY,
            rec: clonar(estado.recorte || recorteCheio()),
            pre: clonar(estado)
        };
        try {
            overlayRecorte.setPointerCapture(evento.pointerId);
        } catch (e) { /* ponteiro sintético */ }
    });

    overlayRecorte.addEventListener('pointermove', (evento) => {
        if (!gestoRecorte) return;
        evento.preventDefault();

        const d = dimsRotacionadas();
        const rect = overlayRecorte.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const dx = ((evento.clientX - gestoRecorte.px) / rect.width) * d.l;
        const dy = ((evento.clientY - gestoRecorte.py) / rect.height) * d.a;
        const rec0 = gestoRecorte.rec;

        let novo;
        if (gestoRecorte.modo === 'mover') {
            novo = {
                x: limitar(rec0.x + dx, 0, d.l - rec0.l),
                y: limitar(rec0.y + dy, 0, d.a - rec0.a),
                l: rec0.l,
                a: rec0.a
            };
        } else {
            novo = redimensionarRecorte(gestoRecorte.alca, rec0, dx, dy, d);
        }

        if (!iguais(novo, estado.recorte || recorteCheio())) {
            estado.recorte = novo;
            renderAgendado();
        }
    });

    function encerrarGestoRecorte(evento) {
        if (!gestoRecorte) return;
        const pre = gestoRecorte.pre;
        gestoRecorte = null;

        try {
            overlayRecorte.releasePointerCapture(evento.pointerId);
        } catch (e) {
            /* ponteiro já liberado */
        }

        finalizarRecorte();

        if (!iguais(pre, estado)) {
            historico.guardar(pre);
            sujo = true;
        }
        renderizar();
    }

    overlayRecorte.addEventListener('pointerup', encerrarGestoRecorte);
    overlayRecorte.addEventListener('pointercancel', encerrarGestoRecorte);

    function redimensionarRecorte(alca, rec0, dx, dy, d) {
        const minL = Math.max(48, Math.min(d.l, d.a) * 0.08);

        let x1 = rec0.x;
        let y1 = rec0.y;
        let x2 = rec0.x + rec0.l;
        let y2 = rec0.y + rec0.a;

        if (alca.includes('w')) x1 = limitar(x1 + dx, 0, x2 - minL);
        if (alca.includes('e')) x2 = limitar(x2 + dx, x1 + minL, d.l);
        if (alca.includes('n')) y1 = limitar(y1 + dy, 0, y2 - minL);
        if (alca.includes('s')) y2 = limitar(y2 + dy, y1 + minL, d.a);

        const rec = { x: x1, y: y1, l: x2 - x1, a: y2 - y1 };
        const ratio = PROPORCOES[estado.proporcao];
        if (!ratio) return rec;

        // Canto oposto ao que está sendo arrastado fica fixo
        const fixo = {
            x: alca.includes('w') ? x2 : x1,
            y: alca.includes('n') ? y2 : y1
        };
        const dispoW = alca.includes('w') ? fixo.x : d.l - fixo.x;
        const dispoH = alca.includes('n') ? fixo.y : d.a - fixo.y;

        let l = rec.l;
        let a = l / ratio;
        if (l > dispoW) l = dispoW, a = l / ratio;
        if (a > dispoH) a = dispoH, l = a * ratio;
        if (l < minL) l = minL, a = l / ratio;
        if (a < minL) a = minL, l = a * ratio;

        const x = alca.includes('w') ? fixo.x - l : fixo.x;
        const y = alca.includes('n') ? fixo.y - a : fixo.y;

        return {
            x: limitar(x, 0, Math.max(0, d.l - l)),
            y: limitar(y, 0, Math.max(0, d.a - a)),
            l,
            a
        };
    }

    // ---------- Interação com os itens (mover/redimensionar) ----------

    function pontoNoCanvas(evento) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        return {
            x: ((evento.clientX - rect.left) / rect.width) * canvas.width,
            y: ((evento.clientY - rect.top) / rect.height) * canvas.height
        };
    }

    function itemNoPonto(p) {
        if (!temFoto() || antes || ferramenta === 'recortar' || !estado.itens.length) return null;
        const W = canvas.width;
        const H = canvas.height;

        // Alça do item selecionado primeiro
        if (selecao) {
            const atual = estado.itens.find((i) => i.id === selecao);
            if (atual) {
                const b = medirItem(atual, W, H);
                const hx = b.x + b.w + 3;
                const hy = b.y + b.h + 3;
                if (Math.abs(p.x - hx) <= 14 && Math.abs(p.y - hy) <= 14) {
                    return { item: atual, redimensionar: true };
                }
            }
        }

        for (let i = estado.itens.length - 1; i >= 0; i -= 1) {
            const item = estado.itens[i];
            const b = medirItem(item, W, H);
            if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
                return { item, redimensionar: false };
            }
        }

        return null;
    }

    function limitarItem(item) {
        const W = canvas.width;
        const H = canvas.height;
        const b = medirItem(item, W, H);

        let dx = 0;
        let dy = 0;

        if (b.w >= W) dx = W / 2 - (b.x + b.w / 2);
        else dx = limitar(0, -b.x, W - (b.x + b.w));

        if (b.h >= H) dy = H / 2 - (b.y + b.h / 2);
        else dy = limitar(0, -b.y, H - (b.y + b.h));

        item.x += dx / W;
        item.y += dy / H;
        item.x = limitar(item.x, 0, 1);
        item.y = limitar(item.y, 0, 1);
    }

    let gestoItem = null;
    let gestoPan = null;

    canvas.addEventListener('pointerdown', (evento) => {
        if (!temFoto() || antes || ferramenta === 'recortar') return;

        const p = pontoNoCanvas(evento);
        if (!p) return;

        canvas.focus({ preventScroll: true });
        try {
            canvas.setPointerCapture(evento.pointerId);
        } catch (e) { /* ponteiro sintético */ }

        const achado = itemNoPonto(p);

        if (achado) {
            if (selecao !== achado.item.id) {
                selecao = achado.item.id;
                sincronizarSelecao();
            }

            gestoItem = {
                id: achado.item.id,
                redimensionar: achado.redimensionar,
                px: p.x,
                py: p.y,
                item0: clonar(achado.item),
                pre: clonar(estado)
            };
            evento.preventDefault();
            return;
        }

        // Sem item: desmarcar + arrastar a imagem (pan)
        if (selecao) {
            selecao = null;
            sincronizarSelecao();
        }

        gestoPan = {
            px: evento.clientX,
            py: evento.clientY,
            esq: scroll.scrollLeft,
            topo: scroll.scrollTop
        };
        renderAgendado();
    });

    canvas.addEventListener('pointermove', (evento) => {
        if (gestoItem) {
            const item = estado.itens.find((i) => i.id === gestoItem.id);
            if (!item) return;
            evento.preventDefault();

            const p = pontoNoCanvas(evento);
            if (!p) return;
            const W = canvas.width;
            const H = canvas.height;

            if (gestoItem.redimensionar) {
                const ancora = item.tipo === 'forma'
                    ? { x: gestoItem.item0.x * W, y: gestoItem.item0.y * H }
                    : { x: gestoItem.item0.x * W, y: gestoItem.item0.y * H };

                const d0 = Math.max(1, Math.hypot(gestoItem.px - ancora.x, gestoItem.py - ancora.y));
                const d1 = Math.hypot(p.x - ancora.x, p.y - ancora.y);
                const fator = limitar(d1 / d0, 0.1, 8);

                if (item.tipo === 'forma') {
                    item.l = limitar(gestoItem.item0.l * fator, 0.02, 1.2);
                    item.a = limitar(gestoItem.item0.a * fator, 0.02, 1.2);
                } else {
                    item.tam = limitar(gestoItem.item0.tam * fator, 0.02, 0.6);
                }
            } else {
                item.x = gestoItem.item0.x + (p.x - gestoItem.px) / W;
                item.y = gestoItem.item0.y + (p.y - gestoItem.py) / H;
                limitarItem(item);
            }

            renderAgendado();
            return;
        }

        if (gestoPan) {
            evento.preventDefault();
            scroll.scrollLeft = gestoPan.esq - (evento.clientX - gestoPan.px);
            scroll.scrollTop = gestoPan.topo - (evento.clientY - gestoPan.py);
            return;
        }

        // Cursor de acordo com o que está sob o ponteiro
        if (evento.buttons === 0 && temFoto() && ferramenta !== 'recortar' && !antes) {
            const p = pontoNoCanvas(evento);
            const achado = p ? itemNoPonto(p) : null;
            canvas.style.cursor = achado
                ? (achado.redimensionar ? 'nwse-resize' : 'move')
                : 'grab';
        }
    });

    function encerrarGestoItem(evento) {
        if (gestoItem) {
            const pre = gestoItem.pre;
            gestoItem = null;
            try {
                canvas.releasePointerCapture(evento.pointerId);
            } catch (e) { /* já liberado */ }

            if (!iguais(pre, estado)) {
                historico.guardar(pre);
                sujo = true;
            }
            renderizar();
        }

        if (gestoPan) {
            gestoPan = null;
            try {
                canvas.releasePointerCapture(evento.pointerId);
            } catch (e) { /* já liberado */ }
            canvas.style.cursor = 'grab';
        }
    }

    canvas.addEventListener('pointerup', encerrarGestoItem);
    canvas.addEventListener('pointercancel', encerrarGestoItem);

    // Teclado no canvas: setas movem, Delete remove
    canvas.addEventListener('keydown', (evento) => {
        if (!selecao || !estado) return;

        const item = estado.itens.find((i) => i.id === selecao);
        if (!item) return;

        const passo = evento.shiftKey ? 0.02 : 0.006;
        const pre = clonar(estado); // clona ANTES de mexer no item
        let mexeu = true;

        if (evento.key === 'ArrowLeft') item.x -= passo;
        else if (evento.key === 'ArrowRight') item.x += passo;
        else if (evento.key === 'ArrowUp') item.y -= passo;
        else if (evento.key === 'ArrowDown') item.y += passo;
        else if (evento.key === 'Delete' || evento.key === 'Backspace') {
            removerItem();
            evento.preventDefault();
            return;
        } else {
            mexeu = false;
        }

        if (mexeu) {
            evento.preventDefault();
            historico.guardar(pre);
            limitarItem(item);
            sujo = true;
            renderizar();
        }
    });

    // ---------- Ferramentas (abas do painel) ----------

    function definirFerramenta(chave) {
        ferramenta = chave;

        abasFerramenta.forEach((aba) => {
            const ativa = aba.dataset.tool === chave;
            aba.classList.toggle('is-ativa', ativa);
            aba.setAttribute('aria-selected', ativa ? 'true' : 'false');
            aba.tabIndex = ativa ? 0 : -1;
        });

        secoesFerramenta.forEach((secao) => {
            secao.hidden = secao.id !== `tool-${chave}`;
        });

        renderizar();
    }

    abasFerramenta.forEach((aba) => {
        aba.addEventListener('click', () => definirFerramenta(aba.dataset.tool));

        aba.addEventListener('keydown', (evento) => {
            const idx = abasFerramenta.indexOf(aba);
            let novo = null;

            if (evento.key === 'ArrowRight') novo = abasFerramenta[(idx + 1) % abasFerramenta.length];
            else if (evento.key === 'ArrowLeft') novo = abasFerramenta[(idx - 1 + abasFerramenta.length) % abasFerramenta.length];
            else if (evento.key === 'Home') novo = abasFerramenta[0];
            else if (evento.key === 'End') novo = abasFerramenta[abasFerramenta.length - 1];

            if (novo) {
                evento.preventDefault();
                novo.focus();
                definirFerramenta(novo.dataset.tool);
            }
        });
    });

    // ---------- Proporção e rotação ----------

    painel.querySelectorAll('[data-proporcao]').forEach((chip) => {
        chip.addEventListener('click', () => {
            if (!temFoto()) return;
            const chave = chip.dataset.proporcao;

            if (chave === estado.proporcao) return;

            const pre = clonar(estado);
            estado.proporcao = chave;

            const ratio = PROPORCOES[chave];
            if (ratio) {
                const dims = dimsRotacionadas();
                estado.recorte = ajustarRecorteProporcao(
                    estado.recorte || recorteCheio(), ratio, dims
                );
            }

            if (!iguais(pre, estado)) {
                historico.guardar(pre);
                sujo = true;
            }
            sincronizarControles();
            renderizar();
        });
    });

    function rotacionar(sentido) {
        if (!temFoto()) return;

        const pre = clonar(estado);
        const antesDims = dimsRotacionadas();
        const r = estado.recorte;

        estado.rotacao = ((estado.rotacao + (sentido === 'direita' ? 90 : 270)) % 360 + 360) % 360;

        if (r) {
            estado.recorte = sentido === 'direita'
                ? { x: antesDims.a - (r.y + r.a), y: r.x, l: r.a, a: r.l }
                : { x: r.y, y: antesDims.l - (r.x + r.l), l: r.a, a: r.l };
        }

        historico.guardar(pre);
        sujo = true;
        invalidarRotacionado();
        desenharMini();
        renderizarPreviaFiltros();
        renderizar();
    }

    document.getElementById('rot-esquerda').addEventListener('click', () => rotacionar('esquerda'));
    document.getElementById('rot-direita').addEventListener('click', () => rotacionar('direita'));

    document.getElementById('recorte-limpar').addEventListener('click', () => {
        if (!temFoto() || (!estado.recorte && estado.proporcao === 'livre')) return;
        historico.guardar(estado);
        estado.recorte = null;
        estado.proporcao = 'livre';
        sujo = true;
        sincronizarControles();
        renderizar();
    });

    // ---------- Ajustes (sliders) ----------

    const slidersAjuste = Array.from(painel.querySelectorAll('[data-ajuste]'));
    let preSlider = null;

    function capturarPre() {
        if (!preSlider && temFoto()) preSlider = clonar(estado);
    }

    slidersAjuste.forEach((slider) => {
        const chave = slider.dataset.ajuste;
        const saida = document.getElementById(`val-${chave}`);

        slider.addEventListener('pointerdown', capturarPre);
        slider.addEventListener('keydown', capturarPre);

        slider.addEventListener('input', () => {
            if (!temFoto()) return;
            estado.ajustes[chave] = Number(slider.value);
            estado.filtro = null;
            if (saida) saida.textContent = slider.value;
            marcarFiltroAtivo(null);
            renderAgendado();
        });

        slider.addEventListener('change', () => {
            if (preSlider && !iguais(preSlider, estado)) {
                historico.guardar(preSlider);
                sujo = true;
            }
            preSlider = null;
            atualizarBotoes();
        });
    });

    document.getElementById('ajustes-redefinir').addEventListener('click', () => {
        if (!temFoto()) return;
        const pre = clonar(estado);
        estado.ajustes = { ...AJUSTES_PADRAO };
        estado.filtro = 'original';
        if (!iguais(pre, estado)) {
            historico.guardar(pre);
            sujo = true;
        }
        sincronizarControles();
        renderizar();
    });

    // ---------- Filtros ----------

    function marcarFiltroAtivo(chave) {
        gradeFiltros.querySelectorAll('[data-filtro]').forEach((chip) => {
            const ativa = chip.dataset.filtro === chave;
            chip.classList.toggle('is-ativa', ativa);
            chip.setAttribute('aria-pressed', ativa ? 'true' : 'false');
        });
    }

    function construirFiltros() {
        const fragmento = document.createDocumentFragment();

        FILTROS.forEach((filtro) => {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'estudio-filtro';
            botao.dataset.filtro = filtro.chave;
            botao.setAttribute('aria-pressed', 'false');

            const previa = document.createElement('canvas');
            previa.width = 132;
            previa.height = 99;
            previa.setAttribute('aria-hidden', 'true');

            const rotulo = document.createElement('span');
            rotulo.textContent = filtro.nome;

            botao.append(previa, rotulo);
            botao.addEventListener('click', () => aplicarFiltro(filtro.chave));
            fragmento.appendChild(botao);
        });

        gradeFiltros.appendChild(fragmento);
    }

    function aplicarFiltro(chave) {
        if (!temFoto()) return;
        const filtro = FILTROS.find((f) => f.chave === chave);
        if (!filtro) return;

        const pre = clonar(estado);
        estado.ajustes = { ...filtro.ajustes };
        estado.filtro = filtro.chave;

        if (!iguais(pre, estado)) {
            historico.guardar(pre);
            sujo = true;
        }

        sincronizarControles();
        renderizar();
    }

    function renderizarPreviaFiltros() {
        const fonte = imagem ? obterRotacionado() : null;
        const dims = dimsRotacionadas();

        gradeFiltros.querySelectorAll('[data-filtro]').forEach((chip) => {
            const filtro = FILTROS.find((f) => f.chave === chip.dataset.filtro);
            const previa = chip.querySelector('canvas');
            if (!filtro || !previa) return;

            const ctx = previa.getContext('2d');
            const W = previa.width;
            const H = previa.height;
            ctx.clearRect(0, 0, W, H);

            if (!fonte) return;

            const escala = Math.min(W / dims.l, H / dims.a);
            const dw = dims.l * escala;
            const dh = dims.a * escala;
            const dx = (W - dw) / 2;
            const dy = (H - dh) / 2;

            try {
                ctx.filter = montarFiltroCss(filtro.ajustes, filtro.extra);
            } catch (e) { /* sem ctx.filter */ }
            ctx.drawImage(fonte, dx, dy, dw, dh);
            ctx.filter = 'none';

            aplicarTemperatura(ctx, W, H, filtro.ajustes.temperatura);
        });
    }

    // ---------- Texto ----------

    function itemSelecionado() {
        if (!estado || !selecao) return null;
        return estado.itens.find((i) => i.id === selecao) || null;
    }

    function sincronizarSelecao() {
        const item = itemSelecionado();

        const ehTexto = item && item.tipo === 'texto';
        const ehElemento = item && (item.tipo === 'forma' || item.tipo === 'adesivo');

        blocoTexto.hidden = !ehTexto;
        blocoElemento.hidden = !ehElemento;

        if (ehTexto) {
            campoTexto.value = item.texto || '';
            sliderTamTexto.value = String(Math.round((item.tam || 0.07) * 100));
            valTamTexto.textContent = `${sliderTamTexto.value}%`;
            corTexto.value = item.cor || '#ffffff';
            radiosAlinhamento.forEach((radio) => {
                radio.checked = radio.value === (item.alinhamento || 'centro');
            });
            if (ferramenta !== 'texto') definirFerramenta('texto');
        }

        if (ehElemento) {
            const ehForma = item.tipo === 'forma';
            linhaCorElemento.hidden = !ehForma;

            if (ehForma) {
                sliderTamElemento.value = String(Math.round(item.l * 100));
                corElemento.value = item.cor || '#c56d7c';
            } else {
                sliderTamElemento.value = String(Math.round((item.tam || 0.12) * 100));
            }
            valTamElemento.textContent = `${sliderTamElemento.value}%`;

            if (ferramenta !== 'elementos') definirFerramenta('elementos');
        }
    }

    function adicionarItem(item) {
        if (!temFoto()) return;
        historico.guardar(estado);
        item.id = novoId();
        estado.itens.push(item);
        selecao = item.id;
        sujo = true;
        sincronizarSelecao();
        renderizar();
    }

    function removerItem() {
        const item = itemSelecionado();
        if (!item) return;

        historico.guardar(estado);
        estado.itens = estado.itens.filter((i) => i.id !== item.id);
        selecao = null;
        sujo = true;
        sincronizarSelecao();
        renderizar();
        contexto.aviso('Item removido (dá para desfazer)');
    }

    btnAddTexto.addEventListener('click', () => {
        if (!temFoto()) return;
        const valor = (entradaTexto.value || '').trim();

        if (!valor) {
            entradaTexto.setAttribute('aria-invalid', 'true');
            entradaTexto.focus();
            contexto.aviso('Escreva o texto antes de adicionar.', 'erro');
            return;
        }

        entradaTexto.removeAttribute('aria-invalid');
        entradaTexto.value = '';

        adicionarItem({
            tipo: 'texto',
            texto: valor,
            x: 0.5,
            y: 0.5,
            tam: 0.07,
            cor: '#ffffff',
            alinhamento: 'centro'
        });

        ajustarTextoParaCabecer();
        renderizar();
    });

    /** Encolhe o texto novo para caber na foto */
    function ajustarTextoParaCabecer() {
        const item = itemSelecionado();
        if (!item || item.tipo !== 'texto') return;

        const W = canvas.width;
        const H = canvas.height;
        let guarda = 0;

        while (medirItem(item, W, H).w > W * 0.86 && item.tam > 0.02 && guarda < 60) {
            item.tam -= 0.01;
            guarda += 1;
        }

        limitarItem(item);
        sincronizarSelecao();
    }

    entradaTexto.addEventListener('keydown', (evento) => {
        if (evento.key === 'Enter') {
            evento.preventDefault();
            btnAddTexto.click();
        }
    });
    entradaTexto.addEventListener('input', () => {
        if (entradaTexto.value.trim()) entradaTexto.removeAttribute('aria-invalid');
    });

    campoTexto.addEventListener('focus', capturarPre);
    campoTexto.addEventListener('input', () => {
        const item = itemSelecionado();
        if (!item || item.tipo !== 'texto') return;
        item.texto = campoTexto.value;
        renderAgendado();
    });
    campoTexto.addEventListener('change', () => {
        const item = itemSelecionado();
        if (!item || item.tipo !== 'texto') return;
        if (preSlider && !iguais(preSlider, estado)) {
            historico.guardar(preSlider);
            sujo = true;
        }
        preSlider = null;
        limitarItem(item);
        renderizar();
    });

    sliderTamTexto.addEventListener('pointerdown', capturarPre);
    sliderTamTexto.addEventListener('keydown', capturarPre);
    sliderTamTexto.addEventListener('input', () => {
        const item = itemSelecionado();
        if (!item || item.tipo !== 'texto') return;
        item.tam = Number(sliderTamTexto.value) / 100;
        valTamTexto.textContent = `${sliderTamTexto.value}%`;
        renderAgendado();
    });
    sliderTamTexto.addEventListener('change', () => {
        if (preSlider && !iguais(preSlider, estado)) {
            historico.guardar(preSlider);
            sujo = true;
        }
        preSlider = null;
        renderizar();
    });

    corTexto.addEventListener('input', () => {
        const item = itemSelecionado();
        if (!item || item.tipo !== 'texto') return;
        if (!preSlider) preSlider = clonar(estado);
        item.cor = corTexto.value;
        renderAgendado();
    });
    corTexto.addEventListener('change', () => {
        const item = itemSelecionado();
        if (!item || item.tipo !== 'texto') return;
        if (preSlider && !iguais(preSlider, estado)) {
            historico.guardar(preSlider);
            sujo = true;
        }
        preSlider = null;
        renderizar();
    });

    radiosAlinhamento.forEach((radio) => {
        radio.addEventListener('change', () => {
            const item = itemSelecionado();
            if (!item || item.tipo !== 'texto' || !radio.checked) return;
            historico.guardar(estado);
            item.alinhamento = radio.value;
            limitarItem(item);
            sujo = true;
            renderizar();
        });
    });

    btnRemoverTexto.addEventListener('click', removerItem);
    btnRemoverElemento.addEventListener('click', removerItem);

    // ---------- Formas, adesivos e moldura ----------

    painel.querySelectorAll('[data-forma]').forEach((botao) => {
        botao.addEventListener('click', () => {
            if (!temFoto()) return;
            const forma = botao.dataset.forma;
            const l = forma === 'triangulo' ? 0.3 : 0.32;
            const a = forma === 'triangulo' ? 0.28 : 0.22;

            adicionarItem({
                tipo: 'forma',
                forma,
                x: 0.34,
                y: 0.36,
                l,
                a,
                prop: l / a,
                cor: '#c56d7c'
            });
        });
    });

    const caixaAdesivos = painel.querySelector('.estudio-adesivos');
    ADESIVOS.forEach((emoji) => {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'estudio-adesivo';
        botao.textContent = emoji;
        botao.setAttribute('aria-label', `Adicionar adesivo ${emoji}`);
        botao.addEventListener('click', () => {
            if (!temFoto()) return;
            adicionarItem({ tipo: 'adesivo', emoji, x: 0.5, y: 0.45, tam: 0.14 });
        });
        caixaAdesivos.appendChild(botao);
    });

    sliderTamElemento.addEventListener('pointerdown', capturarPre);
    sliderTamElemento.addEventListener('keydown', capturarPre);
    sliderTamElemento.addEventListener('input', () => {
        const item = itemSelecionado();
        if (!item) return;
        const valor = Number(sliderTamElemento.value) / 100;
        valTamElemento.textContent = `${sliderTamElemento.value}%`;

        if (item.tipo === 'forma') {
            item.l = valor;
            item.a = valor / (item.prop || 1);
        } else {
            item.tam = valor;
        }
        renderAgendado();
    });
    sliderTamElemento.addEventListener('change', () => {
        const item = itemSelecionado();
        if (!item) return;
        if (preSlider && !iguais(preSlider, estado)) {
            historico.guardar(preSlider);
            sujo = true;
        }
        preSlider = null;
        limitarItem(item);
        renderizar();
    });

    corElemento.addEventListener('input', () => {
        const item = itemSelecionado();
        if (!item || item.tipo !== 'forma') return;
        if (!preSlider) preSlider = clonar(estado);
        item.cor = corElemento.value;
        renderAgendado();
    });
    corElemento.addEventListener('change', () => {
        const item = itemSelecionado();
        if (!item || item.tipo !== 'forma') return;
        if (preSlider && !iguais(preSlider, estado)) {
            historico.guardar(preSlider);
            sujo = true;
        }
        preSlider = null;
        renderizar();
    });

    chkMoldura.addEventListener('change', () => {
        if (!temFoto()) return;
        historico.guardar(estado);
        estado.moldura.ativa = chkMoldura.checked;
        controlesMoldura.hidden = !chkMoldura.checked;
        sujo = true;
        renderizar();
    });

    sliderMoldura.addEventListener('pointerdown', capturarPre);
    sliderMoldura.addEventListener('keydown', capturarPre);
    sliderMoldura.addEventListener('input', () => {
        if (!temFoto()) return;
        estado.moldura.espessura = Number(sliderMoldura.value);
        valMoldura.textContent = sliderMoldura.value;
        renderAgendado();
    });
    sliderMoldura.addEventListener('change', () => {
        if (preSlider && !iguais(preSlider, estado)) {
            historico.guardar(preSlider);
            sujo = true;
        }
        preSlider = null;
        atualizarBotoes();
    });

    corMoldura.addEventListener('input', () => {
        if (!temFoto()) return;
        if (!preSlider) preSlider = clonar(estado);
        estado.moldura.cor = corMoldura.value;
        renderAgendado();
    });
    corMoldura.addEventListener('change', () => {
        if (!temFoto()) return;
        if (preSlider && !iguais(preSlider, estado)) {
            historico.guardar(preSlider);
            sujo = true;
        }
        preSlider = null;
        renderizar();
    });

    // ---------- Zoom e "antes" ----------

    document.querySelectorAll('#editar-app [data-zoom]').forEach((botao) => {
        botao.addEventListener('click', () => {
            const acao = botao.dataset.zoom;
            if (acao === 'mais') definirZoom(zoom * 1.25);
            else if (acao === 'menos') definirZoom(zoom / 1.25);
            else definirZoom(1);
        });
    });

    btnAntes.addEventListener('click', () => {
        if (!temFoto()) return;
        antes = !antes;
        btnAntes.setAttribute('aria-pressed', antes ? 'true' : 'false');
        btnAntes.textContent = antes ? '👁 Depois' : '👁 Antes';
        renderizar();
    });

    // ---------- Importação ----------

    function mostrarMensagem(texto, erro = false) {
        mensagem.textContent = texto || '';
        mensagem.classList.toggle('is-erro', Boolean(erro && texto));
    }

    function mostrarApp() {
        vazio.hidden = true;
        app.hidden = false;
    }

    function mostrarVazio() {
        app.hidden = true;
        vazio.hidden = false;
        mostrarMensagem('');
    }

    function desenharMini() {
        if (!mini) return;
        const alvo = 44;
        mini.width = alvo;
        mini.height = alvo;
        const ctx = mini.getContext('2d');
        if (!ctx || !imagem) return;

        const fonte = obterRotacionado();
        const d = dimsRotacionadas();
        const escala = Math.max(alvo / d.l, alvo / d.a);
        const dw = d.l * escala;
        const dh = d.a * escala;
        ctx.drawImage(fonte, (alvo - dw) / 2, (alvo - dh) / 2, dw, dh);
    }

    async function carregarArquivos(files) {
        const lista = Array.from(files || []);
        if (!lista.length) return;

        const arquivo = lista.find((f) => (f.type || '').startsWith('image/')) || lista[0];
        const erroValidacao = validarArquivoImagem(arquivo);

        if (erroValidacao) {
            if (vazio.hidden) contexto.aviso(erroValidacao, 'erro');
            else mostrarMensagem(erroValidacao, true);
            return;
        }

        if (temFoto() && sujo) {
            const ok = await contexto.confirmar({
                titulo: 'Trocar a foto?',
                texto: 'As alterações feitas nesta foto serão descartadas.',
                primario: 'Trocar a foto',
                secundario: 'Continuar editando'
            });
            if (!ok) return;
        }

        contexto.mostrarCarregando('Carregando a foto…');

        try {
            const nova = await carregarImagemDeArquivo(arquivo);

            liberarImagem(imagem);
            imagem = nova;
            estado = estadoPadrao();
            historico.limpar();
            sujo = false;
            selecao = null;
            zoom = 1;
            antes = false;
            proximoId = 1;
            invalidarRotacionado();

            btnAntes.setAttribute('aria-pressed', 'false');
            btnAntes.textContent = '👁 Antes';
            zoomValor.textContent = '100%';
            nomeFoto.textContent = nova.nome;

            definirFerramenta('recortar');
            mostrarApp();
            desenharMini();
            renderizarPreviaFiltros();
            sincronizarControles();
            renderizar();
            mostrarMensagem('');
            contexto.aviso('Foto carregada ✓');
        } catch (erro) {
            const texto = erro && erro.message
                ? erro.message
                : 'Não foi possível abrir esta imagem.';
            if (vazio.hidden) contexto.aviso(texto, 'erro');
            else mostrarMensagem(texto, true);
        } finally {
            contexto.mostrarCarregando(null);
            contexto.atualizarChrome();
        }
    }

    async function removerFoto() {
        if (!temFoto()) return;

        if (sujo) {
            const ok = await contexto.confirmar({
                titulo: 'Remover a foto?',
                texto: 'As alterações feitas nesta foto serão perdidas.',
                primario: 'Remover',
                secundario: 'Continuar editando'
            });
            if (!ok) return;
        }

        liberarImagem(imagem);
        imagem = null;
        estado = null;
        historico.limpar();
        sujo = false;
        selecao = null;
        invalidarRotacionado();
        mostrarVazio();
        atualizarBotoes();
        contexto.atualizarChrome();
    }

    btnEscolher.addEventListener('click', () => inputArquivo.click());
    btnTrocar.addEventListener('click', () => inputArquivo.click());
    btnRemover.addEventListener('click', removerFoto);
    inputArquivo.addEventListener('change', () => {
        carregarArquivos(inputArquivo.files);
        inputArquivo.value = '';
    });

    // ---------- Sincronização dos controles ----------

    function sincronizarControles() {
        if (!estado) return;

        slidersAjuste.forEach((slider) => {
            const chave = slider.dataset.ajuste;
            const valor = estado.ajustes[chave];
            slider.value = String(valor);
            const saida = document.getElementById(`val-${chave}`);
            if (saida) saida.textContent = String(valor);
        });

        marcarFiltroAtivo(estado.filtro);

        painel.querySelectorAll('[data-proporcao]').forEach((chip) => {
            const ativa = chip.dataset.proporcao === estado.proporcao;
            chip.classList.toggle('is-ativa', ativa);
            chip.setAttribute('aria-pressed', ativa ? 'true' : 'false');
        });

        chkMoldura.checked = estado.moldura.ativa;
        controlesMoldura.hidden = !estado.moldura.ativa;
        sliderMoldura.value = String(estado.moldura.espessura);
        valMoldura.textContent = String(estado.moldura.espessura);
        corMoldura.value = estado.moldura.cor;

        sincronizarSelecao();
    }

    function sincronizarTudo() {
        sincronizarControles();
        desenharMini();
        renderizarPreviaFiltros();
    }

    // ---------- Botões de ação ----------

    function atualizarBotoes() {
        const tem = temFoto();
        const podeDesfazer = historico.podeDesfazer();
        const podeRefazer = historico.podeRefazer();

        btnsAcoes().forEach((botao) => {
            const acao = botao.dataset.acao;
            if (acao === 'desfazer') botao.disabled = !podeDesfazer;
            else if (acao === 'refazer') botao.disabled = !podeRefazer;
            else if (acao === 'restaurar') botao.disabled = !tem;
            else if (acao === 'baixar') botao.disabled = !tem;
            else if (acao === 'cancelar') botao.disabled = !tem;
        });

        if (btnRemover) btnRemover.disabled = !tem;
        if (btnTrocar) btnTrocar.disabled = !tem;
    }

    function restaurarOriginal() {
        if (!temFoto()) return;
        const pre = clonar(estado);
        const novo = estadoPadrao();
        if (iguais(pre, novo)) return;

        historico.guardar(pre);
        estado = novo;
        selecao = null;
        sujo = true;
        sincronizarTudo();
        renderizar();
        contexto.aviso('Original restaurado (dá para desfazer)');
    }

    async function cancelarEdicao() {
        if (!temFoto()) return;

        if (sujo) {
            const ok = await contexto.confirmar({
                titulo: 'Descartar as alterações?',
                texto: 'Tudo o que foi feito nesta foto será perdido.',
                primario: 'Descartar',
                secundario: 'Continuar editando'
            });
            if (!ok) return;
        }

        liberarImagem(imagem);
        imagem = null;
        estado = null;
        historico.limpar();
        sujo = false;
        selecao = null;
        invalidarRotacionado();
        mostrarVazio();
        atualizarBotoes();
        contexto.atualizarChrome();
    }

    /** Renderiza a versão final para exportação (sem seleção, cheia resolução) */
    async function renderizarExportacao() {
        const rec = estado.recorte || recorteCheio();
        const fator = Math.min(1, LIMITE_EXPORT / Math.max(rec.l, rec.a));
        const W = Math.max(1, Math.round(rec.l * fator));
        const H = Math.max(1, Math.round(rec.a * fator));

        const alvo = document.createElement('canvas');
        alvo.width = W;
        alvo.height = H;
        desenharNoCanvas(alvo, W, H, { selecao: false });

        if (fator < 1) {
            contexto.aviso(`Foto exportada em ${W}×${H} px (limite de 4096 px).`);
        }

        return alvo;
    }

    async function acao(nome) {
        switch (nome) {
            case 'desfazer': {
                const novo = historico.desfazer(estado);
                if (!novo) return;
                estado = novo;
                sujo = true;
                sincronizarTudo();
                renderizar();
                break;
            }
            case 'refazer': {
                const novo = historico.refazer(estado);
                if (!novo) return;
                estado = novo;
                sujo = true;
                sincronizarTudo();
                renderizar();
                break;
            }
            case 'restaurar':
                restaurarOriginal();
                break;
            case 'cancelar':
                await cancelarEdicao();
                break;
            case 'remover-selecionado':
                removerItem();
                break;
            case 'baixar': {
                if (!temFoto()) return;
                try {
                    const ok = await contexto.exportar(renderizarExportacao, {
                        nome: nomeComData('estudio-foto'),
                        permitirTamanho: false
                    });
                    if (ok) contexto.aviso('Imagem baixada ✓');
                } catch (erro) {
                    contexto.aviso(
                        erro && erro.message ? erro.message : 'Falha ao exportar a imagem.',
                        'erro'
                    );
                }
                break;
            }
            default:
                break;
        }

        atualizarBotoes();
    }

    // ---------- Arrastar e soltar ----------

    function trazerArquivos(evento) {
        const alvo = vazio.hidden
            ? document.getElementById('editar-scroll')
            : vazio.querySelector('.estudio-dropzone');
        if (alvo) alvo.classList.add('is-sobre');
    }

    function limparSobreposicao() {
        document.querySelectorAll('.is-sobre').forEach((el) => el.classList.remove('is-sobre'));
    }

    // ---------- Inicialização ----------

    construirFiltros();
    definirFerramenta('recortar');
    atualizarBotoes();

    const observador = new ResizeObserver(() => ajustarExibicao());
    observador.observe(scroll);

    return {
        chave: 'editar',
        acao,
        carregarArquivos,
        trazerArquivos,
        limparSobreposicao,
        temFoto,
        temAlteracoes: () => sujo,
        atualizarBotoes,
        aoAtivar() {
            renderizar();
            ajustarExibicao();
        },
        aoDesativar() { /* nada a fazer */ }
    };
}
