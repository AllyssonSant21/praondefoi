// =====================================================================
//  Pra Onde Foi? · ALEXA (função do Supabase · gerada por _fonte/montar.py)
//  A Alexa manda a frase, o entendedor do Detetive entende e lança no app.
//  Só LANÇA e desfaz o que acabou de lançar. Nunca fala saldo, resumo ou extrato.
//
//  Segredos (Supabase → Edge Functions → Secrets):
//    ALEXA_SKILL_ID   o ID da skill (amzn1.ask.skill.…). Não é senha, só trava a função na sua skill.
//  SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY o Supabase já coloca sozinho.
//  Importante: desligue "Verify JWT" (a Amazon não manda login; a assinatura dela é conferida aqui).
// =====================================================================

%%NUCLEO%%
// ------------------------------------------------------------------ fala

export const falarValor = (v: number) => {
  const c = Math.round(v * 100), r = Math.floor(c / 100), ct = c % 100;
  const rs = r ? `${r} ${r === 1 ? 'real' : 'reais'}` : '', cs = ct ? `${ct} ${ct === 1 ? 'centavo' : 'centavos'}` : '';
  return [rs, cs].filter(Boolean).join(' e ');
};
const falarData = (iso: string, hoje: string) => {
  const d = dataBonita(iso, hoje);
  return d === 'hoje' ? '' : /^\d/.test(d) ? `, dia ${Number(iso.slice(8, 10))} de ${nomeMes(iso)}` : `, ${d}`;
};
const falarLanc = (l: Lanc, hoje: string) =>
  `${falarValor(l.valor)} de ${l.descricao}${norm(l.descricao) === norm(l.categoria) ? '' : `, em ${l.categoria}`}${l.tipo === 'inc' ? ', como entrada' : ''}${falarData(l.data, hoje)}`;

const DIGITOS: Record<string, string> = { zero: '0', um: '1', uma: '1', dois: '2', duas: '2', tres: '3', quatro: '4', cinco: '5', seis: '6', meia: '6', sete: '7', oito: '8', nove: '9' };
// "quatro oito dois nove um três", "482 913" ou "48213" (a Alexa come o zero da frente) → 6 números
export function lerCodigo(t: string, curto = false): string | null {
  const d = norm(t).split(/[\s,.-]+/).map(p => DIGITOS[p] ?? p).join(' ').replace(/^(o |meu |e |codigo |conectar )+/, '').replace(/ /g, '');
  if (/^\d{6}$/.test(d)) return d;
  return curto && /^\d{3,5}$/.test(d) ? d.padStart(6, '0') : null;
}

// ------------------------------------------------------------------ conversa

type Sessao = { pend?: { falta: 'valor' | 'confirmar'; texto: string; lancs?: Lanc[] }; ids?: string[] };
export type Resposta = { fala: string; sessao: Sessao; fim?: boolean; espera?: 'frase' | 'codigo' | 'livre' };
const EXEMPLO = 'Fale, por exemplo: gastei 50 reais de mercado.';
const CONECTAR = 'Para começar, abra o aplicativo Pra Onde Foi, toque no Detetive Grana e escolha Alexa. Vai aparecer um código de seis números. Qual é o código?';

