import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const forge = createRequire('/tmp/w/')('node-forge');
const q = (s: string) => execFileSync('psql', ['-h','/tmp/pg','-p','5544','-U','postgres','-qAt','-v','ON_ERROR_STOP=1','-c', s], { encoding: 'utf8', stdio: ['ignore','pipe','pipe'] }).trim();
(globalThis as any).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: 'http://db', SUPABASE_SERVICE_ROLE_KEY: 'sb_x' } as any)[k] } };
const lit = (v: any) => v === null ? 'null' : Array.isArray(v) ? `array['${v.join("','")}']::uuid[]` : typeof v === 'number' || typeof v === 'boolean' ? String(v) : typeof v === 'object' ? `'${JSON.stringify(v).replace(/'/g,"''")}'::jsonb` : `'${String(v).replace(/'/g,"''")}'`;
let pem = '';
globalThis.fetch = (async (u: any, o: any) => {
  u = String(u);
  if (u.startsWith('https://s3.amazonaws.com/')) return new Response(pem);
  if (u.includes('System.timeZone')) return Response.json('America/Cuiaba');
  const n = u.split('/').pop(), a = JSON.parse(o.body);
  const out = q(`set role service_role; select to_jsonb(public.${n}(${Object.entries(a).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')}))`);
  return new Response(out || 'null');
}) as any;
const A = await import('/home/claude/allyssonsant21/praondefoi/supabase/functions/alexa-bot/index.ts');
let ok = 0, ruim = 0;
const t = (nome: string, c: any, x?: any) => { c ? ok++ : (ruim++, console.log('✗', nome, x ?? '')); };
const U1 = '11111111-1111-1111-1111-111111111111', U2 = '22222222-2222-2222-2222-222222222222';
q(`delete from lancamentos; delete from auth.users; delete from whatsapp_msgs; insert into auth.users(id,email) values ('${U1}','a@a.com'); insert into auth.users(id,email) values ('${U2}','b@b.com');
   update perfis set status='aprovado'; update perfis set is_admin=false, bot_liberado=true, alexa_liberada=false`);
const como = (u: string, s: string) => q(`set request.jwt.claim.sub='${u}'; set role authenticated; ${s}`);
const codigo = (u: string) => como(u, `select whatsapp_gerar_codigo((select id from controles where dono='${u}' and pessoal))`);
como(U1, 'select garantir_controle_pessoal()'); como(U2, 'select garantir_controle_pessoal()');
let n = 0;
class Eco { s: any = {}; user; constructor(u: string) { this.user = u; }
  async diz(intent: string | null, slots: any = {}) {
    const c = { session: { attributes: this.s }, context: { System: { user: { userId: this.user }, device: { deviceId: 'd' }, apiEndpoint: 'https://api.amazonalexa.com', apiAccessToken: 'x' } },
      request: { type: intent ? 'IntentRequest' : 'LaunchRequest', requestId: 'r' + (++n), intent: intent ? { name: intent, slots: Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, { name: k, value: v }])) } : undefined } };
    const r = await A.responder(c); this.s = r.sessionAttributes || {}; if (process.env.V) console.log('  >', intent, JSON.stringify(slots), '\n  <', r.response.outputSpeech.text);
    return r.response; }
  nova() { this.s = {}; } }
