import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Plus, Minus, Pencil, Trash2, X, PackagePlus, ClipboardPaste, Copy, Check, MessageCircle } from 'lucide-react';
import * as E from '../lib/estoque';
import { lerItem, registrarDesfazer } from '../lib/desfazer';
import { useLockBodyScroll } from '../lib/useLockBodyScroll';

const TIPOS = ['Película', 'Capinha', 'Cabo', 'Carregador', 'Fone', 'Suporte'];
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const fmt = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dia = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '');
const cent2 = (v) => Math.round((v || 0) * 100);
const centavos = (v) => parseInt(String(v).replace(/\D/g, '') || '0', 10) / 100;

function Dinheiro({ valor, onChange, ...props }) {
  return <input type="text" inputMode="numeric" className="est-campo" placeholder="R$ 0,00"
    value={valor ? fmt(valor) : ''} onChange={e => onChange(centavos(e.target.value))} {...props} />;
}

function Busca({ valor, onChange }) {
  return (
    <div className="est-busca">
      <Search size={18} aria-hidden="true" />
      <input className="est-campo" value={valor} onChange={e => onChange(e.target.value)} placeholder="Buscar produto..." aria-label="Buscar produto" />
    </div>
  );
}

function Janela({ titulo, onClose, children }) {
  useLockBodyScroll(true);
  // no body: dentro da página (que anima) a janela ficaria presa atrás da barra de baixo
  return createPortal(
    <div className="modal-ov modal-ov--sheet z-50 est-fundo" onClick={onClose}>
      <div className="est-janela" role="dialog" aria-label={titulo} onClick={e => e.stopPropagation()}>
        <div className="est-janela-topo">
          <h3>{titulo}</h3>
          <button type="button" className="est-icone" onClick={onClose} aria-label="Fechar"><X size={20} /></button>
        </div>
        <div className="est-janela-corpo">{children}</div>
      </div>
    </div>,
    document.body
  );
}

const ACABAMENTOS = {
  pelicula: ['Vidro', '3D', 'Fosca', 'Privacidade', 'Privacidade fosca', 'Cerâmica', 'Hidrogel'],
  capinha: ['Transparente', 'Silicone', 'MagSafe', 'Couro', 'Anti-impacto'],
};

// Produto + acabamento + modelo, iguais no cadastro e no pedido (para os nomes baterem).
function CamposProduto({ valor, onChange, tipos }) {
  const acabamentos = ACABAMENTOS[E.chaveNome(valor.tipo)] || [];
  const chips = (lista, campo) => (
    <div className="est-chips">
      {lista.map(t => {
        const ativo = E.chaveNome(t) === E.chaveNome(valor[campo]);
        return <button type="button" key={t} className={`est-chip ${ativo ? 'ativo' : ''}`} onClick={() => onChange({ [campo]: ativo ? '' : t })}>{t}</button>;
      })}
    </div>
  );
  return (
    <>
      <label className="est-rotulo">Produto
        <input className="est-campo" value={valor.tipo} onChange={e => onChange({ tipo: e.target.value })} placeholder="Película, Cabo..." />
      </label>
      {chips(tipos, 'tipo')}
      <label className="est-rotulo">Acabamento <span className="font-normal">(se tiver)</span>
        <input className="est-campo" value={valor.variacao} onChange={e => onChange({ variacao: e.target.value })} placeholder="Vidro, fosca, privacidade..." />
      </label>
      {acabamentos.length > 0 && chips(acabamentos, 'variacao')}
      <div className="grid grid-cols-2 gap-3">
        <label className="est-rotulo">Marca
          <input className="est-campo" value={valor.marca || ''} onChange={e => onChange({ marca: e.target.value })} placeholder="IP, SM, XM..." />
        </label>
        <label className="est-rotulo">Modelo
          <input className="est-campo" value={valor.modelo} onChange={e => onChange({ modelo: e.target.value })} placeholder="XR/11, USB-C..." />
        </label>
      </div>
    </>
  );
}

