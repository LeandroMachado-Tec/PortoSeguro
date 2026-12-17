-- ============================================================================
-- WHITELIST DE ACESSO - PortoSeguro
-- ============================================================================
-- Objetivo: somente os e-mails listados em public.allowed_users podem
--           criar conta / entrar no sistema.
--
-- Este script é IDEMPOTENTE: pode ser executado quantas vezes quiser.
-- Ele NÃO apaga nem altera as policies existentes de historico/pendentes/
-- perfil: apenas adiciona uma policy RESTRICTIVA que é combinada com AND.
--
-- ORDEM DE EXECUÇÃO (importante):
--   1) tabela + função + RLS
--   2) seed dos e-mails permitidos   <-- SEM ISSO NINGUÉM ENTRA
--   3) policy restritiva nas tabelas de dados
--   4) trigger em auth.users (bloqueia cadastro fora da lista)
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1) TABELA DE E-MAILS PERMITIDOS
-- ----------------------------------------------------------------------------

create table if not exists public.allowed_users (
    id         uuid primary key default gen_random_uuid(),
    email      text not null unique,
    nome       text,
    ativo      boolean not null default true,
    criado_em  timestamptz not null default now(),
    criado_por uuid default auth.uid()
);

comment on table public.allowed_users is
    'Whitelist de e-mails autorizados a acessar o PortoSeguro';

-- Normaliza o e-mail (minúsculas e sem espaços) automaticamente
create or replace function public.normalizar_email_whitelist()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    new.email := lower(trim(new.email));
    return new;
end;
$$;

drop trigger if exists trg_normalizar_email_whitelist on public.allowed_users;
create trigger trg_normalizar_email_whitelist
    before insert or update of email on public.allowed_users
    for each row execute function public.normalizar_email_whitelist();


-- ----------------------------------------------------------------------------
-- 2) RLS DA TABELA allowed_users
--    O usuário autenticado SÓ pode ler o PRÓPRIO registro (para poder
--    perguntar "meu e-mail está na lista?"). Escrita é só via service_role.
-- ----------------------------------------------------------------------------

alter table public.allowed_users enable row level security;

revoke all on public.allowed_users from anon;
revoke all on public.allowed_users from authenticated;
grant select on public.allowed_users to authenticated;

drop policy if exists "le_proprio_registro_de_acesso" on public.allowed_users;
create policy "le_proprio_registro_de_acesso"
    on public.allowed_users
    for select
    to authenticated
    using (email = (select auth.jwt() ->> 'email'));


-- ----------------------------------------------------------------------------
-- 3) FUNÇÃO DE CONSULTA (usada pelas policies e pelo trigger)
--    SECURITY DEFINER para não sofrer recursão de RLS.
-- ----------------------------------------------------------------------------

create or replace function public.is_email_allowed(email_cheque text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select exists (
        select 1
        from public.allowed_users au
        where au.email = lower(trim(email_cheque))
          and au.ativo = true
    );
$$;

revoke all on function public.is_email_allowed(text) from public;
grant execute on function public.is_email_allowed(text) to authenticated, service_role;

comment on function public.is_email_allowed(text) is
    'Retorna true se o e-mail informado está na whitelist de acesso';


-- ----------------------------------------------------------------------------
-- 4) SEED: E-MAILS PERMITIDOS
--    ⚠️  TROQUE PELOS E-MAILS REAIS (um por linha, sem espaço após a vírgula)
--    ⚠️  RODE ESTE BLOCO ANTES DO TRIGGER (passo 6), senão o primeiro login
--         de qualquer pessoa será bloqueado.
-- ----------------------------------------------------------------------------

insert into public.allowed_users (email, nome) values
    ('SEU-EMAIL-1@gmail.com', 'Leandro'),
    ('SEU-EMAIL-2@gmail.com', 'Rosa')
on conflict (email) do update
    set ativo = true,
        nome  = excluded.nome;


-- ----------------------------------------------------------------------------
-- 5) POLICY RESTRITIVA NAS TABELAS DE DADOS DO USUÁRIO
--    Uma policy "AS RESTRICTIVE" é combinada com AND com as policies
--    permissivas já existentes. Resultado: mesmo com uma sessão válida,
--    um e-mail fora da whitelist não lê nem grava nada.
-- ----------------------------------------------------------------------------

do $$
declare
    tabela text;
begin
    foreach tabela in array array['historico', 'pendentes', 'perfil', 'notas'] loop
        if exists (
            select 1 from information_schema.tables
            where table_schema = 'public' and table_name = tabela
        ) then
            execute format(
                'drop policy if exists "whitelist_acesso_restritiva" on public.%I',
                tabela
            );

            execute format($politica$
                create policy "whitelist_acesso_restritiva"
                on public.%I
                as restrictive
                for all
                to authenticated
                using (
                    public.is_email_allowed((select auth.jwt() ->> 'email'))
                )
                with check (
                    public.is_email_allowed((select auth.jwt() ->> 'email'))
                )
            $politica$, tabela);
        end if;
    end loop;
end $$;


-- ----------------------------------------------------------------------------
-- 6) TRIGGER EM auth.users (corta o problema na raiz)
--    Bloqueia a CRIAÇÃO de contas fora da whitelist — vale para o Google OAuth
--    (que cria o usuário no 1º login) e para o cadastro por e-mail/senha.
--
--    ATENÇÃO: o trigger só age em INSERTS. Usuários que JÁ existiam em
--    auth.users continuam existindo, mas ficam sem acesso aos dados
--    (policy restritiva do passo 5) e são deslogados pelo front-end.
-- ----------------------------------------------------------------------------

create or replace function public.bloquear_cadastro_nao_autorizado()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if new.email is null or not public.is_email_allowed(new.email) then
        raise exception
            'Acesso não autorizado: e-mail não está na lista de permitidos.'
            using errcode = '42501';
    end if;
    return new;
end;
$$;

drop trigger if exists trg_bloquear_cadastro_nao_autorizado on auth.users;
create trigger trg_bloquear_cadastro_nao_autorizado
    before insert on auth.users
    for each row execute function public.bloquear_cadastro_nao_autorizado();


-- ----------------------------------------------------------------------------
-- 7) VERIFICAÇÃO (queries opcionais para conferir o resultado)
-- ----------------------------------------------------------------------------

-- 7.1) E-mails permitidos
select email, nome, ativo, criado_em
from public.allowed_users
order by criado_em;

-- 7.2) Policies criadas (confere a policy restritiva)
select tablename, policyname, cmd, roles, permissive
from pg_policies
where schemaname = 'public'
  and tablename in ('allowed_users', 'historico', 'pendentes', 'perfil')
order by tablename, policyname;

-- 7.3) Teste da função (troque o e-mail por um que deve ser permitido)
select public.is_email_allowed('SEU-EMAIL-1@gmail.com') as deve_retornar_true;

-- 7.4) Trigger instalado?
select tgname, tgrelid::regclass as tabela, tgenabled
from pg_trigger
where tgname = 'trg_bloquear_cadastro_nao_autorizado';
