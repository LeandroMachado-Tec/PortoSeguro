-- ============================================================================
-- ADMIN (separação USER x ADMIN) - PortoSeguro
-- ============================================================================
-- Objetivo: separar o perfil "user" do perfil "admin".
--           - A coluna `papel` em public.allowed_users diz quem é admin.
--           - A função public.is_admin() é a fonte da verdade (usada pelas
--             policies do banco e pelo front-end).
--           - Só o ADMIN grava em public.encontros, public.poemas e
--             public.encontro_tipos.
--             Todo mundo continua lendo normalmente (leitura pública).
--
-- Este script é IDEMPOTENTE: pode ser executado quantas vezes quiser.
--
-- PRÉ-REQUISITOS:
--   - public.allowed_users e public.is_email_allowed(text) já existem
--     (rode antes o supabase/whitelist.sql).
--
-- SEGURANÇA (3 camadas, igual às outras tabelas do projeto):
--   1) GRANTs:  `anon` só lê; `authenticated` tem DML, mas...
--   2) Policies PERMISSIVAS: cada escrita exige public.is_admin().
--   3) Sem policy de escrita para "anon" nem para usuários comuns.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1) PAPEL DO USUÁRIO (user x admin)
-- ----------------------------------------------------------------------------

alter table public.allowed_users
    add column if not exists papel text not null default 'user';

-- Recria o CHECK (aceita os valores válidos e recusa qualquer outro)
alter table public.allowed_users
    drop constraint if exists allowed_users_papel_check;

alter table public.allowed_users
    add constraint allowed_users_papel_check check (papel in ('user', 'admin'));

-- Normaliza valores fora do padrão (nunca deixa a coluna inválida)
update public.allowed_users
set papel = 'user'
where papel is null or papel not in ('user', 'admin');

comment on column public.allowed_users.papel is
    'Perfil do usuário: user (comum) ou admin (administrador do site)';


-- ----------------------------------------------------------------------------
-- 2) FUNÇÃO is_admin()  (fonte da verdade)
--    SECURITY DEFINER para não sofrer recursão de RLS na tabela allowed_users.
-- ----------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select exists (
        select 1
        from public.allowed_users au
        where au.email = lower(trim((select auth.jwt() ->> 'email')))
          and au.ativo = true
          and au.papel = 'admin'
    );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated, service_role;

comment on function public.is_admin() is
    'Retorna true se o e-mail da sessão atual é administrador (papel = admin)';


-- ----------------------------------------------------------------------------
-- 3) PRIVILÉGIOS DAS TABELAS DE CONTEÚDO
--    anon: só leitura (o conteúdo é público)
--    authenticated: leitura + escrita, mas a escrita só passa pela policy
--    de admin (ver passo 4).
-- ----------------------------------------------------------------------------

grant select on public.encontros to anon, authenticated;
grant select on public.poemas    to anon, authenticated;

grant insert, update, delete on public.encontros to authenticated;
grant insert, update, delete on public.poemas    to authenticated;

-- Garante que o papel anônimo NUNCA consegue escrever, mesmo que outro
-- script já tenha dado essa permissão antes.
revoke insert, update, delete on public.encontros from anon;
revoke insert, update, delete on public.poemas    from anon;


-- ----------------------------------------------------------------------------
-- 3.1) TABELA DE TIPOS DE ENCONTRO
--      O "tipo" (ex.: Músicas, Romântico) define quais campos o encontro
--      daquele tipo usa. O app "Tipos de Encontro" da área admin cuida dela.
--      O app "Encontros" continua usando a coluna `categoria` (o nome do tipo),
--      então o site atual não quebra.
-- ----------------------------------------------------------------------------

create table if not exists public.encontro_tipos (
    id             uuid primary key default gen_random_uuid(),
    nome           text not null unique,
    icone          text not null default '✨',
    descricao      text not null default '',
    campos         jsonb not null default '{"duracao": true, "custo": true, "link": false, "link_texto": false}'::jsonb,
    ordem          integer not null default 0,
    ativo          boolean not null default true,
    criado_em      timestamptz not null default now(),
    atualizado_em  timestamptz not null default now(),
    constraint encontro_tipos_nome_limite check (char_length(nome) <= 40)
);