function FormProduto({ produto, saldo, produtos, onSalvar, onExcluir, onClose }) {
  const [dados, setDados] = useState({ tipo: produto?.tipo || '', variacao: produto?.variacao || '', marca: produto?.marca || '', modelo: produto?.modelo || '' });
  const [qtd, setQtd] = useState(produto ? String(saldo) : '1');
  const [preco, setPreco] = useState(produto?.preco || 0);
  const [custo, setCusto] = useState(produto?.custo || 0);
  const [excluindo, setExcluindo] = useState(false);
  const existente = !produto && E.acharProduto(produtos, dados);
  const tipos = [...new Set([...TIPOS, ...produtos.map(p => p.tipo).filter(Boolean)])];

  const salvar = (e) => {
    e.preventDefault();
    if (!dados.tipo.trim() && !dados.modelo.trim() && !dados.marca.trim()) return;
    onSalvar({ ...dados, qtd: parseInt(qtd || '0', 10), preco, custo });
  };

  return (
    <Janela titulo={produto ? 'Editar produto' : 'Novo produto'} onClose={onClose}>
      <form onSubmit={salvar} className="space-y-3">
        <CamposProduto valor={dados} onChange={m => setDados(d => ({ ...d, ...m }))} tipos={tipos} />
        {existente && <p className="est-aviso">Já existe <b>{E.nomeProduto(existente)}</b>. A quantidade vai somar nele.</p>}
        <div className="est-rotulo">{produto ? 'Quantidade em estoque' : 'Quantidade'}
          <div className="est-stepper">
            <button type="button" className="est-icone" onClick={() => setQtd(String(Math.max((parseInt(qtd || '0', 10) || 0) - 1, 0)))} aria-label="Diminuir quantidade"><Minus size={20} /></button>
            <input className="est-campo" inputMode="numeric" value={qtd} aria-label="Quantidade" onChange={e => setQtd(e.target.value.replace(/\D/g, ''))} />
            <button type="button" className="est-icone mais" onClick={() => setQtd(String((parseInt(qtd || '0', 10) || 0) + 1))} aria-label="Aumentar quantidade"><Plus size={20} /></button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="est-rotulo">Preço de venda<Dinheiro valor={preco} onChange={setPreco} /></label>
          <label className="est-rotulo">Preço de custo<Dinheiro valor={custo} onChange={setCusto} /></label>
        </div>
        <button type="submit" className="est-btn est-btn-cheio">Salvar</button>
        {produto && (excluindo
          ? <div className="flex gap-2">
              <button type="button" className="est-btn est-btn-perigo flex-1" onClick={onExcluir}>Excluir mesmo</button>
              <button type="button" className="est-btn flex-1" onClick={() => setExcluindo(false)}>Cancelar</button>
            </div>
          : <button type="button" className="est-link-perigo" onClick={() => setExcluindo(true)}><Trash2 size={15} /> Excluir produto</button>)}
      </form>
    </Janela>
  );
}

function ColarLista({ produtos, onSalvar, onClose }) {
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState('Película');
  const tabela = E.lerTabela(texto, tipo.trim() || 'Película');
  const linhas = tabela ? [] : E.lerLinhas(texto);
  const jaTem = tabela ? tabela.itens.filter(i => E.acharProduto(produtos, i)) : [];
  const repetidas = tabela ? tabela.lidas - tabela.itens.length : 0;
  const unidades = tabela ? tabela.itens.reduce((s, i) => s + i.qtd, 0) : 0;
  const n = tabela ? tabela.itens.length : linhas.length;
  return (
    <Janela titulo="Cadastrar várias de uma vez" onClose={onClose}>
      <p className="est-sub">Cole a planilha com a linha de títulos: QUANTIDADE, MARCA, CUSTO, PREÇO, MODELO e VERSÃO (cada coluna vai para o campo de mesmo nome do produto). Ou escreva uma por linha, com a quantidade na frente.</p>
      <textarea className="est-campo mt-2" rows={8} value={texto} onChange={e => setTexto(e.target.value)} placeholder={'3 Cabo USB-C\n2 Suporte moto\n1 Fone de ouvido'} />
      {tabela && (
        <div className="est-aviso mt-2 space-y-1">
          <p>Colunas lidas: {tabela.reconhecidas.join(', ')}.</p>
          <p><b>{tabela.itens.length}</b> produtos · <b>{unidades}</b> unidades{tabela.itens[0] && tabela.itens.every(i => i.preco === tabela.itens[0].preco && i.custo === tabela.itens[0].custo) ? ` · ${fmt(tabela.itens[0].preco)} (custo ${fmt(tabela.itens[0].custo)})` : ''}</p>
          {repetidas > 0 && <p>{repetidas} {repetidas === 1 ? 'linha repetida foi somada' : 'linhas repetidas foram somadas'}: {tabela.itens.filter(i => i.repetido).map(i => `${E.nomeProduto(i)} (${i.qtd})`).join(', ')}.</p>}
          {jaTem.length > 0 && <p>{jaTem.length} já {jaTem.length === 1 ? 'existe' : 'existem'} no estoque e vão somar: {jaTem.map(i => E.nomeProduto(i)).join(', ')}.</p>}
          <label className="est-rotulo">Produto desta lista
            <input className="est-campo" value={tipo} onChange={e => setTipo(e.target.value)} />
          </label>
        </div>
      )}
      <button type="button" className="est-btn est-btn-cheio mt-3" disabled={!n} onClick={() => onSalvar(tabela ? tabela.itens : linhas.map(l => ({ tipo: '', modelo: l.nome, qtd: l.qtd })))}>
        Cadastrar {n || ''} {n === 1 ? 'item' : 'itens'}
      </button>
    </Janela>
  );
}

