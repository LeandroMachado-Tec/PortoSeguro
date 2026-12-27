<div align="center">

# 🌹 Porto Seguro

**Um site especial para guardar nossos momentos, poemas e memórias.**

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-online-8d3544?style=flat-square)](https://leandromachado-tec.github.io/PortoSeguro/)
[![Licença](https://img.shields.io/badge/Licença-MIT-c56d7c?style=flat-square)](LICENSE)
[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)](https://developer.mozilla.org/pt-BR/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)](https://developer.mozilla.org/pt-BR/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript)

</div>

---

## 📑 Sumário

- [✨ O que tem no site](#o-que-tem-no-site)
- [🧰 Ferramentas](#ferramentas)
- [🖼️ Estúdio de Fotos](#estudio-de-fotos)
- [📅 Calendário](#calendário)
- [🔄 Conversor de Arquivos](#conversor-de-arquivos)
- [📑 Editor de PDF](#editor-de-pdf)
- [🛡️ Área de administração](#área-de-administração)
- [🚀 Deploy no GitHub Pages](#deploy-no-github-pages)
- [☁️ Integração com o Supabase](#integração-com-o-supabase)
- [🔐 Entrar e sair](#entrar-e-sair)
- [🌗 Tema claro e escuro](#tema-claro-e-escuro)
- [⚡ Performance](#performance)
- [🔘 A marca "R + PP"](#a-marca-r--pp)
- [🔧 Camada de dados](#camada-de-dados)
- [🛡️ Segurança](#segurança)
- [🚧 Whitelist de acesso](#whitelist-de-acesso)
- [📁 Estrutura do projeto](#estrutura-do-projeto)
- [🧪 Rodando localmente](#rodando-localmente)
- [📝 Licença](#licença)

---

<a id="o-que-tem-no-site"></a>

## ✨ O que tem no site

| Página | O que é |
|--------|---------|
| 🏠 **Início** (`index.html`) | Sorteio de um "encontro" (romântico, comida, passeio ou música), menu, foto de perfil e login |
| 🧰 **Ferramentas** (`pages/ferramentas.html`) | Launcher com a **Calculadora**, o **Bloco de Notas**, o **Estúdio de Fotos**, o **Calendário**, o **Conversor de Arquivos** e o **Editor de PDF** — cada uma abre sua própria tela |
| 🖼️ **Estúdio de Fotos** (`pages/estudio-fotos.html`) | Editar foto (recorte, ajustes, filtros, texto e elementos) e criar colagem — tudo no navegador, sem enviar nada para a internet |
| 📅 **Calendário** (`pages/calendario.html`) | Compromissos por categoria em visualizações de **mês, semana, dia e próximos**, com os **feriados do Brasil** (BrasilAPI) |
| 🔄 **Conversor de Arquivos** (`pages/conversor-arquivos.html`) | Converte imagens, áudio, vídeo, documentos (DOCX, PDF, TXT, HTML, Markdown), planilhas, ZIP e Base64 — **100% no navegador**, sem enviar arquivos para servidores |
| 📑 **Editor de PDF** (`pages/editor-pdf.html`) | Organiza, gira, exclui, reordena, divide e junta PDFs com miniaturas reais — **100% em memória no navegador**, sem enviar nem salvar arquivos |
| 🛡️ **Administração** (`pages/admin.html`) | Área **só para contas admin**: gerencia os **tipos de encontro**, os **encontros** e os **poemas** |
| 💌 **Poemas** (`pages/poemas.html`) | Galáxia animada com os poemas e as frases finais — tema claro e escuro |
| 📜 **Histórico** (`pages/historico.html`) | Encontros já marcados e a lista de pendentes, por usuário |
| 💭 **Sobre** (`pages/sobre.html`) | A história do projeto |
| 🔑 **Login** (`pages/login.html`) | Entrar com Google (OAuth) ou e-mail e senha |

Recursos em destaque:

- ✅ **Sem build**: HTML, CSS e JavaScript puros — é só publicar
- 🧰 **Launcher de apps**: cada ferramenta é um ícone individual que abre sua própria tela
- 🌗 **Tema claro/escuro/automático** aplicado em todas as páginas, sem "flash"
- 🔐 **Whitelist de e-mails** com bloqueio real no banco (RLS + trigger)
- ⚡ **Carregamento instantâneo** na página de Poemas (cache local + revalidação em segundo plano)
- 🛡️ **CSP restrita**, SRI no CDN, escape de HTML e validação de upload
- 📱 **Responsivo**, testado em desktop e celular, com acessibilidade 100/100

---

<a id="ferramentas"></a>

## 🧰 Ferramentas

A aba **Ferramentas** (`pages/ferramentas.html`) funciona como um *launcher*: cada
ferramenta tem o **seu próprio ícone** e abre a **sua própria tela**, em vez de
ficar tudo empilhado na mesma página.

### Os aplicativos

| Ícone | App | O que faz |
|-------|-----|-----------|
| 🧮 | **Calculadora** | Cálculos com `+ − × ÷`, parênteses, porcentagem (`200 + 10%` = 220), inversão de sinal (`±`) e histórico visual da expressão. Funciona pelo mouse **e** pelo teclado. Não usa rede nem salva nada. |
| 📝 | **Bloco de Notas** | Notas pessoais com título e conteúdo, salvamento automático, busca, exclusão com confirmação em dois passos e contador no ícone. |
| 🖼️ | **Estúdio de Fotos** | Duas áreas: **Editar foto** (recorte, rotação, ajustes, filtros, texto e elementos) e **Criar colagem** (modelos, reordenar, enquadramento). Exporta PNG/JPEG — veja a [seção própria](#estudio-de-fotos). |
| 📅 | **Calendário** | Compromissos com título, data, horários/dia inteiro, descrição, categoria e cor. Quatro visualizações (mês, semana, dia, próximos), mini-calendário, filtros por categoria e feriados do Brasil — veja a [seção própria](#calendário). |
| 🔄 | **Conversor de Arquivos** | Imagens, áudio, vídeo, documentos (incluindo DOCX↔PDF), planilhas, ZIP e Base64, com busca, favoritos e processamento local — veja a [seção própria](#conversor-de-arquivos). |
| 📑 | **Editor de PDF** | Organiza páginas com miniaturas reais (seleção, rotação, reordenação, exclusão, desfazer/refazer), divide em páginas escolhidas, intervalos ou uma por arquivo e junta vários PDFs — veja a [seção própria](#editor-de-pdf). |

### Como o Bloco de Notas salva

| Momento | O que acontece |
|---------|----------------|
| Você digita | A nota é gravada **1 segundo depois** (debounce de 700 ms) |
| Você **sai do campo** (blur) | Grava na hora, sem esperar o debounce |
| Você troca de nota | A nota atual é salva **antes** da troca (nada se perde) |
| Você sai da aba / fecha a página | Tenta gravar a edição pendente |
| `Ctrl + S` ou botão **Salvar** | Grava na hora e confirma com "Salvo ✓" |

Cada nota tem a **própria** flag de "não salva" — trocar de nota no meio de uma
gravação não perde nenhum caractere.

### Avisos de salvamento

| Indicador | Onde aparece | Quando |
|-----------|--------------|--------|
| **⟳ Salvando…** | Rodapé do editor | Enquanto a gravação está em andamento (com spinner) |
| **✓ Salvo 12:34** / **✓ Salvo na sua conta 12:34** | Rodapé do editor | Gravação concluída (verde, com check) |
| **✓ Nota salva (só neste navegador)** | Barra do app (canto superior direito) | Confirmação na hora ao sair do campo, apertar **Salvar** ou trocar de nota |
| **! Não foi possível salvar** | Rodapé do editor + barra do app | A gravação falhou (a edição fica pendente para tentar de novo) |

> O rodapé do editor é uma região `role="status"`: leitores de tela anunciam
> "Salvo…" a cada gravação. O aviso da barra do app é apenas visual
> (`aria-hidden`) e some sozinho depois de ~3 segundos.
> Durante a digitação (salvamento automático) o aviso **não** aparece — só o
> rodapé muda, para não atrapalhar enquanto se escreve.

### Como navegar

| Ação | Resultado |
|------|-----------|
| Clicar no ícone do app | Abre a tela do app (a URL ganha `#calculadora` ou `#notas`) |
| Botão **← Ferramentas** / tecla `Esc` | Volta para a tela do lançador |
| Botão **voltar do navegador** | Também volta para o lançador |
| Abrir `Ferramentas.html#notas` | Entra direto no Bloco de Notas (link compartilhável) |

### Detalhes técnicos

| Item | Detalhe |
|------|---------|
| `JS/ferramentas.js` | Launcher (hash + `history.pushState`), calculadora (parser próprio, **sem `eval()`**) e bloco de notas |
| `CSS/ferramentas.css` | Ícones em gradiente, layout responsivo, estados do indicador de salvamento e `prefers-reduced-motion` |
| Parser da calculadora | Tokenizador + avaliador próprio: aceita `+ − × ÷ %` e `( )`, respeita precedência e protege a divisão por zero |
| Persistência das notas | Tabela `notas` no Supabase (por `user_id`) ou `localStorage.notasEncontros` como fallback, com aviso visível na tela |
| Salvamento das notas | Debounce de 700 ms + gravação no blur, na troca de nota e ao sair da aba; cada nota tem flag própria de "não salva" |
| Acessibilidade | Foco gerenciado na troca de tela, `aria-live` no visor da calculadora, navegação completa por teclado e Lighthouse 100/100/100 |

> 💡 O Bloco de Notas precisa da tabela `notas` no Supabase para salvar na nuvem.
> Rode [`supabase/notas.sql`](supabase/notas.sql) — sem ela, as notas continuam
> funcionando, mas ficam **só neste navegador** (com o aviso na tela).

---

<a id="estudio-de-fotos"></a>

## 🖼️ Estúdio de Fotos

O **Estúdio de Fotos** (`pages/estudio-fotos.html`) é o terceiro app do launcher de
Ferramentas. São **duas áreas** separadas por abas — **Editar foto** e **Criar
colagem** —, com a mesma identidade visual do site (tema claro/escuro, painéis
discretos e detalhes em rosa).

> 🔒 Tudo é processado **no seu navegador** (Canvas): nenhuma imagem é enviada
> para um servidor, nem para o Supabase. Fechar a aba apaga tudo.

### Área 1 — Editar foto

| Grupo | O que tem |
|-------|-----------|
| **Importar** | Escolher do dispositivo ou **arrastar e soltar** na tela, com prévia, botões **Trocar** e **Remover** |
| **Recortar** | Proporções `Livre`, `1:1`, `4:3`, `3:4`, `3:2`, `16:9` e `9:16`, giro em 90° e alças para arrastar/redimensionar |
| **Ajustar** | Brilho, contraste, saturação, temperatura e nitidez — cada um com *slider* + valor e **Redefinir** |
| **Filtros** | 10 presets com nome e pré-visualização (Original, Suave, Quente, Frio, Sépia, Preto e branco, Vibrante, Filme, Noir, Doce) |
| **Texto** | Conteúdo, tamanho, cor e alinhamento — a posição muda arrastando no canvas ou com as setas do teclado |
| **Elementos** | Formas (retângulo, elipse e triângulo), adesivos e moldura da foto, com mover, redimensionar e remover |
| **Zoom** | `+` / `−` / **Ajustar** e botão **👁 Antes / Depois** para comparar com o original |

Ações sempre visíveis: **Desfazer**, **Refazer**, **Restaurar o original**,
**Cancelar alterações** e **Baixar**.

### Área 2 — Criar colagem

| Grupo | O que tem |
|-------|-----------|
| **Fotos** | Adicionar várias de uma vez, lista com nome, ↑/⇄ para trocar a ordem, **Substituir** e **Remover** |
| **Modelos** | 8 arranjos: Duas, 3 faixas, 3 colunas, Grade 4, Grade 6, Grande em cima, Grande à esquerda e 1 + 3 |
| **Enquadramento** | Clicar em um espaço dá zoom e arraste da foto dentro dele, com *slider* de zoom |
| **Aparência** | Espaçamento, cantos arredondados e cor de fundo (6 opções prontas ou cor personalizada) |
| **Limpeza** | **Limpar** pede confirmação antes de descartar a colagem |

> O botão **Baixar** só é liberado com **pelo menos 2 fotos** — e o aviso na tela
> explica o que falta.

### Exportação

| Opção | Valores |
|-------|---------|
| Formato | **PNG** (sem perdas) ou **JPEG** (arquivo menor) |
| Qualidade | 40% a 100% (só no JPEG) |
| Tamanho | 1080, 2048 ou 4096 px no maior lado (a colagem é sempre quadrada) |

O nome do arquivo sai no padrão `estudio-foto-AAAA-MM-DD.png` /
`colagem-AAAA-MM-DD.png`, e qualquer falha aparece como aviso compreensível
(formato inválido, imagem grande demais, falta de fotos, erro ao exportar).

### Navegação e atalhos

| Ação | Resultado |
|------|-----------|
| Botão **← Meus aplicativos** | Volta para `Ferramentas.html` (mesmo padrão dos outros apps) |
| `Ctrl + Z` / `Ctrl + Y` (`Ctrl + Shift + Z`) | Desfazer / refazer |
| Arrastar uma imagem para a tela | Importa (dropzone) |
| Trocar de foto / limpar com alterações | Pede **confirmação** antes de descartar |

### Responsivo (duas experiências)

| | Desktop (≥ 900 px) | Celular (< 900 px) |
|--|--------------------|--------------------|
| Layout | Foto no centro, **painel lateral fixo** (sticky) com as abas de ferramenta | Imagem em primeiro plano, **gaveta de baixo** com fundo escurecido |
| Ações | Barra de ações completa ao lado do painel | **Barra inferior fixa** com desfazer/refazer/restaurar/cancelar + Ferramentas/Baixar |
| Botões | Tamanho normal | Maiores, área de toque ≥ 44 px |

### Detalhes técnicos

| Item | Detalhe |
|------|---------|
| `JS/estudio-comum.js` | Utilitários compartilhados: histórico (desfazer/refazer), leitura de imagem, download, toasts e diálogo de confirmação |
| `JS/estudio-editar.js` | Pipeline da edição: cache rotacionado, recorte não destructivo, ajustes via `ctx.filter`, nitidez por convolução e exportação limitada a 4096 px |
| `JS/estudio-colagem.js` | Modelos normalizados (0–1), enquadramento por foto, arraste, reordenação e exportação quadrada |
| `JS/estudio-fotos.js` | Controlador: abas, drag-and-drop, diálogos, atalhos, gaveta mobile, `beforeunload` e integração com marca/tema |
| `CSS/estudio-fotos.css` | Identidade, sheets, barra inferior, dropzone, `prefers-reduced-motion` e os dois layouts |
| Privacidade | Sem cadastro, sem pagamento e **sem upload**: nada sai do dispositivo |
| Acessibilidade | Rótulos em todos os controles, foco visível, `role="status"` nos avisos, foco preso nos diálogos (Escape fecha) e **Lighthouse 100/100** |
| Limites | Até **24 fotos** na colagem, imagens de até 30 MB; recorte/ajustes são aplicados no momento do download |

---

<a id="calendário"></a>

## 📅 Calendário

O **Calendário** (`pages/calendario.html`) é o quarto app do launcher de
Ferramentas: compromissos pessoais + feriados públicos, com a mesma identidade
visual do site (tema claro/escuro, painéis discretos e detalhes em rosa).

### O que dá para fazer

| Área | O que tem |
|------|-----------|
| **Navegação** | **Hoje**, período anterior/próximo, seletor de **mês** e de **ano** — o período atual é anunciado em `role="status"` |
| **Visualizações** | **Mês** (grade), **Semana** (7 colunas), **Dia** (linha das 24 horas) e **Próximos** (lista a partir de hoje), em abas com navegação por setas |
| **Selecionar data** | Clique/toque num dia (grade ou mini-calendário); o dia de hoje fica destacado e a data selecionada recebe `aria-current="date"` |
| **Criar rápido** | Botão **＋** no canto do dia, espaço vazio de um dia, horário vazio da vista Dia e o botão **Novo compromisso** (barra inferior no celular) |
| **Editar / excluir** | Toque num compromisso → formulário com **Excluir** e confirmação em dois passos (**Cancelar** sempre disponível) |
| **Filtros** | Categorias com contador (Pessoal, Trabalho, Saúde, Família, Estudos, Outros), mostrar/ocultar feriados e feriados **nacionais ou por UF** |
| **Preferências** | Filtros escolhidos ficam salvos no navegador (`calendarioPreferencias`) |

> 🚫 **Sem recorrência e sem lembretes**: a interface não promete nada que o
> banco não guarde. Repetição semanal/mensal e alertas ficam de fora de
> propósito.

### Como os compromissos são salvos

| Momento | O que acontece |
|---------|----------------|
| Abrir o app | Lê os compromissos da sua conta (Supabase, tabela `eventos`) |
| Salvar / excluir | Grava **na sua conta** — cada usuário só enxerga as próprias linhas (RLS) |
| Supabase indisponível | Cai para `localStorage.eventosCalendario` e **mostra o aviso** na tela: *"⚠️ Salvo só neste navegador (não foi possível gravar no Supabase)"* |
| Recarregar a página | Os compromissos continuam lá (nuvem ou localStorage, conforme acima) |

Validação: título obrigatório (até 140), data obrigatória e, fora de "dia
inteiro", **fim não pode ser anterior ao início** (mensagem em `role="alert"`).

> 💡 Precisa da tabela `eventos` no Supabase para salvar na nuvem. Rode
> [`supabase/calendario.sql`](supabase/calendario.sql) — sem ela, o app continua
> funcionando, mas fica **só neste navegador** (com o aviso na tela).

### Feriados (origem e comportamento)

| Item | Detalhe |
|------|---------|
| Origem | `GET https://brasilapi.com.br/api/feriados/v1/{ano}` (UF opcional em `?uf=XX`) |
| Quando carrega | Ao abrir e **a cada troca de ano**; a UF opcional dispara nova consulta |
| Cache | Por ano (+ UF) em `localStorage.feriadosBrasilApi`, com TTL de 12 h e deduplicação por `data + nome` |
| Falha / lentidão | Timeout de 9 s, **mensagem discreta + botão "Tentar de novo"**; o calendário segue funcionando e um cache antigo (se existir) é usado |
| Visual | Borda/rosa vazada e etiqueta "Feriado nacional / estadual · UF" — **diferente** dos compromissos, que têm cor sólida da categoria |
| **Nunca** | Feriados **não** são gravados como eventos do usuário: ficam só no cache do navegador |

A `connect-src` da CSP da página inclui `https://brasilapi.com.br`.

### Responsivo (duas experiências)

| Desktop (≥ 900 px) | Celular (< 900 px) |
|--------------------|--------------------|
| Barra lateral fixa com mini-calendário e filtros + área principal ampla | Painel vira **gaveta** de baixo (aberta pelo botão **🔧 Filtros**) |
| Semana em 7 colunas | Semana empilhada em 7 blocos, sem rolagem horizontal |
| Botão **Novo compromisso** na barra | **Barra inferior** com **Filtros** + **Novo compromisso** (52 px, fácil com uma mão) |

### Detalhes técnicos

| Item | Detalhe |
|------|---------|
| `JS/calendario-comum.js` | Datas ISO sem armadilhas de fuso, `Intl` em pt-BR, fuso `America/Sao_Paulo`, categorias, ordenação, filtro e validação |
| `JS/calendario-feriados.js` | BrasilAPI + cache por ano/UF, deduplicação, `AbortController` com timeout e fallback para cache |
| `JS/calendario.js` | Controlador: estado, navegação, 4 visualizações, CRUD, filtros, gaveta mobile, pilha de diálogos com foco preso |
| `CSS/calendario.css` | Grade, linha do tempo, chips, gaveta, toast, `prefers-reduced-motion` e os dois layouts |
| Fuso | `America/Sao_Paulo` como padrão na formatação — sem sobrescrever a preferência já salva pela conta |
| Teclado | Setas/`Home`/`End`/`PageUp`/`PageDown` nas grades (roving tabindex), `Esc` fecha diálogos e gaveta, foco visível em tudo |
| Acessibilidade | `role="tablist"`/`tabpanel`, `caption` oculta na tabela, rótulos em todos os campos, `role="alert"` nos erros e **Lighthouse 100/100** |

---

<a id="conversor-de-arquivos"></a>

## 🔄 Conversor de Arquivos

O **Conversor de Arquivos** (`pages/conversor-arquivos.html`) é o quinto app do
launcher de Ferramentas. Ele reúne várias ferramentas de conversão em um só
lugar, com **busca**, **filtros por categoria**, **favoritas** e **mais usadas** —
e processa tudo **localmente no navegador**.

### Privacidade (regra principal)

- **Nenhum arquivo sai do dispositivo**: não há upload, API de conversão nem
  serviço de terceiros. O nome, o conteúdo e os metadados do arquivo ficam na
  memória da página (`Blob`/`Uint8Array`); o original nunca é alterado.
- **Nada é persistido**: arquivos não vão para `localStorage`, `IndexedDB`,
  cookies, cache ou banco de dados. As URLs `blob:` geradas para visualizar e
  baixar o resultado são revogadas.
- O `localStorage` guarda **somente** os IDs das ferramentas favoritas
  (`conversorFavoritos`) e a contagem de uso para "Mais usadas"
  (`conversorPreferencias`). Nunca guarda arquivos, nomes ou conteúdo.
- As bibliotecas de conversão ficam no próprio site (`lib/conversor/`), com
  **carregamento sob demanda** apenas quando a ferramenta precisa delas. A CSP da
  página permite `wasm-unsafe-eval` e `worker-src blob:` (FFmpeg.wasm/PDF.js),
  mas **nenhum host externo de conversão**.
- A conversão funciona offline depois de carregada a página e pode ser
  conferida no console: `__conversorDebug.relatorioRede()` mostra as chamadas e
  os recursos carregados durante a última conversão (`semChamadasDeRede` e
  `semRecursosExternos`).

### Conversões suportadas

O catálogo só mostra o que está implementado; a saída AVIF aparece apenas nos
navegadores capazes de codificá-la (o Chromium atual não codifica AVIF via
canvas, então lá as saídas são PNG/JPEG/WebP/BMP/GIF).

| Categoria | Entrada | Saídas | Observações |
|-----------|---------|--------|-------------|
| 🖼️ **Imagens** | PNG, JPEG/JPG, WebP, AVIF, BMP, GIF, SVG | PNG, JPEG, WebP, BMP, GIF (AVIF quando o navegador codifica) | Redimensionamento proporcional, qualidade, fundo branco para JPEG/BMP, SVG rasterizado (sem carregar fontes/imagens externas), GIF estático (1º quadro na entrada) |
| 🎵 **Áudio** | WAV, MP3, OGG, FLAC, M4A/AAC (decodificação nativa do navegador) | MP3, WAV | Bitrate e canais configuráveis; WAV PCM 16 bits; o navegador precisa suportar decodificar a entrada |
| 🎬 **Vídeo** | MP4, WebM, MOV, AVI, MKV | MP4 (H.264/AAC), WebM (VP8/Vorbis), MP3 (extração de áudio) | FFmpeg.wasm local (~31 MB, sob demanda), qualidade, barra indeterminada honesta, cancelamento imediato |
| 📄 **Documentos** | TXT, HTML, Markdown, DOCX, PDF | TXT, HTML, Markdown, DOCX, PDF | DOCX→PDF via Mammoth + html2canvas + jsPDF; PDF→TXT/DOCX via PDF.js (texto); PDF protegido por senha ou sem texto mostra erro claro; PDF pesado/complexo pode perder layout |
| 📊 **Planilhas** | CSV, XLSX, ODS, JSON, HTML | CSV, XLSX, ODS, JSON, HTML | CSV com delimitador e codificação (UTF-8/Windows-1252) ajustáveis, BOM opcional; JSON em lista de objetos ou lista de listas; fórmulas não são recalculadas |
| 🗜️ **Compactação** | Vários arquivos → ZIP; ZIP → arquivos | ZIP criado/extraído | Níveis 0–9; nomes sanitizados (sem `..`, caminhos absolutos ou separadores), duplicados renomeados; nada é executado |
| ✨ **Outros** | Texto → Base64; Base64 → texto | `.txt` | Codificação UTF-8; Base64 inválido ou binário não-UTF-8 gera mensagem clara |

### Como usar

1. **Escolha a conversão** no catálogo (busca por nome, formato, categoria ou
   apelido, ignorando maiúsculas e acentos) ou use os filtros de categoria.
2. **Arraste o arquivo** para a área de seleção ou clique para escolher. O app
   mostra nome, formato, tamanho e valida o conteúdo pelos magic bytes antes de
   converter.
3. **Escolha a saída e as opções** (formato de saída, qualidade, bitrate,
   redimensionamento, delimitador, codificação etc.). Só aparecem opções válidas
   para a conversão escolhida, junto com os avisos de perda.
4. **Converta** acompanhando o progresso (determinado quando o motor informa
   etapas reais; indeterminado no vídeo/FFmpeg). É possível **cancelar** no meio:
   o worker é encerrado e o original fica intacto.
5. **Baixe o resultado** com nome e extensão coerentes, ou clique em
   **Converter outro arquivo** para recomeçar sem recarregar a página.

Ações extras: **favoritar** uma ferramenta (estrela; fica na seção "Favoritas" no
topo e no botão da tela de conversão), **Mais usadas** (top 6 por contagem de
uso), **Voltar** (`Ferramentas.html`) e alternância de **tema claro/escuro**.
No celular, o layout vira coluna única com alvos grandes e sem rolagem
horizontal.

### Limites e avisos

| Categoria | Limite por arquivo/tarefa |
|-----------|---------------------------|
| Imagem | 30 MB e 50 megapixels |
| Áudio | 40 MB e 10 minutos |
| Vídeo | 150 MB |
| Documento | 50 MB (PDF: até 500 páginas para extração de texto) |
| Planilha | 50 MB |
| Outros (Base64) | 10 MB |
| Criar ZIP | 50 arquivos, 200 MB no total |
| Extrair ZIP | 100 MB compactado, 300 MB descompactado, 2000 arquivos |

Os limites e os avisos de perda aparecem na interface antes de converter
(metadados não são copiados em imagens, formatos com perda, GIF estático,
texto de PDF não pesquisável em PDFs montados com html2canvas etc.).

### Bibliotecas locais (`lib/conversor/`)

| Biblioteca | Uso | Tamanho aprox. | Licença |
|------------|-----|----------------|---------|
| `fflate.js` | ZIP (criar/extrair) e pacotes OOXML | 33 KB | MIT |
| `gifenc.global.js` | Codificação GIF | 9 KB | MIT |
| `lame.min.js` | Codificação MP3 | 152 KB | LGPL |
| `pdf.min.js` + `pdf.worker.min.js` | Leitura de PDF (texto) | 1,4 MB | Apache-2.0 |
| `mammoth.browser.min.js` | Leitura de DOCX | 627 KB | BSD-2-Clause |
| `jspdf.umd.min.js` | Geração de PDF | 356 KB | MIT |
| `html2canvas.min.js` | Renderização HTML para PDF | 194 KB | MIT |
| `marked.min.js` | Markdown → HTML | 35 KB | MIT |
| `turndown.js` | HTML → Markdown | 26 KB | MIT |
| `xlsx.full.min.js` | Leitura/escrita de planilhas (SheetJS) | 861 KB | Apache-2.0 |
| `ffmpeg-core.js` + `ffmpeg-core.wasm` | Vídeo (FFmpeg.wasm single-thread) | 31 MB | build oficial `@ffmpeg/core` (GPL/LGPL conforme build) |

Os textos de licença estão em `lib/conversor/LICENSES/`. Nenhuma biblioteca é
carregada de CDN: todas são servidas pelo próprio site e só sob demanda.

### Detalhes técnicos

| Arquivo | Papel |
|---------|-------|
| `JS/conversor-catalogo.js` | Fonte única do catálogo (ferramentas, formatos, opções, avisos, limites, recursos, busca) |
| `JS/conversor-validacao.js` | Magic bytes, limites, texto, nomes, ZIP, carregamento de imagem e respostas de erro amigáveis |
| `JS/conversor-rede.js` | Monitor de rede durante a conversão (`relatorioRede`) |
| `JS/conversor-recurso.js` | Carregamento sob demanda das libs e detecção de capacidades (ex.: AVIF) |
| `JS/conversor-trabalho.js` | Cliente de worker por tarefa; cancelamento via `AbortSignal` encerra o worker |
| `JS/conversor-worker.js` | Worker: imagem (canvas/GIF), ZIP, planilha, áudio (Web Audio + LAME), vídeo (FFmpeg.wasm) |
| `JS/conversor-imagem.js` | Imagem via canvas/Bitmap (inclusive SVG) e geração de saídas |
| `JS/conversor-audio.js` | Decodificação nativa e exportação MP3/WAV |
| `JS/conversor-video.js` | FFmpeg.wasm (single-thread) com logs reais e mapeamento de erros |
| `JS/conversor-planilha.js` | CSV/XLSX/ODS/JSON/HTML (SheetJS + fflate) |
| `JS/conversor-zip.js` | Criar e extrair ZIP com sanitização de caminhos |
| `JS/conversor-texto.js` | TXT/HTML/MD/DOCX/PDF e Base64 |
| `JS/conversor.js` | Controlador: catálogo, busca, favoritos, tela de conversão, histórico e `__conversorDebug` |
| `CSS/conversor-arquivos.css` | Tema do app (claro/escuro), grade por categoria, estados, responsivo até 640 px e `prefers-reduced-motion` |

Acessibilidade: busca rotulada, filtros com contadores, `role="status"` para
anúncios, `role="alert"` nos erros, `role="progressbar"` com valores/indeterminado,
foco visível, dropzone operável por teclado e navegação por hash
(`#/docx-para-pdf` etc.). O botão **Voltar** leva a `Ferramentas.html`.

---

<a id="editor-de-pdf"></a>

## 📑 Editor de PDF

O **Editor e Organizador de PDF** (`pages/editor-pdf.html`) é o sexto app do
launcher de Ferramentas. Ele abre um ou mais PDFs e permite **reordenar, girar,
excluir, dividir e juntar páginas** com miniaturas reais, tudo no navegador.

### Privacidade (regra principal)

- **Nenhum arquivo sai do dispositivo.** O PDF inteiro, as páginas, as
  miniaturas, os nomes e os resultados ficam apenas na memória do navegador
  durante a sessão. Não há upload, Supabase, API, analytics nem telemetria.
- **Nada é gravado em armazenamento persistente.** O app não usa
  `localStorage`, `sessionStorage`, IndexedDB, cookies ou Cache Storage para
  guardar PDFs, páginas, nomes ou resultados. Recarregar ou fechar a página
  descarta a sessão — por isso o aviso visível pede para **baixar o resultado
  antes de sair**.
- A CSP da página não permite scripts, estilos, fontes ou conexões externas:
  `default-src 'self'`, `script-src 'self'`, `worker-src 'self' blob:`,
  `style-src 'self'`, `img-src 'self' data: blob:`, `connect-src 'self' blob:`,
  `object-src 'none'`. As bibliotecas são servidas pelo próprio site.
- O carregamento das bibliotecas de PDF acontece **sob demanda** a partir de
  `lib/pdf-editor/` e `lib/conversor/`; o worker do PDF.js roda a partir de um
  blob local.

### O que dá para fazer

| Ação | Como funciona |
|------|---------------|
| **Abrir PDFs** | Botão **Escolher PDFs**, botões **Adicionar PDFs** ou arrastando arquivos para qualquer lugar da página (o overlay indica quando soltar). Vários arquivos por vez são aceitos. |
| **Ver páginas** | Miniaturas reais geradas pelo PDF.js sob demanda (só as visíveis são renderizadas), com número da página, indicação de origem quando a ordem mudou e selo de rotação. |
| **Selecionar** | Clique/toque na miniatura (funciona como botão de alternância com `aria-pressed`) ou use **Selecionar todas** / **Limpar seleção**. Cada documento tem a própria seleção. |
| **Girar** | Botões **Girar ↺** / **Girar ↻** giram em 90° as páginas selecionadas; cada miniatura também tem os próprios botões de giro. A rotação fica salva por página e entra no PDF gerado. |
| **Reordenar** | Arraste e solte uma miniatura (indicador de “antes/depois” em rosa) ou use os botões **Mover ↑** / **Mover ↓**, tanto os da barra para as selecionadas quanto os de cada página. O histórico guarda até 40 alterações por documento. |
| **Excluir** | Botão **Excluir** (selecionadas) ou lixeira de cada página. Sempre pede confirmação em um diálogo acessível; excluir todas as páginas é bloqueado com mensagem clara. |
| **Desfazer / Refazer / Descartar** | **Desfazer** e **Refazer** percorrem o histórico do documento ativo; **Descartar alterações** (com confirmação) volta o documento ao PDF original, mantendo o arquivo do dispositivo intacto. |
| **Dividir** | No painel lateral, escolha entre **Páginas escolhidas** (um PDF com as páginas informadas), **Intervalos de páginas** (um PDF por intervalo) ou **Uma página por arquivo** (um PDF por página). A prévia ao vivo mostra o plano antes de gerar. |
| **Juntar PDFs** | Na aba **Juntar PDFs**, os documentos entram na ordem da lista; use ↑/↓ para reordenar e a lixeira para remover da sessão. O PDF final incorpora as edições feitas no organizador (rotações, exclusões e ordem das páginas). |
| **Baixar** | **Baixar PDF** gera uma nova cópia editada do documento ativo. **Juntar e baixar PDF** gera o PDF unido. Divisões com vários arquivos geram um **ZIP local** (fflate) e o painel de resultado lista cada arquivo para baixar individualmente. |
| **Buscar ações** | O campo **Buscar ações** filtra e destaca os controles reais (girar, mover, excluir, selecionar, dividir, juntar, baixar, adicionar, remover, desfazer, refazer, descartar) e permite executar a ação pelo teclado. |

### Resultado e downloads

- O painel **Resultado** é compartilhado entre as abas e lista os arquivos
  gerados: botão principal **Baixar ZIP** (quando há vários arquivos) ou
  **Baixar PDF**, além de um botão **Baixar** por arquivo e o tamanho de cada um.
- Se o documento ou a ordem mudar depois de gerar o resultado, o painel recebe
  o selo **Desatualizado** e o aviso pede para gerar novamente — o download
  sempre usa os bytes guardados da geração atual.
- Nomes de saída são seguros e únicos (ex.: `documento-editado.pdf`,
  `documento-dividido.zip`, `documento-pagina-01.pdf`) e nunca sobrescrevem o
  arquivo original.
- Os downloads usam `Blob` + `URL.createObjectURL` local, revogada depois.

### Limites e avisos

| Limite | Valor |
|--------|-------|
| Tamanho por PDF | 80 MB |
| Páginas por PDF | 500 |
| PDFs por sessão | 25 |
| Histórico por documento | 40 alterações (desfazer/refazer) |
| Cache de miniaturas | 400 imagens JPEG em memória (LRU) |

- Arquivos sem extensão/magic bytes `%PDF-` são rejeitados com mensagem clara;
  PDFs protegidos por senha, corrompidos ou com páginas fora do intervalo
  informado também mostram erro amigável sem travar a sessão.
- A validação aceita listas como `1, 3, 5-7`. Em **Páginas escolhidas**,
  páginas repetidas são unidas sem duplicar; em **Intervalos de páginas**, cada
  trecho informado gera um PDF. Páginas fora do total são apontadas no erro.

### Computador e celular

| Recurso | Computador | Celular (≤ 860 px) |
|---------|------------|--------------------|
| Layout | Grade ampla de miniaturas + painel lateral com documento e divisão | Uma coluna, miniaturas em grade compacta (2 colunas; 1 em telas ≤ 360 px) sem rolagem horizontal |
| Ações de página | Barra com grupos **Páginas selecionadas** e **Histórico e ajustes** | Ações frequentes visíveis + botão **Mais ações**, que abre um painel inferior com histórico/descartar; backdrop e `Esc` fecham |
| Seleção e movimento | Clique, arrastar e soltar, botões de ação | Toque para selecionar, botões grandes de girar/mover/excluir e botões ↑/↓ por página (não depende de arrastar) |
| Abas | **Organizar páginas** e **Juntar PDFs** com setas Home/End | Mesmas abas, com quebra de linha e alvos de toque de 44 px |

### Acessibilidade

- HTML semântico: `<main>`, `<header>`, `<section>` com `aria-labelledby`,
  abas `role="tablist"/"tab"/"tabpanel"`, grupos `role="group"`, listas `<ol>`
  e `<ul>`, `<form>` com rótulos associados.
- Diálogo de confirmação com `role="alertdialog"`, foco preso enquanto aberto,
  `inert` no restante da página, foco inicial em **Cancelar** e retorno do foco
  ao elemento de origem.
- Foco visível (`:focus-visible`), anúncios em `role="status"` / `aria-live`,
  erros em `role="alert"`, progresso com `role="progressbar"` e
  `aria-valuenow`/`aria-valuetext`.
- A busca de ações funciona só pelo teclado: digite, `↓` entra nos resultados,
  `↑/↓/Home/End` navegam, `Enter` executa, `Esc` limpa e devolve o foco ao campo.
- Operações longas desabilitam os controles e mostram progresso real; nenhuma
  ação depende apenas de cor (há selos, ícones e texto).

### Bibliotecas locais

| Arquivo | Uso | Licença |
|---------|-----|---------|
| `lib/pdf-editor/pdf-lib.min.js` | Reordenar, girar, excluir, dividir e juntar páginas (leitura e gravação do PDF) | MIT — texto em `lib/pdf-editor/LICENSES/pdf-lib.txt` |
| `lib/conversor/pdf.min.js` + `pdf.worker.min.js` | Validação, contagem de páginas e miniaturas (PDF.js) | Apache-2.0 — texto em `lib/conversor/LICENSES/` |
| `lib/conversor/fflate.js` | Compactação ZIP local das divisões com vários arquivos | MIT — texto em `lib/conversor/LICENSES/` |

### Detalhes técnicos

| Arquivo | Papel |
|---------|-------|
| `pages/editor-pdf.html` | Estrutura da página e CSP restrita |
| `CSS/editor-pdf.css` | Tema escuro marrom/preto com detalhes rosa, tokens próprios, grade de miniaturas, painel inferior móvel e `prefers-reduced-motion` |
| `JS/editor-pdf-estado.js` | Estado da sessão (documentos, seleção, histórico limitado, divisão, nomes seguros) — sem DOM |
| `JS/editor-pdf-pdf.js` | Operações de PDF: carregar/validar, miniaturas com cache LRU, gerar editado, dividir, juntar, criar ZIP e liberar memória |
| `JS/editor-pdf.js` | Controlador da interface: renderização, seleção, rotação, arrastar/soltar, diálogos, busca de ações, abas, painel móvel, progresso e downloads |

O estado de cada documento é `{ id, nome, tamanho, bytes, totalOriginal,
dimensoes, paginas: [{ id, indiceOriginal, rotacao }], selecao, historico,
futuro }`; o estado global guarda `documentos`, `ativoId`, `aba` e `resultado`.
Cada alteração empilha um instantâneo no histórico do documento (limite 40) e
os bytes originais ficam intactos em memória. Ao remover um documento ou fechar
a página, os recursos do PDF.js e os bytes são liberados.

---

<a id="área-de-administração"></a>

## 🛡️ Área de administração

A aba **Administração** (`pages/admin.html`) é um launcher (igual às Ferramentas)
com **3 aplicativos**. Ela só existe para contas **admin** — para os demais,
o item some do menu e a página mostra "Acesso restrito".

| Ícone | App | O que faz |
|-------|-----|-----------|
| 🧩 | **Tipos de Encontro** | Cria os "climas" do site (Romântico, Comida, Músicas…) e escolhe **quais campos** cada tipo usa |
| 💌 | **Encontros** | Adiciona/exclui os encontros — o formulário mostra **só os campos do tipo escolhido** |
| 🌌 | **Poemas** | Adiciona/exclui os poemas (um verso por linha) + a frase final |

### Como o USER vira ADMIN

| Camada | Onde | O que faz |
|--------|------|-----------|
| 1. UX | `JS/admin-guard.js` | Lê o papel do usuário (`public.is_admin()`) e esconde o item do menu / bloqueia a página |
| 2. **Segurança real** | RLS no banco | Policies de escrita em `encontros`, `poemas` e `encontro_tipos` exigem `public.is_admin()` — quem não é admin **não consegue gravar**, nem forçando a URL |
| 3. Quem promove | `supabase/admin.sql` | `update public.allowed_users set papel = 'admin' where email = '...'` (só via SQL Editor) |

### Campos por tipo (a "mágica" dos tipos)

Cada **Tipo de Encontro** guarda, em `encontro_tipos.campos`, quais campos os
encontros dele usam. O formulário do app **Encontros** mostra e esconde os
campos sozinho:

| Tipo | Duração | Custo | Link | Texto do link |
|------|:------:|:-----:|:----:|:------------:|
| Romântico | ✅ | ✅ | — | — |
| Comida | ✅ | ✅ | — | — |
| Um lugar para ir | ✅ | ✅ | — | — |
| Músicas | ✅ | — | ✅ | ✅ |
| **Tipo novo** | ✅ | ✅ | ✅ | ✅ (todos liberados) |

> ✨ Ao criar um **tipo novo**, **todos** os campos ficam liberados. A partir
> daí os encontros daquele tipo usam a configuração salva — e o admin pode
> mudar os campos depois em **Tipos de Encontro → Editar**.

### Atalho: criar o tipo junto com o encontro

No app **Encontros** o combobox tem a opção **“➕ Criar um tipo novo…”**:
você escreve o nome, todos os campos aparecem e o tipo é criado (com todos os
campos) no mesmo salvamento.

### Categorias novas aparecem no site

O `index.html` é **estático**, mas os botões de filtro são gerados a partir dos
encontros que existem no banco: quando o admin cria um encontro de um tipo
novo, o botão da categoria aparece automaticamente na tela inicial (sem
rebuild, sem editar HTML).

### Avisos e segurança na tela

| Recurso | Detalhe |
|---------|---------|
| Aviso de sucesso | Selo **✓** na barra do app (some sozinho em ~3s) + status `role="status"` no rodapé do formulário |
| Aviso de erro | Mensagem clara: erro de validação, ou "Permissão negada: sua conta não é administradora" |
| Exclusão | Em **dois passos** ("Excluir" → "Tem certeza?") — vale para encontros, tipos e poemas |
| Sem fallback silencioso | Diferente do `data.js`, aqui **não existe** fallback para `localStorage`: se o banco recusar, o admin vê o erro |

### Arquivos da área admin

| Arquivo | Responsabilidade |
|---------|------------------|
| `pages/admin.html` | Tela (lançador + 3 apps) |
| `CSS/admin.css` | Formulários, listas, avisos e os gradientes dos ícones |
| `JS/admin.js` | Lançador, formulários, regras de campo por tipo e avisos |
| `JS/admin-data.js` | Acesso ao Supabase (encontros, tipos e poemas) + tradução de erros |
| `JS/admin-guard.js` | `ehAdmin()` / `validarAcessoAdmin()` (leem o papel do usuário) |
| `supabase/admin.sql` | `papel` na whitelist, `is_admin()`, tabela `encontro_tipos` e as policies |

> ⚠️ **Para usar a área admin é preciso rodar o SQL** (o item do menu só
> aparece para quem tem `papel = 'admin'` no banco):
> [`supabase/admin.sql`](supabase/admin.sql) — é **idempotente**, pode rodar
> quantas vezes quiser.

---

<a id="deploy-no-github-pages"></a>

## 🚀 Deploy no GitHub Pages

O site é **100% estático** e roda direto no GitHub Pages.

1. Faça push para a branch `main`
2. Em **Settings → Pages**, escolha *Deploy from a branch* → `main` → `/ (root)`
3. Acesse em: <https://leandromachado-tec.github.io/PortoSeguro/>

> 💡 **Cache-busting:** todos os assets e imports internos dos módulos usam `?v=N`
> (hoje `?v=20`). Ao alterar um CSS/JS, **aumente o número** em todos os HTMLs e
> nos imports para forçar a recarga nos navegadores.

---

<a id="integração-com-o-supabase"></a>

## ☁️ Integração com o Supabase

O projeto usa o Supabase para:

| Recurso | Onde fica |
|---------|-----------|
| 📦 **Dados** (encontros e poemas) | Tabelas `encontros` e `poemas` (leitura pública) |
| 🗂️ **Estado do usuário** (histórico e pendentes) | Tabelas `historico` e `pendentes`, por `user_id` |
| 📝 **Notas** (Bloco de Notas) | Tabela `notas`, por `user_id` |
| 📅 **Compromissos** (Calendário) | Tabela `eventos`, por `user_id` (os feriados **não** vão para o banco) |
| 🖼️ **Foto de perfil** | Bucket `profile-photos` + tabela `perfil` |
| 🔑 **Autenticação** | Google (OAuth) e e-mail/senha |

### 1️⃣ Criar o projeto

1. Acesse <https://supabase.com> e crie um projeto
2. Anote a **Project URL** e a **anon public key** (Settings → API)

### 2️⃣ Executar os SQLs

No **SQL Editor** do painel, execute **na ordem**:

| Ordem | Arquivo | O que faz |
|-------|---------|-----------|
| 1º | [`supabase/whitelist.sql`](supabase/whitelist.sql) | Tabela `allowed_users`, função `is_email_allowed()`, RLS, seed dos e-mails, policies restritivas e trigger em `auth.users` |
| 2º | [`supabase/hardening.sql`](supabase/hardening.sql) | `GRANT`s por role, bucket `profile-photos`, policies de posse no Storage e policies restritivas de `user_id` |
| 3º | [`supabase/notas.sql`](supabase/notas.sql) | Tabela `notas` do Bloco de Notas (RLS, posse + whitelist, trigger de `atualizado_em`) |
| 4º | [`supabase/calendario.sql`](supabase/calendario.sql) | Tabela `eventos` do Calendário (RLS, posse + whitelist, constraints de data/horário, trigger de `atualizado_em`) |
| 5º | [`supabase/admin.sql`](supabase/admin.sql) | Papéis `user`/`admin`, função `is_admin()`, tabela `encontro_tipos` e policies de escrita **só para admin** |
| — | [`supabase/VERIFICACAO.sql`](supabase/VERIFICACAO.sql) | Auditoria **read-only**: confere tabelas, policies, bucket, triggers e a whitelist |

> ⚠️ **No `whitelist.sql`, o seed dos e-mails vem ANTES do trigger.** Se inverter,
> o trigger bloqueia o próprio seed e ninguém entra.
> Troque os e-mails de exemplo pelos reais no bloco de seed (passo 5 do SQL).

### 3️⃣ Storage (foto de perfil)

O `hardening.sql` já cria o bucket `profile-photos` (público, 5 MB, só imagens).
Para conferir manualmente: **Storage → Buckets → profile-photos**.

Policies esperadas (4, todas com checagem de posse):

| Política | Operação | Regra |
|----------|----------|-------|
| `fotos_perfil_select` | SELECT | `true` (bucket público) |
| `fotos_perfil_insert` | INSERT | `auth.uid() = (storage.foldername(name))[1]::uuid` |
| `fotos_perfil_update` | UPDATE | idem (com `WITH CHECK`) |
| `fotos_perfil_delete` | DELETE | idem |

### 4️⃣ Login com Google

1. **Authentication → Providers → Google**
2. Ative *Enable Google provider*
3. Cadastre o Client ID e o Secret do Google Cloud Console
4. Em **Redirect URLs**, adicione `https://SEU_PROJECT_REF.supabase.co/auth/v1/callback`
5. No Google Cloud Console, adicione a URL do site em *Authorized JavaScript origins*

### 5️⃣ Login com e-mail e senha

1. **Authentication → Providers → Email** → ative *Enable Email provider*
2. Em **Redirect URLs**, adicione a URL do site:
   - `https://leandromachado-tec.github.io/PortoSeguro/pages/login.html`
   - `http://localhost:8000/pages/login.html` (desenvolvimento)
3. (Opcional) Desative *Confirm email* para criar contas sem confirmar

> O botão **"Entrar com Google"** funciona mesmo sem o provider de e-mail ativado.
> O link **"Esqueci minha senha"** manda um e-mail de recuperação que volta para
> a própria tela de login.

### 6️⃣ Configurar o front-end

Edite [`JS/supabase-config.js`](JS/supabase-config.js):

```javascript
export const SUPABASE_CONFIG = {
    url: 'https://SEU_PROJECT_REF.supabase.co',
    anonKey: 'SUA_ANON_KEY_AQUI',
    storageBucket: 'profile-photos',
    whitelist: {
        habilitada: true,
        tabela: 'allowed_users',
        emailsEmergencia: [],   // liberação local temporária
        mensagem: 'Acesso não autorizado: este e-mail não está na lista de permitidos.'
    }
};
```

### 7️⃣ Atualizar a CSP nos HTMLs

Nos 7 arquivos HTML, ajuste a meta tag `Content-Security-Policy`:

```html
<meta http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self'; img-src 'self' data: https://SEU_PROJECT_REF.supabase.co; connect-src 'self' https://SEU_PROJECT_REF.supabase.co wss://SEU_PROJECT_REF.supabase.co; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';">
```

Substitua `SEU_PROJECT_REF` pelo reference do seu projeto (ex.: `abcdefghijklmnop`).

> ⚠️ Sem `unsafe-inline`: por isso **não existe `style=""` inline** no código —
> os estilos vêm do CSS ou são aplicados via CSSOM.

---

<a id="entrar-e-sair"></a>

## 🔐 Entrar e sair

O menu principal fica organizado em duas partes, com um separador:

| # | Item | Vai para |
|---|------|----------|
| 1 | 📷 **Foto de perfil** | Abre um **modal** com as duas opções (ver abaixo) |
| 2 | 📜 **Histórico/Pendentes** | `pages/historico.html` |
| 3 | 🌌 **Poemas** | `pages/poemas.html` |
| 4 | 🧰 **Ferramentas** | `pages/ferramentas.html` |
| 5 | 🛡️ **Administração** | `pages/admin.html` — **só aparece para contas admin** |
| 6 | 🌹 **Sobre** | `pages/sobre.html` |
| — | *separador* | |
| 7 | 🔑 **Entrar** / 🚪 **Sair** | `pages/login.html` ou encerra a sessão |

O menu principal alterna sozinho conforme a sessão do Supabase:

| Estado | Item exibido | Comportamento |
|--------|--------------|---------------|
| Deslogado | **🔑 Entrar** | Abre `pages/login.html` (Google ou e-mail/senha) |
| Logado | **🚪 Sair** | Encerra a sessão (`signOut`) e volta a mostrar "Entrar" |

Quando logado, aparece também uma faixa com o nome/e-mail do usuário logo acima
do rodapé do menu (`#user-info`).

### Modal de foto de perfil

As duas ações de foto **não ficam jogadas no menu**: o item "📷 Foto de perfil"
abre um diálogo próprio com elas.

| Item do modal | Efeito |
|---------------|--------|
| 📷 **Adicionar foto de perfil** | Abre o seletor de arquivos (só `image/*`, até 5 MB) e salva no Supabase Storage + tabela `perfil` |
| ✨ **Usar foto padrão** | Apaga a foto salva e restaura a marca "R + PP" |

Detalhes do diálogo (`#photo-modal`):

| Recurso | Detalhe |
|---------|---------|
| Semântica | `role="dialog"`, `aria-modal="true"`, `aria-labelledby="photo-modal-title"` |
| Foco | Abre no botão de fechar; **trap de foco** (Tab/Shift+Tab); ao fechar, o foco volta para o item do menu |
| Teclado | `Esc` fecha o modal — o menu continua aberto atrás dele |
| Mouse | Clicar no fundo (fora do cartão) ou no **X** fecha o modal |
| Leitor de tela | Com o modal aberto, o menu fica `inert` + `aria-hidden="true"` (o foco não escapa do diálogo) |
| Scroll | A página não rola por trás (menu ou modal abertos) |

| Arquivo | Responsabilidade |
|---------|------------------|
| `JS/script.js` | `atualizarUIAuth()` (mostra/oculta os itens) e `handleLogout()` |
| `JS/script.js` | `abrirModalFoto()`, `fecharModalFoto()` e `handleModalFotoKeydown()` (trap de foco) |
| `JS/data.js` | `obterUsuario()` (leitura local, sem travar a página) e `fazerLogout()` |
| `CSS/style.css` | `.menu-item[hidden]` (o atributo `hidden` vence o `display: flex`), `.menu-separator` e as classes `.photo-modal*` |

---

<a id="tema-claro-e-escuro"></a>

## 🌗 Tema claro e escuro

Três modos, controlados pelo botão ☀️/🌙 no topo:

| Modo | Comportamento |
|------|---------------|
| `auto` (padrão) | Segue a preferência do sistema operacional |
| `claro` | Força o tema claro |
| `escuro` | Força o tema escuro |

A escolha fica no `localStorage` (chave `porto-tema`) e vale para **todas** as
páginas, sem "flash" de tema incorreto ao carregar.

| Camada | Detalhe |
|--------|---------|
| `JS/theme.js` | Script clássico no `<head>`: aplica o tema **antes** da renderização |
| `CSS/style.css` | Tokens claros e escuros **explícitos** (sem depender de `light-dark()`, que não existe em Android WebView antigo nem no Safari < 17.5) |
| `data-theme` | O JS escreve **sempre** o tema **efetivo** (`claro`/`escuro`); `data-theme-mode` guarda a escolha do usuário |
| `CSS/Poemas.css` | A página de Poemas tem identidade própria ("galáxia"): no claro vira uma versão diurna (céu lavanda + cards de vidro) |

Correções que já estão no código:

- **Ícone do sol redesenhado** — o path antigo desenhava os raios como arcos preenchidos e eles apareciam como manchas irregulares. Agora sol e lua são **em traço**, com o mesmo peso visual.
- O ícone mostra sempre a **próxima ação** (no claro, a lua; no escuro, o sol) e o `aria-label` acompanha o estado.
- Escolher "claro" com o celular no modo escuro **funciona igual** em qualquer navegador.

---

<a id="performance"></a>

## ⚡ Performance

A página de Poemas tinha dois gargalos **separados** — e só ela sofria com os
dois (as outras não têm a galáxia animada).

### 1️⃣ Abertura lenta (esperava a rede)

- Os poemas só eram buscados **depois** da checagem de sessão/whitelist
  (2 idas ao Supabase em sequência) e a consulta ao banco levava ~1 s em 4G.
- O SDK `supabase-js` (~120 KB) vinha do CDN **sem `defer`**, bloqueando a
  renderização da página inteira até o download terminar.

**Como foi resolvido**

| Mudança | Efeito |
|---------|--------|
| `listarPoemas()` virou *stale-while-revalidate*: devolve na hora o cache do `localStorage` (ou o `assets/data/poemas.json`, 3 KB) e revalida com o Supabase **em segundo plano** (`aoMudarPoemas()` atualiza a tela se mudar) | Poems na tela em ~290 ms, sem esperar a rede |
| `JS/Poemas.js` carrega os poemas **em paralelo** com a whitelist (os poemas são públicos; a proteção dos dados pessoais fica no RLS) | Elimina o round-trip encadeado |
| `defer` no script do CDN nas 6 páginas | HTML/CSS aparece na hora |

### 2️⃣ Rolagem travada (custo de GPU)

| Antes | Custo |
|-------|-------|
| `filter: blur(62px)` em 3 nebulosas de até **72vmax** (≈ 840 px num celular) | Repintava a tela inteira a cada quadro |
| `mix-blend-mode: screen` nessas nebulosas | Desabilita o isolamento de camadas |
| `backdrop-filter: blur(16px)` no painel e `blur(14px)` em **cada card**, por cima de um fundo animado | O backdrop era recalculado a cada quadro |
| Animação com `scale()` | Obrigava a re-rasterizar o desfoque inteiro |

**Como foi resolvido**

- Desfoques, `mix-blend-mode` e `backdrop-filter` removidos — o visual continua
  o mesmo, só que sem o custo (os gradientes já são suaves sozinhos)
- Animação só com `translate` (amortecida pelo compositor) + `will-change` nas
  camadas animadas
- `content-visibility: auto` nos cards → cartas fora da tela não são desenhadas

### 📊 Resultado medido

| Métrica | Antes | Depois |
|---------|-------|--------|
| FCP | 192 ms | **44 ms** |
| Poemas na tela | ~1.200 ms | **~290 ms** (1ª visita) / **~85 ms** (2ª visita) |
| Long tasks | — | **0** |
| Lighthouse (7 páginas) | 100 / 100 / 100 | **100 / 100 / 100** |

---

<a id="a-marca-r--pp"></a>

## 🔘 A marca "R + PP"

O círculo vermelho com **R + PP** (canto superior esquerdo) é **idêntico** em
todas as páginas: index, ferramentas, histórico, poemas, sobre e login.

| Recurso | Detalhe |
|---------|---------|
| Visual | 47×47 px, fonte Georgia 13 px itálico, borda arredondada, tokens `--brand-mark-bg` / `--brand-mark-fg` |
| Foto de perfil | Quando existe uma foto salva (Supabase ou `localStorage.profilePhoto`), ela substitui o texto "R + PP" em **todas** as telas |
| Sincronização | Alterar a foto em uma aba atualiza as outras em tempo real (evento `storage`) |

| Arquivo | Responsabilidade |
|---------|------------------|
| `JS/brand.js` | `aplicarFotoPerfilNaMarca()`, `restaurarMarcaPadrao()`, `carregarMarcaComFoto()` e `observarMarcaCompartilhada()` |
| Todas as páginas | Chamam `carregarMarcaComFoto()` ao iniciar |
| `CSS/style.css` | Tokens da marca (independentes do tema visual de cada página) |

---

<a id="camada-de-dados"></a>

## 🔧 Camada de dados (`JS/data.js`)

`data.js` abstrai a origem dos dados:

| Funcionalidade | Supabase (configurado + logado) | Fallback (localStorage / JSON) |
|----------------|----------------------------------|--------------------------------|
| Encontros / Poemas | PostgreSQL (público) | `assets/data/encontros.json`, `assets/data/poemas.json` |
| Histórico | Tabela `historico` (por `user_id`) | `localStorage.historicoEncontros` |
| Pendentes | Tabela `pendentes` (por `user_id`) | `localStorage.pendentesEncontros` |
| Notas | Tabela `notas` (por `user_id`) | `localStorage.notasEncontros` |
| Compromissos | Tabela `eventos` (por `user_id`) | `localStorage.eventosCalendario` |
| Foto de perfil | Supabase Storage + tabela `perfil` | `localStorage.profilePhoto` (data URL) |
| Auth | Supabase Auth (Google + e-mail/senha) | Não disponível |

**Migração automática** — ao fazer login, os dados do `localStorage` são migrados
para o Supabase.

**Fallback visível** — se o app estiver logado, mas o Supabase recusar a gravação
(ex.: privilégio ou RLS), o site **avisa na tela**:

> ⚠️ Salvo só neste navegador (não foi possível gravar no Supabase)

Assim nenhum dado se perde silenciosamente: o aviso aparece em vez de um
`console.warn`.

---

<a id="segurança"></a>

## 🛡️ Segurança

### 🔒 No banco (a barreira real — o front-end pode ser contornado)

| Proteção | Onde | Efeito |
|----------|------|--------|
| RLS em todas as tabelas | `historico`, `pendentes`, `perfil`, `notas`, `eventos` | O usuário só vê/gerencia as próprias linhas (`user_id = auth.uid()`) |
| `GRANT`s por role | `anon` / `authenticated` | `anon` só lê `encontros`/`poemas`; `authenticated` tem DML nas tabelas pessoais — a **RLS** é quem filtra as linhas |
| Papel `user` x `admin` | `allowed_users.papel` + `public.is_admin()` | Só o admin grava em `encontros`, `poemas` e `encontro_tipos` — **no banco**, não no front |
| Policies de escrita do admin | `encontros`, `poemas`, `encontro_tipos` | `INSERT`/`UPDATE`/`DELETE` exigem `public.is_admin()`; `anon` não tem nenhuma permissão de escrita |
| Policy `RESTRICTIVE` de posse | `historico`, `pendentes`, `perfil`, `notas`, `eventos` | Defense in depth: mesmo que uma policy permissiva frouxa surja, ninguém toca em dados alheios |
| Policy `RESTRICTIVE` da whitelist | `historico`, `pendentes`, `perfil`, `notas`, `eventos` | E-mail fora da lista não lê nem grava nada |
| Trigger `BEFORE INSERT` | `auth.users` | Recusa a criação de contas fora da whitelist (inclusive Google OAuth no 1º login) |
| Tabela `allowed_users` | RLS + `revoke` | Leitura só da própria linha; escrita só via `service_role` |
| Bucket `profile-photos` | `storage.objects` | Limite de 5 MB, só imagens **no servidor**; escrita só na pasta do próprio `uid` |

SQLs: [`whitelist.sql`](supabase/whitelist.sql) (whitelist),
[`hardening.sql`](supabase/hardening.sql) (grants + bucket + posse),
[`notas.sql`](supabase/notas.sql) (tabela do Bloco de Notas),
[`calendario.sql`](supabase/calendario.sql) (tabela `eventos` do Calendário) e
[`admin.sql`](supabase/admin.sql) (papel `admin` + tabela `encontro_tipos` +
policies de escrita).
Diagnóstico: [`VERIFICACAO.sql`](supabase/VERIFICACAO.sql).

### 🛡️ No front-end (camada de UX — não é a segurança real)

| Recurso | Detalhe |
|---------|---------|
| `JS/auth-guard.js` | Valida a whitelist após o OAuth e em todas as páginas protegidas; sessão não autorizada → `signOut()` + redirect + aviso |
| `JS/admin-guard.js` | Lê o papel do usuário (`public.is_admin()`) e esconde o item "Administração" do menu / bloqueia `pages/admin.html` (é só UX — a segurança real está na RLS) |
| `JS/security.js` | Anti-clickjacking: a página se recusa a ficar dentro de `<iframe>` (`frame-ancestors` via `<meta>` é ignorado pelo navegador) |
| CSP restrita | `script-src 'self' https://cdn.jsdelivr.net` (sem `unsafe-inline`), `style-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` |
| SRI no CDN | `supabase-js@2.120.0` fixado com `integrity="sha256-..."` + `crossorigin="anonymous"` + `referrerpolicy="no-referrer"` |
| `escapeHtml()` | Todo dado do usuário renderizado com escape (histórico, poemas, cards) |
| `sanitizarUrlExterno()` | Links externos passam por allowlist de esquema (`http`/`https`); `javascript:`, `data:`, `file:` viram `#` |
| Validação de upload | Só `image/*`, até 5 MB, com MIME e tamanho conferidos no cliente **e** no Storage |
| `rel="noopener noreferrer"` | Links com `target="_blank"` não dão acesso a `window.opener` |
| Sem `style=""` inline | Estilos vêm de CSS ou CSSOM — compatível com a CSP sem `unsafe-inline` |

> ℹ️ A `anon key` é pública por projeto (é o desenho do Supabase); quem protege
> os dados são as RLS + trigger + policies de Storage. A `service_role` **nunca**
> aparece no front-end.

---

<a id="whitelist-de-acesso"></a>

## 🚧 Whitelist de acesso

Só os e-mails cadastrados na tabela `allowed_users` do Supabase podem entrar no
sistema — vale para o **Google OAuth** e para o login por **e-mail/senha**.

### Arquitetura (3 camadas de proteção)

| Camada | Onde | O que faz |
|--------|------|-----------|
| 1. UX | `JS/auth-guard.js` | Valida o e-mail logo após o OAuth retornar; se não estiver autorizado, chama `signOut()`, redireciona para `pages/login.html?erro=acesso_negado` e mostra "Acesso não autorizado / E-mail não permitido" |
| 2. **Segurança real** | RLS no banco | Policy `AS RESTRICTIVE` em `historico`, `pendentes`, `perfil`, `notas` e `eventos`: é combinada com **AND** nas policies existentes, então uma sessão fora da whitelist não lê nem grava nada (as policies originais são preservadas) |
| 3. Prevenção | Trigger em `auth.users` | `BEFORE INSERT` recusa a criação de contas fora da lista — corta o problema na raiz (o Google cria o usuário no 1º login) |

Além disso, `JS/data.js` só usa o Supabase para usuários autorizados
(`usuarioComAcesso()`); caso contrário cai no fallback local (`localStorage`).

### Como ativar

1. Abra o SQL Editor: <https://supabase.com/dashboard/project/tahnsujhnsephjulkauy/sql>
2. Execute `supabase/whitelist.sql` (ou `supabase/hardening.sql` em seguida)
3. **Troque os e-mails de exemplo pelos reais** no bloco de seed (passo 5 do SQL).
   Inclua as contas `@gmail.com` específicas que devem ter acesso.
4. Rode o seed **antes** do trigger, senão ninguém consegue entrar.

> ⚠️ Enquanto a tabela `allowed_users` não existir, o front-end falha **fechado**
> (ninguém entra) e mostra um aviso no console. Para uma liberação temporária,
> use `SUPABASE_CONFIG.whitelist.emailsEmergencia` em `JS/supabase-config.js`.

### Configuração no front-end

```javascript
whitelist: {
    habilitada: true,          // liga/desliga a checagem no cliente
    tabela: 'allowed_users',    // tabela com os e-mails autorizados
    emailsEmergencia: [],       // liberação local (só enquanto a tabela não existir)
    mensagem: 'Acesso não autorizado: este e-mail não está na lista de permitidos.'
}
```

### Nota sobre o trigger

O trigger só age em **INSERTS**. Usuários que já existiam em `auth.users`
continuam existindo, mas ficam sem acesso aos dados (camada 2) e são deslogados
pelo front-end (camada 1). Para remover um acesso:

```sql
update public.allowed_users set ativo = false where email = 'email@exemplo.com';
```

---

<a id="estrutura-do-projeto"></a>

## 📁 Estrutura do projeto
```text
PortoSeguro/
├── index.html              # Página principal
├── assets/
│   ├── css/
│   │   ├── base/
│   │   │   └── style.css     # Estilos base (+ tokens claro/escuro)
│   │   └── apps/
│   │       ├── admin.css     # Estilos da área de administração
│   │       ├── calendario.css # Estilos do Calendário
│   │       ├── conversor-arquivos.css # Estilos do Conversor de Arquivos
│   │       ├── editor-pdf.css # Estilos do Editor de PDF (tema escuro próprio)
│   │       ├── estudio-fotos.css # Estilos do Estúdeo de Fotos
│   │       ├── ferramentas.css # Estilos do launcher de apps
│   │       ├── historico.css # Estilos do histórico
│   │       ├── login.css     # Estilos da tela de login
│   │       ├── poemas.css    # Estilos dos poemas (galáxia)
│   │       └── sobre.css     # Estilos da página sobre
│   ├── js/
│   │   ├── core/
│   │   │   ├── auth-guard.js      # Whitelist de e-mails (valida o acesso)
│   │   │   ├── admin-guard.js     # Papel user x admin (esconde/bloqueia a área admin)
│   │   │   ├── brand.js           # Marca "R + PP" compartilhada + foto de perfil
│   │   │   ├── data.js            # Camada de abstração de dados
│   │   │   ├── security.js        # Anti-clickjacking (frame-buster)
│   │   │   ├── supabase-config.js # Configuração do Supabase
│   │   │   └── theme.js           # Gerenciador de tema claro/escuro
│   │   └── apps/
│   │       ├── admin.js             # Área admin: tipos, encontros e poemas
│   │       ├── admin-data.js        # Acesso ao Supabase da área admin (sem fallback local)
│   │       ├── calendario.js        # Calendário: controlador (visualizações, CRUD, filtros)
│   │       ├── calendario-comum.js  # Calendário: datas pt-BR, fuso, categorias, validação
│   │       ├── calendario-feriados.js # Calendário: BrasilAPI + cache por ano/UF
│   │       ├── conversor.js         # Conversor: controlador (catálogo, busca, favoritos, conversão)
│   │       ├── conversor-audio.js   # Conversor: motor de áudio
│   │       ├── conversor-catalogo.js # Conversor: catálogo, formatos, opções, limites, avisos
│   │       ├── conversor-imagem.js  # Conversor: motor de imagens
│   │       ├── conversor-planilha.js # Conversor: motor de planilhas
│   │       ├── conversor-rede.js    # Conversor: monitor de rede (relatorioRede)
│   │       ├── conversor-recurso.js # Conversor: carregamento local sob demanda e capacidades
│   │       ├── conversor-texto.js   # Conversor: documentos (TXT/HTML/MD/DOCX/PDF) e Base64
│   │       ├── conversor-validacao.js # Conversor: magic bytes, limites, nomes, ZIP, imagens
│   │       ├── conversor-video.js   # Conversor: motor de vídeo (FFmpeg.wasm)
│   │       ├── conversor-worker.js  # Conversor: worker (imagem, ZIP, planilha, áudio, vídeo)
│   │       ├── conversor-zip.js     # Conversor: motor de ZIP
│   │       ├── editor-pdf.js        # Editor de PDF: controlador da interface
│   │       ├── editor-pdf-estado.js # Editor de PDF: estado, seleção, histório e divisão
│   │       ├── editor-pdf-pdf.js    # Editor de PDF: carga, miniaturas, PDFs e ZIP locais
│   │       ├── estudio-colagem.js   # Estúdeo: área "Criar colagem"
│   │       ├── estudio-comum.js     # Utilitários do Estúdeo (histórico, imagem, download)
│   │       ├── estudio-editar.js    # Estúdeo: área "Editar foto"
│   │       ├── estudio-fotos.js     # Estúdeo: controlador (abas, diálogos, atalhos)
│   │       ├── ferramentas.js       # Launcher + calculadora + bloco de notas
│   │       ├── ferramentas-extra.js # 9 ferramentas extras (moedas, unidades, porcentagem, etc.)
│   │       ├── historico.js         # Lógica do histórico/pendentes
│   │       ├── login.js             # Lógica da tela de login (Supabase Auth)
│   │       ├── poemas.js            # Lógica dos poemas
│   │       ├── script.js            # Lógica principal (sorteio, menu, foto)
│   │       └── sobre.js             # Lógica da página sobre
│   ├── data/
│   │       ├── encontros.json   # 45 encontros locais (fallback)
│   │       └── poemas.json      # Poemas locais (fallback instantâneo)
│   └── lib/
│       ├── conversor/       # Bibliotecas locais do Conversor (fflate, gifenc, lamejs,
│       │   │   │                    # PDF.js, Mammoth, jsPDF, html2canvas, marked, turndown,
│       │   │   │                    # SheetJS, FFmpeg.wasm core) + LICENSES/
│       └── pdf-editor/      # pdf-lib 1.17.1 (MIT) + LICENSES/pdf-lib.txt do Editor de PDF
├── pages/
│   ├── admin.html           # Área admin (tipos + encontros e poemas)
│   ├── calendario.html      # Calendário (compromissos + feriados do Brasil)
│   ├── conversor-arquivos.html # Conversor de Arquivos (100% local no navegador)
│   ├── editor-pdf.html      # Editor e Organizador de PDF (100% local, em memória)
│   ├── estudio-fotos.html   # Estúdeo de Fotos (editar foto + criar colagem)
│   ├── ferramentas.html     # Launcher de apps (calculadora + notas + estúdeo + calendário + conversor + editor de PDF)
│   ├── historico.html       # Página de histórico/pendentes
│   ├── login.html           # Tela de login (Google + E-mail/Senha)
│   ├── poemas.html          # Página de poemas
│   └── sobre.html           # Página sobre
├── supabase/
│   ├── admin.sql            # Papel admin + tipos de encontro + policies de escrita
│   ├── calendario.sql       # Tabela `eventos` (Calendário)
│   ├── hardening.sql        # Grants + bucket de fotos + policies de posse
│   ├── notas.sql            # Tabela `notas` (Bloco de Notas)
│   ├── whitelist.sql        # SQL da whitelist (tabela, RLS, trigger)
│   └── VERIFICACAO.sql      # Query read-only de auditoria das policies
├── tests/                   # Scripts de teste automatizados (CDP/Edge)
├── .gitignore              # Exclui .venv, node_modules, logs, .env
├── README.md               # Este arquivo
└── LICENSE
```

---

<a id="rodando-localmente"></a>

## 🧪 Rodando localmente

Como usa ES Modules (`type="module"`), precisa de um servidor HTTP local:

```bash
# Python 3
python -m http.server 8000

# Node.js
npx serve .

# PHP
php -S localhost:8000
```

Depois acesse <http://localhost:8000>.

> ⚠️ Abrir o `index.html` direto com `file://` **não funciona** (os módulos são
> bloqueados pelo navegador).

---

<a id="licença"></a>

## 📝 Licença

[MIT](LICENSE) — veja o arquivo `LICENSE`.

---

<div align="center">

Feito com amor para a minha Rosa Azul ❤️
**— PP**

</div>
