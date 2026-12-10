// Segurar e arrastar (dedo e mouse). O arrastar nativo do HTML não funciona no toque do iPhone.
// No toque: segurar parado por TOQUE_MS inicia o arraste; mexer antes disso é rolagem normal.
// No mouse: arrastar mais que FOLGA px inicia.
const TOQUE_MS = 350;
const FOLGA = 8;

export function ligarArraste(raiz, { aoIniciar, aoMover, aoSoltar }) {
  let origem = null;   // { el, x, y, toque }
  let ativo = false;
  let timer = null;
  let ultimo = null;

  const limpar = () => {
    clearTimeout(timer);
    document.removeEventListener('mousemove', mouseMove);
    document.removeEventListener('mouseup', mouseUp);
    origem = null; ativo = false;
  };

  // Depois de um arraste, o navegador ainda dispara "click": engole só esse.
  const engolirClique = () => {
    const parar = (e) => { e.stopPropagation(); e.preventDefault(); };
    document.addEventListener('click', parar, { capture: true, once: true });
    setTimeout(() => document.removeEventListener('click', parar, { capture: true }), 80);
  };

  const iniciar = () => {
    ativo = true;
    window.getSelection?.()?.removeAllRanges();
    navigator.vibrate?.(15);
    aoIniciar(origem.el);
  };

  const mover = (x, y) => {
    ultimo = { x, y };
    // perto das bordas da lista, rola sozinha
    const r = raiz.getBoundingClientRect();
    if (y < r.top + 60) raiz.scrollTop -= 12;
    else if (y > r.bottom - 60) raiz.scrollTop += 12;
    aoMover(x, y);
  };

  const terminar = (soltar) => {
    if (ativo) { aoSoltar(soltar && ultimo ? ultimo : null); engolirClique(); }
    limpar();
  };

  const alvo = (e) => (e.target.closest?.('input, textarea') ? null : e.target.closest?.('[data-arrasta]'));

  const touchStart = (e) => {
    if (e.touches.length !== 1) return;
    const el = alvo(e);
    if (!el) return;
    const t = e.touches[0];
    origem = { el, x: t.clientX, y: t.clientY, toque: true };
    ultimo = null;
    timer = setTimeout(iniciar, TOQUE_MS);
  };
  const touchMove = (e) => {
    if (!origem) return;
    const t = e.touches[0];
    if (!ativo) {
      if (Math.hypot(t.clientX - origem.x, t.clientY - origem.y) > FOLGA) limpar(); // era rolagem
      return;
    }
    e.preventDefault(); // arrastando: a página não rola junto
    mover(t.clientX, t.clientY);
  };
  const touchEnd = (e) => { if (ativo) e.preventDefault(); terminar(true); };
  const touchCancel = () => terminar(false);

  const mouseMove = (e) => {
    if (!origem) return;
    if (!ativo) {
      if (Math.hypot(e.clientX - origem.x, e.clientY - origem.y) <= FOLGA) return;
      iniciar();
    }
    e.preventDefault();
    mover(e.clientX, e.clientY);
  };
  const mouseUp = () => terminar(true);
  const mouseDown = (e) => {
    if (e.button !== 0 || origem) return;
    const el = alvo(e);
    if (!el) return;
    origem = { el, x: e.clientX, y: e.clientY, toque: false };
    ultimo = null;
    document.addEventListener('mousemove', mouseMove);
    document.addEventListener('mouseup', mouseUp);
  };
  // Android abre o menu de contexto no toque longo: segurar aqui é para arrastar.
  const contexto = (e) => { if (origem?.toque) { e.preventDefault(); e.stopPropagation(); } };

  raiz.addEventListener('touchstart', touchStart, { passive: true });
  raiz.addEventListener('touchmove', touchMove, { passive: false });
  raiz.addEventListener('touchend', touchEnd, { passive: false });
  raiz.addEventListener('touchcancel', touchCancel);
  raiz.addEventListener('mousedown', mouseDown);
  raiz.addEventListener('contextmenu', contexto, true);

  return () => {
    limpar();
    raiz.removeEventListener('touchstart', touchStart);
    raiz.removeEventListener('touchmove', touchMove);
    raiz.removeEventListener('touchend', touchEnd);
    raiz.removeEventListener('touchcancel', touchCancel);
    raiz.removeEventListener('mousedown', mouseDown);
    raiz.removeEventListener('contextmenu', contexto, true);
  };
}
