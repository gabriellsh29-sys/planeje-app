import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { assinar, lerAviso, lerFeito, desfazerAgora, dispensar, DURACAO } from '../lib/desfazer';

// Aviso "… · Desfazer" no pé da tela. Fica 7 s (pausa enquanto o dedo/mouse está em cima) e some
// sozinho. Acima da barra inferior no celular; centralizado embaixo no computador; some com o teclado.
export default function DesfazerToast() {
  const aviso = useSyncExternalStore(assinar, lerAviso, lerAviso);
  const feito = useSyncExternalStore(assinar, lerFeito, lerFeito);
  const [pausado, setPausado] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    clearTimeout(timer.current);
    if (aviso && !pausado) timer.current = setTimeout(dispensar, DURACAO);
    return () => clearTimeout(timer.current);
  }, [aviso, pausado]);

  useEffect(() => {
    if (!feito) return undefined;
    const t = setTimeout(dispensar, 1800);
    return () => clearTimeout(t);
  }, [feito]);

  if (!aviso && !feito) return null;

  return (
    <div className="desfazer-toast" role="status" aria-live="polite"
      onMouseEnter={() => setPausado(true)} onMouseLeave={() => setPausado(false)}
      onTouchStart={() => setPausado(true)} onTouchEnd={() => setPausado(false)}>
      {aviso ? (
        <>
          <span className="desfazer-msg">{aviso.mensagem}</span>
          <button type="button" className="desfazer-btn" onClick={desfazerAgora}>Desfazer</button>
          <span key={aviso.id} className="desfazer-barra" style={{ animationDuration: `${DURACAO}ms`, animationPlayState: pausado ? 'paused' : 'running' }} />
        </>
      ) : (
        <span className="desfazer-msg">✓ Desfeito</span>
      )}
    </div>
  );
}
