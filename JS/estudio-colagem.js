/* ==========================================================
   ESTÚDIO DE FOTOS - área "Criar colagem"
   ==========================================================
   Várias fotos, modelos de arranjo (grade, faixas e
   assimétricos), troca de lugar, enquadramento por espaço,
   espaçamento/cantos/fundo e exportação. Tudo local, no
   canvas do navegador.

   O estado (modelo, ordem das fotos, enquadramentos) é
   JSON-ável e entra no histórico; os bitmaps ficam num
   registro à parte, para desfazer/refazer não perderem as
   imagens.
   ========================================================== */

import {
    carregarImagemDeArquivo,
    validarArquivoImagem,
    liberarImagem,
    criarHistorico,
    criarAgendador,
    desenharRoundedRect,
    nomeComData,
    limitar,
    clonar
} from './estudio-comum.js?v=21';

// ============================================================
// CATÁLOGOS
// ============================================================

/** Modelos de colagem: slots em coordenadas normalizadas (0..1) */
const MODELOS = [
    {
        chave: 'duas',
        nome: 'Duas',
        mini: 'm-duas',
        slots: [
            { x: 0, y: 0, w: 0.5, h: 1 },
            { x: 0.5, y: 0, w: 0.5, h: 1 }
        ]
    },
    {
        chave: 'tres-h',
        nome: '3 faixas',
        mini: 'm-tres-h',
        slots: [
            { x: 0, y: 0, w: 1, h: 1 / 3 },
            { x: 0, y: 1 / 3, w: 1, h: 1 / 3 },
            { x: 0, y: 2 / 3, w: 1, h: 1 / 3 }
        ]
    },
    {
        chave: 'tres-v',
        nome: '3 colunas',
        mini: 'm-tres-v',
        slots: [
            { x: 0, y: 0, w: 1 / 3, h: 1 },
            { x: 1 / 3, y: 0, w: 1 / 3, h: 1 },
            { x: 2 / 3, y: 0, w: 1 / 3, h: 1 }
        ]
    },
    {
        chave: 'quatro',
        nome: 'Grade 4',
        mini: 'm-quatro',
        slots: [
            { x: 0, y: 0, w: 0.5, h: 0.5 },
            { x: 0.5, y: 0, w: 0.5, h: 0.5 },
            { x: 0, y: 0.5, w: 0.5, h: 0.5 },
            { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }
        ]
    },
    {
        chave: 'seis',
        nome: 'Grade 6',
        mini: 'm-seis',
        slots: [
            { x: 0, y: 0, w: 0.5, h: 1 / 3 },
            { x: 0.5, y: 0, w: 0.5, h: 1 / 3 },
            { x: 0, y: 1 / 3, w: 0.5, h: 1 / 3 },
            { x: 0.5, y: 1 / 3, w: 0.5, h: 1 / 3 },
            { x: 0, y: 2 / 3, w: 0.5, h: 1 / 3 },
            { x: 0.5, y: 2 / 3, w: 0.5, h: 1 / 3 }
        ]
    },
    {
        chave: 'grande-cima',
        nome: 'Grande em cima',
        mini: 'm-grande-cima',
        slots: [
            { x: 0, y: 0, w: 1, h: 0.66 },
            { x: 0, y: 0.66, w: 0.5, h: 0.34 },
            { x: 0.5, y: 0.66, w: 0.5, h: 0.34 }
        ]
    },
    {
        chave: 'grande-esquerda',
        nome: 'Grande à esquerda',
        mini: 'm-grande-esquerda',
        slots: [
            { x: 0, y: 0, w: 0.66, h: 1 },
            { x: 0.66, y: 0, w: 0.34, h: 0.5 },
            { x: 0.66, y: 0.5, w: 0.34, h: 0.5 }
        ]
    },
    {
        chave: 'uma-tres',
        nome: '1 + 3',
        mini: 'm-uma-tres',
        slots: [
            { x: 0, y: 0, w: 1, h: 0.55 },
            { x: 0, y: 0.55, w: 1 / 3, h: 0.45 },
            { x: 1 / 3, y: 0.55, w: 1 / 3, h: 0.45 },
            { x: 2 / 3, y: 0.55, w: 1 / 3, h: 0.45 }
        ]
    }
];

