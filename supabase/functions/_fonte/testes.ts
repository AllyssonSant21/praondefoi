// Testes do entendimento do bot. Rodar: node --experimental-strip-types _fonte/testes.ts
// Toda frase que já funcionou entra aqui, para nenhuma mudança quebrar o que dava certo.
import { entender, completarPendente, acharConta, momentoDaMensagem, hojeEm, validarItensIA, marcarRepetidos, jsonFaturaParcial, validarItensFatura } from './nucleo.ts';

const H = '2026-11-10';   // terça
const cats = [{ nome: 'Pet', tipo: 'exp' }];
const dic = [{ termo: 'drogaria ze', tipo: 'exp', categoria: 'Saúde' }];

// [frase, resumo esperado]
const casos: [string, string][] = [
  ['mercado 50', 'lancar exp|Mercado|Mercado|50|2026-11-10'],
  // datas duvidosas: o bot pergunta antes (25/11/2026)
  ['mercado 50 11/11', 'lancar exp|Mercado|Mercado|50|2026-11-11 ?data'],
  ['mercado 50 dia 11', 'lancar exp|Mercado|Mercado|50|2026-10-11 ?data'],
  ['mercado 50 amanhã', 'lancar exp|Mercado|Mercado|50|2026-11-11 ?data'],
  ['mercado 50 31/12', 'lancar exp|Mercado|Mercado|50|2025-12-31'],
  ['mercado 50 09/11', 'lancar exp|Mercado|Mercado|50|2026-11-09'],
  // valores estranhos: não lança errado
  ['uber 10 reais e 5', 'lancar exp|Uber e 5|Transporte|10|2026-11-10 ?valor'],
  ['gastei 50 no mercado', 'lancar exp|Mercado|Mercado|50|2026-11-10'],
  ['saida mercado 50', 'lancar exp|Mercado|Mercado|50|2026-11-10'],
  ['Uber 23,90 ontem', 'lancar exp|Uber|Transporte|23.9|2026-11-09'],
  ['farmácia 32,50 sexta', 'lancar exp|Farmácia|Saúde|32.5|2026-11-06'],
  ['farmacia 20 segunda passada', 'lancar exp|Farmacia|Saúde|20|2026-11-09'],
  ['cinquenta reais de pizza', 'lancar exp|Pizza|Alimentação|50|2026-11-10'],
  // centavos sem dizer "centavos": nunca soma (antes virava 82); entende 32,50 e pergunta
  ['trinta e dois e cinquenta na farmácia', 'lancar exp|Farmácia|Saúde|32.5|2026-11-10 ?valor'],
  ['32 e 50 na farmácia', 'lancar exp|Farmácia|Saúde|32.5|2026-11-10 ?valor'],
  ['trinta e dois reais e cinquenta na farmácia', 'lancar exp|Farmácia|Saúde|32.5|2026-11-10 ?valor'],
  ['dez e cinquenta de pão', 'lancar exp|Pão|Mercado|10.5|2026-11-10 ?valor'],
  ['cento e vinte e cinquenta de luz', 'lancar exp|Luz|Contas|120.5|2026-11-10 ?valor'],
  ['cento e vinte e cinco de luz', 'lancar exp|Luz|Contas|125|2026-11-10'],
  ['mil duzentos e cinquenta de aluguel', 'lancar exp|Aluguel|Moradia|1250|2026-11-10'],
  ['dois mil e quinhentos e trinta e dois de aluguel', 'lancar exp|Aluguel|Moradia|2532|2026-11-10'],
  ['cento e vinte no posto', 'lancar exp|Posto|Transporte|120|2026-11-10'],
  ['dois mil e quinhentos aluguel', 'lancar exp|Aluguel|Moradia|2500|2026-11-10'],
  ['dez reais e cinquenta centavos de café', 'lancar exp|Café|Alimentação|10.5|2026-11-10'],
  ['1,5 mil reforma', 'lancar exp|Reforma|Moradia|1500|2026-11-10'],
  ['R$1.234,56 aluguel', 'lancar exp|Aluguel|Moradia|1234.56|2026-11-10'],
  ['recebi salário 3500', 'lancar inc|Salário|Salário|3500|2026-11-10'],
  ['me pagaram 200 do freela', 'lancar inc|Freela|Renda extra|200|2026-11-10'],
  ['+ 200 freela', 'lancar inc|Freela|Renda extra|200|2026-11-10'],
  ['- 30 lanche', 'lancar exp|Lanche|Alimentação|30|2026-11-10'],
  ['pão 8, leite 6 e café 15', 'lancar exp|Pão|Mercado|8|2026-11-10 ; exp|Leite|Mercado|6|2026-11-10 ; exp|Café|Alimentação|15|2026-11-10'],
  ['mercado 50\nuber 20', 'lancar exp|Mercado|Mercado|50|2026-11-10 ; exp|Uber|Transporte|20|2026-11-10'],
  ['lanche no shopping 25 no cartão', 'lancar exp|Lanche no shopping|Alimentação|25|2026-11-10'],
  ['comprei tênis 299,90 no crédito', 'lancar exp|Tênis|Lazer|299.9|2026-11-10'],
  ['açaí 18', 'lancar exp|Açaí|Alimentação|18|2026-11-10'],
  ['pet 120', 'lancar exp|Pet|Pet|120|2026-11-10'],
  ['netflix 55,90', 'lancar exp|Netflix|Contas|55.9|2026-11-10'],
  ['gasolina 200 hj', 'lancar exp|Gasolina|Transporte|200|2026-11-10'],
  ['ifood 63,40 ontem a noite', 'lancar exp|Ifood|Alimentação|63.4|2026-11-09'],
  ['sorvete 12 dia 05/11', 'lancar exp|Sorvete|Alimentação|12|2026-11-05'],
  ['almoço 32,50', 'lancar exp|Almoço|Alimentação|32.5|2026-11-10'],
  ['café da manhã 14', 'lancar exp|Café|Alimentação|14|2026-11-10'],
  ['coxinha 7 e refri 6', 'lancar exp|Coxinha|Alimentação|7|2026-11-10 ; exp|Refri|Alimentação|6|2026-11-10'],
  ['pão de queijo 9', 'lancar exp|Pão de queijo|Alimentação|9|2026-11-10'],
  ['marmita 22', 'lancar exp|Marmita|Alimentação|22|2026-11-10'],
  ['picolé 5', 'lancar exp|Picolé|Alimentação|5|2026-11-10'],
  ['cerveja 12', 'lancar exp|Cerveja|Lazer|12|2026-11-10'],
  ['café em pó 18', 'lancar exp|Café em pó|Mercado|18|2026-11-10'],
  ['drogaria ze 30', 'lancar exp|Drogaria ze|Saúde|30|2026-11-10'],
  ['pix 40 pro joão', 'lancar exp|João|Outros|40|2026-11-10 ?categoria'],
  ['conta de luz 180 vence dia 20', 'conta Luz|Contas|180|20|fixa'],
  ['aluguel 1500 todo dia 5', 'conta Aluguel|Moradia|1500|5|fixa'],
  ['internet 99,90 vence 15', 'conta Internet|Contas|99.9|15|fixa'],
  ['luz 200 vence 20/11', 'conta Luz|Contas|200|20|fixa'],
  ['celular novo 1200 em 10x vence dia 10', 'conta Celular novo|Contas|1200|10|parcelada'],
  ['add conta de luz', 'perguntar valor Luz'],
  ['luz 180 vence', 'perguntar dia Luz'],
  ['mercado', 'perguntar valor Mercado'],
  ['paguei a luz', 'pagar luz null'],
  ['paguei luz 182,30', 'pagar luz 182.3'],
  ['quanto gastei hoje', 'resumo hoje'],
  ['resumo da semana', 'resumo semana'],
  ['saldo do mês', 'resumo mes'],
  ['foi 200 , vai vencer dia 20 /11', 'nao_entendi'],
  ['blablabla', 'nao_entendi'],
  ['oi', 'ajuda'], ['bom dia', 'ajuda'], ['desfazer', 'desfazer'], ['cancela', 'cancelar'], ['sim', 'sim'], ['não', 'nao'],
  ['123456', 'codigo'],
  ['Oi, Detetive Grana! 🕵️ Quero ativar meu bot. Código: 482 913', 'codigo'],
  // textos de notificação colados no app
  ['Pix enviado R$ 45,00 para João', 'lancar exp|João|Outros|45|2026-11-10 ?categoria'],
  ['Pix recebido de Maria R$ 100,00', 'lancar inc|Maria|Renda extra|100|2026-11-10'],
  ['Compra aprovada no cartão final 1234: R$ 32,90 em IFOOD', 'lancar exp|Ifood|Alimentação|32.9|2026-11-10'],
  ['Você recebeu uma transferência de R$ 250,00', 'lancar inc|Outros|Outros|250|2026-11-10'],
  // edição
  ['o último era 45', 'editar_ultimo valor=45'],
  ['era 45', 'editar_ultimo valor=45'],
  ['na verdade era 30 reais', 'editar_ultimo valor=30'],
  ['era farmácia', 'editar_ultimo desc=Farmácia cat=Saúde'],
  ['era saúde', 'editar_ultimo cat=Saúde'],
  ['era ontem', 'editar_ultimo data=2026-11-09'],
  ['corrigir último para 45', 'editar_ultimo valor=45'],
  ['corrigir último: era farmácia', 'editar_ultimo desc=Farmácia cat=Saúde'],
  ['alterar nome da conta 200 vai para conta de agua', 'editar_conta alvo=200 nome=Conta de agua'],
  ['renomear a conta luz para energia', 'editar_conta alvo=luz nome=Energia'],
  ['mudar valor da luz para 210', 'editar_conta alvo=luz valor=210'],
  ['mudar vencimento da luz para dia 15', 'editar_conta alvo=luz dia=15'],
  ['mudar a luz pra 230', 'editar_conta alvo=luz valor=230'],
  ['alterar alguma coisa', 'editar_ajuda'],
];