export async function conversar(wa: string, msgId: string, texto: string, sessao: Sessao, fuso: string, ehCodigo = false): Promise<Resposta> {
  const ctx = await rpc('bot_contexto', { p_wa: wa });
  const cod = lerCodigo(texto, ehCodigo);

  if (!ctx || (ehCodigo && cod)) {
    if (!cod) return { fala: ehCodigo && texto ? 'Não entendi o código. Fale os seis números, um por um.' : CONECTAR, sessao: {}, espera: 'codigo' };
    const r = await rpc('bot_vincular', { p_wa: wa, p_msg: msgId, p_codigo: cod });
    if (r?.ok) return { fala: `Pronto, conectado! Vou anotar em ${r.controle_nome}. ${EXEMPLO}`, sessao: {}, espera: 'frase' };
    if (r?.erro === 'nao_liberado') return { fala: 'A Alexa faz parte do plano pago do Pra Onde Foi, e ele não está ativo nessa conta. Veja no aplicativo como assinar.', sessao: {}, fim: true };
    if (r?.erro === 'bloqueado') return { fala: 'Foram muitas tentativas com o código errado. Espere uma hora e gere um código novo no aplicativo.', sessao: {}, fim: true };
    return { fala: 'Esse código não vale. Ele dura quinze minutos. Confira no aplicativo e fale os seis números de novo.', sessao: {}, espera: 'codigo' };
  }
  if (!ctx.aprovado) return { fala: 'Sua conta ainda não está liberada no aplicativo.', sessao: {}, fim: true };
  if (!texto) return { fala: 'O que você quer anotar?', sessao, espera: 'frase' };

  const hoje = hojeEm(fuso), cats = ctx.categorias || [], dic: Dic = ctx.dicionario || [];
  const lancar = async (ls: Lanc[]): Promise<Resposta> => {
    const ids: string[] = [];
    for (const l of ls) {
      const r = await lancarNoBanco(wa, l);
      if (r?.erro === 'nao_liberado') return { fala: 'A Alexa faz parte do plano pago, e ele não está ativo na sua conta. Veja no aplicativo como assinar.', sessao: {}, fim: true };
      if (r?.erro || !r?.id) return { fala: ids.length ? 'Lancei só uma parte. Confira no aplicativo.' : 'Não consegui lançar agora. Tente de novo daqui a pouco.', sessao: { ids }, fim: true };
      ids.push(r.id);
    }
    return { fala: `Lancei ${ls.map(l => falarLanc(l, hoje)).join('; e ')}. Mais alguma coisa?`, sessao: { ids }, espera: 'frase' };
  };

  // resposta a uma pergunta da Alexa
  const pend = sessao.pend;
  let dito = texto;
  sessao = { ids: sessao.ids };
  if (pend?.falta === 'confirmar' && pend.lancs) {
    const t = entender(texto, hoje, cats, dic).tipo;
    if (t === 'sim') return lancar(pend.lancs);
    if (t === 'nao' || t === 'cancelar') return { fala: 'Tudo bem, não lancei. Pode falar de novo do seu jeito.', sessao, espera: 'frase' };
  } else if (pend?.falta === 'valor') dito = completarPendente({ texto: pend.texto, falta: 'valor' }, texto) || texto;

  const cmd = entender(dito, hoje, cats, dic);
  switch (cmd.tipo) {
    case 'lancar':
      if (cmd.lancs.some(l => l.duvida))
        return { fala: `Entendi ${cmd.lancs.map(l => falarLanc(l, hoje)).join('; e ')}. Está certo? Diga sim ou não.`, sessao: { ...sessao, pend: { falta: 'confirmar', texto: dito, lancs: cmd.lancs } }, espera: 'livre' };
      return lancar(cmd.lancs);
    case 'perguntar':
      if (cmd.falta === 'valor') return { fala: `Quanto foi ${cmd.rotulo.toLowerCase()}?`, sessao: { ...sessao, pend: { falta: 'valor', texto: cmd.texto } }, espera: 'frase' };
      break;
    case 'pagar': {
      // conta cadastrada se paga no app: lançar aqui contaria duas vezes
      const abertas = ctx.tem_contas ? (await rpc('bot_contas_abertas', { p_wa: wa })) || [] : [];
      if (acharConta(cmd.busca, abertas).length) return { fala: `${cap(cmd.rotulo)} está em Contas a pagar. Marque como paga no aplicativo, para não contar duas vezes. Quer anotar outra coisa?`, sessao, espera: 'frase' };
      if (cmd.lanc) return cmd.lanc.duvida
        ? { fala: `Entendi ${falarLanc(cmd.lanc, hoje)}. Está certo? Diga sim ou não.`, sessao: { ...sessao, pend: { falta: 'confirmar', texto: dito, lancs: [cmd.lanc] } }, espera: 'livre' }
        : lancar([cmd.lanc]);
      return { fala: `Quanto foi ${cmd.rotulo.toLowerCase()}?`, sessao: { ...sessao, pend: { falta: 'valor', texto: dito } }, espera: 'frase' };
    }
    case 'desfazer': {
      const r = sessao.ids?.length ? await rpc('alexa_desfazer', { p_wa: wa, p_ids: sessao.ids }) : null;
      if (!r?.itens) return { fala: 'Só consigo desfazer o que acabei de lançar nesta conversa. Para apagar outro, use o aplicativo.', sessao: {}, espera: 'frase' };
      return { fala: `Desfeito: ${r.itens.map((i: any) => `${falarValor(Number(i.valor))} de ${i.descricao}`).join('; e ')}. Quer anotar outra coisa?`, sessao: {}, espera: 'frase' };
    }
    case 'nao': case 'cancelar': return { fala: 'Até mais!', sessao: {}, fim: true };
    case 'sim': return { fala: 'Pode falar.', sessao, espera: 'frase' };
    case 'resumo': return { fala: 'Por privacidade, não falo os valores do seu mês em voz alta. Veja no aplicativo. Quer anotar alguma coisa?', sessao, espera: 'frase' };
    case 'editar_ultimo': case 'editar_ajuda': case 'editar_conta':
      return { fala: 'Por aqui eu não corrijo. Se acabei de lançar errado, diga desfazer e fale de novo.', sessao, espera: 'frase' };
    case 'ajuda': return { fala: `Eu anoto seus gastos e entradas. ${EXEMPLO} Se eu errar, diga desfazer. O que você quer anotar?`, sessao, espera: 'frase' };
    case 'nao_entendi': case 'codigo': case 'desligar': return { fala: `Não entendi. ${EXEMPLO}`, sessao, espera: 'frase' };
  }
  return { fala: 'Contas a pagar você cadastra no aplicativo. Aqui eu anoto gastos e entradas. O que você quer anotar?', sessao, espera: 'frase' };
}

