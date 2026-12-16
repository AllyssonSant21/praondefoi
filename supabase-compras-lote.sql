-- =====================================================================
--  Pra Onde Foi? · APAGAR SÓ UMA PARCELA E A IMPORTAÇÃO INTEIRA (item 41)
--  Rode no SQL Editor → Run (HMG e prod). Pode rodar de novo sem problema.
--  · pular: parcelas que a pessoa apagou (a compra continua com as outras)
--  · lote:  compras que vieram juntas de uma importação de fatura
-- =====================================================================
alter table public.compras_cartao add column if not exists lote uuid;
alter table public.compras_cartao add column if not exists pular smallint[] not null default '{}';
create index if not exists compras_lote_idx on public.compras_cartao (lote) where lote is not null;

-- total de uma fatura: soma das parcelas que caem nela, menos as parcelas apagadas
create or replace function public.total_fatura(p_cartao uuid, p_mes date)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(
           case when j = 0 then valor - trunc(valor / parcelas, 2) * (parcelas - 1) else trunc(valor / parcelas, 2) end), 0)
    from (select c.valor, c.parcelas, c.pular,
                 c.parcela_ini - 1 + ((extract(year from age(p_mes, c.fatura)) * 12 + extract(month from age(p_mes, c.fatura)))::int) as j
            from public.compras_cartao c
           where c.cartao_id = p_cartao and c.fatura <= p_mes) x
   where j >= 0 and j < parcelas and not ((j + 1)::smallint = any(pular));
$$;

-- apagar só uma parcela (n = número da parcela, ex.: 3 de 10). Se não sobrar nenhuma, apaga a compra.
create or replace function public.excluir_parcela(p_id uuid, p_n int)
returns text language plpgsql security definer set search_path = public as $$
declare x public.compras_cartao%rowtype; novo smallint[];
begin
  perform public.exigir_aprovado();
  select * into x from public.compras_cartao where id = p_id for update;
  if x.id is null or not public.eh_membro(x.controle_id) then raise exception 'Compra não encontrada.'; end if;
  if x.user_id is distinct from auth.uid() and not public.eh_dono(x.controle_id) then raise exception 'Só quem lançou a compra pode excluir.'; end if;
  if x.ajuste then raise exception 'Isso é um saldo anterior da fatura. Tire pelo botão da fatura.'; end if;
  if p_n is null or p_n < x.parcela_ini or p_n > x.parcelas then raise exception 'Parcela inválida.'; end if;
  novo := array(select distinct v from unnest(x.pular || p_n::smallint) v order by v);
  if not exists (select 1 from generate_series(x.parcela_ini, x.parcelas) g where not (g::smallint = any(novo))) then
    delete from public.compras_cartao where id = p_id;
    return 'compra';
  end if;
  update public.compras_cartao set pular = novo where id = p_id;
  return 'parcela';
end $$;

-- depois de importar a fatura: marca as compras que a pessoa acabou de lançar nesse cartão como uma importação só
create or replace function public.marcar_lote(p_lote uuid, p_cartao uuid, p_segundos int)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.exigir_aprovado();
  if p_lote is null or p_segundos is null or p_segundos not between 1 and 900 then raise exception 'Importação inválida.'; end if;
  update public.compras_cartao set lote = p_lote
   where cartao_id = p_cartao and user_id = auth.uid() and lote is null and not ajuste
     and criado_em >= now() - make_interval(secs => p_segundos) and public.eh_membro(controle_id);
  get diagnostics n = row_count;
  return n;
end $$;

-- apagar tudo o que veio numa importação (só o que a pessoa pode apagar)
create or replace function public.excluir_lote(p_lote uuid)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.exigir_aprovado();
  delete from public.compras_cartao
   where lote = p_lote and public.eh_membro(controle_id)
     and (user_id = auth.uid() or public.eh_dono(controle_id));
  get diagnostics n = row_count;
  return n;
end $$;

do $$
declare f text;
begin
  foreach f in array array['excluir_parcela(uuid, int)', 'marcar_lote(uuid, uuid, int)', 'excluir_lote(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  execute 'revoke all on function public.total_fatura(uuid, date) from public, anon, authenticated';
end $$;
