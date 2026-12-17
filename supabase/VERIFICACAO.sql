-- ============================================================================
-- VERIFICAÇÃO DE SEGURANÇA (READ-ONLY) - PortoSeguro
-- ============================================================================
-- Esta query NÃO altera nada: apenas LÊ o estado das policies, privilégios,
-- bucket, trigger e whitelist. Pode rodar quantas vezes quiser.
--
-- COLE NO SQL EDITOR DO SUPABASE e me envie o resultado.
-- ============================================================================

with p as (
    select
        schemaname,
        tablename,
        policyname,
        cmd,
        roles::text       as roles,
        permissive,
        coalesce(qual, '')       as using_expr,
        coalesce(with_check, '') as check_expr
    from pg_policies
),
tabelas as (
    select
        c.relname as table_name,
        c.relrowsecurity as rls
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
)
select '1_TABELA' as area,
       t.table_name as item,
       'rls=' || t.rls
       || ' | anon(sel/ins/upd/del)='
       || has_table_privilege('anon',        'public.' || t.table_name, 'SELECT') || '/'
       || has_table_privilege('anon',        'public.' || t.table_name, 'INSERT') || '/'
       || has_table_privilege('anon',        'public.' || t.table_name, 'UPDATE') || '/'
       || has_table_privilege('anon',        'public.' || t.table_name, 'DELETE')
       || ' | autenticado(sel/ins/upd/del)='
       || has_table_privilege('authenticated', 'public.' || t.table_name, 'SELECT') || '/'
       || has_table_privilege('authenticated', 'public.' || t.table_name, 'INSERT') || '/'
       || has_table_privilege('authenticated', 'public.' || t.table_name, 'UPDATE') || '/'
       || has_table_privilege('authenticated', 'public.' || t.table_name, 'DELETE')
       as detalhe
from tabelas t

union all
select '2_POLICY',
       p.tablename || '.' || p.policyname,
       p.cmd || ' | roles=' || p.roles
       || ' | ' || p.permissive
       || ' | using: ' || p.using_expr
       || ' | check: ' || p.check_expr
from p
where (p.schemaname = 'public'
       and p.tablename in ('historico', 'pendentes', 'perfil', 'allowed_users', 'notas'))
   or (p.schemaname = 'storage'
       and p.tablename = 'objects')

union all
select '3_BUCKET',
       b.id,
       'public=' || b.public
       || ' | limite_bytes=' || b.file_size_limit
       || ' | mimes=' || coalesce(array_to_string(b.allowed_mime_types, ','), '(nenhum)')
from storage.buckets b

union all
select '4_TRIGGER',
       tg.tgname,
       'tabela=' || tg.tgrelid::regclass::text
       || ' | ativo=' || tg.tgenabled
       || ' | funcao=' || fn.proname
from pg_trigger tg
join pg_proc fn on fn.oid = tg.tgfoid
where tg.tgname in ('trg_bloquear_cadastro_nao_autorizado', 'trg_normalizar_email_whitelist', 'trg_marcar_nota_atualizada')

union all
select '5_FUNCAO',
       fn.proname,
       'security_definer=' || fn.prosecdef
       || ' | owner=' || pg_get_userbyid(fn.proowner)
from pg_proc fn
join pg_namespace ns on ns.oid = fn.pronamespace
where ns.nspname = 'public'
  and fn.proname in ('is_email_allowed', 'bloquear_cadastro_nao_autorizado', 'normalizar_email_whitelist', 'marcar_nota_atualizada')

union all
select '6_WHITELIST',
       a.email,
       'ativo=' || a.ativo
       || ' | nome=' || coalesce(a.nome, '')
       || ' | criado_em=' || a.criado_em
from public.allowed_users a

order by area, item;
