-- =====================================================================
--  Pra Onde Foi? · ALEXA (canal novo do Detetive Grana, só no plano pago)
--  Rodar depois do supabase-bot8.sql e do supabase-liberacoes.sql. Pode rodar de novo.
--  Atenção: rodar de novo os scripts antigos do bot desfaz partes deste. Se rodar, rode este por último.
--
--  - a pessoa liga a Alexa com o mesmo código de 6 números do Detetive
--  - só quem tem "alexa_liberada" (plano pago; por enquanto o admin liga) consegue conectar e lançar
--  - a Alexa só apaga o que ela mesma lançou, na mesma conversa (até 10 minutos)
-- =====================================================================

-- ---------- quem pode ----------
alter table public.perfis add column if not exists alexa_liberada boolean not null default false;

create or replace function public.pode_alexa(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin or (p.alexa_liberada and p.bot_liberado) from public.perfis p where p.id = p_uid), false);
$$;

create or replace function public.meus_recursos() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('ia', public.pode_ia(auth.uid()), 'bot', public.pode_bot(auth.uid()), 'alexa', public.pode_alexa(auth.uid()));
$$;

-- ---------- canal ----------
-- 'tg' + id = Telegram · 'al' + 40 letras/números (resumo do id da Amazon) = Alexa · só números = WhatsApp
create or replace function public.bot_canal(p_wa text) returns text language sql immutable as $$
  select case when p_wa like 'tg%' then 'telegram' when p_wa like 'al%' then 'alexa' else 'whatsapp' end;
$$;

alter table public.whatsapp_vinculos drop constraint if exists whatsapp_vinculos_wa_id_check;
alter table public.whatsapp_vinculos add constraint whatsapp_vinculos_wa_id_check
  check (wa_id ~ '^((tg)?[0-9]{5,20}|al[0-9a-f]{40})$');

-- a coluna "canal" é calculada: para ensinar a Alexa, ela é recriada (os vínculos continuam)
do $$ begin
  if not exists (select 1 from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
                  where d.adrelid = 'public.whatsapp_vinculos'::regclass and a.attname = 'canal'
                    and pg_get_expr(d.adbin, d.adrelid) like '%alexa%') then
    alter table public.whatsapp_vinculos drop constraint if exists whatsapp_vinculos_user_canal_key;
    alter table public.whatsapp_vinculos drop column if exists canal;
    alter table public.whatsapp_vinculos add column canal text generated always as
      (case when wa_id like 'tg%' then 'telegram' when wa_id like 'al%' then 'alexa' else 'whatsapp' end) stored;
    alter table public.whatsapp_vinculos add constraint whatsapp_vinculos_user_canal_key unique (user_id, canal);
  end if;
end $$;

alter table public.lancamentos drop constraint if exists lancamentos_origem_ok;
alter table public.lancamentos add constraint lancamentos_origem_ok
  check (origem is null or origem in ('telegram', 'whatsapp', 'telegram_ia', 'whatsapp_ia', 'alexa'));

