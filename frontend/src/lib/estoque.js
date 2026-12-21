// Controle de estoque simples. A quantidade NÃO é um número guardado no produto: é a soma das
// entradas menos o que saiu nas vendas. Assim, mexer em dois aparelhos não bagunça a contagem
// (cada entrada/venda é um item próprio na sincronização) e cadastrar de novo só soma.
import { newId } from './ids';

export const K_PRODUTOS = 'planeje_estoque_produtos';
export const K_ENTRADAS = 'planeje_estoque_entradas';
export const K_VENDAS = 'planeje_estoque_vendas';
export const K_PAGAMENTOS = 'planeje_estoque_pagamentos';
export const K_PEDIDOS = 'planeje_estoque_pedidos';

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
// O acabamento (vidro, fosca, privacidade...) faz parte do produto: cada um conta separado.
// Tudo em CAIXA ALTA, como o dono escreve (vale também para o que já estava cadastrado em minúsculas).
export const caixaAlta = (s) => String(s || '').trim().toLocaleUpperCase('pt-BR');
export const nomeProduto = (p) => [p.tipo, p.variacao, p.marca, p.modelo].map(caixaAlta).filter(Boolean).join(' ');

export function acharProduto(produtos, dados) {
  const k = chaveNome(nomeProduto(dados));
  return k ? produtos.find(p => chaveNome(nomeProduto(p)) === k) || null : null;
}

export function saldoPorProduto(entradas, vendas) {
  const s = {};
  entradas.forEach(e => { s[e.produtoId] = (s[e.produtoId] || 0) + e.qtd; });
  vendas.forEach(v => v.itens.forEach(i => { s[i.produtoId] = (s[i.produtoId] || 0) - i.qtd; }));
  return s;
}

const cent = (v) => Math.round(v * 100);
export const somaItens = (v) => v.itens.reduce((s, i) => s + i.qtd * i.preco, 0);
// O que o cliente paga: soma dos itens menos o desconto combinado (promoção/combo).
export const totalVenda = (v) => Math.max(cent(somaItens(v)) - cent(v.desconto || 0), 0) / 100;
export const custoVenda = (v) => v.itens.reduce((s, i) => s + i.qtd * (i.custo || 0), 0);

function lancarEntrada(produtoId, qtd) {
  if (!qtd) return;
  gravar(K_ENTRADAS, [...ler(K_ENTRADAS), { id: newId(), produtoId, qtd, data: hoje(), updatedAt: agora() }]);
}

// Cadastra; se o produto já existe, soma a quantidade e atualiza preço/custo informados.
export function cadastrar({ tipo, variacao, marca, modelo, qtd = 0, preco = 0, custo = 0 }) {
  const produtos = ler(K_PRODUTOS);
  const existente = acharProduto(produtos, { tipo, variacao, marca, modelo });
  let id;
  if (existente) {
    id = existente.id;
    if (preco || custo) {
      gravar(K_PRODUTOS, produtos.map(p => p.id === id ? { ...p, preco: preco || p.preco, custo: custo || p.custo, updatedAt: agora() } : p));
    }
  } else {
    id = newId();
    gravar(K_PRODUTOS, [...produtos, { id, tipo: caixaAlta(tipo), variacao: caixaAlta(variacao), marca: caixaAlta(marca), modelo: caixaAlta(modelo), preco, custo, updatedAt: agora() }]);
  }
  lancarEntrada(id, qtd);
  return { id, somou: !!existente };
}

// Edita o cadastro e, se a quantidade contada for outra, lança a diferença como ajuste.
export function editarProduto(id, { tipo, variacao = '', marca = '', modelo, preco, custo, qtd }) {
  gravar(K_PRODUTOS, ler(K_PRODUTOS).map(p => p.id === id ? { ...p, tipo: caixaAlta(tipo), variacao: caixaAlta(variacao), marca: caixaAlta(marca), modelo: caixaAlta(modelo), preco, custo, updatedAt: agora() } : p));
  const atual = saldoPorProduto(ler(K_ENTRADAS), ler(K_VENDAS))[id] || 0;
  lancarEntrada(id, qtd - atual);
}

export function excluirProduto(id) { gravar(K_PRODUTOS, ler(K_PRODUTOS).filter(p => p.id !== id)); }

