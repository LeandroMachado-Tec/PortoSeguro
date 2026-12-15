# Porto Seguro 🌹

Um site especial para guardar nossos momentos, poemas e memórias.

---

## 🚀 Deploy no GitHub Pages

O site é 100% estático (HTML/CSS/JS puro) e funciona direto no GitHub Pages.

1. Push para a branch `main`
2. Em Settings > Pages, selecione "Deploy from a branch" > `main` > `/ (root)`
3. Acesse em: `https://leandromachado-tec.github.io/PortoSeguro/`

---

## ☁️ Integração com Supabase (Opcional)

O projeto suporta Supabase para:
- **Dados**: Encontros e Poemas no PostgreSQL
- **Estado do usuário**: Histórico e Pendentes por usuário autenticado
- **Foto de perfil**: Supabase Storage
- **Autenticação**: Login com Google (OAuth) e E-mail/Senha (`UTILS/Login.html`)

### 1. Criar projeto no Supabase

1. Acesse https://supabase.com e crie um projeto
2. Anote a **Project URL** e a **anon public key** (Settings > API)

### 2. Executar o Schema SQL

No painel do Supabase, vá em **SQL Editor** e execute o conteúdo de `supabase/schema.sql`.

Isso criará:
- Tabelas: `encontros`, `poemas`, `historico`, `pendentes`, `perfil`
- Row Level Security (RLS) habilitado em todas
- Policies para isolar dados por usuário
- Triggers para `updated_at` automático
- Seed com 45 encontros e 2 poemas

### 3. Configurar Storage para fotos

1. Vá em **Storage** > **Create bucket**
2. Nome: `profile-photos`
3. Marque "Public bucket" se quiser URLs públicas diretas
4. Em **Policies**, adicione:
   - `INSERT`: `auth.uid() = (storage.foldername(name))[1]::uuid`
   - `SELECT`: `true` (público) ou `auth.uid() = (storage.foldername(name))[1]::uuid` (privado)
   - `UPDATE/DELETE`: `auth.uid() = (storage.foldername(name))[1]::uuid`

### 4. Configurar Autenticação Google

1. Em **Authentication** > **Providers** > **Google**
2. Ative "Enable Google provider"
3. Adicione Client ID e Secret do Google Cloud Console
4. Em **Redirect URLs**, adicione: `https://SEU_PROJECT_REF.supabase.co/auth/v1/callback`
5. No Google Cloud Console, adicione a URL do seu site (GitHub Pages) em "Authorized JavaScript origins"

### 4.1. Configurar Autenticação por E-mail (para a tela de login)

A tela `UTILS/Login.html` permite entrar com **e-mail e senha**. Para isso:

1. Em **Authentication** > **Providers** > **Email**
2. Ative "Enable Email provider"
3. Em **Redirect URLs**, adicione a URL do seu site, por exemplo:
   - `https://leandromachado-tec.github.io/PortoSeguro/UTILS/Login.html`
   - `http://localhost:8000/UTILS/Login.html` (para desenvolvimento)
4. (Opcional) Desative "Confirm email" para criar contas sem confirmar o e-mail

Observações:
- O botão **"Entrar com Google"** funciona mesmo sem o provider de E-mail ativado.
- O link **"Esqueci minha senha"** envia um e-mail de recuperação que volta para
  a própria tela de login, onde o usuário define a nova senha.
- Se o usuário já estiver logado ao abrir a tela, ele é redirecionado ao site.

### 5. Configurar o projeto

Edite `JS/supabase-config.js` e substitua:

```javascript
export const SUPABASE_CONFIG = {
    url: 'https://SEU_PROJECT_REF.supabase.co',
    anonKey: 'SUA_ANON_KEY_AQUI',
    storageBucket: 'profile-photos'
};
```

### 6. Atualizar CSP nos HTMLs