function EditarVenda({ venda, produtos, saldo, recebido = 0, onSalvar, onClose }) {
  const [itens, setItens] = useState(venda.itens.map(i => ({ ...i })));
  const [desconto, setDesconto] = useState(venda.desconto || 0);
  const [busca, setBusca] = useState('');
  const naVenda = (id) => venda.itens.filter(i => i.produtoId === id).reduce((s, i) => s + i.qtd, 0);
  // quanto dá para ter nesta venda: o que sobra no estoque + o que ela já tinha levado
  const maximo = (id) => Math.max(saldo[id] || 0, 0) + naVenda(id);
  const soma = itens.reduce((s, i) => s + i.qtd * i.preco, 0);
  const descontoOk = Math.min(Math.max(desconto, 0), soma);
  const total = Math.round((soma - descontoOk) * 100) / 100;
  const mudar = (id, campo, valor) => setItens(l => l.map(i => i.produtoId === id ? { ...i, [campo]: valor } : i));
  const passo = (i, d) => mudar(i.produtoId, 'qtd', Math.min(Math.max(i.qtd + d, 0), maximo(i.produtoId)));
  const jaTem = new Set(itens.filter(i => i.qtd > 0).map(i => i.produtoId));
  const outros = E.buscarProdutos(produtos, busca).filter(p => !jaTem.has(p.id));
  const adicionar = (p) => setItens(l => {
    const ja = l.find(i => i.produtoId === p.id);
    return ja ? l.map(i => i.produtoId === p.id ? { ...i, qtd: Math.min(Math.max(i.qtd, 0) + 1, maximo(p.id)) } : i)
      : [...l, { produtoId: p.id, nome: E.nomeProduto(p), qtd: 1, preco: p.preco, custo: p.custo }];
  });
  const vazia = !itens.some(i => i.qtd > 0);
  return (
    <Janela titulo={`Editar venda de ${venda.cliente || 'sem nome'}`} onClose={onClose}>
      <p className="est-titulo" style={{ marginTop: 0 }}>Nesta venda</p>
      {itens.filter(i => i.qtd > 0).map(i => (
        <div key={i.produtoId} className="est-card" style={{ marginTop: 6 }}>
          <div className="est-linha">
            <span className="min-w-0"><span className="est-nome">{i.nome}</span></span>
            <span className="est-passos">
              <button type="button" className="est-icone" onClick={() => passo(i, -1)} aria-label={`Menos ${i.nome}`}><Minus size={18} /></button>
              <b>{i.qtd}</b>
              <button type="button" className="est-icone mais" disabled={i.qtd >= maximo(i.produtoId)} onClick={() => passo(i, 1)} aria-label={`Mais ${i.nome}`}><Plus size={18} /></button>
            </span>
          </div>
          <label className="est-preco">Preço de cada
            <Dinheiro valor={i.preco} onChange={v => mudar(i.produtoId, 'preco', v)} />
          </label>
          <button type="button" className="est-link-perigo mt-1" onClick={() => mudar(i.produtoId, 'qtd', 0)}><Trash2 size={14} /> Tirar da venda (volta ao estoque)</button>
        </div>
      ))}
      {vazia && <p className="est-aviso">A venda ficou sem itens. Para apagar a venda inteira, feche aqui e use a lixeira.</p>}
      <p className="est-titulo">Acrescentar produto</p>
      <Busca valor={busca} onChange={setBusca} />
      <div className="space-y-2 mt-2" style={{ maxHeight: 220, overflowY: 'auto' }}>
        {outros.slice(0, 40).map(p => {
          const q = maximo(p.id);
          return (
            <div key={p.id} className="est-card est-linha">
              <span className="min-w-0">
                <span className="est-nome">{E.nomeProduto(p)}</span>
                <span className="est-sub hv">{q <= 0 ? 'zerado' : `${q} em estoque`}{p.preco ? ` · ${fmt(p.preco)}` : ''}</span>
              </span>
              <button type="button" className="est-icone mais" style={{ background: '#16a34a', color: '#fff' }} disabled={q <= 0} onClick={() => adicionar(p)} aria-label={`Acrescentar ${E.nomeProduto(p)}`}><Plus size={18} /></button>
            </div>
          );
        })}
        {outros.length === 0 && <p className="est-vazio">Nada para acrescentar aqui (o que bate já está na venda).</p>}
      </div>
      <div className="est-desconto" style={{ marginTop: 12 }}>
        <label>Desconto / combo<Dinheiro valor={descontoOk} onChange={setDesconto} aria-label="Desconto" /></label>
        <label>Total a cobrar<Dinheiro valor={total} onChange={n => setDesconto(Math.max(soma - n, 0))} aria-label="Total a cobrar" /></label>
      </div>
      {recebido > 0 && cent2(total) < cent2(recebido) && <p className="est-aviso">O total ficou menor que o já recebido ({fmt(recebido)}): o recebimento será ajustado para {fmt(total)}.</p>}
      {venda.parcelas && cent2(total) !== cent2(E.totalVenda(venda)) && <p className="est-aviso">O total mudou: as parcelas combinadas voltam a uma só.</p>}
      <button type="button" className="est-btn est-btn-cheio mt-3" disabled={vazia} onClick={() => onSalvar(itens, descontoOk)}>Salvar alterações</button>
    </Janela>
  );
}