// parcelas: valores combinados de cada parcela (1 a 3); nada é recebido na hora da venda "a receber".
export function vender({ cliente, itens, pago, parcelas, desconto = 0 }) {
  const venda = {
    id: newId(), cliente: (cliente || '').trim(), data: hoje(), pago: !!pago, pagoEm: pago ? hoje() : null,
    parcelas: !pago && parcelas?.length > 1 ? parcelas.slice(0, 3) : null,
    itens: itens.map(({ produtoId, nome, qtd, preco, custo }) => ({ produtoId, nome, qtd, preco, custo: custo || 0 })),
    desconto: 0,
    updatedAt: agora(),
  };
  venda.desconto = Math.min(Math.max(cent(desconto || 0), 0), cent(somaItens(venda))) / 100;
  gravar(K_VENDAS, [...ler(K_VENDAS), venda]);
  return venda;
}

// Divide o total em n parcelas. "fixos" são os valores digitados nas primeiras; a última fecha a conta.
export function dividirParcelas(total, n, fixos = []) {
  const partes = [];
  let resto = cent(total);
  for (let i = 0; i < n - 1; i++) {
    const v = fixos[i] === undefined ? Math.floor(resto / (n - i)) : Math.min(Math.max(cent(fixos[i]), 0), resto);
    partes.push(v / 100);
    resto -= v;
  }
  partes.push(resto / 100);
  return partes;
}

// O que já entrou de uma venda. Vendas pagas na hora (ou antes das parcelas) não têm lançamento próprio.
export function recebimentos(venda, pagamentos) {
  if (venda.pago) return [{ id: venda.id, vendaId: venda.id, valor: totalVenda(venda), data: venda.pagoEm, direto: true }];
  return pagamentos.filter(p => p.vendaId === venda.id);
}

export function falta(venda, pagamentos) {
  const pago = recebimentos(venda, pagamentos).reduce((s, p) => s + cent(p.valor), 0);
  return Math.max(cent(totalVenda(venda)) - pago, 0) / 100;
}

// Próxima parcela esperada: quanto o combinado até ela passa do que já entrou.
export function proximaParcela(venda, pagamentos) {
  const resta = falta(venda, pagamentos);
  const plano = venda.parcelas;
  const feitos = recebimentos(venda, pagamentos).length;
  const n = plano?.length || 1;
  const numero = Math.min(feitos + 1, n);
  if (!plano || numero >= n) return { numero, de: n, valor: resta };
  const pago = cent(totalVenda(venda)) - cent(resta);
  const combinado = plano.slice(0, numero).reduce((s, v) => s + cent(v), 0);
  const valor = Math.min(Math.max(combinado - pago, 0), cent(resta)) / 100;
  return { numero, de: n, valor: valor || resta };
}

// Registra o que entrou. Nunca passa do que falta; várias vendas são quitadas da mais antiga para a nova.
export function receber(ids, valor = Infinity) {
  const pagamentos = ler(K_PAGAMENTOS);
  let resto = valor === Infinity ? Infinity : cent(valor);
  const novos = [];
  const lote = newId();
  ler(K_VENDAS).filter(v => ids.includes(v.id)).forEach(v => {
    const quanto = Math.min(cent(falta(v, pagamentos)), resto);
    if (quanto <= 0) return;
    novos.push({ id: newId(), lote, vendaId: v.id, valor: quanto / 100, data: hoje(), updatedAt: agora() });
    resto -= quanto;
  });
  if (novos.length) gravar(K_PAGAMENTOS, [...pagamentos, ...novos]);
  return novos;
}

// "Não recebi": apaga o lançamento; se a venda tinha sido paga na hora, volta para a receber.
export function estornar(recebimento) {
  if (recebimento.direto) {
    gravar(K_VENDAS, ler(K_VENDAS).map(v => v.id === recebimento.vendaId ? { ...v, pago: false, pagoEm: null, updatedAt: agora() } : v));
  } else {
    gravar(K_PAGAMENTOS, ler(K_PAGAMENTOS).filter(p => p.id !== recebimento.id));
  }
}

