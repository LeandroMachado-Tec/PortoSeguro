# 🌹 Porto Seguro

Um site especial para guardar nossos momentos, poemas e memórias.

---

## 📑 Sumário

- [O que tem no site](#o-que-tem-no-site)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Rodando localmente](#rodando-localmente)
- [Deploy no GitHub Pages](#deploy-no-github-pages)
- [Licença](#licença)

---

## ✨ O que tem no site

| Página | O que é |
|--------|---------|
| `index.html` | Sorteio de um encontro (romântico, comida, passeio ou música) |
| `pages/musica.html` | Player de músicas com vídeo incorporado do YouTube e controles próprios |
| `pages/ferramentas.html` | Launcher com Calculadora, Bloco de Notas e 9 ferramentas extras |
| `pages/estudio-fotos.html` | Editar foto e criar colagem (100% local) |
| `pages/calendario.html` | Compromissos + feriados do Brasil |
| `pages/conversor-arquivos.html` | Conversor de arquivos (100% local) |
| `pages/editor-pdf.html` | Editor e organizador de PDF (100% local) |
| `pages/admin.html` | Área admin (tipos, encontros e poemas) |
| `pages/historico.html` | Histórico e pendentes |
| `pages/poemas.html` | Galáxia de poemas |
| `pages/sobre.html` | Sobre o projeto |
| `pages/login.html` | Login (Google ou e-mail/senha) |

As músicas abrem o player interno (`pages/musica.html`), que usa a YouTube IFrame Player API oficial: o vídeo é reproduzido pelo próprio YouTube, com controles personalizados, estados de carregamento/erro e fundo ajustável pelas variáveis em `assets/css/apps/musica.css`.

---

## 📁 Estrutura do projeto

```
PortoSeguro/
├── index.html              # Página principal
├── assets/
│   ├── css/
│   │   ├── base/           # Estilos base + tokens de tema
│   │   └── apps/           # CSS por aplicação
│   ├── js/
│   │   ├── core/           # Código compartilhado (tema, auth, data...)
│   │   └── apps/           # Lógica por aplicação
│   ├── data/               # Dados locais (JSON)
│   └── lib/                # Bibliotecas locais (conversor, pdf-editor)
├── pages/                  # Páginas HTML
├── supabase/               # SQLs do banco
└── README.md
```

---

## 🚀 Rodando localmente

Como usa ES Modules (`type="module"`), precisa de um servidor HTTP local:

```bash
# Python 3
python -m http.server 8000

# Node.js
npx serve .

# PHP
php -S localhost:8000
```

Acesse <http://localhost:8000>.

> Abrir o `index.html` direto com `file://` **não funciona** (os módulos são bloqueados pelo navegador).

---

## ☁️ Deploy no GitHub Pages

Basta publicar os arquivos na branch `main`. O GitHub Pages serve a raiz do repositório.

---

## 📄 Licença

MIT — veja o arquivo [LICENSE](LICENSE).

---

Feito com amor para a minha Rosa Azul ❤️  
**– PP**
