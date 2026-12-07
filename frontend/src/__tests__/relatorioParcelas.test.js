import { describe, it, expect, vi, beforeEach } from 'vitest';
import { infoParcelas, exportGraficosPDF } from '../hooks/useExport';

describe('infoParcelas (relatório de Gráficos)', () => {
  it('parcela 3/5 pendente: 2 pagas e 3 a vencer', () => {
    expect(infoParcelas('2026-10-10', 1, 5, false, 12, 2026)).toEqual({ atual: 3, total: 5, pagas: 2, aVencer: 3 });
  });
  it('parcela 3/5 já paga: 3 pagas e 2 a vencer', () => {
    expect(infoParcelas('2026-10-10', 1, 5, true, 12, 2026)).toEqual({ atual: 3, total: 5, pagas: 3, aVencer: 2 });
  });
  it('última parcela paga fecha 100%', () => {
    expect(infoParcelas('2026-10-10', 1, 3, true, 12, 2026)).toEqual({ atual: 3, total: 3, pagas: 3, aVencer: 0 });
  });
  it('respeita parcelaInicial (começou na 4/10)', () => {
    expect(infoParcelas('2026-12-05', 4, 10, false, 12, 2026)).toEqual({ atual: 4, total: 10, pagas: 3, aVencer: 7 });
  });
  it('fora do intervalo ou sem parcelamento: null', () => {
    expect(infoParcelas('2026-10-10', 1, 5, false, 8, 2026)).toBeNull();
    expect(infoParcelas('2026-10-10', 1, 1, false, 10, 2026)).toBeNull();
    expect(infoParcelas(undefined, 1, 5, false, 10, 2026)).toBeNull();
  });
});

describe('exportGraficosPDF mostra a coluna Parcelas', () => {
  let html;
  beforeEach(() => {
    html = null;
    const mem = {};
    vi.stubGlobal('localStorage', { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; }, clear: () => {} });
    vi.stubGlobal('window', { open: () => ({}) });
    localStorage.setItem('financeiro_dividas', JSON.stringify([
      { id: 'a', nome: 'Faculdade', valor: 750, vencimento: '2026-10-10', categoria: 'Conta/Serviço', recorrencia: 'parcelar', parcelaInicial: 1, totalParcelas: 5, pagamentos: {} },
      { id: 'b', nome: 'Claro', valor: 50, vencimento: '2026-12-08', categoria: 'Conta/Serviço', recorrencia: 'nao', pago: false },
    ]));
    globalThis.URL.createObjectURL = (b) => { b.text().then(t => { html = t; }); return 'blob:x'; };
    globalThis.URL.revokeObjectURL = () => {};
  });
  it('gera 3/5 com "2 pagas · 3 a vencer" e traço para lançamento sem parcela', async () => {
    exportGraficosPDF(12, 2026, 'previsto');
    await new Promise(r => setTimeout(r, 50));
    expect(html).toContain('<th>Parcelas</th>');
    expect(html).toContain('<span class="parc">3/5</span>');
    expect(html).toContain('2 pagas · 3 a vencer');
    expect(html).toContain('<span class="parc-sub">—</span>');
  });
});