// Edita uma venda já feita: tirar item devolve ao estoque, acrescentar baixa do estoque (a quantidade é sempre
// entradas - vendas). Mudou o total? Então as parcelas combinadas deixam de valer e a venda volta a 1 parcela.
export function editarVenda(id, { itens, desconto = 0 }) {
  const limpos = itens.filter(i => i.qtd > 0).map(({ produtoId, nome, qtd, preco, custo }) => ({ produtoId, nome, qtd, preco, custo: custo || 0 }));
  if (!limpos.length) return null;
  let nova = null;
  gravar(K_VENDAS, ler(K_VENDAS).map(v => {
    if (v.id !== id) return v;
    const base = { ...v, itens: limpos };
    base.desconto = Math.min(Math.max(cent(desconto || 0), 0), cent(somaItens(base))) / 100;
    if (cent(totalVenda(base)) !== cent(totalVenda(v))) base.parcelas = null;
    base.updatedAt = agora();
    nova = base;
    return base;
  }));
  // Se o total ficou menor que o que já entrou, o recebimento acompanha (corta dos lançamentos mais novos).
  if (nova && !nova.pago) {
    const pags = ler(K_PAGAMENTOS);
    let excesso = pags.filter(p => p.vendaId === id).reduce((a, p) => a + cent(p.valor), 0) - cent(totalVenda(nova));
    if (excesso > 0) {
      const ajustados = new Map();
      [...pags].reverse().filter(p => p.vendaId === id).forEach(p => {
        if (excesso <= 0) return;
        const corta = Math.min(cent(p.valor), excesso);
        ajustados.set(p.id, cent(p.valor) - corta);
        excesso -= corta;
      });
      gravar(K_PAGAMENTOS, pags.flatMap(p => {
        if (!ajustados.has(p.id)) return [p];
        const resta = ajustados.get(p.id);
        return resta > 0 ? [{ ...p, valor: resta / 100, updatedAt: agora() }] : [];
      }));
    }
  }
  return nova;
}

export function excluirVenda(id) {
  gravar(K_VENDAS, ler(K_VENDAS).filter(v => v.id !== id));
  gravar(K_PAGAMENTOS, ler(K_PAGAMENTOS).filter(p => p.vendaId !== id));
}

// Contas em aberto, uma por cliente (nome igual = mesmo cliente).
export function aReceberPorCliente(vendas, pagamentos = []) {
  const m = new Map();
  vendas.forEach(v => {
    const resta = falta(v, pagamentos);
    if (resta <= 0) return;
    const k = chaveNome(v.cliente);
    if (!m.has(k)) m.set(k, { chave: k, cliente: v.cliente || 'Sem nome', total: 0, vendas: [] });
    const c = m.get(k);
    c.vendas.push(v); c.total = (cent(c.total) + cent(resta)) / 100;
  });
  return [...m.values()].sort((a, b) => a.cliente.localeCompare(b.cliente, 'pt-BR'));
}

// ── Pedidos: o que o cliente pediu e ainda não foi entregue ──
// status: 'buscar' (falta conseguir) → 'chegou' (já está no estoque) → 'entregue' (vendido).
export function pedir({ cliente, tipo, variacao, marca, modelo, qtd = 1 }) {
  const partes = { tipo: caixaAlta(tipo), variacao: caixaAlta(variacao), marca: caixaAlta(marca), modelo: caixaAlta(modelo) };
  const pedido = {
    id: newId(), cliente: (cliente || '').trim(), ...partes, produto: nomeProduto(partes),
    qtd: Math.max(qtd, 1), data: hoje(), status: 'buscar', updatedAt: agora(),
  };
  gravar(K_PEDIDOS, [...ler(K_PEDIDOS), pedido]);
  return pedido;
}

export function mudarPedidos(ids, status) {
  gravar(K_PEDIDOS, ler(K_PEDIDOS).map(p => ids.includes(p.id) ? { ...p, status, updatedAt: agora() } : p));
}

export function excluirPedido(id) { gravar(K_PEDIDOS, ler(K_PEDIDOS).filter(p => p.id !== id)); }

// O que comprou entra no estoque (soma no produto de mesmo nome, ou cria um).
export function chegouPedido(pedido) {
  const { id } = cadastrar({ tipo: pedido.tipo, variacao: pedido.variacao, marca: pedido.marca, modelo: pedido.modelo, qtd: pedido.qtd });
  mudarPedidos([pedido.id], 'chegou');
  return id;
}

