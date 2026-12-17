-- ============================================================================
-- BLOCO DE NOTAS (FERRAMENTAS) - PortoSeguro
-- Objetivo: criar a tabela public.notas, usada pela aba "Ferramentas"
--           (Bloco de Notas) para guardar as notas do usuário.
--
-- Este script é IDEMPOTENTE: pode ser executado quantas vezes quiser.
--
-- PRÉ-REQUISITOS:
--   - public.allowed_users e public.is_email_allowed(text) já existem
--     (rode antes o supabase/whitelist.sql).
--
-- SEGURANÇA (3 camadas, igual às outras tabelas do projeto):
--   1) GRANTs:  `anon` não tem NENHUM privilégio; `authenticated` tem DML.
--   2) Policies PERMISSIVAS: cada operação só enxerga/escreve a própria linha
--      E exige o e-mail na whitelist.
--   3) Policy RESTRICTIVA: combinada com AND com as permissivas. Mesmo que
--      alguém crie uma policy "for all" frouxa no futuro, a posse + a
--      whitelist continuam obrigatórias.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1) TABELA
-- ----------------------------------------------------------------------------

create table if not exists public.notas (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references auth.users(id) on delete cascade,
    titulo        text not null default 'Sem título',
    conteudo      text not null default '',
    criado_em     timestamptz not null default now(),
    atualizado_em timestamptz not null default now(),
    constraint notas_titulo_limite check (char_length(titulo) <= 120),
    constraint notas_conteudo_limite check (char_length(conteudo) <= 50000)
);

comment on table public.notas is
    'Notas pessoais do usuário (aba Ferramentas > Bloco de Notas)';

-- Índices para as consultas do app (filtrar por dono, ordenar por atualização)
create index if not exists notas_user_id_idx
    on public.notas (user_id);

create index if not exists notas_atualizado_em_idx
    on public.notas (user_id, atualizado_em desc);


-- ----------------------------------------------------------------------------
-- 2) TRIGGER: atualiza `atualizado_em` a cada UPDATE
-- ----------------------------------------------------------------------------

create or replace function public.marcar_nota_atualizada()
returns trigger
language plpgsql
as $$
begin
    new.atualizado_em := now();
    return new;
end;
$$;

drop trigger if exists trg_marcar_nota_atualizada on public.notas;
create trigger trg_marcar_nota_atualizada
    before update on public.notas
    for each row execute function public.marcar_nota_atualizada();


-- ----------------------------------------------------------------------------
-- 3) RLS ATIVA + PRIVILÉGIOS
--    Sem estes GRANTs, o role `authenticated` receberia "permission denied
--    for table notas" e o app cairia no fallback do localStorage.
-- ----------------------------------------------------------------------------

alter table public.notas enable row level security;

revoke all on public.notas from anon;
revoke all on public.notas from authenticated;
grant select, insert, update, delete on public.notas to authenticated;


-- ----------------------------------------------------------------------------
-- 4) POLICIES PERMISSIVAS (dono + whitelist)
-- ----------------------------------------------------------------------------

drop policy if exists "notas_select_owner" on public.notas;
create policy "notas_select_owner"
    on public.notas
    for select
    to authenticated
    using (
        user_id = (select auth.uid())
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    );

drop policy if exists "notas_insert_owner" on public.notas;
create policy "notas_insert_owner"
    on public.notas
    for insert
    to authenticated
    with check (
        user_id = (select auth.uid())
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    );

drop policy if exists "notas_update_owner" on public.notas;
create policy "notas_update_owner"
    on public.notas
    for update
    to authenticated
    using (
        user_id = (select auth.uid())
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    )
    with check (
        user_id = (select auth.uid())
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    );

drop policy if exists "notas_delete_owner" on public.notas;
create policy "notas_delete_owner"
    on public.notas
    for delete
    to authenticated
    using (
        user_id = (select auth.uid())
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    );


-- ----------------------------------------------------------------------------
-- 5) POLICY RESTRICTIVA (defense in depth)
--    Uma policy "AS RESTRICTIVE" é combinada com AND com as permissivas.
--    Resultado: mesmo que exista uma policy permissiva "for all" frouxa,
--    ninguém enxerga, cria, altera nem apaga linhas de outro usuário.
-- ----------------------------------------------------------------------------

drop policy if exists "propriedade_do_usuario_restritiva" on public.notas;
create policy "propriedade_do_usuario_restritiva"
    on public.notas
    as restrictive
    for all
    to authenticated
    using (
        user_id = (select auth.uid())
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    )
    with check (
        user_id = (select auth.uid())
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    );


-- ----------------------------------------------------------------------------
-- 6) VERIFICAÇÃO (queries opcionais, somente leitura)
-- ----------------------------------------------------------------------------

-- 6.1) Privilégios esperados:
--     notas: anon = false/false/false/false
--            autenticado = true/true/true/true
select
    'notas' as tabela,
    has_table_privilege('anon',          'public.notas', 'SELECT') as anon_sel,
    has_table_privilege('authenticated', 'public.notas', 'SELECT') as auth_sel,
    has_table_privilege('authenticated', 'public.notas', 'INSERT') as auth_ins,
    has_table_privilege('authenticated', 'public.notas', 'UPDATE') as auth_upd,
    has_table_privilege('authenticated', 'public.notas', 'DELETE') as auth_del;

-- 6.2) Policies da tabela (todas devem citar user_id = auth.uid())
select policyname, cmd, roles, permissive, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'notas'
order by cmd, policyname;

-- 6.3) RLS ativo
select relname as tabela, relrowsecurity as rls
from pg_class
where relname = 'notas'
  and relnamespace = 'public'::regnamespace;
