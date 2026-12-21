import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as E from '../lib/estoque';
import { ehDono } from '../lib/dono';

const saldo = (id) => E.saldoPorProduto(E.ler(E.K_ENTRADAS), E.ler(E.K_VENDAS))[id];

beforeEach(() => {
  const m = new Map();
  vi.stubGlobal('localStorage', { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) });
});

describe('estoque', () => {
  it('cadastrar o mesmo produto de novo soma, ignorando maiúscula, acento e espaço', () => {
    const a = E.cadastrar({ tipo: 'Película', modelo: 'iPhone XR', qtd: 3, preco: 20, custo: 5 });
    const b = E.cadastrar({ tipo: 'pelicula', modelo: 'IPHONE-XR', qtd: 2 });
    expect(b).toEqual({ id: a.id, somou: true });
    expect(E.ler(E.K_PRODUTOS)).toHaveLength(1);
    expect(E.ler(E.K_PRODUTOS)[0].preco).toBe(20);
    expect(saldo(a.id)).toBe(5);
  });

  it('venda baixa o estoque, agrupa por cliente e receber / excluir funcionam', () => {
    const { id } = E.cadastrar({ tipo: 'Cabo', modelo: 'USB-C', qtd: 5, preco: 15, custo: 6 });
    const item = { produtoId: id, nome: 'Cabo USB-C', qtd: 2, preco: 15, custo: 6 };
    const v1 = E.vender({ cliente: 'Tatiana', itens: [item], pago: false });
    E.vender({ cliente: 'tatiana ', itens: [{ ...item, qtd: 1 }], pago: false });
    expect(saldo(id)).toBe(2);
    const contas = () => E.aReceberPorCliente(E.ler(E.K_VENDAS), E.ler(E.K_PAGAMENTOS));
    const resumo = () => { const [ano, mes] = E.hoje().split('-').map(Number); return E.resumoMes(E.ler(E.K_VENDAS), E.ler(E.K_PAGAMENTOS), mes, ano); };
    expect(contas()).toHaveLength(1);
    expect(contas()[0].total).toBe(45);
    expect(resumo()).toEqual({ vendido: 45, lucro: 27, recebido: 0, aReceber: 45 });
    E.receber(contas()[0].vendas.map(v => v.id));
    expect(resumo().recebido).toBe(45);
    expect(contas()).toHaveLength(0);
    E.excluirVenda(v1.id);
    expect(saldo(id)).toBe(4);
    expect(resumo().recebido).toBe(15);
  });

  it('parcelas de 1 a 3, sem entrada, com valores livres dentro do total', () => {
    expect(E.dividirParcelas(100, 3)).toEqual([33.33, 33.33, 33.34]);
    expect(E.dividirParcelas(200, 3, [120])).toEqual([120, 40, 40]);
    expect(E.dividirParcelas(200, 2, [999])).toEqual([200, 0]);
    const { id } = E.cadastrar({ tipo: 'Chapinha', modelo: '', qtd: 2 });
    const v = E.vender({ cliente: 'Ana', parcelas: [50, 150], itens: [{ produtoId: id, nome: 'Chapinha', qtd: 1, preco: 200 }] });
    const pg = () => E.ler(E.K_PAGAMENTOS);
    expect(E.falta(v, pg())).toBe(200);
    expect(E.proximaParcela(v, pg())).toEqual({ numero: 1, de: 2, valor: 50 });
    E.receber([v.id], 80);
    expect(E.proximaParcela(v, pg())).toEqual({ numero: 2, de: 2, valor: 120 });
    E.receber([v.id], 500);
    expect(E.falta(v, pg())).toBe(0);
    expect(pg().map(p => p.valor)).toEqual([80, 120]);
    E.estornar(pg()[1]);
    expect(E.falta(v, pg())).toBe(120);
  });

  it('editar a quantidade lança a diferença e a lista colada é entendida', () => {
    const { id } = E.cadastrar({ tipo: 'Capinha', modelo: 'A15', qtd: 4 });
    E.editarProduto(id, { tipo: 'Capinha', modelo: 'A15', preco: 25, custo: 8, qtd: 1 });
    expect(saldo(id)).toBe(1);
    expect(E.lerLinhas('3 USB - C\n\n2x suporte moto\nfone')).toEqual([
      { qtd: 3, nome: 'USB - C' }, { qtd: 2, nome: 'suporte moto' }, { qtd: 1, nome: 'fone' },
    ]);
  });

  it('texto de cobrança com itens, total e parcelas', () => {
    const itens = [{ produtoId: 'a', nome: 'Película', qtd: 1, preco: 20 }, { produtoId: 'b', nome: 'Chapinha', qtd: 1, preco: 180 }];
    const v = E.vender({ cliente: 'Ana', parcelas: [120, 80], itens });
    const texto = () => E.textoCobranca(E.aReceberPorCliente([v], E.ler(E.K_PAGAMENTOS))[0], E.ler(E.K_PAGAMENTOS));
    expect(texto()).toContain('• 1 Película R$ 20,00\n• 1 Chapinha R$ 180,00');
    expect(texto()).toContain('*Total a pagar,* R$ 200,00\nEm 2 parcelas: R$ 120,00 + R$ 80,00');
    expect(texto().endsWith('*Chave PIX:*')).toBe(true);
    localStorage.setItem(E.K_VENDAS, JSON.stringify([v]));
    E.receber([v.id], 120);
    expect(texto()).toContain('*Falta pagar,* R$ 80,00\nParcela 2 de 2: R$ 80,00');
  });

  it('pedidos: soma o que buscar, entra no estoque quando chega', () => {
    const p = E.pedir({ cliente: 'Pedro', tipo: 'Película', variacao: 'Fosca', modelo: 'iPhone 15', qtd: 1 });
    E.pedir({ cliente: 'Samara', tipo: 'pelicula', variacao: 'fosca', modelo: 'iphone 15', qtd: 2 });
    expect(E.paraBuscar(E.ler(E.K_PEDIDOS))).toEqual([{ produto: 'PELÍCULA FOSCA IPHONE 15', qtd: 3 }]);
    const id = E.chegouPedido(p);
    expect(saldo(id)).toBe(1);
    expect(E.paraBuscar(E.ler(E.K_PEDIDOS))[0].qtd).toBe(2);
    E.chegouPedido(E.ler(E.K_PEDIDOS)[1]);
    expect(E.ler(E.K_PRODUTOS)).toHaveLength(1);
    expect(saldo(id)).toBe(3);
  });

  it('acabamento diferente é produto diferente', () => {
    const vidro = E.cadastrar({ tipo: 'Película', variacao: 'Vidro', modelo: 'iPhone 15', qtd: 2 });
    const fosca = E.cadastrar({ tipo: 'Película', variacao: 'Fosca', modelo: 'iPhone 15', qtd: 1 });
    expect(fosca.somou).toBe(false);
    expect([saldo(vidro.id), saldo(fosca.id)]).toEqual([2, 1]);
  });

  it('desconto/combo baixa o total, a cobrança e o lucro', () => {
    const a = E.cadastrar({ tipo: 'Fonte', modelo: 'Dupla', qtd: 2, preco: 12, custo: 5 });
    const b = E.cadastrar({ tipo: 'Cabo', modelo: 'USB-C', qtd: 2, preco: 25, custo: 4 });
    const itens = [{ produtoId: a.id, nome: 'Fonte Dupla', qtd: 1, preco: 12, custo: 5 }, { produtoId: b.id, nome: 'Cabo USB-C', qtd: 1, preco: 25, custo: 4 }];
    const v = E.vender({ cliente: 'Ana', itens, pago: false, desconto: 7 });
    expect(E.totalVenda(v)).toBe(30);
    expect(E.vender({ cliente: 'B', itens, pago: false, desconto: 999 }).desconto).toBe(37); // nunca passa da soma
    const conta = E.aReceberPorCliente([v], [])[0];
    expect(conta.total).toBe(30);
    expect(E.textoCobranca(conta, [])).toContain('• Desconto − R$');
    expect((() => { const [ano, mes] = E.hoje().split('-').map(Number); return E.resumoMes([v], [], mes, ano).lucro; })()).toBe(30 - 9);
  });

  it('cola a planilha: soma repetidas, separa acabamento e lê preço', () => {
    const t = 'QUANTIDADE\tMARCA\tCUSTO\tPREÇO\tMODELO\tVERSAO\n'
      + '1\tRM\t R$ 3,00 \t R$ 20,00 \tNOTE 9S\tFOSCA\n'
      + '1\tRM\t R$ 3,00 \t R$ 20,00 \tNOTE 9S\tFOSCA\n'
      + '2\tIP\t R$ 3,00 \t R$ 20,00 \t12/12PRO\tVIDRO PRIVACIDADE\n'
      + '1\tIP\t R$ 3,00 \t R$ 20,00 \t12/12PRO\tVIDRO\n';
    const r = E.lerTabela(t);
    expect(r.lidas).toBe(4);
    expect(r.itens).toHaveLength(3);
    expect(r.itens[0]).toMatchObject({ tipo: 'Película', variacao: 'Fosca', marca: 'RM', modelo: 'NOTE 9S', qtd: 2, preco: 20, custo: 3 });
    expect(E.nomeProduto(r.itens[1])).toBe('PELÍCULA VIDRO PRIVACIDADE IP 12/12PRO');
    expect(r.reconhecidas).toEqual(['Quantidade','Marca','Modelo','Versão','Custo','Preço']);
    expect(E.lerTabela('3 Cabo USB-C\n2 Suporte')).toBeNull();
  });

  it('nomes sempre em caixa alta, mesmo o que foi gravado em minúsculas', () => {
    const { id } = E.cadastrar({ tipo: 'Película', variacao: 'Fosca', marca: 'ip', modelo: '15 pro', qtd: 1 });
    expect(E.ler(E.K_PRODUTOS).find(p => p.id === id).modelo).toBe('15 PRO');
    expect(E.nomeProduto({ tipo: 'Película', variacao: 'Fosca', modelo: 'iPhone xr' })).toBe('PELÍCULA FOSCA IPHONE XR');
  });

  it('busca por semelhança: sem acento, qualquer ordem, letra e número, sigla e errinho', () => {
    ['FOSCA|IP|13/13PRO/14', 'VIDRO PRIVACIDADE|IP|15 PRO MAX/PLUS', 'FOSCA|SM|A15/A25/M34', 'VIDRO|IP|12/12PRO'].forEach(l => {
      const [variacao, marca, modelo] = l.split('|');
      E.cadastrar({ tipo: 'Película', variacao, marca, modelo, qtd: 1 });
    });
    const achar = (q) => E.buscarProdutos(E.ler(E.K_PRODUTOS), q).map(E.nomeProduto);
    expect(achar('pelicula')).toHaveLength(4);
    expect(achar('15 pro max')).toEqual(['PELÍCULA VIDRO PRIVACIDADE IP 15 PRO MAX/PLUS']);
    expect(achar('fosca iphone')).toEqual(['PELÍCULA FOSCA IP 13/13PRO/14']);
    expect(achar('samsung a15')).toEqual(['PELÍCULA FOSCA SM A15/A25/M34']);
    expect(achar('privacidade 15')).toHaveLength(1);
    expect(achar('foska')).toHaveLength(2);       // errinho de digitação
    expect(achar('1')).toHaveLength(3);           // número: começo da palavra (13, 15, 12), não "A15"
    expect(achar('xyz')).toHaveLength(0);
  });

  it('editar venda: tirar item devolve ao estoque, acrescentar baixa, total muda e parcelas voltam a uma', () => {
    const a = E.cadastrar({ tipo: 'Cabo', modelo: 'USB-C', qtd: 5, preco: 25, custo: 4 });
    const b = E.cadastrar({ tipo: 'Fonte', modelo: 'Dupla', qtd: 3, preco: 12, custo: 5 });
    const item = (x, nome, qtd, preco) => ({ produtoId: x.id, nome, qtd, preco, custo: 4 });
    const v = E.vender({ cliente: 'Ana', itens: [item(a, 'CABO USB-C', 2, 25), item(b, 'FONTE DUPLA', 1, 12)], pago: false, parcelas: [30, 32] });
    expect([saldo(a.id), saldo(b.id)]).toEqual([3, 2]);
    // tira a fonte (volta ao estoque) e leva mais um cabo
    const nova = E.editarVenda(v.id, { itens: [item(a, 'CABO USB-C', 3, 25), item(b, 'FONTE DUPLA', 0, 12)], desconto: 0 });
    expect([saldo(a.id), saldo(b.id)]).toEqual([2, 3]);
    expect(E.totalVenda(nova)).toBe(75);
    expect(nova.parcelas).toBeNull();
    expect(nova.itens).toHaveLength(1);
    // desconto continua valendo e nunca passa da soma
    expect(E.editarVenda(v.id, { itens: nova.itens, desconto: 5 }).desconto).toBe(5);
    expect(E.editarVenda(v.id, { itens: nova.itens, desconto: 9999 }).desconto).toBe(75);
    // sem itens: não grava
    expect(E.editarVenda(v.id, { itens: [item(a, 'CABO USB-C', 0, 25)] })).toBeNull();
    expect(E.ler(E.K_VENDAS)).toHaveLength(1);
  });

  it('editar venda paga: total menor ajusta o que foi recebido; à vista acompanha o novo total', () => {
    const a = E.cadastrar({ tipo: 'Cabo', modelo: 'USB-C', qtd: 5, preco: 25, custo: 4 });
    const it = (qtd) => ({ produtoId: a.id, nome: 'CABO USB-C', qtd, preco: 25, custo: 4 });
    const aVista = E.vender({ cliente: 'Bia', itens: [it(2)], pago: true });
    E.editarVenda(aVista.id, { itens: [it(3)] });
    const lida = E.ler(E.K_VENDAS).find(v => v.id === aVista.id);
    expect(E.recebimentos(lida, [])[0].valor).toBe(75);
    expect(saldo(a.id)).toBe(2);
    const parc = E.vender({ cliente: 'Caio', itens: [it(2)], pago: false });
    E.receber([parc.id], 30); E.receber([parc.id], 20);
    expect(E.falta(parc, E.ler(E.K_PAGAMENTOS))).toBe(0);
    E.editarVenda(parc.id, { itens: [it(1)] }); // total 25, tinha entrado 50
    const pags = E.ler(E.K_PAGAMENTOS).filter(p => p.vendaId === parc.id);
    expect(pags.reduce((s, p) => s + p.valor, 0)).toBe(25);
    expect(E.falta(E.ler(E.K_VENDAS).find(v => v.id === parc.id), E.ler(E.K_PAGAMENTOS))).toBe(0);
  });

  it('só o dono vê o estoque', () => {
    expect(ehDono({ email: 'outra@pessoa.com' })).toBe(false);
    expect(ehDono(null)).toBe(false);
  });
});
