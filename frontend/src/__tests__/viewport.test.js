import { describe, it, expect, vi, beforeEach } from 'vitest';
import { iniciarViewport } from '../lib/viewport';

function montarAmbiente({ innerHeight = 844, vvHeight = 844, vvTop = 0 } = {}) {
  const props = {}; const classes = new Set(); const ouvintes = {};
  const vv = { height: vvHeight, offsetTop: vvTop, addEventListener: (t, f) => { (ouvintes[t] ||= []).push(f); }, removeEventListener: () => {} };
  vi.stubGlobal('window', { innerHeight, visualViewport: vv, matchMedia: () => ({ matches: false }), addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal('document', {
    documentElement: { style: { setProperty: (k, v) => { props[k] = v; } }, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } },
    addEventListener: () => {}, removeEventListener: () => {},
  });
  return { props, classes, vv, ouvintes };
}

describe('viewport (teclado do celular)', () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it('sem teclado: usa a altura inteira e não marca kb-open', () => {
    const { props, classes } = montarAmbiente();
    iniciarViewport();
    expect(props['--vv-h']).toBe('844px');
    expect(props['--kb']).toBe('0px');
    expect(classes.has('kb-open')).toBe(false);
  });

  it('com teclado: área visível menor, altura do teclado e kb-open', () => {
    const { props, classes } = montarAmbiente({ vvHeight: 500 });
    iniciarViewport();
    expect(props['--vv-h']).toBe('500px');
    expect(props['--kb']).toBe('344px');
    expect(classes.has('kb-open')).toBe(true);
  });

  it('acompanha o iOS empurrando a página (offsetTop) sem contar como teclado extra', () => {
    const { props } = montarAmbiente({ vvHeight: 500, vvTop: 100 });
    iniciarViewport();
    expect(props['--vv-top']).toBe('100px');
    expect(props['--kb']).toBe('244px');
  });

  it('barra de endereço encolhendo um pouco (< 80px) não vira teclado', () => {
    const { props, classes } = montarAmbiente({ vvHeight: 800 });
    iniciarViewport();
    expect(props['--kb']).toBe('0px');
    expect(classes.has('kb-open')).toBe(false);
  });

  it('reage quando o teclado abre depois (evento resize da área visível)', () => {
    const amb = montarAmbiente();
    iniciarViewport();
    amb.vv.height = 480;
    amb.ouvintes.resize.forEach(f => f());
    expect(amb.classes.has('kb-open')).toBe(true);
    expect(amb.props['--vv-h']).toBe('480px');
  });
});
