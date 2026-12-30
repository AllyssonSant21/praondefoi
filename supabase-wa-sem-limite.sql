-- =====================================================================
--  Pra Onde Foi? · WHATSAPP SEM LIMITE DE MENSAGENS
--  Rodar depois do supabase-limite120.sql (ou do supabase-prod-detetive-ia.sql). Pode rodar de novo.
--
--  O WhatsApp não oficial não cobra por mensagem, então o Detetive responde sem limite,
--  para todo mundo (também para quem tinha um número definido no painel; o número antigo
--  continua guardado, só não vale mais). O uso do mês segue sendo contado.
--  A leitura de foto, PDF e áudio (IA) continua com o limite dela.
--  Para voltar o limite: rodar de novo o supabase-bot6.sql e o supabase-limite120.sql,
--  nessa ordem, e depois o supabase-liberacoes.sql.
-- =====================================================================
create or replace function public.bot_limite_mes()      returns int language sql immutable as $$ select 1000000000 $$;
create or replace function public.bot_limite_fundador() returns int language sql immutable as $$ select 1000000000 $$;
create or replace function public.bot_limite_de(p_uid uuid)
returns int language sql stable security definer set search_path = public as $$
  select public.bot_limite_mes() from public.perfis p where p.id = p_uid;
$$;
revoke all on function public.bot_limite_de(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.bot_limite_de(uuid) to service_role;
  end if;
end $$;
notify pgrst, 'reload schema';
