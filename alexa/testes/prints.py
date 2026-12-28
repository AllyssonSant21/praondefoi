import asyncio
from playwright.async_api import async_playwright
STUB="""([lib,lig,tema])=>{ document.documentElement.dataset.tema=tema; show('viewApp'); show=()=>{}; 
 state.cid='c'; alexaLiberada=lib; const l=lig.map(c=>({canal:c,controle_id:'c',controle_nome:'Meu controle',final:null}));
 sb.rpc=async n=>({data:n==='whatsapp_meu'?l:n==='whatsapp_gerar_codigo'?'482913':n==='bot_meu_saldo'?{usadas:1,limite:120}:null,error:null}); botCodigo='';}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--no-sandbox'])
    async def tira(nome,lib,lig,tema,card,w=390,h=1000,abrir=False):
      pg=await b.new_page(viewport={'width':w,'height':h},device_scale_factor=2)
      errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:150]))
      await pg.goto('http://localhost:8099/hmgbase/',wait_until='domcontentloaded'); await pg.wait_for_timeout(4000)
      await pg.evaluate(STUB,[lib,lig,tema]); await pg.evaluate("()=>openBot()"); await pg.wait_for_timeout(300)
      if card: await pg.click('[data-act=botAlexa]'); await pg.wait_for_timeout(300)
      if abrir: await pg.evaluate("()=>document.querySelectorAll('#dlg2Body details').forEach(d=>d.open=true)")
      await pg.evaluate("()=>{const d=document.querySelector('#dlg2 .dlg');d.style.maxHeight='none';d.style.animation='none'}")
      box=await pg.evaluate("()=>{const d=document.querySelector('#dlg2 .dlg').getBoundingClientRect();return [d.width,document.querySelector('#dlg2 .dlg').scrollHeight,document.documentElement.scrollWidth]}")
      await pg.locator('#dlg2 .dlg').screenshot(path=f'/tmp/w/{nome}.png'); print(nome,box,errs); await pg.close()
    await tira('a-lista',True,['telegram'],'claro',False)
    await tira('b-passos',True,['telegram'],'claro',True)
    await tira('c-pago',False,[],'escuro',True)
    await tira('d-ligada',True,['telegram','alexa'],'claro',True,abrir=True)
    await b.close()
asyncio.run(main())
