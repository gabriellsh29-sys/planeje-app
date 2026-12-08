import { describe, it, expect, beforeEach, vi } from 'vitest';
import { lerItem, registrarDesfazer, desfazerAgora, lerAviso, lerFeito, dispensar } from '../lib/desfazer';

const K = 'financeiro_dividas';
let mem;
beforeEach(() => {
  mem = {};
  vi.stubGlobal('localStorage', { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } });
  vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  vi.stubGlobal('CustomEvent', class { constructor(t) { this.type = t; } });
  dispensar();
});
const lista = () => JSON.parse(mem[K] || '[]');

describe('desfazer', () => {
  it('desfaz um pagamento: volta o item como era antes', () => {
    mem[K] = JSON.stringify([{ id: 'a', nome: 'Luz', pago: false }, { id: 'b', nome: 'Água', pago: false }]);
    const antes = lerItem(K, 'a');
    mem[K] = JSON.stringify([{ id: 'a', nome: 'Luz', pago: true, valorPago: 90 }, { id: 'b', nome: 'Água', pago: false }]);
    registrarDesfazer('Pagamento registrado', [{ chave: K, id: 'a', antes }]);
    expect(lerAviso().mensagem).toBe('Pagamento registrado');
    expect(desfazerAgora()).toBe(true);
    const a = lista().find(x => x.id === 'a');
    expect(a.pago).toBe(false);
    expect(a.valorPago).toBeUndefined();
    expect(lerAviso()).toBeNull();
    expect(lerFeito()).not.toBeNull();
  });

  it('desfaz a criação: remove só o item criado', () => {
    mem[K] = JSON.stringify([{ id: 'a' }, { id: 'novo' }]);
    registrarDesfazer('Lançamento criado', [{ chave: K, id: 'novo', antes: null }]);
    desfazerAgora();
    expect(lista().map(x => x.id)).toEqual(['a']);
  });

  it('desfaz a exclusão: devolve o item', () => {
    mem[K] = JSON.stringify([{ id: 'a', nome: 'Luz' }]);
    const antes = lerItem(K, 'a');
    mem[K] = JSON.stringify([]);
    registrarDesfazer('Lançamento excluído', [{ chave: K, id: 'a', antes }]);
    desfazerAgora();
    expect(lista().map(x => x.nome)).toEqual(['Luz']);
  });

  it('NÃO reverte outras mudanças feitas no meio tempo', () => {
    mem[K] = JSON.stringify([{ id: 'a', pago: false }, { id: 'b', pago: false }]);
    const antes = lerItem(K, 'a');
    mem[K] = JSON.stringify([{ id: 'a', pago: true }, { id: 'b', pago: true }]); // b mudou depois (ex.: nuvem)
    registrarDesfazer('Pagamento registrado', [{ chave: K, id: 'a', antes }]);
    desfazerAgora();
    const l = lista();
    expect(l.find(x => x.id === 'a').pago).toBe(false);
    expect(l.find(x => x.id === 'b').pago).toBe(true);
  });

  it('várias parcelas de uma compra desfazem juntas', () => {
    mem[K] = JSON.stringify([{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'velho' }]);
    registrarDesfazer('Compra lançada em 3 parcelas', ['p1', 'p2', 'p3'].map(id => ({ chave: K, id, antes: null })));
    desfazerAgora();
    expect(lista().map(x => x.id)).toEqual(['velho']);
  });

  it('um aviso novo substitui o anterior; sem aviso não há o que desfazer; avisa as telas', () => {
    expect(desfazerAgora()).toBe(false);
    registrarDesfazer('primeiro', [{ chave: K, id: 'x', antes: null }]);
    registrarDesfazer('segundo', [{ chave: K, id: 'y', antes: null }]);
    expect(lerAviso().mensagem).toBe('segundo');
    desfazerAgora();
    expect(window.dispatchEvent).toHaveBeenCalled();
  });

  it('restaurar item cria nova marca updatedAt (a nuvem entende como mudança recente)', () => {
    mem[K] = JSON.stringify([{ id: 'a', updatedAt: '2020-01-01T00:00:00.000Z' }]);
    const antes = lerItem(K, 'a');
    registrarDesfazer('x', [{ chave: K, id: 'a', antes }]);
    desfazerAgora();
    expect(lista()[0].updatedAt > '2020-01-01T00:00:00.000Z').toBe(true);
  });
});
