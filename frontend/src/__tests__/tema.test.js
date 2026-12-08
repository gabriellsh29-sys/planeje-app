import { describe, it, expect, vi, beforeEach } from 'vitest';
import { lerTema, definirTema, alternarTema, aplicarTema, CHAVE_TEMA } from '../lib/tema';

function ambiente() {
  const mem = {}; const attrs = new Set(); const classes = new Set(); let cor = '#16A34A';
  vi.stubGlobal('localStorage', { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } });
  const meta = { setAttribute: (k, v) => { if (k === 'content') cor = v; }, getAttribute: () => cor };
  vi.stubGlobal('document', {
    documentElement: {
      setAttribute: (k) => attrs.add(k), removeAttribute: (k) => attrs.delete(k), hasAttribute: (k) => attrs.has(k),
      classList: { add: c => classes.add(c), remove: c => classes.delete(c) },
    },
    querySelector: () => meta,
  });
  return { mem, attrs, meta };
}

describe('tema (escuro/clean)', () => {
  let amb;
  beforeEach(() => { vi.unstubAllGlobals(); amb = ambiente(); });

  it('o padrão é o escuro e não marca o html (visual original intacto)', () => {
    expect(lerTema()).toBe('escuro');
    aplicarTema('escuro');
    expect(amb.attrs.has('data-tema')).toBe(false);
  });

  it('definir clean grava no aparelho, marca o html e troca a cor da barra', () => {
    definirTema('claro');
    expect(amb.mem[CHAVE_TEMA]).toBe('claro');
    expect(amb.attrs.has('data-tema')).toBe(true);
    expect(amb.meta.getAttribute()).toBe('#f5faf7');
    expect(lerTema()).toBe('claro');
  });

  it('voltar ao escuro remove a marca e restaura a cor', () => {
    definirTema('claro');
    definirTema('escuro');
    expect(amb.attrs.has('data-tema')).toBe(false);
    expect(amb.meta.getAttribute()).toBe('#16A34A');
  });

  it('alternar vai e volta', () => {
    alternarTema(); expect(lerTema()).toBe('claro');
    alternarTema(); expect(lerTema()).toBe('escuro');
  });

  it('valor estranho no armazenamento cai no escuro', () => {
    amb.mem[CHAVE_TEMA] = 'qualquer';
    expect(lerTema()).toBe('escuro');
  });
});
