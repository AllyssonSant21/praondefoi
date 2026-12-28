# Alexa no Pra Onde Foi? · de onde continuar

Leia o CLAUDE.md do repositório antes. Tudo aqui é para o **HMG**; o trabalho está no ramo `previa-alexa`; nada foi ao ar, nem rodado no Supabase, nem criado na Amazon.

## Decidido pelo dono (28/12/2026)
- Alexa é mais um canal do Detetive Grana e faz parte da **versão paga**.
- Qualquer assinante configura sozinho, com um **card de passo a passo** no app.
- Ela só lança e só desfaz o que **ela mesma** lançou, na hora. Não apaga mais nada.

## Sugestões do Claude, já no código, que o dono ainda não confirmou
- Nome de chamada **"detetive grana"** ("Alexa, abrir detetive grana").
- "Na hora" = mesma conversa e até 10 minutos.
- Não fala saldo nem resumo em voz alta. Não mexe em Contas a pagar.
- Ligar a conta falando o código de 6 números do Detetive.

## Pronto
- `supabase-alexa.sql`: canal alexa, `alexa_liberada` por conta, `alexa_desfazer`. Deve rodar por último.
- `supabase/functions/_fonte/alexa.ts` → `alexa-bot/index.ts` (gerado pelo `montar.py`). Confere a assinatura da Amazon.
- `alexa/modelo-pt-BR.json`: para colar no JSON Editor da skill (ainda não testado no console da Amazon).
- App HMG: linha "Alexa" na janela do Detetive, card de passo a passo, chave no painel do admin, origem "alexa".
- `promover.py`: desliga a Alexa no prod (`ALEXA_LIGADA = false`).
- Testes locais com Postgres: 49 ok, 0 falhas. Testes do entendedor: 112 ok, 0 falhas.

## Problema aberto (começar por aqui)
No teste automático, a janela do Detetive **deixou de estar visível depois de tocar em "Configurar"** na linha da Alexa.
Causa não confirmada. Hipótese: algum clique "fora da janela" fecha o `dlg2`, porque `renderAlexa()` troca o conteúdo e o
botão tocado sai da tela antes de o clique terminar. Pode também ser só do teste (sem Supabase, o app troca de tela).
Conferir os `addEventListener` do `dlg2` em `hmgbase/app.js`.

## Falta
1. Resolver o problema acima e mandar a **prévia em imagem** para o dono aprovar (regra do CLAUDE.md).
2. Subir a versão do cache (`app.js?v=N`) e rodar `ferramentas/rotas.py hmgbase` antes de publicar.
3. Atualizar CLAUDE.md, README (ordem dos SQL) e a política de privacidade (dados recebidos da Amazon).
4. No Supabase HMG: rodar o SQL, publicar `alexa-bot` com Verify JWT desligado, criar o segredo `ALEXA_SKILL_ID`.
5. Criar a skill (pt-BR, endpoint HTTPS, opção de certificado curinga/wildcard) e testar num Echo.
6. Antes da loja: conferir se a Amazon aceita ligar a conta por código falado. O caminho oficial dela é o account linking (OAuth); pode ser exigido na certificação.
7. Cobrança (Stripe) ainda não existe: por enquanto o admin libera a Alexa conta por conta.

## Testes
`alexa/testes/` usa caminhos do ambiente antigo (`/tmp/w`, `/tmp/pg`, porta 5544). Precisam ser ajustados. O e2e apaga e cria dados: **só rodar em banco local de teste**.