// cada intenção vira uma frase, como se a pessoa tivesse escrito
const VERBO: Record<string, string> = { AnotarIntent: '', GasteiIntent: 'gastei ', RecebiIntent: 'recebi ', PagueiIntent: 'paguei ' };
export async function responder(corpo: any): Promise<any> {
  const rq = corpo.request || {}, intent = rq.intent?.name || '';
  const wa = 'al' + (await sha256(String(corpo.context.System.user.userId))).slice(0, 40);
  let sessao: Sessao = corpo.session?.attributes || {}, r: Resposta;

  if (rq.type === 'SessionEndedRequest') return { version: '1.0', response: {} };
  if (['AMAZON.StopIntent', 'AMAZON.CancelIntent', 'AMAZON.NavigateHomeIntent'].includes(intent)) r = { fala: 'Até mais!', sessao: {}, fim: true };
  else {
    const reg = await rpc('bot_registrar_msg', { p_id: 'al' + String(rq.requestId), p_wa: wa });
    if (reg === 'limite') r = { fala: 'Foram muitos pedidos seguidos. Tente de novo em um minuto.', sessao: {}, fim: true };
    else if (reg === 'repetida') r = { fala: 'Já anotei esse pedido. Confira no aplicativo.', sessao, fim: true };
    else {
      const slot = (n: string) => String(rq.intent?.slots?.[n]?.value ?? '').slice(0, 300).trim();
      const ehCodigo = intent === 'CodigoIntent';
      const texto = rq.type === 'LaunchRequest' ? '' : ehCodigo ? slot('codigo')
        : intent in VERBO ? (slot('frase') ? VERBO[intent] + slot('frase') : '')
        : intent === 'DesfazerIntent' ? 'desfazer' : intent === 'AMAZON.YesIntent' ? 'sim' : intent === 'AMAZON.NoIntent' ? 'não'
        : intent === 'ResumoIntent' ? 'resumo' : intent === 'AMAZON.HelpIntent' ? 'ajuda' : 'hum';
      r = await conversar(wa, 'al' + String(rq.requestId), texto, sessao, await fusoDoAparelho(corpo.context.System), ehCodigo);
    }
  }
  const fala = { type: 'PlainText', text: r.fala };
  const dir = r.espera === 'frase' ? ['AnotarIntent', 'frase'] : r.espera === 'codigo' ? ['CodigoIntent', 'codigo'] : null;
  return {
    version: '1.0', sessionAttributes: r.sessao,
    response: {
      outputSpeech: fala, shouldEndSession: !!r.fim,
      ...(r.fim ? {} : { reprompt: { outputSpeech: r.espera === 'livre' ? { type: 'PlainText', text: 'Diga sim ou não.' } : { type: 'PlainText', text: r.espera === 'codigo' ? 'Quais são os seis números?' : 'Quer anotar mais alguma coisa?' } } }),
      ...(dir ? { directives: [{ type: 'Dialog.ElicitSlot', slotToElicit: dir[1],
        updatedIntent: { name: dir[0], confirmationStatus: 'NONE', slots: { [dir[1]]: { name: dir[1], confirmationStatus: 'NONE' } } } }] } : {}),
    },
  };
}