/** Amostras de fundo */
const FUNDOS = [
    '#ffffff',
    '#f2eef0',
    '#171514',
    '#8d3544',
    '#e8657f',
    '#2f3b4f'
];

const LIMITE_FOTOS = 24;

// ============================================================
// FÁBRICA
// ============================================================

export function criarAreaColagem(contexto) {
    // ---------- Referências ----------
    const painel = document.getElementById('painel-colagem');
    const listaFotos = document.getElementById('colagem-fotos');
    const textoVazio = document.getElementById('colagem-vazio');
    const mensagem = document.getElementById('colagem-mensagem');
    const btnAdicionar = document.getElementById('colagem-adicionar');
    const caixaModelos = document.getElementById('colagem-modelos');
    const inputArquivo = document.getElementById('colagem-arquivo');
    const inputSubstituir = document.getElementById('colagem-substituir');

    const sliderEspacamento = document.getElementById('col-espacamento');
    const valEspacamento = document.getElementById('val-col-espacamento');
    const sliderCantos = document.getElementById('col-cantos');
    const valCantos = document.getElementById('val-col-cantos');
    const caixaFundos = document.getElementById('colagem-fundo');
    const corFundo = document.getElementById('col-fundo-cor');

    const blocoEnquadramento = document.getElementById('colagem-enquadramento');
    const rotuloEnq = document.getElementById('enq-foto');
    const sliderZoomFoto = document.getElementById('col-zoom-foto');
    const valZoomFoto = document.getElementById('val-col-zoom-foto');
    const btnEnqRedefinir = document.getElementById('colagem-enq-redefinir');

    const scroll = document.getElementById('colagem-scroll');
    const canvas = document.getElementById('colagem-canvas');
    const placeholder = document.getElementById('colagem-placeholder');
    const btnPlaceholder = document.getElementById('colagem-placeholder-botao');

    const btnsAcoes = () =>
        document.querySelectorAll('#panel-colagem [data-acao], #estudio-barra [data-acao]');

    // ---------- Estado ----------
    /** Registro de fotos: { id, nome, fonte, largura, altura } (fica fora do histórico) */
    let fotos = [];
    /** Estado JSON-ável: modelo, ordem, enquadramentos e aparência */
    let estado = null;
    let historico = criarHistorico();
    let sujo = false;
    let selecao = null;        // id da foto selecionada
    let trocaCom = null;       // id em modo "trocar de lugar"
    let substituindo = null;   // id que será substituído pelo arquivo
    let proximoId = 1;

    // ---------- Estado padrão ----------

    function estadoPadrao() {
        return {
            modelo: 'duas',
            ordem: [],
            enq: {},
            espacamento: 8,
            cantos: 16,
            fundo: '#ffffff'
        };
    }

    estado = estadoPadrao();

    function modeloAtual() {
        return MODELOS.find((m) => m.chave === estado.modelo) || MODELOS[0];
    }

    function acharFoto(id) {
        return fotos.find((f) => f.id === id) || null;
    }

    function indiceSlot(id) {
        return estado.ordem.indexOf(id);
    }

    function emSlot(id) {
        const idx = indiceSlot(id);
        return idx >= 0 && idx < modeloAtual().slots.length;
    }

    function novoId() {
        proximoId += 1;
        return `foto-${proximoId}`;
    }

    function enqDa(id) {
        if (!estado.enq[id]) estado.enq[id] = { zoom: 1, ox: 0, oy: 0 };
        return estado.enq[id];
    }

    function temFoto() {
        return estado.ordem.length > 0;
    }

    // ---------- Histórico ----------

    function guardar(pre) {
        if (iguais(pre, estado)) return;
        historico.guardar(pre);
        sujo = true;
    }

    function iguais(a, b) {
        return JSON.stringify(a) === JSON.stringify(b);
    }

    // ---------- Construção da interface ----------

    function construirModelos() {
        const fragmento = document.createDocumentFragment();

        MODELOS.forEach((modelo, i) => {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'estudio-modelo';
            botao.setAttribute('role', 'radio');
            botao.setAttribute('aria-checked', i === 0 ? 'true' : 'false');
            botao.dataset.modelo = modelo.chave;
            botao.tabIndex = i === 0 ? 0 : -1;

            const mini = document.createElement('span');
            mini.className = `estudio-modelo-mini ${modelo.mini}`;
            mini.setAttribute('aria-hidden', 'true');
            for (let k = 0; k < 6; k += 1) mini.appendChild(document.createElement('span'));

            const rotulo = document.createElement('span');
            rotulo.textContent = modelo.nome;

            botao.append(mini, rotulo);
            botao.addEventListener('click', () => definirModelo(modelo.chave));
            fragmento.appendChild(botao);
        });

        caixaModelos.appendChild(fragmento);

        const radios = Array.from(caixaModelos.querySelectorAll('[role="radio"]'));

        radios.forEach((radio, i) => {
            radio.addEventListener('keydown', (evento) => {
                let novo = null;
                if (evento.key === 'ArrowRight' || evento.key === 'ArrowDown') {
                    novo = radios[(i + 1) % radios.length];
                } else if (evento.key === 'ArrowLeft' || evento.key === 'ArrowUp') {
                    novo = radios[(i - 1 + radios.length) % radios.length];
                } else if (evento.key === 'Home') novo = radios[0];
                else if (evento.key === 'End') novo = radios[radios.length - 1];

                if (novo) {
                    evento.preventDefault();
                    novo.focus();
                    novo.click();
                }
            });
        });
    }

    function construirFundos() {
        const fragmento = document.createDocumentFragment();

        FUNDOS.forEach((cor, i) => {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'estudio-fundo';
            botao.style.background = cor;
            botao.dataset.cor = cor;
            botao.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
            botao.setAttribute('aria-label', `Fundo ${cor}`);
            botao.title = cor;
            botao.addEventListener('click', () => {
                const pre = clonar(estado);
                estado.fundo = cor;
                corFundo.value = cor;
                guardar(pre);
                sincronizarControles();
                renderizar();
            });
            fragmento.appendChild(botao);
        });

        caixaFundos.appendChild(fragmento);
    }

    function definirModelo(chave) {
        if (chave === estado.modelo) return;
        const pre = clonar(estado);
        estado.modelo = chave;
        guardar(pre);

        // Selecionada pode ter saído do novo arranjo
        if (selecao && !emSlot(selecao)) selecao = null;

        sincronizarControles();
        renderizar();
    }

    // ---------- Lista de fotos ----------

    function desenharThumb(canvasThumb, foto) {
        const alvo = 44;
        canvasThumb.width = alvo;
        canvasThumb.height = alvo;
        const ctx = canvasThumb.getContext('2d');
        if (!ctx) return;

        const escala = Math.max(alvo / foto.largura, alvo / foto.altura);
        const dw = foto.largura * escala;
        const dh = foto.altura * escala;
        ctx.drawImage(foto.fonte, (alvo - dw) / 2, (alvo - dh) / 2, dw, dh);
    }

    function renderizarLista() {
        listaFotos.textContent = '';
        textoVazio.hidden = estado.ordem.length > 0;

        const totalSlots = modeloAtual().slots.length;

        estado.ordem.forEach((id, indice) => {
            const foto = acharFoto(id);
            if (!foto) return;

            const li = document.createElement('li');
            li.className = 'foto-linha';
            li.dataset.foto = id;
            if (id === selecao) li.classList.add('is-ativa');
            if (id === trocaCom) li.classList.add('is-trocando');

            const selecionar = document.createElement('button');
            selecionar.type = 'button';
            selecionar.className = 'foto-selecionar';

            const thumb = document.createElement('canvas');
            thumb.className = 'foto-mini';
            thumb.setAttribute('aria-hidden', 'true');

            const info = document.createElement('span');
            info.className = 'foto-info';

            const nome = document.createElement('span');
            nome.className = 'foto-nome';
            nome.textContent = foto.nome;

            const tag = document.createElement('span');
            tag.className = 'foto-tag';
            tag.textContent = indice < totalSlots
                ? `espaço ${indice + 1}`
                : 'fora do modelo';

            info.append(nome, tag);
            selecionar.append(thumb, info);
            selecionar.addEventListener('click', () => aoClicarSelecionar(id));

            const acoes = document.createElement('span');
            acoes.className = 'foto-acoes';

            const botoes = [
                { acao: 'subir', texto: '↑', titulo: 'Mover para cima', desabilitado: indice === 0 },
                { acao: 'descer', texto: '↓', titulo: 'Mover para baixo', desabilitado: indice === estado.ordem.length - 1 },
                { acao: 'trocar', texto: '⇄', titulo: 'Trocar de lugar com outra foto', desabilitado: false },
                { acao: 'substituir', texto: '🖼', titulo: 'Substituir esta foto', desabilitado: false },
                { acao: 'remover', texto: '✕', titulo: 'Remover esta foto', desabilitado: false }
            ];

            botoes.forEach((def) => {
                const botao = document.createElement('button');
                botao.type = 'button';
                botao.className = 'foto-btn';
                botao.textContent = def.texto;
                botao.title = def.titulo;
                botao.setAttribute('aria-label', `${def.titulo}: ${foto.nome}`);
                botao.dataset.fotoAcao = def.acao;
                botao.disabled = def.desabilitado;
                botao.addEventListener('click', (evento) => {
                    evento.stopPropagation();
                    executarAcaoFoto(def.acao, id);
                });
                acoes.appendChild(botao);
            });

            li.append(selecionar, acoes);
            listaFotos.appendChild(li);

            desenharThumb(thumb, foto);
        });
    }

    function aoClicarSelecionar(id) {
        if (trocaCom && trocaCom !== id) {
            const pre = clonar(estado);
            const i = estado.ordem.indexOf(trocaCom);
            const j = estado.ordem.indexOf(id);
            if (i >= 0 && j >= 0) {
                estado.ordem[i] = id;
                estado.ordem[j] = trocaCom;
            }
            const antes = trocaCom;
            trocaCom = null;
            guardar(pre);
            selecao = id;
            contexto.aviso('Fotos trocadas de lugar ✓');
            sincronizarTudo();
            renderizar();
            return;
        }

        if (trocaCom === id) {
            trocaCom = null;
            contexto.aviso('Troca cancelada.');
        }

        selecao = emSlot(id) || indiceSlot(id) >= 0 ? id : null;
        sincronizarTudo();
        renderizar();
    }

    function executarAcaoFoto(acao, id) {
        const indice = indiceSlot(id);

        if (acao === 'subir' && indice > 0) {
            const pre = clonar(estado);
            const tmp = estado.ordem[indice - 1];
            estado.ordem[indice - 1] = estado.ordem[indice];
            estado.ordem[indice] = tmp;
            guardar(pre);
            sincronizarTudo();
            renderizar();
            return;
        }

        if (acao === 'descer' && indice >= 0 && indice < estado.ordem.length - 1) {
            const pre = clonar(estado);
            const tmp = estado.ordem[indice + 1];
            estado.ordem[indice + 1] = estado.ordem[indice];
            estado.ordem[indice] = tmp;
            guardar(pre);
            sincronizarTudo();
            renderizar();
            return;
        }

        if (acao === 'trocar') {
            trocaCom = trocaCom === id ? null : id;
            contexto.aviso(trocaCom
                ? 'Escolha a foto para trocar de lugar.'
                : 'Troca cancelada.');
            renderizarLista();
            return;
        }

        if (acao === 'substituir') {
            substituindo = id;
            inputSubstituir.click();
            return;
        }

        if (acao === 'remover') {
            const pre = clonar(estado);
            estado.ordem = estado.ordem.filter((f) => f !== id);
            if (selecao === id) selecao = null;
            if (trocaCom === id) trocaCom = null;
            delete estado.enq[id];
            guardar(pre);
            sincronizarTudo();
            renderizar();
            contexto.aviso('Foto removida (dá para desfazer)');
        }
    }

    // ---------- Geometria e renderização ----------

    function geometria(W, H) {
        const gap = (estado.espacamento / 40) * 0.05 * W;
        const raio = (estado.cantos / 60) * 0.05 * W;

        const slots = modeloAtual().slots.map((s) => ({
            x: s.x * W + gap / 2,
            y: s.y * H + gap / 2,
            w: Math.max(1, s.w * W - gap),
            h: Math.max(1, s.h * H - gap)
        }));

        return { slots, raio };
    }

    function caixaFoto(slot, foto, enq) {
        const escala = Math.max(slot.w / foto.largura, slot.h / foto.altura)
            * Math.max(1, enq.zoom || 1);
        const dw = foto.largura * escala;
        const dh = foto.altura * escala;

        let dx = slot.x + (slot.w - dw) / 2 + (enq.ox || 0) * slot.w;
        let dy = slot.y + (slot.h - dh) / 2 + (enq.oy || 0) * slot.h;

        dx = limitar(dx, slot.x + slot.w - dw, slot.x);
        dy = limitar(dy, slot.y + slot.h - dh, slot.y);

        return { dx, dy, dw, dh };
    }

    function desenharNoCanvas(alvo, W, H, opcoes = {}) {
        const ctx = alvo.getContext('2d');
        if (!ctx) return;

        ctx.save();
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = estado.fundo;
        ctx.fillRect(0, 0, W, H);

        const { slots, raio } = geometria(W, H);
        const totalSlots = slots.length;

        for (let i = 0; i < totalSlots; i += 1) {
            const id = estado.ordem[i];
            const foto = id ? acharFoto(id) : null;
            if (!foto) continue;

            const slot = slots[i];
            const enq = estado.enq[id] || { zoom: 1, ox: 0, oy: 0 };
            const caixa = caixaFoto(slot, foto, enq);

            ctx.save();
            desenharRoundedRect(ctx, slot.x, slot.y, slot.w, slot.h, raio);
            ctx.clip();
            ctx.drawImage(foto.fonte, caixa.dx, caixa.dy, caixa.dw, caixa.dh);
            ctx.restore();

            if (opcoes.destaque && id === selecao) {
                ctx.save();
                desenharRoundedRect(ctx, slot.x, slot.y, slot.w, slot.h, raio);
                ctx.lineWidth = Math.max(3, W * 0.005);
                ctx.strokeStyle = '#e8657f';
                ctx.stroke();
                ctx.restore();
            }
        }

        ctx.restore();
    }

    function tamanhoPrevia() {
        const disponivel = scroll.clientWidth - 28;
        return Math.round(limitar(disponivel, 200, 1200));
    }

    function renderizar() {
        const vazio = !temFoto();
        placeholder.hidden = !vazio;

        const W = tamanhoPrevia();
        if (canvas.width !== W || canvas.height !== W) {
            canvas.width = W;
            canvas.height = W;
        }

        desenharNoCanvas(canvas, W, W, { destaque: true });
        atualizarBotoes();
    }

    const renderAgendado = criarAgendador(renderizar);

    // ---------- Interação no canvas (selecionar + enquadramento) ----------

    function pontoNoCanvas(evento) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        return {
            x: ((evento.clientX - rect.left) / rect.width) * canvas.width,
            y: ((evento.clientY - rect.top) / rect.height) * canvas.height
        };
    }

    function slotNoPonto(p) {
        const { slots } = geometria(canvas.width, canvas.height);
        for (let i = 0; i < slots.length; i += 1) {
            const s = slots[i];
            if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) {
                return i;
            }
        }
        return -1;
    }

    let gesto = null;

    canvas.addEventListener('pointerdown', (evento) => {
        if (!temFoto()) return;
        const p = pontoNoCanvas(evento);
        if (!p) return;

        const indice = slotNoPonto(p);
        if (indice < 0) return;

        const id = estado.ordem[indice];
        const foto = acharFoto(id);
        if (!foto) return;

        canvas.focus({ preventScroll: true });
        try {
            canvas.setPointerCapture(evento.pointerId);
        } catch (e) { /* ponteiro sintético */ }

        if (selecao !== id) {
            selecao = id;
            sincronizarSelecao();
            renderizarLista();
        }

        gesto = {
            id,
            px: evento.clientX,
            py: evento.clientY,
            enq0: clonar(enqDa(id)),
            pre: clonar(estado)
        };

        evento.preventDefault();
    });

    canvas.addEventListener('pointermove', (evento) => {
        if (!gesto) return;
        evento.preventDefault();

        const indice = indiceSlot(gesto.id);
        const foto = acharFoto(gesto.id);
        if (indice < 0 || !foto) return;

        const { slots } = geometria(canvas.width, canvas.height);
        const slot = slots[indice];
        if (!slot) return;

        const enq = enqDa(gesto.id);
        const caixa = caixaFoto(slot, foto, gesto.enq0);

        const dxPx = evento.clientX - gesto.px;
        const dyPx = evento.clientY - gesto.py;

        const maxOx = Math.max(0, (caixa.dw - slot.w) / (2 * slot.w));
        const maxOy = Math.max(0, (caixa.dh - slot.h) / (2 * slot.h));

        enq.ox = limitar(gesto.enq0.ox + dxPx / slot.w, -maxOx, maxOx);
        enq.oy = limitar(gesto.enq0.oy + dyPx / slot.h, -maxOy, maxOy);
        enq.zoom = gesto.enq0.zoom;

        renderAgendado();
    });

    function encerrarGesto(evento) {
        if (!gesto) return;
        const pre = gesto.pre;
        gesto = null;

        try {
            canvas.releasePointerCapture(evento.pointerId);
        } catch (e) { /* já liberado */ }

        guardar(pre);
        sincronizarSelecao();
        renderizar();
    }

    canvas.addEventListener('pointerup', encerrarGesto);
    canvas.addEventListener('pointercancel', encerrarGesto);

    // ---------- Enquadramento ----------

    function sincronizarSelecao() {
        const ativa = Boolean(selecao && emSlot(selecao));
        blocoEnquadramento.hidden = !ativa;

        if (!ativa) return;

        const indice = indiceSlot(selecao);
        rotuloEnq.textContent = `foto ${indice + 1}`;

        const enq = enqDa(selecao);
        sliderZoomFoto.value = String(Math.round(enq.zoom * 100));
        valZoomFoto.textContent = `${sliderZoomFoto.value}%`;
    }

    let preSlider = null;

    function capturarPre() {
        if (!preSlider && temFoto()) preSlider = clonar(estado);
    }

    sliderZoomFoto.addEventListener('pointerdown', capturarPre);
    sliderZoomFoto.addEventListener('keydown', capturarPre);
    sliderZoomFoto.addEventListener('input', () => {
        if (!selecao) return;
        enqDa(selecao).zoom = Number(sliderZoomFoto.value) / 100;
        valZoomFoto.textContent = `${sliderZoomFoto.value}%`;
        renderAgendado();
    });
    sliderZoomFoto.addEventListener('change', () => {
        if (preSlider) guardar(preSlider);
        preSlider = null;
        atualizarBotoes();
    });

    btnEnqRedefinir.addEventListener('click', () => {
        if (!selecao) return;
        const pre = clonar(estado);
        estado.enq[selecao] = { zoom: 1, ox: 0, oy: 0 };
        guardar(pre);
        sincronizarSelecao();
        renderizar();
    });

    // ---------- Ajustes gerais ----------

    sliderEspacamento.addEventListener('pointerdown', capturarPre);
    sliderEspacamento.addEventListener('keydown', capturarPre);
    sliderEspacamento.addEventListener('input', () => {
        estado.espacamento = Number(sliderEspacamento.value);
        valEspacamento.textContent = sliderEspacamento.value;
        renderAgendado();
    });
    sliderEspacamento.addEventListener('change', () => {
        if (preSlider) guardar(preSlider);
        preSlider = null;
        atualizarBotoes();
    });

    sliderCantos.addEventListener('pointerdown', capturarPre);
    sliderCantos.addEventListener('keydown', capturarPre);
    sliderCantos.addEventListener('input', () => {
        estado.cantos = Number(sliderCantos.value);
        valCantos.textContent = sliderCantos.value;
        renderAgendado();
    });
    sliderCantos.addEventListener('change', () => {
        if (preSlider) guardar(preSlider);
        preSlider = null;
        atualizarBotoes();
    });

    corFundo.addEventListener('input', () => {
        if (!preSlider) preSlider = clonar(estado);
        estado.fundo = corFundo.value;
        renderAgendado();
    });
    corFundo.addEventListener('change', () => {
        if (preSlider) guardar(preSlider);
        preSlider = null;
        sincronizarControles();
        renderizar();
    });

    // ---------- Importação de fotos ----------

    function mostrarMensagem(texto, erro = false) {
        mensagem.textContent = texto || '';
        mensagem.classList.toggle('is-erro', Boolean(erro && texto));
    }

    async function carregarArquivos(files) {
        const lista = Array.from(files || []).filter((f) =>
            !f.type || f.type.startsWith('image/')
        );

        if (!lista.length) {
            mostrarMensagem('Nenhuma imagem encontrada nos arquivos escolhidos.', true);
            contexto.aviso('Formato não suportado. Escolha PNG, JPEG ou WebP.', 'erro');
            return;
        }

        const disponivel = LIMITE_FOTOS - estado.ordem.length;
        if (disponivel <= 0) {
            const texto = `A colagem já tem ${LIMITE_FOTOS} fotos (o máximo).`;
            mostrarMensagem(texto, true);
            contexto.aviso(texto, 'erro');
            return;
        }

        const usar = lista.slice(0, disponivel);
        if (usar.length < lista.length) {
            contexto.aviso(`Só cabem mais ${usar.length} foto(s): limite de ${LIMITE_FOTOS}.`, 'erro');
        }

        contexto.mostrarCarregando('Carregando as fotos…');

        const carregadas = [];
        let primeiroErro = null;

        for (const arquivo of usar) {
            try {
                carregadas.push(await carregarImagemDeArquivo(arquivo));
            } catch (erro) {
                if (!primeiroErro) primeiroErro = erro.message || 'Falha ao abrir uma imagem.';
            }
        }

        contexto.mostrarCarregando(null);

        if (primeiroErro && !carregadas.length) {
            mostrarMensagem(primeiroErro, true);
            contexto.aviso(primeiroErro, 'erro');
            return;
        }

        if (carregadas.length) {
            const pre = clonar(estado);
            carregadas.forEach((nova) => {
                const id = novoId();
                fotos.push({ id, ...nova });
                estado.ordem.push(id);
                estado.enq[id] = { zoom: 1, ox: 0, oy: 0 };
            });
            guardar(pre);

            if (!selecao) selecao = estado.ordem[0];

            mostrarMensagem('');
            sincronizarTudo();
            renderizar();

            const total = carregadas.length;
            contexto.aviso(`${total} foto${total > 1 ? 's' : ''} adicionada${total > 1 ? 's' : ''} ✓`);
            if (primeiroErro) contexto.aviso(primeiroErro, 'erro');
        }
    }

    btnAdicionar.addEventListener('click', () => inputArquivo.click());
    btnPlaceholder.addEventListener('click', () => inputArquivo.click());

    inputArquivo.addEventListener('change', () => {
        carregarArquivos(inputArquivo.files);
        inputArquivo.value = '';
    });

    inputSubstituir.addEventListener('change', async () => {
        const arquivo = inputSubstituir.files && inputSubstituir.files[0];
        const alvo = substituindo;
        substituindo = null;
        inputSubstituir.value = '';

        if (!arquivo || !alvo) return;

        const erroValidacao = validarArquivoImagem(arquivo);
        if (erroValidacao) {
            contexto.aviso(erroValidacao, 'erro');
            return;
        }

        const foto = acharFoto(alvo);
        if (!foto) return;

        contexto.mostrarCarregando('Trocando a foto…');

        try {
            const nova = await carregarImagemDeArquivo(arquivo);
            liberarImagem(foto);
            foto.fonte = nova.fonte;
            foto.largura = nova.largura;
            foto.altura = nova.altura;
            foto.nome = nova.nome;
            estado.enq[alvo] = { zoom: 1, ox: 0, oy: 0 };
            sujo = true;
            sincronizarTudo();
            renderizar();
            contexto.aviso('Foto substituída ✓');
        } catch (erro) {
            contexto.aviso(erro.message || 'Não foi possível abrir esta imagem.', 'erro');
        } finally {
            contexto.mostrarCarregando(null);
        }
    });

    // ---------- Sincronização dos controles ----------

    function sincronizarControles() {
        sliderEspacamento.value = String(estado.espacamento);
        valEspacamento.textContent = String(estado.espacamento);
        sliderCantos.value = String(estado.cantos);
        valCantos.textContent = String(estado.cantos);
        corFundo.value = estado.fundo;

        caixaModelos.querySelectorAll('[role="radio"]').forEach((radio) => {
            const ativa = radio.dataset.modelo === estado.modelo;
            radio.setAttribute('aria-checked', ativa ? 'true' : 'false');
            radio.tabIndex = ativa ? 0 : -1;
        });

        caixaFundos.querySelectorAll('.estudio-fundo').forEach((botao) => {
            botao.setAttribute(
                'aria-pressed',
                botao.dataset.cor.toLowerCase() === estado.fundo.toLowerCase()
                    ? 'true'
                    : 'false'
            );
        });

        sincronizarSelecao();
    }

    function sincronizarTudo() {
        sincronizarControles();
        renderizarLista();
    }

    // ---------- Exportação ----------

    async function gerarCanvas(tamanho) {
        const alvo = document.createElement('canvas');
        const lado = Math.max(64, Math.min(tamanho || 2048, 4096));
        alvo.width = lado;
        alvo.height = lado;
        desenharNoCanvas(alvo, lado, lado, { destaque: false });
        return alvo;
    }

    // ---------- Ações ----------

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
    }

    function restaurarAjustes() {
        if (!temFoto()) return;
        const pre = clonar(estado);

        estado.modelo = 'duas';
        estado.espacamento = 8;
        estado.cantos = 16;
        estado.fundo = '#ffffff';
        estado.enq = {};
        estado.ordem.forEach((id) => {
            estado.enq[id] = { zoom: 1, ox: 0, oy: 0 };
        });

        guardar(pre);
        sincronizarTudo();
        renderizar();
        contexto.aviso('Ajustes restaurados (dá para desfazer)');
    }

    async function limparTudo() {
        if (!temFoto()) return;

        const ok = await contexto.confirmar({
            titulo: 'Limpar a colagem?',
            texto: 'Todas as fotos e ajustes desta colagem serão descartados.',
            primario: 'Limpar',
            secundario: 'Continuar'
        });
        if (!ok) return;

        fotos.forEach((foto) => liberarImagem(foto));
        fotos = [];
        estado = estadoPadrao();
        historico.limpar();
        sujo = false;
        selecao = null;
        trocaCom = null;
        proximoId = 1;

        sincronizarTudo();
        renderizar();
        contexto.aviso('Colagem limpa ✓');
    }

    async function acao(nome) {
        switch (nome) {
            case 'desfazer': {
                const novo = historico.desfazer(estado);
                if (!novo) return;
                estado = novo;
                sujo = true;
                if (selecao && !acharFoto(selecao)) selecao = null;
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
                restaurarAjustes();
                break;
            case 'cancelar':
                await limparTudo();
                break;
            case 'baixar': {
                if (estado.ordem.length < 2) {
                    contexto.aviso(
                        'Adicione pelo menos 2 fotos para baixar a colagem.',
                        'erro'
                    );
                    return;
                }
                try {
                    const ok = await contexto.exportar(gerarCanvas, {
                        nome: nomeComData('colagem'),
                        permitirTamanho: true
                    });
                    if (ok) contexto.aviso('Colagem baixada ✓');
                } catch (erro) {
                    contexto.aviso(
                        erro && erro.message ? erro.message : 'Falha ao exportar a colagem.',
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

    function trazerArquivos() {
        scroll.classList.add('is-sobre');
    }

    function limparSobreposicao() {
        scroll.classList.remove('is-sobre');
    }

    // ---------- Inicialização ----------

    construirModelos();
    construirFundos();
    sincronizarTudo();
    renderizar();

    const observador = new ResizeObserver(() => renderAgendado());
    observador.observe(scroll);

    return {
        chave: 'colagem',
        acao,
        carregarArquivos,
        trazerArquivos,
        limparSobreposicao,
        temFoto,
        temAlteracoes: () => sujo,
        atualizarBotoes,
        aoAtivar() {
            renderizar();
        },
        aoDesativar() {
            trocaCom = null;
        }
    };
}