// Lista de compras: pedidos "buscar" somados por produto.
export function paraBuscar(pedidos) {
  const m = new Map();
  pedidos.filter(p => p.status === 'buscar').forEach(p => {
    const k = chaveNome(p.produto);
    const atual = m.get(k) || { produto: p.produto, qtd: 0 };
    m.set(k, { produto: atual.produto, qtd: atual.qtd + p.qtd });
  });
  return [...m.values()].sort((a, b) => a.produto.localeCompare(b.produto, 'pt-BR'));
}

const reais = (v) => `R$ ${(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Mensagem de cobrança para o WhatsApp (a chave Pix o dono manda pelo próprio WhatsApp).
// conta: um item de aReceberPorCliente.
export function textoCobranca(conta, pagamentos) {
  const itens = new Map(); // mesmo produto em vendas diferentes vira uma linha
  conta.vendas.forEach(v => v.itens.forEach(i => {
    const atual = itens.get(i.nome) || { qtd: 0, valor: 0 };
    itens.set(i.nome, { qtd: atual.qtd + i.qtd, valor: atual.valor + i.qtd * i.preco });
  }));
  const total = conta.vendas.reduce((s, v) => s + totalVenda(v), 0);
  const desconto = conta.vendas.reduce((s, v) => s + (v.desconto || 0), 0);
  const pago = total - conta.total;
  const linhas = [
    'Olá, tudo bem? 😊',
    'Seguem os produtos adquiridos com a *GR Eletrônicos*:',
    '*Itens:*',
    '',
    ...[...itens].map(([nome, i]) => `• ${i.qtd} ${nome} ${reais(i.valor)}`),
  ];
  if (cent(desconto) > 0) linhas.push(`• Desconto − ${reais(desconto)}`);
  linhas.push('');
  if (cent(pago) > 0) linhas.push(`Total: ${reais(total)}`, `Já pago: ${reais(pago)}`, `*Falta pagar,* ${reais(conta.total)}`);
  else linhas.push(`*Total a pagar,* ${reais(conta.total)}`);
  const v = conta.vendas.length === 1 ? conta.vendas[0] : null;
  if (v?.parcelas) {
    const prox = proximaParcela(v, pagamentos);
    if (cent(pago) > 0) linhas.push(`Parcela ${prox.numero} de ${prox.de}: ${reais(prox.valor)}`);
    else linhas.push(`Em ${v.parcelas.length} parcelas: ${v.parcelas.map(reais).join(' + ')}`);
  }
  linhas.push('', 'Assim que realizar o pagamento, por favor me envie o comprovante. Obrigado! 🙏', '', '*Chave PIX:*');
  return linhas.join('\n');
}

export function resumoMes(vendas, pagamentos, mes, ano) {
  const pref = `${ano}-${String(mes).padStart(2, '0')}`;
  const doMes = vendas.filter(v => v.data?.startsWith(pref));
  return {
    vendido: doMes.reduce((s, v) => s + totalVenda(v), 0),
    lucro: doMes.reduce((s, v) => s + totalVenda(v) - custoVenda(v), 0),
    recebido: vendas.flatMap(v => recebimentos(v, pagamentos)).filter(p => p.data?.startsWith(pref)).reduce((s, p) => s + p.valor, 0),
    aReceber: vendas.reduce((s, v) => s + falta(v, pagamentos), 0),
  };
}

// "3 USB - C" / "2x suporte moto" → quantidade + nome, no formato das anotações.
export function lerLinhas(texto) {
  return String(texto || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^(\d{1,4})\s*[xX]?\s+(.+)$/);
    return m ? { qtd: parseInt(m[1], 10), nome: m[2].trim() } : { qtd: 1, nome: l };
  });
}

// ── Colar uma planilha (copiada do Excel/Sheets: colunas separadas por tab) ──
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const paraNumero = (s) => { const n = parseFloat(String(s || '').replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const primeiraMaiuscula = (s) => { const t = String(s || '').trim().toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };

// Lê "QUANTIDADE  MARCA  CUSTO  PREÇO  MODELO  VERSAO" (pela linha de títulos). Devolve null se não for uma tabela.
// Linhas que resultam no mesmo produto (mesmo tipo, versão e modelo) são somadas em uma só.
export function lerTabela(texto, tipoPadrao = 'Película') {
  const linhas = String(texto || '').split('\n').map(l => l.replace(/\r$/, '')).filter(l => l.trim());
  if (linhas.length < 2) return null;
  const cab = linhas[0].split('\t').map(semAcento);
  const col = (...nomes) => cab.findIndex(c => nomes.includes(c));
  const iQtd = col('quantidade', 'qtd', 'qtde'), iModelo = col('modelo');
  if (iQtd < 0 || iModelo < 0) return null;
  const iMarca = col('marca'), iCusto = col('custo'), iPreco = col('preco', 'valor', 'venda');
  const iVersao = col('versao', 'acabamento', 'tipo de pelicula'), iTipo = col('produto', 'tipo');
  const mapa = new Map();
  let lidas = 0;
  linhas.slice(1).forEach(l => {
    const c = l.split('\t');
    const modelo = (c[iModelo] || '').trim();
    if (!modelo) return;
    const dados = {
      tipo: (iTipo >= 0 && (c[iTipo] || '').trim()) || tipoPadrao,
      variacao: iVersao >= 0 ? primeiraMaiuscula(c[iVersao]) : '',
      marca: iMarca >= 0 ? (c[iMarca] || '').trim() : '',
      modelo,
    };
    const qtd = parseInt(c[iQtd], 10) || 0, preco = paraNumero(c[iPreco]), custo = paraNumero(c[iCusto]);
    const k = chaveNome(nomeProduto(dados));
    lidas++;
    const atual = mapa.get(k);
    if (atual) { atual.qtd += qtd; atual.repetido = (atual.repetido || 1) + 1; if (preco) atual.preco = preco; if (custo) atual.custo = custo; }
    else mapa.set(k, { ...dados, qtd, preco, custo });
  });
  const reconhecidas = [['Quantidade', iQtd], ['Marca', iMarca], ['Modelo', iModelo], ['Versão', iVersao], ['Custo', iCusto], ['Preço', iPreco], ['Produto', iTipo]].filter(([, i]) => i >= 0).map(([n]) => n);
  return { itens: [...mapa.values()], lidas, reconhecidas };
}

// ── Busca por semelhança ──
// Sem acento/maiúscula, qualquer ordem das palavras, letras e números ("15 pro max" acha "15 PRO MAX/PLUS"),
// aceita um errinho de digitação e conhece as siglas de marca ("iphone" acha "IP", "samsung" acha "SM"...).
const palavras = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const SIGLAS = { iphone: 'ip', apple: 'ip', samsung: 'sm', galaxy: 'sm', xiaomi: 'xm', poco: 'xm', motorola: 'mt', moto: 'mt', redmi: 'rm', realme: 'rm' };

function distancia(a, b) { // Levenshtein
  const m = a.length, n = b.length;
  let ant = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const atual = [i];
    for (let j = 1; j <= n; j++) atual[j] = Math.min(ant[j] + 1, atual[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = atual;
  }
  return ant[n];
}

// 3 = palavra inteira, 2 = começo/trecho, 1 = quase (um errinho), 0 = não bate.
function pontoPalavra(q, nome) {
  const alvo = SIGLAS[q] || q;
  let melhor = 0;
  for (const w of nome) {
    if (w === alvo || w === q) return 3;
    if (w.startsWith(q)) melhor = Math.max(melhor, 2);
    else if (q.length >= 3 && !/^\d+$/.test(q) && w.includes(q)) melhor = Math.max(melhor, 2);
    else if (q.length >= 4 && !/\d/.test(q) && distancia(q, w.slice(0, q.length + 1)) <= 1) melhor = Math.max(melhor, 1);
  }
  return melhor;
}

export function buscarProdutos(produtos, texto) {
  const qs = palavras(texto);
  if (!qs.length) return produtos;
  return produtos
    .map(p => {
      const nome = palavras(nomeProduto(p));
      const pontos = qs.map(q => pontoPalavra(q, nome));
      return { p, ok: pontos.every(x => x > 0), total: pontos.reduce((a, b) => a + b, 0) };
    })
    .filter(x => x.ok)
    .sort((a, b) => b.total - a.total) // estável: empate mantém a ordem alfabética
    .map(x => x.p);
}