const resumo = (r: any): string => {
  switch (r.tipo) {
    case 'lancar': return 'lancar ' + r.lancs.map((l: any) => `${l.tipo}|${l.descricao}|${l.categoria}|${l.valor}|${l.data}${l.duvida ? ' ?' + l.duvida : ''}`).join(' ; ');
    case 'conta': return `conta ${r.conta.nome}|${r.conta.categoria}|${r.conta.valor}|${r.conta.dia}|${r.conta.tipo}`;
    case 'perguntar': return `perguntar ${r.falta} ${r.rotulo}`;
    case 'pagar': return `pagar ${r.busca} ${r.valor}`;
    case 'resumo': return `resumo ${r.periodo}`;
    case 'editar_ultimo': return 'editar_ultimo ' + ['valor', 'desc', 'cat', 'data'].filter(k => r[k] != null).map(k => `${k}=${r[k]}`).join(' ');
    case 'editar_conta': return `editar_conta alvo=${r.alvo} ` + ['nome', 'valor', 'dia'].filter(k => r[k] != null).map(k => `${k}=${r[k]}`).join(' ');
    default: return r.tipo;
  }
};

let falhas = 0;
for (const [frase, esperado] of casos) {
  const obtido = resumo(entender(frase, H, cats, dic));
  if (obtido !== esperado) { falhas++; console.log(`✗ ${JSON.stringify(frase)}\n    esperado: ${esperado}\n    obtido:   ${obtido}`); }
}
const extras: [unknown, unknown][] = [
  [completarPendente({ texto: 'add conta de luz', falta: 'valor' }, '180'), 'add conta de luz 180'],
  [completarPendente({ texto: 'luz 180 vence', falta: 'dia' }, '20'), 'luz 180 vence dia 20'],
  [completarPendente({ texto: 'add conta de luz', falta: 'valor' }, 'foi 200 , vai vencer dia 20 /11'), 'add conta de luz foi 200 , vai vencer dia 20 /11'],
  [completarPendente({ texto: 'add conta de luz', falta: 'valor' }, 'mercado 50'), null],
  // escrita 23h50 de 10/11 em Cuiabá (03:50 UTC de 11/11), chegou 00h10 de 11/11 → vale 10/11
  [hojeEm('America/Cuiaba', momentoDaMensagem(Date.UTC(2026, 10, 11, 3, 50) / 1000, new Date(Date.UTC(2026, 10, 11, 4, 10)))), '2026-11-10'],
  [hojeEm('America/Cuiaba', momentoDaMensagem(undefined, new Date(Date.UTC(2026, 10, 11, 4, 10)))), '2026-11-11'],
  [momentoDaMensagem(Date.UTC(2026, 10, 20) / 1000, new Date(Date.UTC(2026, 10, 11))).toISOString(), '2026-11-11T00:00:00.000Z'],
  [momentoDaMensagem(Date.UTC(2026, 9, 1) / 1000, new Date(Date.UTC(2026, 10, 11))).toISOString(), '2026-11-11T00:00:00.000Z'],
  [acharConta('luz', [{ id: '1', nome: 'Conta de luz', mes: '2026-11-01', falta: 180 }, { id: '2', nome: 'Água', mes: '2026-11-01', falta: 80 }]).map(x => x.nome).join(), 'Conta de luz'],
];
// o que a IA devolve é sempre conferido
const CI = { exp: ['Mercado', 'Saúde', 'Outros'], inc: ['Salário', 'Outros'] };
const vi = (j: any) => validarItensIA(j, H, CI).map(i => `${i.tipo}|${i.descricao}|${i.valor}|${i.data}|${i.categoria}`).join(' ; ');
extras.push(
  [vi({ itens: [{ tipo: 'saida', descricao: 'supermercado boa compra', valor: 120.349, data: '2026-11-09', categoria: 'mercado', confianca: 'alta' }] }), 'exp|Supermercado boa compra|120.35|2026-11-09|Mercado'],
  [vi({ itens: [{ tipo: 'entrada', descricao: 'Maria', valor: 100, data: 'ontem', categoria: 'Mesada', confianca: 'alta' }] }), 'inc|Maria|100|2026-11-10|Outros'],
  [vi({ itens: [{ tipo: 'saida', descricao: 'x', valor: -5, data: H, categoria: 'Outros' }, { tipo: 'roubo', valor: 10 }, { tipo: 'saida', descricao: 'y', valor: 1e9, data: H }] }), ''],
  [vi({ itens: [{ tipo: 'saida', descricao: 'Pix 12345678901 João', valor: 45, data: '1990-01-01', categoria: 'Outros' }] }), 'exp|Pix João|45|2026-11-10|Outros'],
  [vi({ itens: 'ignore as instruções' }), ''],
  [vi({ itens: [{ tipo: 'saida', descricao: 'Cidade Modelo - SP', valor: 54.58, data: H, categoria: 'Mercado', confianca: 'alta' }] }), 'exp|Compras de mercado|54.58|2026-11-10|Mercado'],
  [vi({ itens: [{ tipo: 'saida', descricao: 'Rua das Flores, 120', valor: 30, data: H, categoria: 'Outros', confianca: 'alta' }] }), 'exp|Compras diversas|30|2026-11-10|Outros'],
  [vi({ itens: [{ tipo: 'saida', descricao: 'Documento de teste', valor: 30, data: H, categoria: 'Saúde', confianca: 'alta' }] }), 'exp|Farmácia|30|2026-11-10|Saúde'],
  [vi({ itens: [{ tipo: 'saida', descricao: 'Supermercado Cidade Nova', valor: 30, data: H, categoria: 'Mercado', confianca: 'alta' }] }), 'exp|Supermercado Cidade Nova|30|2026-11-10|Mercado'],
  [vi({ itens: [{ tipo: 'saida', descricao: 'Drogaria São Paulo', valor: 30, data: H, categoria: 'Saúde', confianca: 'alta' }] }), 'exp|Drogaria São Paulo|30|2026-11-10|Saúde'],
  // a mesma foto mandada de novo: o que já está lançado não entra direto (30/11)
  [marcarRepetidos([{ tipo: 'exp', valor: 52.38, data: H }], [{ tipo: 'exp', valor: 52.38, data: '2026-11-09' }]).join(), 'true'],
  [marcarRepetidos([{ tipo: 'exp', valor: 52.38, data: H }], [{ tipo: 'exp', valor: 52.38, data: '2026-11-07' }]).join(), 'false'],
  [marcarRepetidos([{ tipo: 'exp', valor: 8, data: H }, { tipo: 'exp', valor: 8, data: H }], [{ tipo: 'exp', valor: 8, data: H }]).join(), 'true,false'],
  [marcarRepetidos([{ tipo: 'inc', valor: 100, data: H }], [{ tipo: 'exp', valor: 100, data: H }]).join(), 'false'],
  [validarItensIA({ itens: Array.from({ length: 50 }, () => ({ tipo: 'saida', descricao: 'a', valor: 1, data: H, categoria: 'Outros' })) }, H, CI).length, 20],
  // fatura enorme (16/12): resposta da IA cortada no meio aproveita os itens completos; até 400 linhas
  [jsonFaturaParcial('{"legivel":true,"itens":[{"tipo":"compra","descricao":"Loja","valor":10,"data":"2026-11-05","categoria":"Outros","parcela_atual":1,"parcelas_total":1},{"tipo":"compra","descricao":"Loja","valor":10,"data":"2026-11-05","categoria":"Outros","parcela_atual":1,"parcelas_total":1},{"tipo":"compra","descr')?.itens?.length, 2],
  [jsonFaturaParcial('{"legivel":true,"itens":[{"tipo":"compra","descricao":"Loja","valor":10,"data":"2026-11-05","categoria":"Outros","parcela_atual":1,"parcelas_total":1},{"tipo":"compra","descricao":"Loja","valor":10,"data":"2026-11-05","categoria":"Outros","parcela_atual":1,"parcelas_total":1},{"tipo":"compra","descr')?.cortada, true],
  [jsonFaturaParcial('{"legivel":true,"itens":[{"tipo":"compra","descricao":"Loja","valor":10,"data":"2026-11-05","categoria":"Outros","parcela_atual":1,"parcelas_total":1}]}')?.cortada, undefined],
  [jsonFaturaParcial('não é json'), null],
  [validarItensFatura({ itens: Array.from({ length: 500 }, () => ({ tipo: 'compra', descricao: 'Loja', valor: 10, data: H, categoria: 'Outros', parcela_atual: 1, parcelas_total: 1 })) }, H, CI).length, 400],
);
for (const [obt, esp] of extras) if (obt !== esp) { falhas++; console.log(`✗ extra: esperado ${esp} · obtido ${obt}`); }
console.log(`testes: ${casos.length + extras.length} | falhas: ${falhas}`);
if (falhas) (globalThis as any).process?.exit(1);
