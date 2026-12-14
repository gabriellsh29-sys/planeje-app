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

  // Alguns iPhones (iOS recente) não encolhem a área visível quando o teclado sobe; então, no celular,
  // um campo de texto com foco também conta como "teclado aberto".
  const toque = window.matchMedia?.('(pointer: coarse)').matches;
  const campoTexto = (el) => !!el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && !/^(checkbox|radio|button|submit|range|file|date|time|hidden)$/.test(el.type || '');
  let focado = false;
  const valores = {};
  let ultimoAberto = null;
  const definir = (nome, valor) => { if (valores[nome] !== valor) { valores[nome] = valor; root.style.setProperty(nome, valor); } };

  const aplicar = () => {
    const h = vv ? vv.height : window.innerHeight;
    const top = vv ? vv.offsetTop : 0;
    const kb = Math.max(0, window.innerHeight - h - top);
    const aberto = kb > LIMIAR_TECLADO || (toque && focado);
    // Só mexe no CSS quando o valor mudou: no iOS esses eventos disparam o tempo todo ao rolar com o
    // teclado aberto, e reescrever a mesma variável faz a página recalcular e "tremer".
    definir('--vv-h', `${Math.round(h)}px`);
    definir('--vv-top', `${Math.round(top)}px`);
    definir('--kb', `${aberto ? Math.round(kb) : 0}px`);
    if (aberto !== ultimoAberto) { ultimoAberto = aberto; root.classList.toggle('kb-open', aberto); }
  };
  aplicar();

  // Ao focar um campo no celular, leva ele para o meio da área visível (depois que o teclado sobe),
  // para a pessoa ver o que está digitando.
  let t, tSaiu;
  const aoSair = () => { clearTimeout(tSaiu); tSaiu = setTimeout(() => { focado = campoTexto(document.activeElement); aplicar(); }, 150); };
  const aoFocar = (e) => {
    const el = e.target;
    clearTimeout(tSaiu); focado = campoTexto(el); aplicar();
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
  document.addEventListener('focusout', aoSair);
  return () => {
    window.removeEventListener('resize', aplicar);
    window.removeEventListener('orientationchange', aplicar);
    vv?.removeEventListener('resize', aplicar);
    vv?.removeEventListener('scroll', aplicar);
    document.removeEventListener('focusin', aoFocar);
    document.removeEventListener('focusout', aoSair);
    clearTimeout(tSaiu);
    clearTimeout(t);
    obs?.disconnect();
  };
}
