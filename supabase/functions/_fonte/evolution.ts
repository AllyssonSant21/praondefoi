// =====================================================================
//  Pra Onde Foi? · BOT DO WHATSAPP PELA EVOLUTION API (não oficial)
//  (função do Supabase · gerada por _fonte/montar.py)
//  Recebe as mensagens do servidor da Evolution, entende o texto e lança no app.
//  Só RESPONDE quem escreveu; nunca começa conversa (menos risco de o número ser bloqueado).
//
//  Segredos (Supabase → Edge Functions → Secrets), colados por você:
//    EVO_URL        endereço do seu servidor, com https (ex.: https://zap.seudominio.com.br)
//    EVO_KEY        chave (apikey) da instância na Evolution
//    EVO_INSTANCIA  nome da instância (só letras, números, _ e -)
//    EVO_SECRET     uma senha que você inventa (só letras, números, _ e -; mínimo 20)
//  SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY o Supabase já coloca sozinho.
//  Importante: desligue "Verify JWT" nesta função (a Evolution não manda login).
//
//  Para ligar a Evolution a esta função, abra UMA vez no navegador:
//    https://SEU-PROJETO.supabase.co/functions/v1/whatsapp-evolution?configurar=SEU_EVO_SECRET
// =====================================================================

%%NUCLEO%%
// ------------------------------------------------------------------ Evolution

