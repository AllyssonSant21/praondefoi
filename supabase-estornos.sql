-- =====================================================================
--  Pra Onde Foi? · ESTORNO NA FATURA DO CARTÃO
--  Rodar depois do supabase-compras-lote.sql. Pode rodar de novo.
--  O estorno fica guardado como um ajuste da fatura com valor negativo: desconta do total.
--  Compra comum e saldo anterior continuam só com valor positivo.
-- =====================================================================
alter table public.compras_cartao drop constraint if exists compras_cartao_valor_check;
alter table public.compras_cartao add constraint compras_cartao_valor_check
  check (valor > 0 or (ajuste and valor < 0 and parcelas = 1));

create or replace function public.salvar_estorno_fatura(p_id uuid, p_cartao uuid, p_mes date, p_valor numeric, p_desc text)
returns uuid language plpgsql security definer set search_path = public as $$
declare nid uuid; x public.compras_cartao%rowtype; d text := coalesce(nullif(btrim(coalesce(p_desc, '')), ''), 'Estorno');
begin
  if p_id is not null then
    select * into x from public.compras_cartao where id = p_id;
    if x.id is null or not public.eh_membro(x.controle_id) or not x.ajuste or x.valor >= 0 then raise exception 'Estorno não encontrado.'; end if;
  end if;
  -- mesmas conferências do saldo anterior (conta aprovada, participante, módulo ligado, mês, valor); depois troca o sinal
  nid := public.salvar_ajuste_fatura(p_id, p_cartao, p_mes, p_valor, d);
  update public.compras_cartao set valor = -abs(valor) where id = nid;
  return nid;
end $$;

-- o estorno que veio na importação faz parte dela: excluir a importação tira os dois juntos
create or replace function public.marcar_lote(p_lote uuid, p_cartao uuid, p_segundos int)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.exigir_aprovado();
  if p_lote is null or p_segundos is null or p_segundos not between 1 and 900 then raise exception 'Importação inválida.'; end if;
  update public.compras_cartao set lote = p_lote
   where cartao_id = p_cartao and user_id = auth.uid() and lote is null and (not ajuste or valor < 0)
     and criado_em >= now() - make_interval(secs => p_segundos) and public.eh_membro(controle_id);
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.salvar_estorno_fatura(uuid, uuid, date, numeric, text) from public, anon;
grant execute on function public.salvar_estorno_fatura(uuid, uuid, date, numeric, text) to authenticated;
notify pgrst, 'reload schema';
