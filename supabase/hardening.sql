-- ============================================================================
-- HARDENING DE SEGURANÇA - PortoSeguro
-- ============================================================================
-- Objetivo: fechar as lacunas restantes da auditoria de segurança:
--   1) bucket de fotos de perfil (não existia) com limite de tamanho/MIME
--      e policies de escrita restritas ao dono do arquivo;
--   2) policies RESTRICTIVAS de posse nas tabelas de dados do usuário
--      (defense in depth: mesmo que uma policy permissiva frouxa exista,
--       o usuário só enxerga/ manipula as próprias linhas).
--
-- PRÉ-REQUISITO: rode antes o `supabase/whitelist.sql` (a função
-- public.is_email_allowed é usada aqui).
--
-- Este script é IDEMPOTENTE: pode ser executado quantas vezes quiser.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1) PRIVILÉGIOS DE TABELA (a RLS continua sendo a barreira real)
--    Sem estes GRANTs, o role `authenticated` recebia "permission denied for
--    table ..." e o app caía silenciosamente no fallback localStorage:
--    o histórico/pendentes/foto NÃO eram salvos no banco.
--    Os GRANTs só dão a PERMISSÃO de tentar; quem filtra as linhas são as
--    policies (owner + whitelist).
-- ----------------------------------------------------------------------------

grant usage on schema public to authenticated;

-- Conteúdo público: leitura também para quem está logado
grant select on public.encontros to authenticated;
grant select on public.poemas    to authenticated;

-- Dados do usuário: o app grava/lê/apaga. A RLS garante que cada usuário
-- só enxerga e mexe nas PRÓPRIAS linhas (user_id = auth.uid()) e apenas se
-- estiver na whitelist.
grant select, insert, update, delete on public.historico to authenticated;
grant select, insert, update, delete on public.pendentes to authenticated;
-- `perfil` não tem operation de DELETE no app (a foto é removida com UPDATE)
grant select, insert, update on public.perfil to authenticated;
-- Bloco de notas da aba Ferramentas
grant select, insert, update, delete on public.notas to authenticated;

-- Storage: as policies do bucket já restringem tudo à pasta do próprio uid
grant select, insert, update, delete on storage.objects to authenticated;


-- ----------------------------------------------------------------------------
-- 2) BUCKET DE FOTOS DE PERFIL
--    - public = true  : as fotos são exibidas via <img> em várias páginas
--    - file_size_limit: 5 MB (bloqueia upload gigante no SERVIDOR, mesmo
--                        que o front-end seja contornado)
--    - allowed_mime_types: só imagens (bloqueia .html/.svg com script)
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'profile-photos',
    'profile-photos',
    true,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
    set public              = excluded.public,
        file_size_limit     = excluded.file_size_limit,
        allowed_mime_types  = excluded.allowed_mime_types;


-- ----------------------------------------------------------------------------
-- 3) POLICIES DO STORAGE
--    O front-end grava em "<uid>/<timestamp>.<ext>".
--    Escrever/apagar é permitido apenas na própria pasta (uid) e apenas
--    para e-mails que estão na whitelist.
--
--    Antes de criar, removemos policies duplicadas/fracas que possam ter
--    sido criadas manualmente (a de UPDATE sem WITH CHECK permitia MOVER o
--    arquivo para a pasta de outro usuário).
-- ----------------------------------------------------------------------------

drop policy if exists "Atualizar apenas própria foto" on storage.objects;
drop policy if exists "Users can update own photo" on storage.objects;
drop policy if exists "Users can upload own photo" on storage.objects;
drop policy if exists "Upload apenas na própria pasta" on storage.objects;
drop policy if exists "Users can delete own photo" on storage.objects;
drop policy if exists "Deletar apenas própria foto" on storage.objects;
drop policy if exists "Public read access" on storage.objects;

-- INSERT (upload): apenas o dono, dentro da própria pasta
drop policy if exists "fotos_perfil_insert_owner" on storage.objects;
create policy "fotos_perfil_insert_owner"
    on storage.objects
    for insert
    to authenticated
    with check (
        bucket_id = 'profile-photos'
        and (storage.foldername(name))[1] = (select auth.uid()::text)
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    );

-- UPDATE (upsert): apenas o dono, dentro da própria pasta
drop policy if exists "fotos_perfil_update_owner" on storage.objects;
create policy "fotos_perfil_update_owner"
    on storage.objects
    for update
    to authenticated
    using (
        bucket_id = 'profile-photos'
        and (storage.foldername(name))[1] = (select auth.uid()::text)
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    )
    with check (
        bucket_id = 'profile-photos'
        and (storage.foldername(name))[1] = (select auth.uid()::text)
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    );

-- DELETE: apenas o dono
drop policy if exists "fotos_perfil_delete_owner" on storage.objects;
create policy "fotos_perfil_delete_owner"
    on storage.objects
    for delete
    to authenticated
    using (
        bucket_id = 'profile-photos'
        and (storage.foldername(name))[1] = (select auth.uid()::text)
        and public.is_email_allowed((select auth.jwt() ->> 'email'))
    );

