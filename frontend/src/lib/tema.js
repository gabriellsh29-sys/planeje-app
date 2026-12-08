// Tema do app: "escuro" (padrão, o visual original) e "claro" (clean: branco com névoa verde).
// A escolha fica neste aparelho (localStorage) e vale para o app inteiro via html[data-tema].
import { useSyncExternalStore } from 'react';

export const CHAVE_TEMA = 'planeje_tema';
const COR_BARRA = { escuro: '#16A34A', claro: '#f5faf7' };

export function lerTema() {
  try { return localStorage.getItem(CHAVE_TEMA) === 'claro' ? 'claro' : 'escuro'; } catch { return 'escuro'; }
}

export function aplicarTema(tema) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (tema === 'claro') root.setAttribute('data-tema', 'claro'); else root.removeAttribute('data-tema');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', COR_BARRA[tema === 'claro' ? 'claro' : 'escuro']);
}

const ouvintes = new Set();
export function definirTema(tema) {
  const t = tema === 'claro' ? 'claro' : 'escuro';
  try { localStorage.setItem(CHAVE_TEMA, t); } catch { /* modo privado: vale só nesta sessão */ }
  const root = document.documentElement;
  root.classList.add('tema-trans');            // transição suave só no momento da troca
  aplicarTema(t);
  setTimeout(() => root.classList.remove('tema-trans'), 400);
  ouvintes.forEach(f => f());
}
export const alternarTema = () => definirTema(lerTema() === 'claro' ? 'escuro' : 'claro');

const assinar = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };
export const useTema = () => useSyncExternalStore(assinar, lerTema, () => 'escuro');