const e1 = new Eco('amzn1.ask.account.UM'), e2 = new Eco('amzn1.ask.account.DOIS');
const txt = (r: any) => r.outputSpeech.text, qt = () => Number(q('select count(*) from lancamentos'));
let r = await e1.diz(null); t('sem vinculo pede codigo', /código/.test(txt(r)) && r.directives[0].slotToElicit === 'codigo');
let c = codigo(U1);
r = await e1.diz('CodigoIntent', { codigo: c }); t('sem plano recusa', /plano pago/.test(txt(r)) && r.shouldEndSession, txt(r));
q(`update perfis set alexa_liberada=true where id='${U1}'`);
q(`insert into whatsapp_vinculos(wa_id,user_id) values ('5565999990000','${U1}'),('tg123456','${U1}')`);
r = await e1.diz('CodigoIntent', { codigo: '1' }); t('codigo curto', !/conectado/.test(txt(r)));
r = await e1.diz('CodigoIntent', { codigo: String(Number(c)) }); t('conecta', /conectado/.test(txt(r)), txt(r));
t('WhatsApp e Telegram continuam', q(`select string_agg(canal,',' order by canal) from whatsapp_vinculos where user_id='${U1}'`) === 'alexa,telegram,whatsapp');
r = await e1.diz('AnotarIntent', { frase: '50 reais de mercado' }); t('lança', /^Lancei 50 reais de Mercado\./.test(txt(r)) && qt() === 1, txt(r));
t('origem/conta', q('select user_id||origem||valor||categoria from lancamentos') === U1 + 'alexa50.00Mercado');
r = await e1.diz('DesfazerIntent'); t('desfaz', /Desfeito/.test(txt(r)) && qt() === 0, txt(r));
r = await e1.diz('DesfazerIntent'); t('nao desfaz 2x', /Só consigo/.test(txt(r)));
r = await e1.diz('GasteiIntent', { frase: '32 reais e 50 centavos na farmácia' }); t('centavos', /32 reais e 50 centavos/.test(txt(r)), txt(r));
e1.nova(); r = await e1.diz('DesfazerIntent'); t('outra conversa não apaga', /Só consigo/.test(txt(r)) && qt() === 1);
const manual = q(`insert into lancamentos(user_id,tipo,descricao,categoria,valor,data,controle_id) select '${U1}','exp','x','Outros',9,current_date,id from controles where dono='${U1}' and pessoal returning id`);
e1.s = { ids: [manual] }; r = await e1.diz('DesfazerIntent'); t('não apaga o do app', qt() === 2);
await e1.diz('GasteiIntent', { frase: '10 de uber' }); q(`update lancamentos set criado_em=now()-interval '11 minutes' where descricao='Uber'`); await e1.diz('DesfazerIntent'); t('não apaga depois de 10 min', qt() === 3);
q('delete from whatsapp_msgs'); e1.nova(); r = await e1.diz('RecebiIntent', { frase: '1200 de freela' }); t('entrada', /1200 reais.*entrada/.test(txt(r)), txt(r));
r = await e1.diz('AnotarIntent', { frase: 'farmácia' }); t('pergunta valor', /Quanto foi/.test(txt(r)), txt(r));
r = await e1.diz('AnotarIntent', { frase: '30 reais' }); t('completa', /Lancei 30 reais de Farmácia/.test(txt(r)), txt(r));
const antes = qt(); r = await e1.diz('AnotarIntent', { frase: '20 de xpto' }); t('dúvida pergunta', /Está certo/.test(txt(r)) && qt() === antes && !r.directives, txt(r));
r = await e1.diz('AMAZON.NoIntent'); t('não → não lança', qt() === antes, txt(r));
await e1.diz('AnotarIntent', { frase: '20 de xpto' }); r = await e1.diz('AMAZON.YesIntent'); t('sim → lança', qt() === antes + 1, txt(r));
r = await e1.diz('PagueiIntent', { frase: '80 reais de luz' }); t('paguei sem conta lança', /Lancei/.test(txt(r)), txt(r));
q('delete from whatsapp_msgs'); q(`insert into contas(controle_id,criado_por,nome,categoria,valor,dia,tipo,inicio) select id,'${U1}','Luz','Contas',180,20,'fixa',date_trunc('month',current_date)::date from controles where dono='${U1}' and pessoal`);
const m = qt(); r = await e1.diz('PagueiIntent', { frase: 'a luz' }); t('conta cadastrada vai pro app', /Contas a pagar/.test(txt(r)) && qt() === m, txt(r));
r = await e1.diz('ResumoIntent'); t('não fala resumo', /privacidade/.test(txt(r)) && !/\d/.test(txt(r)));
r = await e1.diz('AnotarIntent', { frase: 'quanto gastei esse mês' }); t('resumo por frase', !/\d{2,} reais/.test(txt(r)) || /por exemplo/.test(txt(r)), txt(r));
r = await e1.diz('AnotarIntent', { frase: 'não' }); t('não encerra', r.shouldEndSession, txt(r));
r = await e1.diz('AMAZON.FallbackIntent'); t('fallback', /Não entendi/.test(txt(r)));
r = await e2.diz('AnotarIntent', { frase: '50 de mercado' }); t('outra conta Amazon não lança', /código/.test(txt(r)), txt(r));
q(`update perfis set alexa_liberada=false where id='${U1}'`); const p0 = qt(); r = await e1.diz('GasteiIntent', { frase: '5 de café na padaria' }); t('plano acabou: não lança', qt() === p0 && /plano pago/.test(txt(r)), txt(r));
for (let i = 0; i < 6; i++) r = await e2.diz('CodigoIntent', { codigo: '99999' + i }); t('bloqueia tentativas', /uma hora/.test(txt(r)), txt(r));
t('falar código', A.lerCodigo('quatro oito dois nove um três') === '482913' && A.lerCodigo('código 482 913') === '482913');
let neg = ''; try { como(U1, `update perfis set alexa_liberada=true where id='${U1}'`); } catch (e: any) { neg = 'negado'; } t('usuário não se libera sozinho', neg === 'negado' && q(`select alexa_liberada from perfis where id='${U1}'`) === 'f');
for (const f of [`alexa_desfazer('al',array[]::uuid[])`, `pode_alexa('${U1}')`]) { neg = ''; try { como(U1, 'select ' + f); } catch { neg = 'n'; } t('função fechada ' + f, neg === 'n'); }
// upgrade de quem já tem vínculo na coluna antiga
q(`alter table whatsapp_vinculos drop column canal; delete from whatsapp_vinculos where wa_id like 'al%'; alter table whatsapp_vinculos add column canal text generated always as (case when wa_id like 'tg%' then 'telegram' else 'whatsapp' end) stored`);
execFileSync('psql', ['-h','/tmp/pg','-p','5544','-U','postgres','-q','-v','ON_ERROR_STOP=1','-f','/home/claude/allyssonsant21/praondefoi/supabase-alexa.sql'], { stdio: 'ignore' });
t('vínculos antigos continuam', q(`select string_agg(canal,',' order by canal) from whatsapp_vinculos`) === 'telegram,whatsapp');
// admin
q(`update perfis set is_admin=true, bot_liberado=true where id='${U2}'`);
como(U2, `select admin_liberar('${U1}','alexa',true)`); t('admin libera', q(`select alexa_liberada from perfis where id='${U1}'`) === 't'); t('admin_listar', como(U2, 'select count(*) from admin_listar()') === '2');
// assinatura
const par = () => forge.pki.rsa.generateKeyPair(2048);
const cert = (k: any, ass: any, cn: string, ini: string, ca: boolean, san?: string, fim = Date.now() + 864e5) => { const x = forge.pki.createCertificate(); x.publicKey = k.publicKey; x.serialNumber = '0' + Math.floor(Math.random() * 1e6); x.validity.notBefore = new Date(Date.now() - 9 * 864e5); x.validity.notAfter = new Date(fim);
  x.setSubject([{ name: 'commonName', value: cn }]); x.setIssuer([{ name: 'commonName', value: ini }]); x.setExtensions([{ name: 'basicConstraints', cA: ca }, ...(san ? [{ name: 'subjectAltName', altNames: [{ type: 2, value: san }] }] : [])]); x.sign(ass.privateKey, forge.md.sha256.create()); return forge.pki.certificateToPem(x); };