export default function Estoque({ month, year }) {
  const [aba, setAba] = useState('produtos');
  const [ver, setVer] = useState(0);
  const [busca, setBusca] = useState('');
  const [form, setForm] = useState(null);       // null | {} (novo) | produto
  const [colando, setColando] = useState(false);
  const [cliente, setCliente] = useState('');
  const [carrinho, setCarrinho] = useState({}); // produtoId -> { qtd, preco }
  const [erro, setErro] = useState('');
  const [vezes, setVezes] = useState(1);          // parcelas da venda a receber
  const [desconto, setDesconto] = useState(0);   // promoção/combo: quanto sai do total
  const [fixos, setFixos] = useState([]);         // valores digitados (a última fecha o total)
  const [recebendo, setRecebendo] = useState(null); // { id, valor }
  const [pedido, setPedido] = useState({ cliente: '', tipo: '', variacao: '', marca: '', modelo: '', qtd: '1' });
  const [entregando, setEntregando] = useState([]);   // pedidos que a venda em andamento vai encerrar
  const [editando, setEditando] = useState(null);   // venda aberta para edição
  const [copiado, setCopiado] = useState('');       // cliente cuja cobrança acabou de ser copiada

  const recarregar = () => setVer(v => v + 1);
  useEffect(() => {
    window.addEventListener('planeje-sync', recarregar);
    return () => window.removeEventListener('planeje-sync', recarregar);
  }, []);

  const { produtos, vendas, pagamentos, pedidos, saldo } = useMemo(() => {
    const produtos = E.ler(E.K_PRODUTOS).sort((a, b) => E.nomeProduto(a).localeCompare(E.nomeProduto(b), 'pt-BR'));
    const vendas = E.ler(E.K_VENDAS);
    return { produtos, vendas, pagamentos: E.ler(E.K_PAGAMENTOS), pedidos: E.ler(E.K_PEDIDOS), saldo: E.saldoPorProduto(E.ler(E.K_ENTRADAS), vendas) };
  }, [ver]);

  const filtrados = E.buscarProdutos(produtos, busca);
  const unidades = produtos.reduce((s, p) => s + Math.max(saldo[p.id] || 0, 0), 0);
  const resumo = E.resumoMes(vendas, pagamentos, month, year);
  const contas = E.aReceberPorCliente(vendas, pagamentos);
  const contaDoCliente = E.chaveNome(cliente) ? contas.find(c => c.chave === E.chaveNome(cliente)) : null;
  const clientes = [...new Map(vendas.filter(v => v.cliente).map(v => [E.chaveNome(v.cliente), v.cliente])).values()].reverse();
  const pagasNoMes = vendas.flatMap(v => E.recebimentos(v, pagamentos).map(p => ({ ...p, venda: v })))
    .filter(p => p.data?.startsWith(`${year}-${String(month).padStart(2, '0')}`)).reverse();

  const abertos = pedidos.filter(p => p.status !== 'entregue');
  const compras = E.paraBuscar(pedidos);
  const acharPorNome = (nome) => produtos.find(p => E.chaveNome(E.nomeProduto(p)) === E.chaveNome(nome));
  const itens = produtos.filter(p => carrinho[p.id]?.qtd).map(p => ({
    produtoId: p.id, nome: E.nomeProduto(p), qtd: carrinho[p.id].qtd, preco: carrinho[p.id].preco, custo: p.custo,
  }));
  const soma = itens.reduce((s, i) => s + i.qtd * i.preco, 0);
  const descontoOk = Math.min(Math.max(desconto, 0), soma);
  const total = Math.round((soma - descontoOk) * 100) / 100;
  const parcelas = E.dividirParcelas(total, vezes, fixos);

  const mexer = (p, d) => setCarrinho(c => {
    const qtd = Math.min(Math.max((c[p.id]?.qtd || 0) + d, 0), Math.max(saldo[p.id] || 0, 0));
    return { ...c, [p.id]: { qtd, preco: c[p.id]?.preco ?? p.preco } };
  });

  const finalizar = (pago) => {
    if (!itens.length) return;
    if (!pago && !cliente.trim()) { setErro('Escreva o nome do cliente para deixar a receber.'); return; }
    const venda = E.vender({ cliente, itens, pago, parcelas: pago ? null : parcelas, desconto: descontoOk });
    // pedidos do mesmo cliente cujo produto entrou nesta venda ficam entregues
    const entregues = pedidos.filter(p => entregando.includes(p.id)
      && E.chaveNome(p.cliente) === E.chaveNome(cliente) && itens.some(i => E.chaveNome(i.nome) === E.chaveNome(p.produto)));
    const antesPedidos = entregues.map(p => ({ chave: E.K_PEDIDOS, id: p.id, antes: lerItem(E.K_PEDIDOS, p.id) }));
    if (entregues.length) E.mudarPedidos(entregues.map(p => p.id), 'entregue');
    setEntregando([]);
    registrarDesfazer(pago ? 'Venda à vista registrada' : 'Venda a receber registrada', [{ chave: E.K_VENDAS, id: venda.id, antes: null }, ...antesPedidos]);
    setCarrinho({}); setCliente(''); setErro(''); setBusca(''); setVezes(1); setFixos([]); setDesconto(0); recarregar();
    setAba('receber');
  };

  const receber = (lista, valor, mensagem) => {
    const novos = E.receber(lista.map(v => v.id), valor);
    if (!novos.length) return;
    registrarDesfazer(mensagem, novos.map(p => ({ chave: E.K_PAGAMENTOS, id: p.id, antes: null })));
    setRecebendo(null); recarregar();
  };

  const naoRecebi = (p) => {
    const chave = p.direto ? E.K_VENDAS : E.K_PAGAMENTOS;
    const antes = lerItem(chave, p.id);
    E.estornar(p);
    registrarDesfazer('Voltou para a receber', [{ chave, id: p.id, antes }]);
    recarregar();
  };

  const desfazerVenda = (v) => {
    const antes = [{ chave: E.K_VENDAS, id: v.id, antes: lerItem(E.K_VENDAS, v.id) },
      ...pagamentos.filter(p => p.vendaId === v.id).map(p => ({ chave: E.K_PAGAMENTOS, id: p.id, antes: lerItem(E.K_PAGAMENTOS, p.id) }))];
    E.excluirVenda(v.id);
    registrarDesfazer('Venda apagada, itens voltaram ao estoque', antes);
    recarregar();
  };

  const salvarEdicao = (itensNovos, descontoNovo) => {
    const antes = lerItem(E.K_VENDAS, editando.id);
    const antesPag = pagamentos.filter(p => p.vendaId === editando.id).map(p => ({ chave: E.K_PAGAMENTOS, id: p.id, antes: lerItem(E.K_PAGAMENTOS, p.id) }));
    if (!E.editarVenda(editando.id, { itens: itensNovos, desconto: descontoNovo })) return;
    registrarDesfazer('Venda alterada', [{ chave: E.K_VENDAS, id: editando.id, antes }, ...antesPag]);
    setEditando(null); recarregar();
  };

  const copiar = async (c) => {
    try {
      await navigator.clipboard.writeText(E.textoCobranca(c, pagamentos));
      setCopiado(c.chave);
      setTimeout(() => setCopiado(x => (x === c.chave ? '' : x)), 2500);
    } catch { setCopiado('erro:' + c.chave); }
  };

  const anotar = (e) => {
    e.preventDefault();
    if (!pedido.cliente.trim() || !(pedido.tipo.trim() || pedido.modelo.trim())) { setErro('Escreva o cliente e o que ele pediu.'); return; }
    const novo = E.pedir({ ...pedido, qtd: parseInt(pedido.qtd || '1', 10) });
    registrarDesfazer('Pedido anotado', [{ chave: E.K_PEDIDOS, id: novo.id, antes: null }]);
    setPedido(p => ({ cliente: p.cliente, tipo: '', variacao: '', marca: '', modelo: '', qtd: '1' })); // o mesmo cliente costuma pedir mais de uma coisa
    setErro(''); recarregar();
  };

  // Cliente que já comprou e quer levar mais: abre a venda com o nome dele; a nova venda soma na mesma conta.
  const adicionarMais = (c) => {
    setCliente(c.cliente); setErro(''); setBusca('');
    setAba('vender');
    window.scrollTo?.({ top: 0 });
  };

  const chegou = (p) => { E.chegouPedido(p); recarregar(); };

  const venderPedido = (p) => {
    const prod = acharPorNome(p.produto);
    if (!prod) return;
    setCliente(p.cliente);
    setCarrinho({ [prod.id]: { qtd: Math.min(p.qtd, saldo[prod.id] || 0), preco: prod.preco } });
    setEntregando([p.id]); setVezes(1); setFixos([]); setDesconto(0); setBusca(''); setErro('');
    setAba('vender');
  };

  const apagarPedido = (p) => {
    const antes = lerItem(E.K_PEDIDOS, p.id);
    E.excluirPedido(p.id);
    registrarDesfazer('Pedido apagado', [{ chave: E.K_PEDIDOS, id: p.id, antes }]);
    recarregar();
  };

  const salvarProduto = (dados) => {
    if (form?.id) E.editarProduto(form.id, dados); else E.cadastrar(dados);
    setForm(null); recarregar();
  };

  return (
    <div className={`est ${aba === 'vender' && itens.length ? 'com-rodape' : ''}`}>
      <div className="est-abas" role="tablist">
        {[['produtos', 'Produtos'], ['pedidos', 'Pedidos'], ['vender', 'Vender'], ['receber', 'A receber']].map(([id, rotulo]) => (
          <button key={id} role="tab" aria-selected={aba === id} className={aba === id ? 'ativo' : ''} onClick={() => { setAba(id); setBusca(''); setErro(''); }}>
            {rotulo}{id === 'receber' && contas.length > 0 && <span className="est-bola">{contas.length}</span>}
            {id === 'pedidos' && abertos.length > 0 && <span className="est-bola">{abertos.length}</span>}
          </button>
        ))}
      </div>

      {aba === 'produtos' && (
        <>
          <div className="flex gap-2">
            <button className="est-btn est-btn-cheio flex-1" onClick={() => setForm({})}><PackagePlus size={18} /> Novo produto</button>
            <button className="est-btn" onClick={() => setColando(true)}><ClipboardPaste size={18} /> Colar lista</button>
          </div>
          {produtos.length > 0 && <Busca valor={busca} onChange={setBusca} />}
          {produtos.length > 0 && <p className="est-sub">{produtos.length} {produtos.length === 1 ? 'produto' : 'produtos'} · {unidades} {unidades === 1 ? 'unidade' : 'unidades'} em estoque</p>}
          {produtos.length === 0 && <p className="est-vazio">Nenhum produto ainda. Cadastre o primeiro ou cole sua lista.</p>}
          {filtrados.map(p => {
            const q = saldo[p.id] || 0;
            return (
              <button key={p.id} className="est-card est-linha" onClick={() => setForm(p)}>
                <span className="min-w-0">
                  <span className="est-nome">{E.nomeProduto(p)}</span>
                  <span className="est-sub hv">{p.preco ? fmt(p.preco) : 'sem preço'}{p.custo ? ` · custo ${fmt(p.custo)}` : ''}</span>
                </span>
                <span className={`est-qtd ${q <= 0 ? 'zerado' : q === 1 ? 'acabando' : ''}`}>{q <= 0 ? 'zerado' : `${q} un.`}</span>
                <Pencil size={15} className="est-sub" aria-hidden="true" />
              </button>
            );
          })}
        </>
      )}

      {aba === 'pedidos' && (
        <>
          <form onSubmit={anotar} className="est-card space-y-3">
            <label className="est-rotulo">Cliente
              <input className="est-campo" value={pedido.cliente} onChange={e => setPedido({ ...pedido, cliente: e.target.value })} placeholder="Nome do cliente" />
            </label>
            <CamposProduto valor={pedido} onChange={m => setPedido(p => ({ ...p, ...m }))} tipos={TIPOS} />
            <label className="est-rotulo">Quantidade
              <input className="est-campo" inputMode="numeric" value={pedido.qtd} onChange={e => setPedido({ ...pedido, qtd: e.target.value.replace(/\D/g, '') })} />
            </label>
            {erro && <p className="est-aviso">{erro}</p>}
            <button type="submit" className="est-btn est-btn-cheio"><Plus size={18} /> Anotar pedido</button>
          </form>

          {compras.length > 0 && (
            <div className="est-card">
              <p className="est-titulo" style={{ marginTop: 0 }}>Para buscar</p>
              {compras.map(c => <p key={c.produto} className="est-compra"><b>{c.qtd}×</b> {c.produto}</p>)}
            </div>
          )}

          {abertos.length === 0 && <p className="est-vazio">Nenhum pedido em aberto.</p>}
          {abertos.map(p => {
            const prod = acharPorNome(p.produto);
            const tem = prod ? Math.max(saldo[prod.id] || 0, 0) : 0;
            return (
              <div key={p.id} className="est-card">
                <div className="est-linha">
                  <span className="min-w-0">
                    <span className="est-nome">{p.qtd}× {p.produto}</span>
                    <span className="est-sub">{p.cliente} · {dia(p.data)}</span>
                  </span>
                  <span className={`est-qtd ${tem ? '' : 'acabando'}`}>{tem ? `tem ${tem}` : 'buscar'}</span>
                  <button className="est-icone" onClick={() => apagarPedido(p)} aria-label={`Apagar pedido de ${p.cliente}`}><Trash2 size={15} /></button>
                </div>
                {tem
                  ? <button className="est-btn est-btn-cheio mt-2" onClick={() => venderPedido(p)}>Vender para {p.cliente}</button>
                  : <button className="est-btn w-full mt-2" onClick={() => chegou(p)}>Comprei, entrou no estoque</button>}
              </div>
            );
          })}
        </>
      )}

      {aba === 'vender' && (
        <>
          <label className="est-rotulo">Cliente
            <input className="est-campo" value={cliente} onChange={e => { setCliente(e.target.value); setErro(''); }} placeholder="Nome do cliente" />
          </label>
          {clientes.length > 0 && (
            <div className="est-chips">
              {clientes.slice(0, 8).map(n => <button key={n} className={`est-chip ${E.chaveNome(n) === E.chaveNome(cliente) ? 'ativo' : ''}`} onClick={() => { setCliente(n); setErro(''); }}>{n}</button>)}
            </div>
          )}
          {contaDoCliente && (
            <p className="est-aviso">{contaDoCliente.cliente} já deve <b className="hv">{fmt(contaDoCliente.total)}</b>. O que você vender agora soma na mesma conta e entra na mesma cobrança.</p>
          )}
          <Busca valor={busca} onChange={setBusca} />
          {produtos.length === 0 && <p className="est-vazio">Cadastre um produto na aba Produtos.</p>}
          {filtrados.map(p => {
            const q = saldo[p.id] || 0;
            const no = carrinho[p.id]?.qtd || 0;
            return (
              <div key={p.id} className={`est-card ${no ? 'escolhido' : ''}`}>
                <div className="est-linha">
                  <span className="min-w-0">
                    <span className="est-nome">{E.nomeProduto(p)}</span>
                    <span className="est-sub hv">{q <= 0 ? 'zerado' : `${q} em estoque`}{p.preco ? ` · ${fmt(p.preco)}` : ''}</span>
                  </span>
                  <span className="est-passos">
                    {no > 0 && <><button className="est-icone" onClick={() => mexer(p, -1)} aria-label={`Menos ${E.nomeProduto(p)}`}><Minus size={18} /></button><b>{no}</b></>}
                    <button className="est-icone mais" disabled={no >= q} onClick={() => mexer(p, 1)} aria-label={`Mais ${E.nomeProduto(p)}`}><Plus size={18} /></button>
                  </span>
                </div>
                {no > 0 && (
                  <label className="est-preco">Preço de cada
                    <Dinheiro valor={carrinho[p.id].preco} onChange={v => setCarrinho(c => ({ ...c, [p.id]: { ...c[p.id], preco: v } }))} />
                  </label>
                )}
              </div>
            );
          })}
          {itens.length > 0 && (
            <div className="est-rodape">
              <div className="est-resumo" aria-label="Resumo da venda">
                <p className="est-sub"><b>{E.chaveNome(cliente) ? cliente.trim() : 'Sem nome'}</b> · {itens.reduce((s, i) => s + i.qtd, 0)} {itens.reduce((s, i) => s + i.qtd, 0) === 1 ? 'item' : 'itens'}</p>
                {itens.map(i => (
                  <div key={i.produtoId} className="est-resumo-linha">
                    <span className="min-w-0">{i.qtd}× {i.nome}</span>
                    <span className="hv">{fmt(i.qtd * i.preco)}</span>
                    <button className="est-icone" onClick={() => setCarrinho(c => ({ ...c, [i.produtoId]: { ...c[i.produtoId], qtd: 0 } }))} aria-label={`Tirar ${i.nome}`}><X size={14} /></button>
                  </div>
                ))}
              </div>
              <div className="est-desconto">
                <label>Desconto / combo<Dinheiro valor={descontoOk} onChange={setDesconto} aria-label="Desconto" /></label>
                <label>Total a cobrar<Dinheiro valor={total} onChange={n => setDesconto(Math.max(soma - n, 0))} aria-label="Total a cobrar" /></label>
              </div>
              {descontoOk > 0 && <p className="est-sub hv">Itens {fmt(soma)} − desconto {fmt(descontoOk)} = <b>{fmt(total)}</b></p>}
              <div className="est-chips" role="group" aria-label="Parcelas">
                {[1, 2, 3].map(n => <button key={n} className={`est-chip flex-1 ${vezes === n ? 'ativo' : ''}`} onClick={() => { setVezes(n); setFixos([]); }}>{n === 1 ? '1 parcela' : `${n} parcelas`}</button>)}
              </div>
              {vezes > 1 && (
                <div className="est-parcelas">
                  {parcelas.map((v, i) => (
                    <label key={i}>{i + 1}ª
                      <Dinheiro valor={v} readOnly={i === vezes - 1} aria-label={`Parcela ${i + 1}`}
                        onChange={n => setFixos(f => { const c = parcelas.slice(0, i); c[i] = n; return c; })} />
                    </label>
                  ))}
                </div>
              )}
              {erro && <p className="est-aviso">{erro}</p>}
              <div className="grid grid-cols-2 gap-2">
                <button className="est-btn" onClick={() => finalizar(true)}>À vista (pagou)</button>
                <button className="est-btn est-btn-cheio" onClick={() => finalizar(false)}>{vezes > 1 ? `A receber em ${vezes}x` : 'A receber'}</button>
              </div>
            </div>
          )}
        </>
      )}

      {aba === 'receber' && (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[['A receber', resumo.aReceber, 'atencao'], ['Vendido', resumo.vendido, ''], ['Recebido', resumo.recebido, 'ok']].map(([r, v, c]) => (
              <div key={r} className="est-card est-numero"><span>{r}</span><b className={`hv ${c}`}>{fmt(v)}</b></div>
            ))}
          </div>
          <p className="est-sub">Vendido e recebido são de {MESES[month - 1]}. Lucro das vendas do mês: <span className="hv">{fmt(resumo.lucro)}</span></p>
          {contas.length === 0 && <p className="est-vazio">Ninguém devendo.</p>}
          {contas.map(c => (
            <div key={c.chave} className="est-card">
              <div className="est-linha">
                <span className="est-nome">{c.cliente}</span>
                <b className="est-total hv">{fmt(c.total)}</b>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button className="est-btn" onClick={() => copiar(c)}>
                  {copiado === c.chave ? <><Check size={17} /> Copiado</> : <><Copy size={17} /> Copiar cobrança</>}
                </button>
                <a className="est-btn" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(E.textoCobranca(c, pagamentos))}`}>
                  <MessageCircle size={17} /> WhatsApp
                </a>
              </div>
              <button className="est-btn w-full mt-2" onClick={() => adicionarMais(c)}><Plus size={17} /> Adicionar produtos para {c.cliente}</button>
              {copiado === 'erro:' + c.chave && <p className="est-aviso">Não consegui copiar. Use o botão WhatsApp.</p>}
              {c.vendas.map(v => {
                const resta = E.falta(v, pagamentos);
                const prox = E.proximaParcela(v, pagamentos);
                const entrou = E.recebimentos(v, pagamentos);
                const aberto = recebendo?.id === v.id;
                return (
                  <div key={v.id} className="est-venda-bloco">
                    <div className="est-venda">
                      <span className="min-w-0">{dia(v.data)} · {v.itens.map(i => `${i.qtd}× ${i.nome}`).join(', ')}</span>
                      <span className="flex-shrink-0 flex">
                        <button className="est-icone" onClick={() => setEditando(v)} aria-label="Editar venda"><Pencil size={15} /></button>
                        <button className="est-icone" onClick={() => desfazerVenda(v)} aria-label="Apagar venda"><Trash2 size={15} /></button>
                      </span>
                    </div>
                    <p className="est-sub hv">
                      Total {fmt(E.totalVenda(v))}{entrou.length ? ` · já entrou ${fmt(E.totalVenda(v) - resta)}` : ''} · falta {fmt(resta)}
                      {v.parcelas ? ` · combinado ${v.parcelas.map(fmt).join(' + ')}` : ''}
                    </p>
                    {aberto ? (
                      <div className="est-recebendo">
                        <label className="est-rotulo">Quanto entrou?
                          <Dinheiro valor={recebendo.valor} autoFocus onChange={n => setRecebendo({ id: v.id, valor: Math.min(n, resta) })} />
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button className="est-btn" onClick={() => setRecebendo(null)}>Cancelar</button>
                          <button className="est-btn est-btn-cheio" disabled={!recebendo.valor} onClick={() => receber([v], recebendo.valor, `Recebido de ${c.cliente}`)}>Confirmar</button>
                        </div>
                      </div>
                    ) : (
                      c.vendas.length > 1 ? (
                        <button className="est-link" onClick={() => setRecebendo({ id: v.id, valor: prox.valor })}>Recebi só parte desta venda</button>
                      ) : (
                        <button className="est-btn est-btn-cheio mt-2" onClick={() => setRecebendo({ id: v.id, valor: prox.valor })}>
                          Recebi {prox.de > 1 ? `parcela ${prox.numero} de ${prox.de}` : ''}
                        </button>
                      )
                    )}
                  </div>
                );
              })}
              {c.vendas.length > 1 && <button className="est-btn est-btn-cheio w-full mt-3" onClick={() => receber(c.vendas, Infinity, `${c.cliente} quitou tudo`)}>Recebi tudo · {fmt(c.total)}</button>}
            </div>
          ))}
          {pagasNoMes.length > 0 && <p className="est-titulo">Recebidos em {MESES[month - 1]}</p>}
          {pagasNoMes.map(p => (
            <div key={p.id} className="est-card est-linha">
              <span className="min-w-0">
                <span className="est-nome">{p.venda.cliente || 'Sem nome'}</span>
                <span className="est-sub">{dia(p.data)} · {p.venda.itens.map(i => `${i.qtd}× ${i.nome}`).join(', ')}</span>
              </span>
              <b className="hv">{fmt(p.valor)}</b>
              <button className="est-icone" onClick={() => setEditando(p.venda)} aria-label={`Editar venda de ${p.venda.cliente || 'sem nome'}`}><Pencil size={15} /></button>
              <button className="est-link" onClick={() => naoRecebi(p)}>não recebi</button>
            </div>
          ))}
        </>
      )}

      {form && (
        <FormProduto produto={form.id ? form : null} saldo={saldo[form.id] || 0} produtos={produtos}
          onSalvar={salvarProduto} onClose={() => setForm(null)}
          onExcluir={() => { E.excluirProduto(form.id); setForm(null); recarregar(); }} />
      )}
      {editando && (
        <EditarVenda venda={editando} produtos={produtos} saldo={saldo} recebido={E.recebimentos(editando, pagamentos).reduce((a, p) => a + p.valor, 0)} onSalvar={salvarEdicao} onClose={() => setEditando(null)} />
      )}
      {colando && (
        <ColarLista produtos={produtos} onClose={() => setColando(false)}
          onSalvar={(lista) => { lista.forEach(l => E.cadastrar(l)); setColando(false); recarregar(); }} />
      )}
    </div>
  );
}
