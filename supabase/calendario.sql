-- ============================================================================
-- CALENDÁRIO (COMPROMISSOS) - PortoSeguro
-- Objetivo: criar a tabela public.eventos, usada pela página
--           (UTILS/Calendario.html) para guardar os compromissos do usuário.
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
--
-- OBS: feriados NÃO são salvos aqui. Eles vêm da BrasilAPI e vivem só
--      no cache do navegador, por ano. Esta tabela guarda apenas
--      compromissos pessoais do usuário autenticado.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1) TABELA
-- ----------------------------------------------------------------------------

create table if not exists public.eventos (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references auth.users(id) on delete cascade,
    titulo        text not null,
    data          date not null,
    inicio        time,
    fim           time,
    dia_inteiro   boolean not null default false,
    descricao     text not null default '',
    categoria     text not null default 'pessoal',
    cor           text not null default '#c56d7c',
    criado_em     timestamptz not null default now(),
    atualizado_em timestamptz not null default now(),
    constraint eventos_titulo_limite   check (char_length(titulo) <= 140),
    constraint eventos_descricao_limite check (char_length(descricao) <= 2000),
    constraint eventos_cor_formato     check (cor ~ '^#[0-9a-fA-F]{6}$'),
    -- compromisso com horário precisa ter início e fim; dia inteiro não tem hora
    constraint eventos_horario_consistente check (
        dia_inteiro = true or (inicio is not null and fim is not null)
    )
);

comment on table public.eventos is
    'Compromissos pessoais do usuário (Calendário do PortoSeguro)';

-- Índices para as consultas do app (filtrar por dono, ordenar por data)
create index if not exists eventos_user_id_idx
    on public.eventos (user_id);

create index if not exists eventos_user_data_idx
    on public.eventos (user_id, data, inicio);


-- ----------------------------------------------------------------------------
-- 2) TRIGGER: atualiza `atualizado_em` a cada UPDATE
-- ----------------------------------------------------------------------------

create or replace function public.marcar_evento_atualizado()
returns trigger
language plpgsql
as $$
begin
    new.atualizado_em := now();
    return new;
end;
$$;

drop trigger if exists trg_marcar_evento_atualizado on public.eventos;
create trigger trg_marcar_evento_atualizado
    before update on public.eventos
    for each row execute function public.marcar_evento_atualizado();


-- ----------------------------------------------------------------------------
-- 3) RLS ATIVA + PRIVILÉGIOS
--    Sem estes GRANTs, o role `authenticated` receberia "permission denied
--    for table eventos" e o app cairia no fallback do localStorage.
-- ----------------------------------------------------------------------------

alter table public.eventos enable row level security;

revoke all on public.eventos from anon;
revoke all on public.eventos from authenticated;
grant select, insert, update, delete on public.eventos to authenticated;


-- ----------------------------------------------------------------------------
-- 4) POLICIES PERMISSIVAS (dono + whitelist)
-- ----------------------------------------------------------------------------

drop policy if exists "eventos_select_owner" on public.eventos;
create policy "eventos_select_owner"
    on public.eventos
    for select
    to authenticated
    using (
        user_id = (select auth.uid())
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    );

drop policy if exists "eventos_insert_owner" on public.eventos;
create policy "eventos_insert_owner"
    on public.eventos
    for insert
    to authenticated
    with check (
        user_id = (select auth.uid())
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    );

drop policy if exists "eventos_update_owner" on public.eventos;
create policy "eventos_update_owner"
    on public.eventos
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

drop policy if exists "eventos_delete_owner" on public.eventos;
create policy "eventos_delete_owner"
    on public.eventos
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

drop policy if exists "propriedade_do_usuario_restritiva" on public.eventos;
create policy "propriedade_do_usuario_restritiva"
    on public.eventos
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
--     eventos: anon = false/false/false/false
--              autenticado = true/true/true/true
select
    'eventos' as tabela,
    has_table_privilege('anon',          'public.eventos', 'SELECT') as anon_sel,
    has_table_privilege('authenticated', 'public.eventos', 'SELECT') as auth_sel,
    has_table_privilege('authenticated', 'public.eventos', 'INSERT') as auth_ins,
    has_table_privilege('authenticated', 'public.eventos', 'UPDATE') as auth_upd,
    has_table_privilege('authenticated', 'public.eventos', 'DELETE') as auth_del;

-- 6.2) Policies da tabela (todas devem citar user_id = auth.uid())
select policyname, cmd, roles, permissive, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'eventos'
order by cmd, policyname;

-- 6.3) RLS ativo
select relname as tabela, relrowsecurity as rls
from pg_class
where relname = 'eventos'
  and relnamespace = 'public'::regnamespace;
