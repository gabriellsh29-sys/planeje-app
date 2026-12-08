import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const Marca = () => (
  <svg viewBox="0 0 12 12" fill="none" className="w-3 h-3">
    <path d="M2 6l3 3 5-5" stroke="#0f172a" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

// Filtro de seleção múltipla (mês, ano, categoria, dia...). Marca-se quantos itens quiser e só vale
// ao confirmar com OK/Aplicar; tocar fora cancela. No computador abre uma lista junto do botão; no
// celular/tablet abre uma folha que sobe de baixo, com itens grandes e o botão Aplicar sempre à vista.
export default function FiltroMulti({ id, label, options, selected, onApply, openDropdown, setOpenDropdown, selectAllLabel }) {
  const ref = useRef(null);
  const isOpen = openDropdown === id;
  const [draft, setDraft] = useState(selected);
  const [folha, setFolha] = useState(false);

  // Ao abrir, começa do que já está aplicado (não do que sobrou de uma tentativa cancelada).
  useEffect(() => {
    if (!isOpen) return;
    setDraft(selected);
    setFolha(!!window.matchMedia?.('(pointer: coarse), (max-width: 639px)').matches);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || folha) return undefined;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpenDropdown(null); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [setOpenDropdown, folha, isOpen]);

  useEffect(() => {
    if (!isOpen || !folha) return undefined;
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const esc = (e) => { if (e.key === 'Escape') setOpenDropdown(null); };
    document.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = antes; document.removeEventListener('keydown', esc); };
  }, [isOpen, folha, setOpenDropdown]);

  const toggleDraft = (val) => setDraft(prev => prev.includes(val) ? prev.filter(x => x !== val) : [...prev, val]);
  const confirmar = () => { onApply(draft); setOpenDropdown(null); };

  const labelOf = (val) => options.find(o => o.val === val)?.label ?? val;
  const displayLabel = selected.length === 0 ? label
    : selected.length === 1 ? labelOf(selected[0])
    : `${labelOf(selected[0])} +${selected.length - 1}`;

  const linhas = (g) => (
    <div className="overflow-y-auto" style={{ overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', minHeight: 0, flex: 1 }}>
      {selectAllLabel && (
        <label onMouseDown={e => { e.preventDefault(); setDraft([]); }}
          className="flex items-center gap-3 px-3 cursor-pointer hover:bg-white/5 transition"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', minHeight: g ? 52 : undefined, paddingTop: g ? 0 : 8, paddingBottom: g ? 0 : 8 }}>
          <div className="rounded flex items-center justify-center flex-shrink-0"
            style={{ width: g ? 22 : 16, height: g ? 22 : 16, ...(draft.length === 0 ? { background: '#22c55e', border: '1px solid #22c55e' } : { background: 'transparent', border: '1px solid rgba(255,255,255,0.25)' }) }}>
            {draft.length === 0 && <Marca />}
          </div>
          <span className={draft.length === 0 ? 'text-text-1 font-medium' : 'text-text-2'} style={{ fontSize: g ? 15 : 12 }}>{selectAllLabel}</span>
        </label>
      )}
      {options.map(opt => {
        const on = draft.includes(opt.val);
        return (
          <label key={opt.val} onMouseDown={e => { e.preventDefault(); toggleDraft(opt.val); }}
            className="flex items-center gap-3 px-3 cursor-pointer hover:bg-white/5 transition"
            style={{ minHeight: g ? 52 : undefined, paddingTop: g ? 0 : 8, paddingBottom: g ? 0 : 8, background: on && g ? 'rgba(34,197,94,0.06)' : undefined }}>
            <div className="rounded flex items-center justify-center flex-shrink-0"
              style={{ width: g ? 22 : 16, height: g ? 22 : 16, ...(on ? { background: '#22c55e', border: '1px solid #22c55e' } : { background: 'transparent', border: '1px solid rgba(255,255,255,0.25)' }) }}>
              {on && <Marca />}
            </div>
            <span className={on ? 'text-text-1 font-medium' : 'text-text-2'} style={{ fontSize: g ? 15 : 12 }}>{opt.label}</span>
          </label>
        );
      })}
    </div>
  );

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpenDropdown(isOpen ? null : id)}
        aria-haspopup="dialog" aria-expanded={isOpen}
        className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all"
        style={{ minHeight: 40, ...(selected.length > 0
          ? { background: 'rgba(34,197,94,0.12)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.3)' }
          : { background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.6)', border: '1px solid rgba(255,255,255,0.08)' }) }}>
        <span className="max-w-[120px] truncate">{displayLabel}</span>
        <svg viewBox="0 0 20 20" fill="currentColor" className={`w-3 h-3 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}><path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd"/></svg>
      </button>

      {isOpen && !folha && (
        <div className="absolute top-full left-0 mt-1 z-50 rounded-xl py-1 min-w-[200px] flex flex-col"
          style={{ background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 16px 40px rgba(0,0,0,0.6)', maxHeight: 300 }}>
          <div className="flex items-center justify-between gap-2 px-3 pt-2 pb-1 flex-shrink-0">
            <p className="text-[9px] uppercase tracking-widest font-bold text-text-3">{label}</p>
            <button onClick={confirmar} className="text-[11px] font-bold px-2.5 py-1 rounded-lg transition-all flex-shrink-0"
              style={{ background: 'rgba(34,197,94,0.15)', color: '#22c55e' }}>OK</button>
          </div>
          {draft.length > 0 && (
            <button onClick={() => setDraft([])} className="w-full text-left px-3 py-1.5 text-[11px] text-expense hover:bg-white/5 transition flex-shrink-0">
              Limpar seleção
            </button>
          )}
          {linhas(false)}
        </div>
      )}

      {isOpen && folha && createPortal(
        <div className="modal-ov modal-ov--sheet" style={{ zIndex: 9990, padding: 0 }}>
          <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} onClick={() => setOpenDropdown(null)} />
          <div role="dialog" aria-label={label} className="relative modal-lista"
            style={{ background: '#1e293b', borderTop: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 -12px 40px rgba(0,0,0,0.5)', width: '100%', maxWidth: 440, borderRadius: '1.25rem', display: 'flex', flexDirection: 'column', maxHeight: 'min(100%, 600px)', overflow: 'hidden' }}>
            <div className="flex items-center justify-between flex-shrink-0" style={{ padding: '2px 8px 6px 20px' }}>
              <span className="text-text-1 font-semibold" style={{ fontSize: 15 }}>{label}</span>
              <div className="flex items-center">
                {draft.length > 0 && (
                  <button onClick={() => setDraft([])} className="text-expense font-semibold" style={{ fontSize: 13, minHeight: 44, padding: '0 12px' }}>Limpar</button>
                )}
                <button onClick={() => setOpenDropdown(null)} aria-label="Cancelar" className="flex items-center justify-center text-text-3" style={{ width: 44, height: 44 }}>
                  <svg viewBox="0 0 20 20" fill="currentColor" width="20" height="20"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd"/></svg>
                </button>
              </div>
            </div>
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>{linhas(true)}</div>
            <div className="flex-shrink-0" style={{ padding: '10px 16px max(12px, env(safe-area-inset-bottom))', borderTop: '1px solid rgba(255,255,255,0.08)', background: '#1e293b' }}>
              <button onClick={confirmar} className="w-full font-bold rounded-xl"
                style={{ minHeight: 50, fontSize: 15, background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)', color: '#fff', boxShadow: '0 4px 16px rgba(34,197,94,0.3)' }}>
                {draft.length > 0 ? `Aplicar (${draft.length})` : 'Aplicar'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