const sha256 = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');

// o "hoje" é o do lugar onde está o aparelho (a Amazon informa sem pedir permissão)
async function fusoDoAparelho(s: any): Promise<string> {
  const padrao = env('BOT_FUSO') || 'America/Sao_Paulo';
  try {
    const u = new URL(s.apiEndpoint);
    if (u.protocol !== 'https:' || !u.hostname.endsWith('.amazonalexa.com')) return padrao;
    const r = await fetch(`${u.origin}/v2/devices/${encodeURIComponent(s.device.deviceId)}/settings/System.timeZone`,
      { headers: { Authorization: `Bearer ${s.apiAccessToken}` }, signal: AbortSignal.timeout(1200) });
    const f = r.ok ? await r.json() : null;
    return typeof f === 'string' && /^[A-Za-z_]+\/[A-Za-z_/+-]+$/.test(f) ? f : padrao;
  } catch { return padrao; }
}

// ------------------------------------------------------------------ o pedido veio mesmo da Amazon?

export function urlCertificadoOk(x: string): string | null {
  try {
    const u = new URL(x);   // já resolve "..", e a porta 443 some
    const p = u.pathname.replace(/\/{2,}/g, '/');
    return u.protocol === 'https:' && u.hostname === 's3.amazonaws.com' && !u.port && !u.username && p.startsWith('/echo.api/') ? `https://s3.amazonaws.com${p}` : null;
  } catch { return null; }
}
// certificados raiz públicos da Amazon (Amazon Root CA 1 e Starfield Services Root G2)
const RAIZES = [`-----BEGIN CERTIFICATE-----
MIID7zCCAtegAwIBAgIBADANBgkqhkiG9w0BAQsFADCBmDELMAkGA1UEBhMCVVMxEDAOBgNV
BAgTB0FyaXpvbmExEzARBgNVBAcTClNjb3R0c2RhbGUxJTAjBgNVBAoTHFN0YXJmaWVsZCBU
ZWNobm9sb2dpZXMsIEluYy4xOzA5BgNVBAMTMlN0YXJmaWVsZCBTZXJ2aWNlcyBSb290IENl
cnRpZmljYXRlIEF1dGhvcml0eSAtIEcyMB4XDTA5MDkwMTAwMDAwMFoXDTM3MTIzMTIzNTk1
OVowgZgxCzAJBgNVBAYTAlVTMRAwDgYDVQQIEwdBcml6b25hMRMwEQYDVQQHEwpTY290dHNk
YWxlMSUwIwYDVQQKExxTdGFyZmllbGQgVGVjaG5vbG9naWVzLCBJbmMuMTswOQYDVQQDEzJT
dGFyZmllbGQgU2VydmljZXMgUm9vdCBDZXJ0aWZpY2F0ZSBBdXRob3JpdHkgLSBHMjCCASIw
DQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBANUMOsQq+U7i9b4Zl1+OiFOxHz/Lz58gE20p
OsgPfTz3a3Y4Y9k2YKibXlwAgLIvWX/2h/klQ4bnaRtSmpDhcePYLQ1Ob/bISdm28xpWriu2
dBTrz/sm4xq6HZYuajtYlIlHVv8loJNwU4PahHQUw2eeBGg6345AWh1KTs9DkTvnVtYAcMtS
7nt9rjrnvDH5RfbCYM8TWQIrgMw0R9+53pBlbQLPLJGmpufehRhJfGZOozptqbXuNC66DQO4
M99H67FrjSXZm86B0UVGMpZwh94CDklDhbZsc7tk6mFBrMnUVN+HL8cisibMn1lUaJ/8viov
xFUcdUBgF4UCVTmLfwUCAwEAAaNCMEAwDwYDVR0TAQH/BAUwAwEB/zAOBgNVHQ8BAf8EBAMC
AQYwHQYDVR0OBBYEFJxfAN+qAdcwKziIorhtSpzyEZGDMA0GCSqGSIb3DQEBCwUAA4IBAQBL
NqaEd2ndOxmfZyMIbw5hyf2E3F/YNoHN2BtBLZ9g3ccaaNnRbobhiCPPE95Dz+I0swSdHynV
v/heyNXBve6SbzJ08pGCL72CQnqtKrcgfU28elUSwhXqvfdqlS5sdJ/PHLTyxQGjhdByPq1z
qwubdQxtRbeOlKyWN7Wg0I8VRw7j6IPdj/3vQQF3zCepYoUz8jcI73HPdwbeyBkdiEDPfUYd
/x7H4c7/I9vG+o1VTqkC50cRRj70/b17KSa7qWFiNyi2LSr2EIZkyXCn0q23KXB56jzaYyWf
/Wi3MOxw+3WKt21gZ7IeyLnp2KhvAotnDU0mV3HaIPzBSlCNsSi6
-----END CERTIFICATE-----`, `-----BEGIN CERTIFICATE-----
MIIDQTCCAimgAwIBAgITBmyfz5m/jAo54vB4ikPmljZbyjANBgkqhkiG9w0BAQsFADA5MQsw
CQYDVQQGEwJVUzEPMA0GA1UEChMGQW1hem9uMRkwFwYDVQQDExBBbWF6b24gUm9vdCBDQSAx
MB4XDTE1MDUyNjAwMDAwMFoXDTM4MDExNzAwMDAwMFowOTELMAkGA1UEBhMCVVMxDzANBgNV
BAoTBkFtYXpvbjEZMBcGA1UEAxMQQW1hem9uIFJvb3QgQ0EgMTCCASIwDQYJKoZIhvcNAQEB
BQADggEPADCCAQoCggEBALJ4gHHKeNXjca9HgFB0fW7Y14h29Jlo91ghYPl0hAEvrAIthtOg
Q3pOsqTQNroBvo3bSMgHFzZM9O6II8c+6zf1tRn4SWiw3te5djgdYZ6k/oI2peVKVuRF4fn9
tBb6dNqcmzU5L/qwIFAGbHrQgLKm+a/sRxmPUDgH3KKHOVj4utWp+UhnMJbulHheb4mjUcAw
hmahRWa6VOujw5H5SNz/0egwLX0tdHA114gk957EWW67c4cX8jJGKLhD+rcdqsq08p8kDi1L
93FcXmn/6pUCyziKrlA4b9v7LWIbxcceVOF34GfID5yHI9Y/QCB/IIDEgEw+OyQmjgSubJrI
qg0CAwEAAaNCMEAwDwYDVR0TAQH/BAUwAwEB/zAOBgNVHQ8BAf8EBAMCAYYwHQYDVR0OBBYE
FIQYzIU07LwMlJQuCFmcx7IQTgoIMA0GCSqGSIb3DQEBCwUAA4IBAQCY8jdaQZChGsV2USgg
NiMOruYou6r4lK5IpDB/G/wkjUu0yKGX9rbxenDIU5PMCCjjmCXPI6T53iHTfIUJrU6adTrC
C2qJeHZERxhlbI1Bjjt/msv0tadQ1wUsN+gDS63pYaACbvXy8MWy7Vu33PqUXHeeE6V/Uq2V
8viTO96LXFvKWlJbYK8U90vvo/ufQJVtMVT8QtPHRh8jrdkPSHCa2XV4cdFyQzR1bldZwgJc
JmApzyMZFo6IQ6XU5MsI+yMRQ+hDKXJioaldXgjUkK642M4UwtBV8ob2xJNDd2ZhwLnoQdeX
eGADbkpyrqXRfboQnoZsG4q5WTP468SQvvG5
-----END CERTIFICATE-----`];
const guardados = new Map<string, any>();
// "forge" = node-forge (lê os certificados); "raizes" = certificados raiz em que confiamos (Amazon e Starfield)
export async function assinaturaOk(forge: any, raizes: string[], cab: Headers, corpo: Uint8Array, agora = new Date()): Promise<boolean> {
  try {
    const url = urlCertificadoOk(cab.get('signaturecertchainurl') || ''), ass = cab.get('signature-256') || '';
    if (!url || !ass) return false;
    let certs = guardados.get(url);
    if (!certs) {
      const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(4000) });
      if (!r.ok) return false;
      certs = ((await r.text()).match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || []).map(p => forge.pki.certificateFromPem(p));
      if (!certs.length || certs.length > 6) return false;
    }
    const alt = certs[0].getExtension('subjectAltName')?.altNames || [];
    if (!alt.some((a: any) => a.type === 2 && a.value === 'echo-api.amazon.com')) return false;
    // cada certificado foi assinado pelo próximo, e o último por uma raiz confiável
    forge.pki.verifyCertificateChain(forge.pki.createCaStore(raizes), [...certs], { validityCheckDate: agora });
    const md = forge.md.sha256.create();
    md.update(forge.util.createBuffer(corpo).getBytes());
    if (!certs[0].publicKey.verify(md.digest().bytes(), forge.util.decode64(ass))) return false;
    guardados.clear(); guardados.set(url, certs);
    return true;
  } catch (e) { console.error('assinatura', (e as any)?.message || e); return false; }
}
export const horarioOk = (iso: string, agora = Date.now()) => Math.abs(agora - Date.parse(iso)) <= 150_000;   // NaN → false

// ------------------------------------------------------------------ servidor

const Deno_ = (globalThis as any).Deno;
if (Deno_?.serve) {
  const forge = (await import('npm:node-forge@1.3.3' as string)).default;
  Deno_.serve(async (req: Request) => {
    if (req.method !== 'POST') return new Response('ok');
    const bruto = new Uint8Array(await req.arrayBuffer());
    let corpo: any = null;
    try { corpo = JSON.parse(new TextDecoder().decode(bruto)); } catch { /* 400 abaixo */ }
    const skill = env('ALEXA_SKILL_ID');
    if (!corpo || !skill || corpo.context?.System?.application?.applicationId !== skill || !horarioOk(corpo.request?.timestamp)
        || !await assinaturaOk(forge, RAIZES, req.headers, bruto)) return new Response('bad request', { status: 400 });
    try { return Response.json(await responder(corpo)); }
    catch (err) {
      console.error('alexa', err);
      return Response.json({ version: '1.0', response: { outputSpeech: { type: 'PlainText', text: 'Tive um problema agora. Confira no aplicativo se o lançamento entrou antes de repetir.' }, shouldEndSession: true } });
    }
  });
}
