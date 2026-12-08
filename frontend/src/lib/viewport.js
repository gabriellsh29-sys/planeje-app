// Área realmente visível do celular. Com o teclado aberto, a área visível (visualViewport) fica
// menor que a janela inteira: janelas (modais) e listas precisam caber nela, senão o teclado
// cobre botões e campos. Aqui publicamos isso como variáveis CSS:
//   --vv-h    altura visível        --vv-top  deslocamento do topo (iOS "empurra" a página)
//   --kb      altura do teclado     html.kb-open  presente enquanto o teclado está aberto
const LIMIAR_TECLADO = 80;

export function iniciarViewport() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  const root = document.documentElement;
  const vv = window.visualViewport;

  const aplicar = () => {
    const h = vv ? vv.height : window.innerHeight;
    const top = vv ? vv.offsetTop : 0;
    const kb = Math.max(0, window.innerHeight - h - top);
    const aberto = kb > LIMIAR_TECLADO;
    root.style.setProperty('--vv-h', `${Math.round(h)}px`);
    root.style.setProperty('--vv-top', `${Math.round(top)}px`);
    root.style.setProperty('--kb', `${aberto ? Math.round(kb) : 0}px`);
    root.classList.toggle('kb-open', aberto);
  };
  aplicar();

  // Ao focar um campo no celular, leva ele para o meio da área visível (depois que o teclado sobe),
  // para a pessoa ver o que está digitando.
  const toque = window.matchMedia?.('(pointer: coarse)').matches;
  let t;
  const aoFocar = (e) => {
    const el = e.target;
    if (!toque || !el || !/^(INPUT|TEXTAREA)$/.test(el.tagName)) return;
    if (/^(checkbox|radio|button|submit|range|file)$/.test(el.type)) return;
    clearTimeout(t);
    t = setTimeout(() => { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* ignora */ } }, 320);
  };

  // Desliga a barra de autopreenchimento do iOS (chave/cartão/endereço) nos campos que não são de login.
  const semAutofill = (el) => {
    if (el.hasAttribute('autocomplete') || /^(password|email|checkbox|radio|file|hidden)$/.test(el.type)) return;
    el.setAttribute('autocomplete', 'off');
  };
  const varrer = (raiz) => { if (raiz.matches?.('input,textarea')) semAutofill(raiz); raiz.querySelectorAll?.('input,textarea').forEach(semAutofill); };
  varrer(document);
  const obs = typeof MutationObserver !== 'undefined' ? new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && varrer(n)))) : null;
  obs?.observe(document.body, { childList: true, subtree: true });

  window.addEventListener('resize', aplicar);
  window.addEventListener('orientationchange', aplicar);
  vv?.addEventListener('resize', aplicar);
  vv?.addEventListener('scroll', aplicar);
  document.addEventListener('focusin', aoFocar);
  return () => {
    window.removeEventListener('resize', aplicar);
    window.removeEventListener('orientationchange', aplicar);
    vv?.removeEventListener('resize', aplicar);
    vv?.removeEventListener('scroll', aplicar);
    document.removeEventListener('focusin', aoFocar);
    clearTimeout(t);
    obs?.disconnect();
  };
}
