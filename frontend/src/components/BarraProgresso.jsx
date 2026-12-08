import React from 'react';

// Barra de progresso única do app (orçamento, metas, parcelas): trilho suave, ponta arredondada e
// degradê da mesma família de cor. Estados: ok (verde), atencao (âmbar suave), perigo (rosa suave).
const GRAD = {
  ok:      ['#16a34a', '#4ade80'],
  atencao: ['#d97706', '#fbbf24'],
  perigo:  ['#e11d48', '#fb7185'],
  teal:    ['#0d9488', '#5eead4'],
};

export const estadoOrcamento = (pct) => (pct >= 100 ? 'perigo' : pct >= 80 ? 'atencao' : 'ok');

export default function BarraProgresso({ pct = 0, estado = 'ok', cor, altura = 8, className = '' }) {
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  const [a, b] = cor ? [cor, cor] : (GRAD[estado] || GRAD.ok);
  return (
    <div className={`barra-trilho overflow-hidden ${className}`} style={{ height: altura, borderRadius: altura }}
      role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <div className="barra-preench" style={{ width: `${v}%`, height: '100%', borderRadius: altura, background: `linear-gradient(90deg, ${a}, ${b})`, transition: 'width .5s cubic-bezier(.2,.8,.2,1)' }} />
    </div>
  );
}