Em todos os 5 arquivos HTML (`index.html`, `UTILS/historico.html`, `UTILS/Poemas.html`, `UTILS/Sobre.html`, `UTILS/Login.html`), atualize a meta tag CSP:

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://SEU_PROJECT_REF.supabase.co; connect-src 'self' https://leandromachado-tec.github.io https://SEU_PROJECT_REF.supabase.co wss://SEU_PROJECT_REF.supabase.co;">
```

Substitua `SEU_PROJECT_REF` pelo reference do seu projeto (ex: `abcdefghijklmnop`).

---

## 📁 Estrutura do Projeto

```
PortoSeguro/
├── index.html              # Página principal
├── CSS/
│   ├── style.css           # Estilos base (+ tokens claro/escuro)
│   ├── historico.css       # Estilos do histórico
│   ├── Poemas.css          # Estilos dos poemas
│   ├── Sobre.css           # Estilos da página sobre
│   └── login.css           # Estilos da tela de login
├── JS/
│   ├── script.js           # Lógica principal (sorteio, menu, foto)
│   ├── historico.js        # Lógica do histórico/pendentes
│   ├── Poemas.js           # Lógica dos poemas
│   ├── login.js            # Lógica da tela de login (Supabase Auth)
│   ├── sobre.js            # Lógica da página sobre
│   ├── theme.js            # Gerenciador de tema claro/escuro
│   ├── brand.js            # Marca "R + PP" compartilhada + foto de perfil
│   ├── supabase-config.js  # Configuração do Supabase
│   └── data.js             # Camada de abstração de dados
├── JSON/
│   ├── encontros.json      # Dados locais (fallback)
│   └── Poemas.json         # Poemas locais (fallback)
├── UTILS/
│   ├── Login.html          # Tela de login (Google + E-mail/Senha)
│   ├── historico.html      # Página de histórico/pendentes
│   ├── Poemas.html         # Página de poemas
│   └── Sobre.html          # Página sobre
├── supabase/
│   ├── schema.sql          # Schema completo + seed
│   └── seed_data.sql       # Apenas seed (encontros + poemas)
├── README.txt              # Este arquivo
└── LICENSE
```

---

## 🌗 Tema claro e escuro

O site tem **3 modos de tema**, controlados pelo botão ☀️/🌙 no topo:

| Modo | Comportamento |
|------|---------------|
| `auto` (padrão) | Segue a preferência do sistema operacional |
| `claro` | Força o tema claro |
| `escuro` | Força o tema escuro |

A escolha é salva em `localStorage` (`porto-tema`) e aplicada em **todas** as páginas,
sem "flash" de tema incorreto ao carregar.

Implementação:
- `JS/theme.js` — script clássico carregado no `<head>` que aplica o tema antes da renderização
- `CSS/style.css` — tokens via `light-dark()` (uma única definição para claro e escuro)
- `html[data-theme="claro"]` / `html[data-theme="escuro"]` sobrescrevem a preferência do sistema

---

## 🔘 Marca "R + PP" (compartilhada entre as telas)

O círculo vermelho com o texto **R + PP** (canto superior esquerdo) é **idêntico**
em todas as páginas: index, histórico, poemas, sobre e login.

| Recurso | Detalhe |
|---------|---------|
| Visual | 47×47px, fonte Georgia 13px itálico, borda arredondada, tokens `--brand-mark-bg` / `--brand-mark-fg` |
| Foto de perfil | Quando existe uma foto salva (Supabase ou `localStorage.profilePhoto`), ela substitui o texto "R + PP" em **todas** as telas |
| Sincronização | Alterar a foto em uma aba atualiza as outras em tempo real (evento `storage`) |

Implementação:
- `JS/brand.js` — funções `aplicarFotoPerfilNaMarca()`, `restaurarMarcaPadrao()`,
  `carregarMarcaComFoto()` e `observarMarcaCompartilhada()`
- Todas as páginas chamam `carregarMarcaComFoto()` ao iniciar
- `CSS/style.css` — tokens da marca (independentes do tema visual de cada página)

---

## 🔧 Como funciona a camada de dados (`JS/data.js`)

A camada `data.js` abstrai a origem dos dados:

| Funcionalidade | Supabase (configurado + logado) | Fallback (localStorage/JSON) |
|----------------|----------------------------------|------------------------------|
| Encontros/Poemas | PostgreSQL (público) | `JSON/encontros.json`, `JSON/Poemas.json` |
| Histórico | Tabela `historico` (por user_id) | `localStorage.historicoEncontros` |
| Pendentes | Tabela `pendentes` (por user_id) | `localStorage.pendentesEncontros` |
| Foto de perfil | Supabase Storage + tabela `perfil` | `localStorage.profilePhoto` (data URL) |
| Auth | Supabase Auth (Google OAuth + E-mail/Senha) | Não disponível |

**Migração automática**: Quando o usuário faz login, os dados do localStorage são migrados para o Supabase automaticamente.

---

## 🛡️ Segurança

- **RLS (Row Level Security)**: Habilitado em todas as tabelas. Usuários só veem/gerenciam seus próprios dados.
- **anon key**: Segura para uso no frontend (apenas `service_role` é secreta).
- **CSP**: Configurada para permitir apenas domínios necessários.
- **escapeHtml**: Usado ao renderizar dados do usuário para prevenir XSS.

---

## 🧪 Testando localmente

Como usa ES Modules (`type="module"`), precisa de servidor HTTP local:

```bash
# Python 3
python -m http.server 8000

# Node.js (npx)
npx serve .

# PHP
php -S localhost:8000
```

Acesse `http://localhost:8000`

---

## 📝 Licença

MIT License - veja arquivo LICENSE.

---

Feito com amor para a minha Rosa Azul ❤️
— PP