async function evo(caminho: string, corpo: unknown) {
  return fetch(`${env('EVO_URL').replace(/\/+$/, '')}/${caminho}/${encodeURIComponent(env('EVO_INSTANCIA'))}`, {
    method: 'POST', headers: { apikey: env('EVO_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo), signal: AbortSignal.timeout(30_000),
  });
}

async function enviarEvo(para: string, texto: string) {
  const r = await evo('message/sendText', { number: para, text: texto, delay: 1200, linkPreview: false });
  if (!r.ok) console.error('envio falhou', r.status, (await r.text()).slice(0, 300));
}

// número de quem mandou. O WhatsApp às vezes manda um código (@lid) no lugar do número: aí o número vem no "Alt".
// Grupo, status, canal e mensagem do próprio bot: null (ignora).
export function numeroEvo(key: any): string | null {
  if (!key || key.fromMe !== false) return null;
  const jid = [key.remoteJid, key.remoteJidAlt].find((x: any) => /^\d{8,15}@s\.whatsapp\.net$/.test(String(x || '')));
  if (!jid || /@(g\.us|broadcast|newsletter)$/.test(String(key.remoteJid))) return null;
  return String(jid).split('@')[0];
}

export function textoEvo(m: any): string | null {
  const t = m?.conversation ?? m?.extendedTextMessage?.text;
  return typeof t === 'string' ? t : null;
}

// foto, PDF ou áudio: o bot baixa só quando for ler
export function arquivoEvo(d: any): Canal['arquivo'] {
  const m = d?.message || {};
  const f = m.imageMessage || m.documentMessage || m.audioMessage;
  if (!f) return undefined;
  const padrao = m.imageMessage ? 'image/jpeg' : m.audioMessage ? 'audio/ogg' : '';
  // o tamanho pode vir como número, texto ou { low, high }
  const tam = Number(f.fileLength && typeof f.fileLength === 'object' ? f.fileLength.low : f.fileLength);
  return {
    mime: String(f.mimetype || padrao).split(';')[0].trim().toLowerCase(), tamanho: tam || 0,
    baixar: async () => {
      const r = await evo('chat/getBase64FromMediaMessage', { message: { key: d.key, message: d.message } });
      if (!r.ok) throw new Error('download falhou ' + r.status);
      const b64 = String((await r.json())?.base64 || '').replace(/^data:[^,]*,/, '');
      if (!b64) throw new Error('arquivo vazio');
      if (b64.length > IA_MAX_BYTES * 1.4) throw new Error('grande demais');
      return Uint8Array.from(atob(b64), x => x.charCodeAt(0));
    },
  };
}

const igual = (a: string, b: string) => {
  if (!a || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

// ------------------------------------------------------------------ saldo do mês (o mesmo do WhatsApp oficial)

const SALDO_ACABOU = '🕵️ *Seu saldo de mensagens do Detetive no WhatsApp acabou este mês.*\n\nContinue lançando pelo app ou pelo Telegram, que não têm limite. O saldo volta no dia 1º.';

function enviarContando(wa: string) {
  return async (texto: string) => {
    let extra = '';
    try {
      const s = await rpc('bot_contar_resposta', { p_wa: wa });
      if (s?.aviso80) extra = `\n\n_⚠️ Restam ${s.restam} mensagens do Detetive no WhatsApp este mês. O app e o Telegram não têm limite._`;
    } catch (err) { console.error('saldo', err); }
    await enviarEvo(wa, texto + extra);
  };
}

async function receber(d: any) {
  const wa = numeroEvo(d?.key);
  if (!wa || !d.key.id || !d.message) return;
  // reação, figurinha, "apagou a mensagem" etc.: não responde
  const texto = textoEvo(d.message), arquivo = texto == null ? arquivoEvo(d) : undefined;
  if (texto == null && !arquivo) return;
  // mensagem velha (o servidor ficou desligado mais de 1 dia): não responde fora de hora
  const quando = Number(d.messageTimestamp);
  if (quando && Date.now() / 1000 - quando > 86_400) return;
  const saldo = await rpc('bot_saldo', { p_wa: wa }).catch(() => null);
  if (saldo?.esgotado) {
    if (!saldo.avisou_fim) { await rpc('bot_marcar_fim', { p_wa: wa }); await enviarEvo(wa, SALDO_ACABOU); }
    return;
  }
  await tratar({ nome: 'WhatsApp', id: wa, msgId: 'evo' + String(d.key.id), fuso: fusoDoNumero(wa), enviadaEm: quando,
                 texto, arquivo, enviar: enviarContando(wa) });
}

// ------------------------------------------------------------------ servidor

export async function atender(req: Request): Promise<Response> {
  const segredo = env('EVO_SECRET');

  // 1) configuração (uma vez): diz para a Evolution mandar as mensagens para esta função
  if (req.method === 'GET') {
    if (segredo.length < 20 || !igual(new URL(req.url).searchParams.get('configurar') || '', segredo)) return new Response('forbidden', { status: 403 });
    const url = env('EVO_PUBLIC_URL') || `${env('SUPABASE_URL')}/functions/v1/whatsapp-evolution`;
    let ok = false, motivo = '';
    try {
      const r = await evo('webhook/set', { webhook: { enabled: true, url, headers: { 'x-pof-segredo': segredo }, byEvents: false, base64: false, events: ['MESSAGES_UPSERT'] } });
      ok = r.ok; if (!ok) motivo = `a Evolution respondeu ${r.status}. Confira EVO_KEY e EVO_INSTANCIA.`;
    } catch { motivo = 'não consegui falar com o servidor. Confira EVO_URL.'; }
    return new Response(ok ? '✅ Evolution ligada a esta função. Pode mandar mensagem para o número.' : `❌ Não deu: ${motivo}`,
      { status: ok ? 200 : 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (req.method !== 'POST') return new Response('ok');

  // 2) mensagens: só aceita o que veio do seu servidor (ele manda o segredo no cabeçalho)
  if (segredo.length < 20 || !igual(req.headers.get('x-pof-segredo') || '', segredo)) return new Response('forbidden', { status: 401 });

  let u: any; try { u = await req.json(); } catch { return new Response('ok'); }
  if (u?.event !== 'messages.upsert' || u.instance !== env('EVO_INSTANCIA')) return new Response('ok');
  const trabalho = (async () => {
    for (const d of Array.isArray(u.data) ? u.data : [u.data]) {
      try { await receber(d); } catch (err) { console.error('mensagem', err); }
    }
  })();
  // responde na hora e continua trabalhando (ler um PDF demora mais que os 30 s que a Evolution espera)
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(trabalho); else await trabalho;
  return new Response('ok');
}

const Deno_ = (globalThis as any).Deno;
if (Deno_?.serve) Deno_.serve(atender);