comment on table public.encontro_tipos is
    'Tipos de encontro (categorias) e os campos que cada tipo usa';

comment on column public.encontro_tipos.campos is
    'Campos liberados para o tipo: duracao, custo, link, link_texto (booleanos)';

create index if not exists encontro_tipos_ordem_idx
    on public.encontro_tipos (ordem, nome);

-- Trigger: atualiza `atualizado_em` a cada UPDATE
create or replace function public.marcar_encontro_tipo_atualizado()
returns trigger
language plpgsql
as $$
begin
    new.atualizado_em := now();
    return new;
end;
$$;

drop trigger if exists trg_marcar_encontro_tipo_atualizado on public.encontro_tipos;
create trigger trg_marcar_encontro_tipo_atualizado
    before update on public.encontro_tipos
    for each row execute function public.marcar_encontro_tipo_atualizado();

-- Seed: os 4 tipos que já existem no site (com os campos que eles já usavam).
-- Usa DO NOTHING de propósito: re-rodar o script NÃO sobrescreve as
-- escolhas de campos que o admin já ajustou na área de administração.
insert into public.encontro_tipos (nome, icone, descricao, campos, ordem) values
    ('Romântico', '💌', 'Momentos românticos e carinhos de dois.', '{"duracao": true, "custo": true, "link": false, "link_texto": false}'::jsonb, 1),
    ('Comida', '🍴', 'Comidas e refeitórios juntos.', '{"duracao": true, "custo": true, "link": false, "link_texto": false}'::jsonb, 2),
    ('Um lugar para ir', '🗺️', 'Passeios e lugares para conhecer.', '{"duracao": true, "custo": true, "link": false, "link_texto": false}'::jsonb, 3),
    ('Músicas', '🎵', 'Músicas para ouvir e comentar.', '{"duracao": true, "custo": false, "link": true, "link_texto": true}'::jsonb, 4)
on conflict (nome) do nothing;

alter table public.encontro_tipos enable row level security;

revoke all on public.encontro_tipos from anon;
revoke all on public.encontro_tipos from authenticated;
grant select on public.encontro_tipos to anon, authenticated;
grant insert, update, delete on public.encontro_tipos to authenticated;


-- ----------------------------------------------------------------------------
-- 4) POLICIES: SOMENTE ADMIN ESCREVE
--    4.1) Garante a leitura pública (se ainda não existir policy de SELECT)
--    4.2) Remove QUALQUER policy de escrita existente nessas tabelas
--         (assim nada "sobra" de uma configuração antiga)
--    4.3) Cria as policies novas: escrita só para admin
-- ----------------------------------------------------------------------------

do $$
declare
    tabela text;
    tem_select boolean;
    pol record;
begin
    foreach tabela in array array['encontros', 'poemas', 'encontro_tipos'] loop

        -- 4.1) Leitura pública (anon + autenticado)
        select exists (
            select 1
            from pg_policies
            where schemaname = 'public'
              and tablename = tabela
              and upper(cmd) = 'SELECT'
        ) into tem_select;

        if not tem_select then
            execute format(
                'create policy "%I_select_publico" on public.%I '
                'for select to anon, authenticated using (true)',
                tabela, tabela
            );
        end if;

        -- 4.2) Limpa as policies de escrita (INSERT/UPDATE/DELETE/ALL)
        for pol in
            select policyname
            from pg_policies
            where schemaname = 'public'
              and tablename = tabela
              and upper(cmd) in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
        loop
            execute format(
                'drop policy if exists "%I" on public.%I',
                pol.policyname, tabela
            );
        end loop;

        -- 4.3) Novas policies: escrita exclusivo do admin
        execute format(
            'create policy "%I_admin_insert" on public.%I '
            'for insert to authenticated with check (public.is_admin())',
            tabela, tabela
        );

        execute format(
            'create policy "%I_admin_update" on public.%I '
            'for update to authenticated '
            'using (public.is_admin()) with check (public.is_admin())',
            tabela, tabela
        );

        execute format(
            'create policy "%I_admin_delete" on public.%I '
            'for delete to authenticated using (public.is_admin())',
            tabela, tabela
        );
    end loop;