-- ---------- conectar e desligar ----------
create or replace function public.bot_vincular(p_wa text, p_msg text, p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.whatsapp_codigos%rowtype; n int; cnome text; v_canal text := public.bot_canal(p_wa);
begin
  select count(*) into n from public.whatsapp_msgs where wa_id = p_wa and not ok and criado_em > now() - interval '1 hour';
  if n >= 5 then return jsonb_build_object('erro', 'bloqueado'); end if;
  select * into c from public.whatsapp_codigos where codigo = p_codigo and expira > now();
  if c.user_id is null then
    update public.whatsapp_msgs set ok = false where id = p_msg;
    return jsonb_build_object('erro', 'invalido');
  end if;
  if not public.pode_bot(c.user_id) or (v_canal = 'alexa' and not public.pode_alexa(c.user_id)) then
    return jsonb_build_object('erro', 'nao_liberado');
  end if;
  if c.telefone is not null and v_canal = 'whatsapp' and not public.mesmo_celular(c.telefone, p_wa) then
    update public.whatsapp_msgs set ok = false where id = p_msg;
    return jsonb_build_object('erro', 'outro_numero');
  end if;
  delete from public.whatsapp_vinculos where wa_id = p_wa or (user_id = c.user_id and canal = v_canal);
  insert into public.whatsapp_vinculos (wa_id, user_id, controle_id) values (p_wa, c.user_id, c.controle_id);
  delete from public.whatsapp_codigos where user_id = c.user_id;
  select nome into cnome from public.controles where id = c.controle_id;
  return jsonb_build_object('ok', true, 'nome', (select nome from public.perfis where id = c.user_id), 'controle_nome', cnome);
end $$;

create or replace function public.whatsapp_meu()
returns table (canal text, final text, controle_id uuid, controle_nome text)
language sql stable security definer set search_path = public as $$
  select v.canal, case when v.canal = 'whatsapp' then right(v.wa_id, 4) end, v.controle_id, c.nome
    from public.whatsapp_vinculos v left join public.controles c on c.id = v.controle_id
   where v.user_id = auth.uid()
   order by v.canal;
$$;

create or replace function public.whatsapp_desligar(p_canal text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_canal is null or p_canal not in ('telegram', 'whatsapp', 'alexa') then raise exception 'Canal inválido.'; end if;
  delete from public.whatsapp_vinculos where user_id = auth.uid() and canal = p_canal;
  if not exists (select 1 from public.whatsapp_vinculos where user_id = auth.uid()) then
    delete from public.whatsapp_codigos where user_id = auth.uid();
  end if;
end $$;

-- ---------- lançar (igual ao bot8, com a Alexa) ----------
create or replace function public.bot_lancar(p_wa text, p_tipo text, p_desc text, p_cat text, p_valor numeric, p_data date, p_ia boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ctx jsonb := public.bot_contexto(p_wa); nid uuid; uid uuid; cid uuid; v_canal text := public.bot_canal(p_wa);
begin
  if ctx is null then return jsonb_build_object('erro', 'sem_vinculo'); end if;
  if not (ctx->>'aprovado')::boolean then return jsonb_build_object('erro', 'nao_aprovado'); end if;
  uid := (ctx->>'user_id')::uuid; cid := (ctx->>'controle_id')::uuid;
  if v_canal = 'alexa' and not public.pode_alexa(uid) then return jsonb_build_object('erro', 'nao_liberado'); end if;
  if cid is null then return jsonb_build_object('erro', 'sem_controle'); end if;
  if p_tipo not in ('exp', 'inc') or p_valor is null or p_valor <= 0 or p_valor > 9999999
     or p_data is null or abs(p_data - current_date) > 400 then
    return jsonb_build_object('erro', 'dados');
  end if;
  perform set_config('pof.origem', v_canal || (case when p_ia and v_canal <> 'alexa' then '_ia' else '' end), true);
  insert into public.lancamentos (user_id, tipo, descricao, categoria, valor, data, controle_id)
  values (uid, p_tipo, left(coalesce(nullif(btrim(p_desc), ''), p_cat), 200), left(p_cat, 60), round(p_valor, 2), p_data, cid)
  returning id into nid;
  perform set_config('pof.origem', '', true);
  update public.whatsapp_vinculos set ultimo_lanc = nid, ultimo_tipo = 'lanc', ultimo_id = nid where wa_id = p_wa;
  return jsonb_build_object('id', nid, 'controle_nome', ctx->>'controle_nome');
end $$;

-- ---------- desfazer pela Alexa ----------
-- só os ids que ela acabou de lançar nesta conversa, da mesma pessoa, marcados como "alexa" e com até 10 minutos
create or replace function public.alexa_desfazer(p_wa text, p_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid; r jsonb;
begin
  select user_id into uid from public.whatsapp_vinculos where wa_id = p_wa and canal = 'alexa';
  if uid is null then return jsonb_build_object('erro', 'sem_vinculo'); end if;
  with d as (
    delete from public.lancamentos
     where id = any(p_ids[1:20]) and user_id = uid and origem = 'alexa' and criado_em > now() - interval '10 minutes'
    returning descricao, valor)
  select jsonb_agg(jsonb_build_object('descricao', descricao, 'valor', valor)) into r from d;
  if r is null then return jsonb_build_object('erro', 'nada'); end if;
  update public.whatsapp_vinculos set ultimo_lanc = null, ultimo_tipo = null, ultimo_id = null where wa_id = p_wa;
  return jsonb_build_object('itens', r);
end $$;

-- ---------- painel do administrador ----------
create or replace function public.admin_liberar(alvo uuid, p_recurso text, sim boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'Apenas administradores.'; end if;
  if p_recurso = 'ia' then update public.perfis set ia_liberada = coalesce(sim, false) where id = alvo;
  elsif p_recurso = 'bot' then
    update public.perfis set bot_liberado = coalesce(sim, false) where id = alvo;
    if not coalesce(sim, false) then
      delete from public.whatsapp_vinculos where user_id = alvo;
      delete from public.whatsapp_codigos where user_id = alvo;
    end if;
  elsif p_recurso = 'alexa' then
    -- a Alexa usa o Detetive: ligar a Alexa liga o Detetive junto
    update public.perfis set alexa_liberada = coalesce(sim, false), bot_liberado = bot_liberado or coalesce(sim, false) where id = alvo;
    if not coalesce(sim, false) then delete from public.whatsapp_vinculos where user_id = alvo and canal = 'alexa'; end if;
  else raise exception 'Recurso inválido.';
  end if;
  if not found and not exists (select 1 from public.perfis where id = alvo) then raise exception 'Conta não encontrada.'; end if;
end $$;

drop function if exists public.admin_listar();
create function public.admin_listar()
returns table (id uuid, email text, status text, is_admin boolean, criado_em timestamptz, nome text, fundador boolean,
               wa_limite int, wa_padrao int, wa_usadas int, ia_limite int, ia_padrao int, ia_usadas int,
               ia_liberada boolean, bot_liberado boolean, canais text, alexa_liberada boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'Apenas administradores.'; end if;
  return query select p.id, p.email, p.status, p.is_admin, p.criado_em, p.nome, p.fundador,
                      p.wa_limite, case when p.fundador then public.bot_limite_fundador() else public.bot_limite_mes() end,
                      coalesce((select b.respostas from public.bot_uso b where b.user_id = p.id and b.mes = public.bot_mes_atual()), 0),
                      p.ia_limite, public.ia_limite_mes(),
                      coalesce((select i.leituras from public.ia_uso i where i.user_id = p.id and i.mes = public.bot_mes_atual()), 0),
                      p.ia_liberada, p.bot_liberado,
                      (select string_agg(v.canal, ',' order by v.canal) from public.whatsapp_vinculos v where v.user_id = p.id),
                      p.alexa_liberada
                 from public.perfis p order by p.criado_em desc;
end $$;

-- ---------- permissões ----------
do $$
declare f text;
begin
  foreach f in array array['pode_alexa(uuid)', 'bot_canal(text)', 'bot_vincular(text, text, text)', 'alexa_desfazer(text, uuid[])',
                           'bot_lancar(text, text, text, text, numeric, date, boolean)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
  foreach f in array array['meus_recursos()', 'whatsapp_meu()', 'whatsapp_desligar(text)', 'admin_liberar(uuid, text, boolean)', 'admin_listar()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
