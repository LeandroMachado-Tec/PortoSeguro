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

## 🔐 Entrar / Sair no menu
O menu principal (`index.html`) alterna automaticamente conforme a sessão do Supabase:

| Estado | Item exibido | Comportamento |
|--------|--------------|---------------|
| Deslogado | **🔑 Entrar** | Abre `UTILS/Login.html` (Google ou e-mail/senha) |
| Logado | **🚪 Sair** | Encerra a sessão (`signOut`) e volta a mostrar "Entrar" |

Quando logado, aparece também uma faixa com o nome/e-mail do usuário logo acima
do rodapé do menu (`#user-info`).

Implementação:
- `JS/script.js` → `atualizarUIAuth()` (mostra/oculta os itens) e `handleLogout()`
- `JS/data.js` → `obterUsuario()` usa `getSession()` (leitura local, sem travar a página)
  e `fazerLogout()` (encerra a sessão)
- `CSS/style.css` → `.menu-item[hidden]` (o atributo `hidden` vence o `display: flex`)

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
│   ├── auth-guard.js       # Whitelist de e-mails (valida o acesso)
│   ├── security.js         # Anti-clickjacking (frame-buster)
│   ├── supabase-config.js  # Configuração do Supabase
│   └── data.js             # Camada de abstração de dados
├── JSON/
│   ├── encontros.json      # Dados locais (fallback)
│   └── Poemas.json         # Poemas locais (fallback)
├── supabase/
│   ├── whitelist.sql        # SQL da whitelist (tabela, RLS, trigger)
│   ├── hardening.sql        # Grants + bucket de fotos + policies de posse
│   ├── VERIFICACAO.sql      # Query read-only de auditoria das policies
│   ├── PROMPT-WHITELIST.txt # Prompt pronto para o Supabase AI
│   └── PROMPT-HARDENING.txt # Prompt de hardening para o Supabase AI
├── UTILS/
│   ├── Login.html          # Tela de login (Google + E-mail/Senha)
│   ├── historico.html      # Página de histórico/pendentes
│   ├── Poemas.html         # Página de poemas
│   └── Sobre.html          # Página sobre
├── .gitignore              # Exclui .venv, node_modules, logs, .env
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

**Fallback visível**: se o app estiver logado, mas o Supabase recusar a gravação
(ex.: privilégio ou RLS), o site **avisa na tela**:
*"⚠️ Salvo só neste navegador (não foi possível gravar no Supabase)"*.
Assim nunca mais um dado se perde silenciosamente — o aviso aparece em vez de
apenas um `console.warn`.

---

## 🛡️ Segurança

### No banco (a barreira real — o front-end pode ser contornado)

| Proteção | Onde | Efeito |
|----------|------|--------|
| RLS em todas as tabelas | `historico`, `pendentes`, `perfil` | Usuário só vê/gerencia as próprias linhas (`user_id = auth.uid()`) |
| GRANTs por role | `anon` / `authenticated` | `anon` só lê `encontros`/`poemas`; `authenticated` tem DML nas tabelas pessoais — a **RLS** é quem filtra as linhas |
| Policy RESTRICTIVE de posse | `historico`, `pendentes`, `perfil` | Defense in depth: mesmo que uma policy permissiva frouxa surja, ninguém toca em dados alheios |
| Policy RESTRICTIVE da whitelist | `historico`, `pendentes`, `perfil` | E-mail fora da lista não lê nem grava nada |
| Trigger `BEFORE INSERT` | `auth.users` | Recusa a criação de contas fora da whitelist (inclusive Google OAuth no 1º login) |
| Tabela `allowed_users` | RLS + `revoke` | Leitura só da própria linha; escrita só via `service_role` |
| Bucket `profile-photos` | `storage.objects` | Limite de 5 MB e só imagens **no servidor**; escrita só na pasta do próprio `uid` |

SQLs: `supabase/whitelist.sql` (whitelist) e `supabase/hardening.sql` (grants +
bucket + posse). Prompts prontos: `supabase/PROMPT-WHITELIST.txt` e
`supabase/PROMPT-HARDENING.txt`. Diagnóstico: `supabase/VERIFICACAO.sql`.

### No front-end (camada de UX, não é a segurança real)

| Recurso | Detalhe |
|---------|---------|
| `JS/auth-guard.js` | Valida a whitelist após o OAuth e em todas as páginas protegidas; sessão não autorizada → `signOut()` + redirect + aviso |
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

## 🚧 Whitelist de acesso (lista de e-mails permitidos)

Só os e-mails cadastrados na tabela `allowed_users` do Supabase podem entrar no
sistema. Vale para o **Google OAuth** e para o login por **e-mail/senha**.

### Arquitetura (3 camadas de proteção)

| Camada | Onde | O que faz |
|--------|------|-----------|
| 1. UX | `JS/auth-guard.js` | Valida o e-mail logo após o OAuth retornar; se não estiver autorizado, chama `signOut()`, redireciona para `UTILS/Login.html?erro=acesso_negado` e mostra "Acesso não autorizado / E-mail não permitido" |
| 2. **Segurança real** | RLS no banco | Policy `AS RESTRICTIVE` em `historico`, `pendentes` e `perfil`: é combinada com **AND** nas policies existentes, então uma sessão fora da whitelist não lê nem grava nada (as policies originais são preservadas) |
| 3. Prevenção | Trigger em `auth.users` | `BEFORE INSERT` recusa a criação de contas fora da lista — corta o problema na raiz (o Google cria o usuário no 1º login) |

Além disso, `JS/data.js` só usa o Supabase para usuários autorizados
(`usuarioComAcesso()`); caso contrário cai no fallback local (localStorage).

### Como ativar (obrigatório)

1. Abra o SQL Editor: https://supabase.com/dashboard/project/tahnsujhnsephjulkauy/sql
2. Cole o prompt de `supabase/PROMPT-WHITELIST.txt` (ou o SQL de
   `supabase/whitelist.sql`) e execute.
3. **Troque os e-mails de exemplo** pelos reais no bloco de seed (passo 5 do SQL).
   Inclua as contas `@gmail.com` específicas que devem ter acesso.
4. Rode o seed **antes** do trigger, senão ninguém consegue entrar.

> ⚠️ Enquanto a tabela `allowed_users` não existir, o front-end falha **fechado**
> (ninguém entra) e mostra um aviso no console. Para uma liberação temporária,
> use `SUPABASE_CONFIG.whitelist.emailsEmergencia` em `JS/supabase-config.js`.

### Configuração no front-end (`JS/supabase-config.js`)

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
continuam existindo, mas ficam sem acesso aos dados (camada 2) e são
deslogados pelo front-end (camada 1). Para remover um acesso, basta desativar
a linha na tabela:

```sql
update public.allowed_users set ativo = false where email = 'email@exemplo.com';
```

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