-- SELECT no painel do Storage: o dono enxerga os próprios arquivos
drop policy if exists "fotos_perfil_select_owner" on storage.objects;
create policy "fotos_perfil_select_owner"
    on storage.objects
    for select
    to authenticated
    using (
        bucket_id = 'profile-photos'
        and (storage.foldername(name))[1] = (select auth.uid()::text)
    );


-- ----------------------------------------------------------------------------
-- 4) POLICIES RESTRICTIVAS DE POSSE (defense in depth)
--    Uma policy "AS RESTRICTIVE" é combinada com AND com as permissivas.
--    Resultado: mesmo que exista uma policy permissiva "for all" frouxa,
--    ninguém enxerga nem altera linhas de outro usuário.
--
--    O front-end sempre grava user_id = auth.uid(), então o app continua
--    funcionando normalmente.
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
                'drop policy if exists "propriedade_do_usuario_restritiva" on public.%I',
                tabela
            );

            execute format($politica$
                create policy "propriedade_do_usuario_restritiva"
                on public.%I
                as restrictive
                for all
                to authenticated
                using (user_id = (select auth.uid()))
                with check (user_id = (select auth.uid()))
            $politica$, tabela);
        end if;
    end loop;
end $$;


-- ----------------------------------------------------------------------------
-- 5) VERIFICAÇÃO (queries opcionais)
-- ----------------------------------------------------------------------------

-- 5.1) Privilégios: o esperado é
--   historico/pendentes/perfil: autenticado = true/true/true/true
--   encontros/poemas:            autenticado = true/false/false/false
--   allowed_users:               autenticado = true/false/false/false
--   anon:                        tudo false (menos SELECT em encontros/poemas)
select
    'historico' as tabela,
    has_table_privilege('anon',          'public.historico', 'SELECT') as anon_sel,
    has_table_privilege('authenticated', 'public.historico', 'SELECT') as auth_sel,
    has_table_privilege('authenticated', 'public.historico', 'INSERT') as auth_ins,
    has_table_privilege('authenticated', 'public.historico', 'UPDATE') as auth_upd,
    has_table_privilege('authenticated', 'public.historico', 'DELETE') as auth_del
union all
select 'pendentes',
    has_table_privilege('anon','public.pendentes','SELECT'),
    has_table_privilege('authenticated','public.pendentes','SELECT'),
    has_table_privilege('authenticated','public.pendentes','INSERT'),
    has_table_privilege('authenticated','public.pendentes','UPDATE'),
    has_table_privilege('authenticated','public.pendentes','DELETE')
union all
select 'perfil',
    has_table_privilege('anon','public.perfil','SELECT'),
    has_table_privilege('authenticated','public.perfil','SELECT'),
    has_table_privilege('authenticated','public.perfil','INSERT'),
    has_table_privilege('authenticated','public.perfil','UPDATE'),
    has_table_privilege('authenticated','public.perfil','DELETE')
union all
select 'encontros',
    has_table_privilege('anon','public.encontros','SELECT'),
    has_table_privilege('authenticated','public.encontros','SELECT'),
    false, false, false
union all
select 'poemas',
    has_table_privilege('anon','public.poemas','SELECT'),
    has_table_privilege('authenticated','public.poemas','SELECT'),
    false, false, false
union all
select 'allowed_users',
    has_table_privilege('anon','public.allowed_users','SELECT'),
    has_table_privilege('authenticated','public.allowed_users','SELECT'),
    false, false, false
union all
select 'notas',
    has_table_privilege('anon','public.notas','SELECT'),
    has_table_privilege('authenticated','public.notas','SELECT'),
    has_table_privilege('authenticated','public.notas','INSERT'),
    has_table_privilege('authenticated','public.notas','UPDATE'),
    has_table_privilege('authenticated','public.notas','DELETE');

-- 5.2) Bucket criado com os limites certos
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'profile-photos';

-- 5.3) Policies do Storage aplicadas neste bucket
select policyname, cmd, roles, permissive, qual, with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname like 'fotos_perfil_%'
order by policyname;

-- 5.4) ⚠️ ALERTA: nenhuma policy pode permitir escrita anon/ authenticated
--     fora do dono. Se aparecer alguma policy "for insert" sem
--     (storage.foldername(name))[1] = auth.uid()::text, remova-a.
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and cmd in ('INSERT', 'UPDATE', 'DELETE')
order by cmd, policyname;

-- 5.5) Policies das tabelas de dados (todas devem ser AS RESTRICTIVE
--      ou ter user_id = auth.uid() no USING/WITH CHECK)
select tablename, policyname, cmd, roles, permissive, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('historico', 'pendentes', 'perfil', 'notas')
order by tablename, cmd, policyname;

-- 5.6) Tabelas públicas expostas no schema public
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_type = 'BASE TABLE'
order by table_name;

-- 5.7) E-mails permitidos (confirme que os reais entraram)
select email, nome, ativo from public.allowed_users order by criado_em;