end $$;


-- ----------------------------------------------------------------------------
-- 5) QUEM É ADMIN
--
--    Opção A (recomendada): troque o e-mail abaixo pelo seu e rode o script.
--
--    Opção B (bootstrap): se você NÃO trocar o e-mail, o bloco do final
--    promove automaticamente o usuário mais antigo da whitelist como admin
--    (só acontece se ainda não existir nenhum admin).
--
--    Para promover mais gente depois, é só rodar:
--       update public.allowed_users set papel = 'admin' where email = '...';
--
--    Para tirar o admin de alguém:
--       update public.allowed_users set papel = 'user' where email = '...';
-- ----------------------------------------------------------------------------

update public.allowed_users
set papel = 'admin'
where email = 'SEU-EMAIL-ADMIN@gmail.com';

-- Bootstrap: sem admin definido, promove o usuário mais antigo (ativo)
do $$
begin
    if not exists (
        select 1 from public.allowed_users
        where papel = 'admin' and ativo = true
    ) then
        update public.allowed_users au
        set papel = 'admin'
        where au.id = (
            select id
            from public.allowed_users
            where ativo = true
            order by criado_em asc
            limit 1
        );
    end if;
end $$;


-- ----------------------------------------------------------------------------
-- 6) VERIFICAÇÃO (queries opcionais, somente leitura)
-- ----------------------------------------------------------------------------

-- 6.1) Quem é admin agora
select email, nome, papel, ativo, criado_em
from public.allowed_users
order by papel desc, criado_em;

-- 6.2) A função responde?
--      (fora de uma sessão, devolve false — teste logado como admin)
select public.is_admin() as sou_admin;

-- 6.3) Privilégios esperados:
--      encontros/poemas: anon = true/false/false/false
--                       autenticado = true/true/true/true
--      (a escrita é barrada pela POLICY, não pelo GRANT)
select
    'encontros' as tabela,
    has_table_privilege('anon',          'public.encontros', 'SELECT') as anon_sel,
    has_table_privilege('authenticated', 'public.encontros', 'SELECT') as auth_sel,
    has_table_privilege('authenticated', 'public.encontros', 'INSERT') as auth_ins,
    has_table_privilege('authenticated', 'public.encontros', 'UPDATE') as auth_upd,
    has_table_privilege('authenticated', 'public.encontros', 'DELETE') as auth_del
union all
select 'poemas',
    has_table_privilege('anon','public.poemas','SELECT'),
    has_table_privilege('authenticated','public.poemas','SELECT'),
    has_table_privilege('authenticated','public.poemas','INSERT'),
    has_table_privilege('authenticated','public.poemas','UPDATE'),
    has_table_privilege('authenticated','public.poemas','DELETE')
union all
select 'encontro_tipos',
    has_table_privilege('anon','public.encontro_tipos','SELECT'),
    has_table_privilege('authenticated','public.encontro_tipos','SELECT'),
    has_table_privilege('authenticated','public.encontro_tipos','INSERT'),
    has_table_privilege('authenticated','public.encontro_tipos','UPDATE'),
    has_table_privilege('authenticated','public.encontro_tipos','DELETE');

-- 6.4) Policies das tabelas de conteúdo
--      (esperado: 1 SELECT + 3 policies de admin para cada tabela)
select tablename, policyname, cmd, roles, permissive, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('encontros', 'poemas', 'encontro_tipos')
order by tablename, cmd, policyname;

-- 6.5) RLS ativo nas duas tabelas
select relname as tabela, relrowsecurity as rls
from pg_class
where relname in ('encontros', 'poemas', 'encontro_tipos')
  and relnamespace = 'public'::regnamespace;

-- 6.6) Tipos de encontro cadastrados (e os campos de cada um)
select nome, icone, ordem, ativo, campos
from public.encontro_tipos
order by ordem, nome;
