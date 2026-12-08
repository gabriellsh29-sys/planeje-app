import React from 'react';
import { useTema, alternarTema } from '../lib/tema';

// Um único botão: lua = está no escuro (toque para ir ao clean); sol = está no clean.
export default function TemaToggle({ className = '' }) {
  const tema = useTema();
  const claro = tema === 'claro';
  return (
    <button type="button" onClick={alternarTema} aria-pressed={claro}
      aria-label={claro ? 'Mudar para o tema escuro' : 'Mudar para o tema clean'}
      title={claro ? 'Tema escuro' : 'Tema clean'}
      className={`tema-toggle w-8 h-8 rounded-lg flex items-center justify-center text-text-3 hover:text-accent hover:bg-white/5 transition active:scale-90 ${className}`}>
      {claro ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-[18px] h-[18px]"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-[18px] h-[18px]"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      )}
    </button>
  );
}