const kr = par(), ki = par(), kl = par(), raiz = cert(kr, kr, 'R', 'R', true), inter = cert(ki, kr, 'I', 'R', true);
const corpo = new TextEncoder().encode('{"a":"ação"}'); const md = forge.md.sha256.create(); md.update(forge.util.createBuffer(corpo).getBytes()); const ass = forge.util.encode64(kl.privateKey.sign(md));
let k = 0; const verif = (p: string, b = corpo, url?: string, rz = [raiz]) => { pem = p; return A.assinaturaOk(forge, rz, new Headers({ signaturecertchainurl: url ?? `https://s3.amazonaws.com/echo.api/c${++k}.pem`, 'signature-256': ass }), b); };
const bom = cert(kl, ki, 'L', 'I', false, 'echo-api.amazon.com'); console.error = () => {};
t('assinatura boa', await verif(bom + inter)); t('corpo trocado', !await verif(bom + inter, new TextEncoder().encode('{}'))); t('san errado', !await verif(cert(kl, ki, 'L', 'I', false, 'x.com') + inter));
t('vencido', !await verif(cert(kl, ki, 'L', 'I', false, 'echo-api.amazon.com', Date.now() - 1000) + inter)); t('raiz desconhecida', !await verif(bom + inter, corpo, undefined, [cert(par(), kr, 'Z', 'Z', true)]));
t('raízes reais', await (async () => { const src = (await import('node:fs')).readFileSync('/home/claude/allyssonsant21/praondefoi/supabase/functions/alexa-bot/index.ts', 'utf8'); return src.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)!.filter(p => !p.includes('[')).every(p => forge.pki.certificateFromPem(p)); })());
for (const [u, e] of [['http://s3.amazonaws.com/echo.api/a', 0], ['https://notamazon.com/echo.api/a', 0], ['https://s3.amazonaws.com/EcHo.aPi/a', 0], ['https://s3.amazonaws.com:563/echo.api/a', 0], ['https://s3.amazonaws.com/echo.api/../x/a', 0], ['https://s3.amazonaws.com:443/echo.api/a', 1], ['https://s3.amazonaws.com/echo.api/../echo.api/a', 1]] as any) t(u, !!A.urlCertificadoOk(u) === !!e);
t('horário', A.horarioOk(new Date().toISOString()) && !A.horarioOk(new Date(Date.now() - 151e3).toISOString()) && !A.horarioOk(undefined as any));
console.log(`alexa: ${ok} ok | ${ruim} falhas`);
