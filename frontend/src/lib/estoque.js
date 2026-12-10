// Controle de estoque simples. A quantidade NÃO é um número guardado no produto: é a soma das
// entradas menos o que saiu nas vendas. Assim, mexer em dois aparelhos não bagunça a contagem
// (cada entrada/venda é um item próprio na sincronização) e cadastrar de novo só soma.
import { newId } from './ids';

export const K_PRODUTOS = 'planeje_estoque_produtos';
export const K_ENTRADAS = 'planeje_estoque_entradas';
export const K_VENDAS = 'planeje_estoque_vendas';

export function ler(chave) {
  try { const v = JSON.parse(localStorage.getItem(chave) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
const gravar = (chave, lista) => localStorage.setItem(chave, JSON.stringify(lista));
const agora = () => new Date().toISOString();

export function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// "Película iPhone XR", "pelicula  IPHONE-XR" e "PELÍCULA IPHONEXR" são o mesmo produto.
export const chaveNome = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const nomeProduto = (p) => [p.tipo, p.modelo].filter(Boolean).join(' ');

export function acharProduto(produtos, tipo, modelo) {
  const k = chaveNome(`${tipo || ''}${modelo || ''}`);
  return k ? produtos.find(p => chaveNome(nomeProduto(p)) === k) || null : null;
}

export function saldoPorProduto(entradas, vendas) {
  const s = {};
  entradas.forEach(e => { s[e.produtoId] = (s[e.produtoId] || 0) + e.qtd; });
  vendas.forEach(v => v.itens.forEach(i => { s[i.produtoId] = (s[i.produtoId] || 0) - i.qtd; }));
  return s;
}

export const totalVenda = (v) => v.itens.reduce((s, i) => s + i.qtd * i.preco, 0);
export const custoVenda = (v) => v.itens.reduce((s, i) => s + i.qtd * (i.custo || 0), 0);

function lancarEntrada(produtoId, qtd) {
  if (!qtd) return;
  gravar(K_ENTRADAS, [...ler(K_ENTRADAS), { id: newId(), produtoId, qtd, data: hoje(), updatedAt: agora() }]);
}

// Cadastra; se o produto já existe, soma a quantidade e atualiza preço/custo informados.
export function cadastrar({ tipo, modelo, qtd = 0, preco = 0, custo = 0 }) {
  const produtos = ler(K_PRODUTOS);
  const existente = acharProduto(produtos, tipo, modelo);
  let id;
  if (existente) {
    id = existente.id;
    if (preco || custo) {
      gravar(K_PRODUTOS, produtos.map(p => p.id === id ? { ...p, preco: preco || p.preco, custo: custo || p.custo, updatedAt: agora() } : p));
    }
  } else {
    id = newId();
    gravar(K_PRODUTOS, [...produtos, { id, tipo: (tipo || '').trim(), modelo: (modelo || '').trim(), preco, custo, updatedAt: agora() }]);
  }
  lancarEntrada(id, qtd);
  return { id, somou: !!existente };
}

// Edita o cadastro e, se a quantidade contada for outra, lança a diferença como ajuste.
export function editarProduto(id, { tipo, modelo, preco, custo, qtd }) {
  gravar(K_PRODUTOS, ler(K_PRODUTOS).map(p => p.id === id ? { ...p, tipo: tipo.trim(), modelo: modelo.trim(), preco, custo, updatedAt: agora() } : p));
  const atual = saldoPorProduto(ler(K_ENTRADAS), ler(K_VENDAS))[id] || 0;
  lancarEntrada(id, qtd - atual);
}

export function excluirProduto(id) { gravar(K_PRODUTOS, ler(K_PRODUTOS).filter(p => p.id !== id)); }

export function vender({ cliente, itens, pago }) {
  const venda = {
    id: newId(), cliente: (cliente || '').trim(), data: hoje(), pago: !!pago, pagoEm: pago ? hoje() : null,
    itens: itens.map(({ produtoId, nome, qtd, preco, custo }) => ({ produtoId, nome, qtd, preco, custo: custo || 0 })),
    updatedAt: agora(),
  };
  gravar(K_VENDAS, [...ler(K_VENDAS), venda]);
  return venda;
}

export function marcarPago(ids, pago) {
  gravar(K_VENDAS, ler(K_VENDAS).map(v => ids.includes(v.id) ? { ...v, pago, pagoEm: pago ? hoje() : null, updatedAt: agora() } : v));
}

export function excluirVenda(id) { gravar(K_VENDAS, ler(K_VENDAS).filter(v => v.id !== id)); }

// Contas em aberto, uma por cliente (nome igual = mesmo cliente).
export function aReceberPorCliente(vendas) {
  const m = new Map();
  vendas.filter(v => !v.pago).forEach(v => {
    const k = chaveNome(v.cliente);
    if (!m.has(k)) m.set(k, { chave: k, cliente: v.cliente || 'Sem nome', total: 0, vendas: [] });
    const c = m.get(k);
    c.vendas.push(v); c.total += totalVenda(v);
  });
  return [...m.values()].sort((a, b) => a.cliente.localeCompare(b.cliente, 'pt-BR'));
}

export function resumoMes(vendas, mes, ano) {
  const pref = `${ano}-${String(mes).padStart(2, '0')}`;
  const doMes = vendas.filter(v => v.data?.startsWith(pref));
  return {
    vendido: doMes.reduce((s, v) => s + totalVenda(v), 0),
    lucro: doMes.reduce((s, v) => s + totalVenda(v) - custoVenda(v), 0),
    recebido: vendas.filter(v => v.pago && v.pagoEm?.startsWith(pref)).reduce((s, v) => s + totalVenda(v), 0),
    aReceber: vendas.filter(v => !v.pago).reduce((s, v) => s + totalVenda(v), 0),
  };
}

// "3 USB - C" / "2x suporte moto" → quantidade + nome, no formato das anotações.
export function lerLinhas(texto) {
  return String(texto || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^(\d{1,4})\s*[xX]?\s+(.+)$/);
    return m ? { qtd: parseInt(m[1], 10), nome: m[2].trim() } : { qtd: 1, nome: l };
  });
}
