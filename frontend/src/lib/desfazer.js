// "Desfazer" depois de registrar um pagamento, criar, editar ou excluir um lançamento.
// Desfaz SÓ o item afetado (restaura a versão de antes, remove o que foi criado ou devolve o que
// foi excluído); outras mudanças feitas no meio tempo (inclusive vindas da nuvem) ficam intactas.
// O aviso é único: uma ação nova substitui o aviso da anterior.

const DURACAO_MS = 7000;

let atual = null;            // { id, mensagem, alteracoes, aoDesfazer }
let feito = null;            // { id } depois de desfazer, para mostrar "Desfeito"
const ouvintes = new Set();
const avisar = () => ouvintes.forEach(f => f());

export const assinar = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };
export const lerAviso = () => atual;
export const lerFeito = () => feito;
export const DURACAO = DURACAO_MS;

function lerLista(chave) {
  try { const v = JSON.parse(localStorage.getItem(chave) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

// Cópia do item como está AGORA no armazenamento (ou null se não existe).
export function lerItem(chave, id) {
  const item = lerLista(chave).find(x => x && x.id === id);
  return item ? JSON.parse(JSON.stringify(item)) : null;
}

// Aplica a restauração de um item. antes === null => o item não existia: remove.
export function restaurarItem(chave, id, antes) {
  const lista = lerLista(chave);
  let nova;
  if (antes === null || antes === undefined) {
    nova = lista.filter(x => !(x && x.id === id));
  } else {
    const volta = { ...antes, updatedAt: new Date().toISOString() };
    nova = lista.some(x => x && x.id === id) ? lista.map(x => (x && x.id === id ? volta : x)) : [volta, ...lista];
  }
  localStorage.setItem(chave, JSON.stringify(nova));
}

// alteracoes: [{ chave, id, antes }]  — "antes" vem de lerItem() ANTES da mudança (null se é novo).
export function registrarDesfazer(mensagem, alteracoes, aoDesfazer) {
  const lista = (alteracoes || []).filter(a => a && a.chave && a.id);
  if (!lista.length) return;
  feito = null;
  atual = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, mensagem, alteracoes: lista, aoDesfazer };
  avisar();
}

export function dispensar() {
  if (!atual && !feito) return;
  atual = null; feito = null; avisar();
}

export function desfazerAgora() {
  const aviso = atual;
  if (!aviso) return false;
  aviso.alteracoes.forEach(a => restaurarItem(a.chave, a.id, a.antes));
  try { window.dispatchEvent(new CustomEvent('planeje-sync')); } catch { /* sem window */ }
  try { aviso.aoDesfazer?.(); } catch { /* callback opcional */ }
  atual = null;
  feito = { id: aviso.id };
  avisar();
  return true;
}
