import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import CalculatorModal from '../components/CalculatorModal';
import SelectDown from '../components/SelectDown';
import { newId } from '../lib/ids';
import { useLockBodyScroll } from '../lib/useLockBodyScroll';

const RECEITAS_KEY  = 'financeiro_receitas';
const CAT_KEY       = 'financeiro_categorias_receita';
const CATEGORIAS_PADRAO = ['Salário','Freelance','Aluguel recebido','Investimentos','Venda','Bônus','Outros'];
const MONTHS_LABEL  = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

const fmt     = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);
const fmtDate = (d) => { if (!d) return '-'; return new Date(d + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }); };

function loadCats()    { try { const s = JSON.parse(localStorage.getItem(CAT_KEY) || 'null'); return (s && s.length) ? s : CATEGORIAS_PADRAO; } catch { return CATEGORIAS_PADRAO; } }
function loadReceitas(){ try { return JSON.parse(localStorage.getItem(RECEITAS_KEY) || '[]'); } catch { return []; } }
function saveReceitas(l){ localStorage.setItem(RECEITAS_KEY, JSON.stringify(l)); }
function saveCats(l)   { localStorage.setItem(CAT_KEY, JSON.stringify(l)); }

function parcelaAbrangeMs(r, month, year) {
  if (!r.data) return false;
  const [ry, rm] = r.data.split('-').map(Number);
  const inicio = ry * 12 + (rm - 1);
  const fim = inicio + ((r.totalParcelas || 1) - 1);
  const atual = year * 12 + (month - 1);
  return atual >= inicio && atual <= fim;
}

function parcelaValor(r) {
  if (r.recorrencia === 'parcelar' && r.totalParcelas > 1) return r.valor / r.totalParcelas;
  return r.valor;
}

function mesKey(month, year) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

// Retorna a chave 'YYYY-MM' do mês anterior à chave informada.
function mesKeyAnterior(key) {
  const [yy, mm] = key.split('-').map(Number);
  const date = new Date(yy, mm - 2, 1);
  return mesKey(date.getMonth() + 1, date.getFullYear());
}

// Para receitas "fixa"/"parcelar", nome/valor/categoria/observação/dia podem variar
// por mês: r.overrides['YYYY-MM'] (somente aquele mês) ou r.historico (snapshots de
// períodos anteriores a uma alteração "deste mês em diante"). Mesmo mecanismo já
// usado em Dividas.jsx para despesas.
function getCamposMesReceita(r, month, year) {
  const base = {
    nome: r.nome, valor: r.valor, categoria: r.categoria, observacao: r.observacao,
    dia: r.data ? r.data.split('-')[2] : null,
  };
  if (r.recorrencia !== 'fixa' && r.recorrencia !== 'parcelar') return base;
  const key = mesKey(month, year);
  if (r.overrides && r.overrides[key]) return { ...base, ...r.overrides[key] };
  if (r.historico && r.historico.length) {
    const found = r.historico.find(h => key <= h.ate);
    if (found) return { ...base, ...found };
  }
  return base;
}

// Valor da parcela/mês considerando overrides/histórico.
function parcelaValorMesReceita(r, month, year) {
  const campos = getCamposMesReceita(r, month, year);
  if (r.recorrencia === 'parcelar' && r.totalParcelas > 1) return campos.valor / r.totalParcelas;
  return campos.valor;
}

// Calcula qual parcela é no mês visualizado e a data desse mês.
function parcelaInfo(r, month, year) {
  if (!r.data || r.recorrencia !== 'parcelar') return null;
  const [ry, rm] = r.data.split('-').map(Number);
  const offset = (year * 12 + (month - 1)) - (ry * 12 + (rm - 1));
  const parcelaAtual = (r.parcelaInicial || 1) + offset;
  const day = r.data.split('-')[2] || '01';
  const dataAtual = `${year}-${String(month).padStart(2, '0')}-${day}`;
  return { parcelaAtual, dataAtual };
}

// Para receitas fixas, status é por mês (recebimentos[YYYY-MM]).
// Para não-fixas, usa os campos legados recebida/recebimentoData.
function statusMesReceita(r, month, year) {
  if (r.recorrencia === 'fixa' || r.recorrencia === 'parcelar') {
    const p = r.recebimentos && r.recebimentos[mesKey(month, year)];
    if (p) return { recebida: !!p.recebida, data: p.data || null, valorRecebido: p.valorRecebido || null };
    // Migração: dado antigo de "parcelar" guardava recebida/recebimentoData num campo
    // global (bug que fazia confirmar 1 parcela marcar todas como recebidas). Se essa
    // data cair no mês consultado, respeita como já recebida; senão, mantém pendente.
    if (r.recorrencia === 'parcelar' && r.recebida && r.recebimentoData) {
      const [ry, rm] = r.recebimentoData.split('-').map(Number);
      if (ry === year && rm === month) return { recebida: true, data: r.recebimentoData, valorRecebido: r.valorRecebido || null };
    }
    return { recebida: false, data: null, valorRecebido: null };
  }
  return { recebida: !!r.recebida, data: r.recebimentoData || null, valorRecebido: r.valorRecebido || null };
}

function filtrar(receitas, month, year) {
  return receitas.filter(r => {
    if (r.recorrencia === 'fixa') {
      if (!r.data) return true;
      const [ry, rm] = r.data.split('-').map(Number);
      return (year * 12 + (month - 1)) >= (ry * 12 + (rm - 1));
    }
    if (r.recorrencia === 'parcelar') return parcelaAbrangeMs(r, month, year);
    const d = r.recebimentoData || r.data;
    if (!d) return false;
    const [y, m] = d.split('-').map(Number);
    return y === year && m === month;
  });
}

const emptyForm = () => ({
  nome: '', categoria: 'Salário', valor: '', data: new Date().toISOString().slice(0,10),
  recorrencia: 'nao', parcelaInicial: 1, totalParcelas: 2, periodicidade: 'Mensal',
  valorMode: 'total', observacao: '',
});

const PERIODICIDADES = ['Mensal', 'Quinzenal', 'Semanal', 'Bimestral', 'Trimestral', 'Semestral', 'Anual'];

function Stepper({ label, value, onChange, min = 1, max = 999 }) {
  const [display, setDisplay] = useState(String(value));
  useEffect(() => { setDisplay(String(value)); }, [value]);
  const handleChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '');
    setDisplay(raw);
    const num = parseInt(raw, 10);
    if (!isNaN(num)) onChange(Math.min(max, Math.max(min, num)));
  };
  const handleBlur = () => {
    const num = parseInt(display, 10);
    const clamped = isNaN(num) ? min : Math.min(max, Math.max(min, num));
    onChange(clamped);
    setDisplay(String(clamped));
  };
  return (
    <div className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
      <span className="text-white text-sm">{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onChange(Math.max(min, value - 1))}
          className="w-8 h-8 rounded-full flex items-center justify-center text-white/40 hover:text-white hover:bg-white/5 transition text-lg"
          style={{ border: '1px solid rgba(255,255,255,0.1)' }}>−</button>
        <input
          type="text"
          inputMode="numeric"
          value={display}
          onChange={handleChange}
          onBlur={handleBlur}
          className="text-white font-semibold text-base text-center rounded-lg"
          style={{ width: 48, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', padding: '4px 0', outline: 'none' }}
        />
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))}
          className="w-8 h-8 rounded-full flex items-center justify-center text-white/40 hover:text-white hover:bg-white/5 transition text-lg"
          style={{ border: '1px solid rgba(255,255,255,0.1)' }}>+</button>
      </div>
    </div>
  );
}

function ConfigurarParcelas({ parcelaInicial, totalParcelas, periodicidade, onChange, onClose }) {
  const [pi, setPi] = useState(parcelaInicial);
  const [tp, setTp] = useState(totalParcelas);
  const [per, setPer] = useState(periodicidade);
  const concluir = () => { onChange({ parcelaInicial: pi, totalParcelas: tp, periodicidade: per }); onClose(); };
  return (
    <div className="modal-ov modal-ov--sheet z-[60]">
      <div className="absolute inset-0 bg-black/60" style={{ backdropFilter: 'blur(8px)' }} />
      <div className="relative w-full max-w-sm card-premium overflow-hidden animate-scale-in" style={{ maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <button onClick={onClose} className="w-11 h-11 flex items-center justify-center rounded-lg text-white/40 hover:text-white hover:bg-white/5 transition">
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd"/></svg>
          </button>
          <span className="text-white font-semibold">Configurar Parcelas</span>
          <button onClick={concluir} className="btn-gold text-sm py-1.5 px-4">Concluir</button>
        </div>
        <div className="px-5 py-3">
          <Stepper label="Parcela inicial" value={pi} onChange={setPi} min={1} max={tp} />
          <Stepper label="Quantidade de parcelas" value={tp} onChange={v => { setTp(v); if (pi > v) setPi(v); }} min={2} max={360} />
          <div className="flex items-center justify-between py-3">
            <span className="text-white text-sm">Periodicidade</span>
            <select value={per} onChange={e => setPer(e.target.value)} className="input-premium w-auto [color-scheme:dark]">
              {PERIODICIDADES.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

// Seleção múltipla com confirmação explícita: marcar itens só atualiza um
// rascunho local (draft); o filtro de verdade (selected, do componente pai)
// só muda quando o usuário aperta "OK". Clicar fora ou reabrir sem confirmar
// descarta o rascunho — evita que cada clique individual já feche/aplique o
// dropdown, que é o que impedia escolher vários meses de uma vez.
function DropdownSelect({ id, label, options, selected, onApply, openDropdown, setOpenDropdown, selectAllLabel }) {
  const ref = useRef(null);
  const isOpen = openDropdown === id;
  const [draft, setDraft] = useState(selected);

  // Ao abrir, começa do que já está aplicado (não do que sobrou de uma
  // tentativa anterior cancelada).
  useEffect(() => { if (isOpen) setDraft(selected); }, [isOpen]);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpenDropdown(null); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [setOpenDropdown]);

  const toggleDraft = (val) => setDraft(prev => prev.includes(val) ? prev.filter(x => x !== val) : [...prev, val]);
  const confirmar = () => { onApply(draft); setOpenDropdown(null); };

  const labelOf = (val) => options.find(o => o.val === val)?.label ?? val;
  const displayLabel = selected.length === 0 ? label
    : selected.length === 1 ? labelOf(selected[0])
    : `${labelOf(selected[0])} +${selected.length - 1}`;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpenDropdown(isOpen ? null : id)}
        className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all"
        style={selected.length > 0
          ? { background: 'rgba(34,197,94,0.12)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.3)' }
          : { background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.6)', border: '1px solid rgba(255,255,255,0.08)' }
        }>
        <span className="max-w-[120px] truncate">{displayLabel}</span>
        <svg viewBox="0 0 20 20" fill="currentColor" className={`w-3 h-3 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}><path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd"/></svg>
      </button>
      {isOpen && (
        <div className="absolute top-full left-0 mt-1 z-50 rounded-xl py-1 min-w-[200px] flex flex-col"
          style={{ background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 16px 40px rgba(0,0,0,0.6)', maxHeight: 300 }}>
          <div className="flex items-center justify-between gap-2 px-3 pt-2 pb-1 flex-shrink-0">
            <p className="text-[9px] uppercase tracking-widest font-bold text-white/40">{label}</p>
            <button onClick={confirmar}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg transition-all flex-shrink-0"
              style={{ background: 'rgba(34,197,94,0.15)', color: '#22c55e' }}>
              OK
            </button>
          </div>
          {draft.length > 0 && (
            <button onClick={() => setDraft([])}
              className="w-full text-left px-3 py-1.5 text-[11px] text-expense hover:bg-white/5 transition flex-shrink-0">
              Limpar seleção
            </button>
          )}
          <div className="overflow-y-auto">
          {selectAllLabel && (
            <label onMouseDown={e => { e.preventDefault(); setDraft([]); }}
              className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-white/5 transition"
              style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <div className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0"
                style={draft.length === 0
                  ? { background: '#22c55e', border: '1px solid #22c55e' }
                  : { background: 'transparent', border: '1px solid rgba(255,255,255,0.2)' }}>
                {draft.length === 0 && (
                  <svg viewBox="0 0 12 12" fill="none" className="w-3 h-3">
                    <path d="M2 6l3 3 5-5" stroke="#0f172a" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </div>
              <span className={`text-[12px] ${draft.length === 0 ? 'text-white font-medium' : 'text-white/70'}`}>{selectAllLabel}</span>
            </label>
          )}
          {options.map(opt => (
            <label key={opt.val} onMouseDown={e => { e.preventDefault(); toggleDraft(opt.val); }}
              className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-white/5 transition">
              <div className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0"
                style={draft.includes(opt.val)
                  ? { background: '#22c55e', border: '1px solid #22c55e' }
                  : { background: 'transparent', border: '1px solid rgba(255,255,255,0.2)' }}>
                {draft.includes(opt.val) && (
                  <svg viewBox="0 0 12 12" fill="none" className="w-3 h-3">
                    <path d="M2 6l3 3 5-5" stroke="#0f172a" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </div>
              <span className={`text-[12px] ${draft.includes(opt.val) ? 'text-white font-medium' : 'text-white/70'}`}>{opt.label}</span>
            </label>
          ))}
          </div>
        </div>
      )}
    </div>
  );
}

function AcoesMenu({ onEdit, onPagamentoParcial, onDuplicar, onExcluir, vencimentoAtual, openUp }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('main'); // main | duplicar | data
  const [dataCustom, setDataCustom] = useState(new Date().toISOString().split('T')[0]);
  const ref = useRef(null);
  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) { setOpen(false); setView('main'); } };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);
  const close = () => { setOpen(false); setView('main'); };
  return (
    <div ref={ref} className="relative">
      <button onClick={() => { setOpen(o => !o); setView('main'); }}
        className="w-8 h-8 rounded-lg flex items-center justify-center text-white/50 hover:text-text-1 hover:bg-white/5 transition">
        <svg viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4"><path d="M8 3a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 6.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3zM8 16a1.5 1.5 0 110-3 1.5 1.5 0 010 3z"/></svg>
      </button>
      {open && (
        <div className={`absolute right-0 z-50 rounded-xl py-1 min-w-[190px] ${openUp ? 'bottom-full mb-1' : 'top-full mt-1'}`}
          style={{ background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 16px 40px rgba(0,0,0,0.6)' }}>
          {view === 'main' && (
            <>
              <p className="px-3 pt-2 pb-1 text-[9px] uppercase tracking-widest font-bold text-text-3">Ações</p>
              <button onClick={() => { close(); onEdit(); }}
                className="w-full text-left px-3 py-2 text-[12px] text-text-2 hover:bg-white/5 transition">Editar</button>
              <button onClick={() => setView('duplicar')}
                className="w-full flex items-center justify-between px-3 py-2 text-[12px] text-text-2 hover:bg-white/5 transition">
                Duplicar
                <svg viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd"/></svg>
              </button>
              <button onClick={() => { close(); onPagamentoParcial(); }}
                className="w-full text-left px-3 py-2 text-[12px] text-text-2 hover:bg-white/5 transition">Pagamento parcial</button>
              <button onClick={() => { close(); onExcluir(); }}
                className="w-full text-left px-3 py-2 text-[12px] text-expense hover:bg-white/5 transition">Excluir</button>
            </>
          )}
          {view === 'duplicar' && (
            <>
              <button onClick={() => setView('main')}
                className="w-full flex items-center gap-1 px-3 py-2 text-[10px] text-text-3 hover:bg-white/5 transition">
                <svg viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3"><path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
                Voltar
              </button>
              <button onClick={() => { close(); onDuplicar(vencimentoAtual); }}
                className="w-full text-left px-3 py-2 text-[12px] text-text-2 hover:bg-white/5 transition">Manter data original</button>
              <button onClick={() => { close(); onDuplicar(new Date().toISOString().split('T')[0]); }}
                className="w-full text-left px-3 py-2 text-[12px] text-text-2 hover:bg-white/5 transition">Trocar para hoje</button>
              <button onClick={() => setView('data')}
                className="w-full text-left px-3 py-2 text-[12px] text-text-2 hover:bg-white/5 transition">Selecionar data...</button>
            </>
          )}
          {view === 'data' && (
            <div className="px-3 py-2">
              <input type="date" value={dataCustom} onChange={e => setDataCustom(e.target.value)}
                className="input-premium [color-scheme:dark] text-xs mb-2" />
              <button onClick={() => { close(); onDuplicar(dataCustom); }}
                className="btn-gold w-full text-center text-xs py-1.5">Duplicar</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Receitas({ month, year }) {
  const now = new Date();
  // Seleção múltipla de mês/ano: array vazio = "Todos" naquele eixo.
  const [selectedMonths, setSelectedMonths] = useState([String(month || now.getMonth() + 1)]);
  const [selectedYears,  setSelectedYears]  = useState([String(year  || now.getFullYear())]);

  // Sincroniza com o período global (setinhas do menu lateral) — colapsa de volta
  // pra seleção única daquele mês/ano.
  useEffect(() => { if (month) setSelectedMonths([String(month)]); }, [month]);
  useEffect(() => { if (year)  setSelectedYears([String(year)]);   }, [year]);

  // lm/ly: valor único "de referência", usado como fallback em ações que não
  // recebem mês/ano explícitos (a maioria já recebe o mês/ano da própria linha).
  const lm = Number(selectedMonths[0] ?? (month || now.getMonth() + 1));
  const ly = Number(selectedYears[0]  ?? (year  || now.getFullYear()));

  const [receitas,    setReceitas]    = useState(loadReceitas);
  const [categorias,  setCategorias]  = useState(loadCats);

  useEffect(() => {
    const reload = () => { setReceitas(loadReceitas()); setCategorias(loadCats()); };
    window.addEventListener('planeje-sync', reload);
    return () => window.removeEventListener('planeje-sync', reload);
  }, []);

  // Anos disponíveis no seletor: baseados nos dados reais cadastrados (não numa
  // janela flutuante ±N que "deriva" e pode deixar o ano atual inalcançável.
  const anosDisponiveis = React.useMemo(() => {
    const anos = new Set([new Date().getFullYear(), ly, ...selectedYears.map(Number)]);
    receitas.forEach(r => {
      const dateStr = r.data || r.recebimentoData;
      if (dateStr) anos.add(Number(dateStr.split('-')[0]));
    });
    return [...anos].sort((a, b) => a - b);
  }, [receitas, ly, selectedYears]);
  const [showForm,    setShowForm]    = useState(false);
  const [form,        setForm]        = useState(emptyForm());
  const [editId,      setEditId]      = useState(null);
  const [filter,      setFilter]      = useState('todas');
  const [confirmId,   setConfirmId]   = useState(null);
  const [efetivId,    setEfetivId]    = useState(null);
  const [efetivandoMes, setEfetivandoMes] = useState(null);
  const [efetivandoAno, setEfetivandoAno] = useState(null);
  const [efDate,      setEfDate]      = useState('');
  const [efValor,     setEfValor]     = useState('');
  const [novaCateg,   setNovaCateg]   = useState('');
  const [showCateg,   setShowCateg]   = useState(false);
  const [search,      setSearch]      = useState('');
  const [showCalc,    setShowCalc]    = useState(false);
  const [showParcelas, setShowParcelas] = useState(false);
  const [editMes,     setEditMes]     = useState(null);
  const [editAno,     setEditAno]     = useState(null);
  const [pendingEdit, setPendingEdit] = useState(null);
  const [filterCategorias, setFilterCategorias] = useState([]);
  const [filterDias,       setFilterDias]       = useState([]);
  const [openDropdown,     setOpenDropdown]     = useState(null);

  useLockBodyScroll(showForm || showParcelas || !!efetivId || !!pendingEdit);

  // Data efetiva da receita no mês/ano visualizado (usada pelo filtro de dia).
  const dataEfetivaMes = (r, month, year) => {
    const campos = getCamposMesReceita(r, month, year);
    if ((r.recorrencia === 'fixa' || r.recorrencia === 'parcelar') && campos.dia) {
      return `${year}-${String(month).padStart(2, '0')}-${campos.dia}`;
    }
    return r.recebimentoData || r.data || '';
  };

  const upd = (p) => setForm(f => ({ ...f, ...p }));

  const displayValor = form.valor
    ? `R$ ${(parseInt(form.valor) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
    : '';

  const salvar = () => {
    if (!form.nome.trim() || !form.valor) return;
    const valorBase = parseFloat(form.valor) / 100;
    const isParcelarMode = form.recorrencia === 'parcelar' && form.valorMode === 'parcela';
    const valorFinal = isParcelarMode ? valorBase * form.totalParcelas : valorBase;
    const novosCampos = { nome: form.nome.trim(), categoria: form.categoria, valor: valorFinal, observacao: form.observacao };

    if (editId) {
      const original = receitas.find(r => r.id === editId);
      const isRecorrente = original && (original.recorrencia === 'fixa' || original.recorrencia === 'parcelar');
      if (isRecorrente) {
        const em = editMes ?? lm, ea = editAno ?? ly;
        const atual = getCamposMesReceita(original, em, ea);
        const novoDia = form.data ? form.data.split('-')[2] : '';
        const mudou = atual.nome !== novosCampos.nome
          || atual.valor !== novosCampos.valor
          || atual.categoria !== novosCampos.categoria
          || (atual.observacao || '') !== (novosCampos.observacao || '')
          || (atual.dia || '') !== novoDia;
        if (mudou) {
          setPendingEdit(novosCampos);
          return;
        }
      }
    }
    finalizarSave(novosCampos, null);
  };

  // modo: null (não recorrente / sem mudança relevante), 'mes' (somente o mês
  // selecionado) ou 'futuro' (deste mês em diante, preservando histórico anterior).
  const finalizarSave = (novosCampos, modo) => {
    let item;
    const em = editMes ?? lm, ea = editAno ?? ly;
    if (editId) {
      const original = receitas.find(r => r.id === editId);
      const isRecorrente = original.recorrencia === 'fixa' || original.recorrencia === 'parcelar';
      const baseUpdate = {
        ...original,
        recorrencia: form.recorrencia,
        parcelaInicial: form.parcelaInicial, totalParcelas: form.totalParcelas, periodicidade: form.periodicidade,
      };
      if (!isRecorrente || !modo) {
        item = { ...baseUpdate, ...novosCampos, data: form.data };
      } else if (modo === 'mes') {
        const key = mesKey(em, ea);
        const dia = form.data ? form.data.split('-')[2] : (original.data || '').split('-')[2];
        item = {
          ...baseUpdate,
          overrides: {
            ...(original.overrides || {}),
            [key]: { nome: novosCampos.nome, valor: novosCampos.valor, dia, categoria: novosCampos.categoria, observacao: novosCampos.observacao },
          },
        };
      } else {
        const prevKey = mesKeyAnterior(mesKey(em, ea));
        const camposAntigos = getCamposMesReceita(original, em, ea);
        const histEntry = {
          ate: prevKey,
          nome: camposAntigos.nome, valor: camposAntigos.valor, dia: camposAntigos.dia,
          categoria: camposAntigos.categoria, observacao: camposAntigos.observacao,
        };
        const novoDia = form.data ? form.data.split('-')[2] : camposAntigos.dia;
        const [oy, om] = (original.data || `${ea}-${String(em).padStart(2, '0')}-01`).split('-');
        // "Deste mês em diante" precisa valer de fato a partir daqui — limpa overrides
        // E entradas de histórico que cubram o mês editado em diante (de uma tentativa
        // anterior, por exemplo), senão elas continuam vencendo o novo valor base via
        // getCamposMesReceita (override e histórico têm prioridade sobre o valor base).
        const overridesRestantes = Object.fromEntries(
          Object.entries(original.overrides || {}).filter(([k]) => k < mesKey(em, ea))
        );
        const historicoRestante = (original.historico || []).filter(h => h.ate < mesKey(em, ea));
        item = {
          ...baseUpdate, ...novosCampos,
          data: `${oy}-${om}-${novoDia}`,
          overrides: overridesRestantes,
          historico: [...historicoRestante, histEntry],
        };
      }
    } else {
      item = {
        id: newId(),
        ...novosCampos, data: form.data,
        recorrencia: form.recorrencia,
        parcelaInicial: form.parcelaInicial, totalParcelas: form.totalParcelas,
        periodicidade: form.periodicidade,
        recebida: false, recebimentoData: null, recebimentos: {},
      };
    }
    if (editId) {
      const original = receitas.find(r => r.id === editId);
      const oldTotal = original.recorrencia === 'parcelar' ? parcelaValorMesReceita(original, em, ea) : getCamposMesReceita(original, em, ea).valor;
      const newTotal = item.recorrencia === 'parcelar' ? parcelaValorMesReceita(item, em, ea) : getCamposMesReceita(item, em, ea).valor;
      const status = statusMesReceita(item, em, ea);
      // Se já estava confirmada como recebida com o valor antigo (integral, não parcial),
      // atualiza o valor recebido junto para refletir a correção.
      if (status.recebida && status.valorRecebido != null && Math.abs(status.valorRecebido - oldTotal) < 0.01 && Math.abs(newTotal - oldTotal) > 0.001) {
        if (item.recorrencia === 'fixa' || item.recorrencia === 'parcelar') {
          const key = mesKey(em, ea);
          item = { ...item, recebimentos: { ...(item.recebimentos || {}), [key]: { ...status, recebida: true, valorRecebido: newTotal } } };
        } else {
          item = { ...item, valorRecebido: newTotal };
        }
      }
    }
    item = { ...item, updatedAt: new Date().toISOString() };
    const updated = editId ? receitas.map(r => r.id === editId ? item : r) : [item, ...receitas];
    setReceitas(updated); saveReceitas(updated);
    setShowForm(false); setForm(emptyForm()); setEditId(null); setEditMes(null); setEditAno(null); setPendingEdit(null);
  };

  const openEfetivar = (id, mes = lm, ano = ly) => {
    const r = receitas.find(x => x.id === id);
    const st = statusMesReceita(r, mes, ano);
    setEfDate(st.data || new Date().toISOString().slice(0,10));
    const fmtBRL = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    setEfValor(st.valorRecebido ? fmtBRL(st.valorRecebido) : (r ? fmtBRL(parcelaValorMesReceita(r, mes, ano)) : ''));
    setEfetivId(id); setEfetivandoMes(mes); setEfetivandoAno(ano);
  };

  const confirmarEfetivar = () => {
    const mes = efetivandoMes ?? lm, ano = efetivandoAno ?? ly;
    const updated = receitas.map(r => {
      if (r.id !== efetivId) return r;
      if (r.recorrencia === 'fixa' || r.recorrencia === 'parcelar') {
        const key = mesKey(mes, ano);
        return {
          ...r,
          recebimentos: {
            ...(r.recebimentos || {}),
            [key]: { recebida: true, data: efDate, valorRecebido: parseFloat(String(efValor).replace(/\./g,'').replace(',','.')) || parcelaValorMesReceita(r, mes, ano) },
          },
          updatedAt: new Date().toISOString(),
        };
      }
      return { ...r, recebida: true, recebimentoData: efDate, valorRecebido: parseFloat(String(efValor).replace(/\./g,'').replace(',','.')) || parcelaValor(r), updatedAt: new Date().toISOString() };
    });
    setReceitas(updated); saveReceitas(updated); setEfetivId(null); setEfetivandoMes(null); setEfetivandoAno(null);
  };

  const desfazer = (id, mes = lm, ano = ly) => {
    const updated = receitas.map(r => {
      if (r.id !== id) return r;
      if (r.recorrencia === 'fixa' || r.recorrencia === 'parcelar') {
        const key = mesKey(mes, ano);
        const recebimentos = { ...(r.recebimentos || {}) };
        delete recebimentos[key];
        const patch = { ...r, recebimentos, updatedAt: new Date().toISOString() };
        // Também limpa o campo legado global se ele apontava pra este mesmo mês
        // (dado antigo de "parcelar" pré-migração).
        if (r.recorrencia === 'parcelar' && r.recebida && r.recebimentoData && r.recebimentoData.slice(0, 7) === key) {
          patch.recebida = false; patch.recebimentoData = null; patch.valorRecebido = null;
        }
        return patch;
      }
      return { ...r, recebida: false, recebimentoData: null, updatedAt: new Date().toISOString() };
    });
    setReceitas(updated); saveReceitas(updated);
  };

  const remover = (id) => { const u = receitas.filter(r => r.id !== id); setReceitas(u); saveReceitas(u); setConfirmId(null); };

  const duplicar = (r, dataStr, mes = lm, ano = ly) => {
    const campos = getCamposMesReceita(r, mes, ano);
    const novo = {
      id: newId(),
      nome: campos.nome, categoria: campos.categoria, valor: parcelaValorMesReceita(r, mes, ano), data: dataStr,
      recorrencia: 'nao', periodicidade: 'Mensal', observacao: campos.observacao || '',
      recebida: false, recebimentoData: null, recebimentos: {},
      updatedAt: new Date().toISOString(),
    };
    const updated = [novo, ...receitas];
    setReceitas(updated); saveReceitas(updated);
  };
  const openEdit = (r, mes = lm, ano = ly) => {
    const campos = getCamposMesReceita(r, mes, ano);
    let dataForm = r.data || '';
    if ((r.recorrencia === 'fixa' || r.recorrencia === 'parcelar') && campos.dia && r.data) {
      dataForm = `${ano}-${String(mes).padStart(2, '0')}-${campos.dia}`;
    }
    setForm({
      nome: campos.nome, categoria: campos.categoria,
      valor: Math.round(campos.valor * 100).toString(), data: dataForm,
      recorrencia: r.recorrencia || 'nao',
      parcelaInicial: r.parcelaInicial || 1, totalParcelas: r.totalParcelas || 2,
      periodicidade: r.periodicidade || 'Mensal', valorMode: 'total',
      observacao: campos.observacao || '',
    });
    setEditId(r.id); setEditMes(mes); setEditAno(ano); setShowForm(true);
  };

  // Cria a categoria (ou só seleciona, se já existir). Usada pelo "+ Nova" e pelo "Criar" da busca.
  const criarCategoria = (nome) => {
    const n = nome.trim();
    if (!n) return;
    if (categorias.includes(n)) { upd({ categoria: n }); return; }
    const u = [...categorias, n]; setCategorias(u); saveCats(u); upd({ categoria: n });
  };
  const addCateg = () => {
    criarCategoria(novaCateg);
    setNovaCateg(''); setShowCateg(false);
  };

  // Cruza os meses × anos selecionados (vazio num eixo = "todos" nesse eixo) — cada
  // combinação gera linhas marcadas com seu próprio mês/ano (_m/_y), igual a Dividas.jsx.
  const mesesParaExibir = selectedMonths.length ? selectedMonths.map(Number) : Array.from({ length: 12 }, (_, i) => i + 1);
  const anosParaExibir  = selectedYears.length  ? selectedYears.map(Number)  : anosDisponiveis;

  const periodo = anosParaExibir.flatMap(ay =>
    mesesParaExibir.flatMap(am => filtrar(receitas, am, ay).map(r => ({ ...r, _m: am, _y: ay })))
  );

  const filtered = periodo.filter(r => {
    const st = statusMesReceita(r, r._m, r._y);
    if (filter === 'pendentes') return !st.recebida;
    if (filter === 'recebidas') return st.recebida;
    if (search.trim() && !r.nome.toLowerCase().includes(search.trim().toLowerCase())) return false;
    if (filterCategorias.length > 0 && !filterCategorias.includes(r.categoria)) return false;
    if (filterDias.length > 0) {
      const de = dataEfetivaMes(r, r._m, r._y);
      const dia = de ? String(Number(de.split('-')[2])) : null;
      if (!dia || !filterDias.includes(dia)) return false;
    }
    return true;
  });
  // Aba "Recebidas": mais recente primeiro, pela data real do recebimento.
  if (filter === 'recebidas') {
    filtered.sort((a, b) => {
      const da = statusMesReceita(a, a._m, a._y).data || '';
      const db = statusMesReceita(b, b._m, b._y).data || '';
      return db.localeCompare(da);
    });
  }

  const totalPendente = periodo.filter(r => !statusMesReceita(r, r._m, r._y).recebida).reduce((s, r) => s + parcelaValorMesReceita(r, r._m, r._y), 0);
  const totalRecebido = periodo.filter(r => statusMesReceita(r, r._m, r._y).recebida).reduce((s, r) => {
    const st = statusMesReceita(r, r._m, r._y);
    return s + (st.valorRecebido || parcelaValorMesReceita(r, r._m, r._y));
  }, 0);

  // Total/quantidade do resultado filtrado (busca + status + categoria + dia).
  const totalFiltrado = filtered.reduce((s, r) => s + parcelaValorMesReceita(r, r._m, r._y), 0);
  const qtdFiltrado = filtered.length;
  const temFiltroAtivo = filter !== 'todas' || search.trim() !== '' || filterCategorias.length > 0 || filterDias.length > 0;
  const activeCount = filterCategorias.length + filterDias.length;

  return (
    <div className="p-4 md:p-6 pb-safe-nav animate-fade-in">

      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-white font-bold text-lg">Receitas</h2>
        <button onClick={() => { setForm(emptyForm()); setEditId(null); setEditMes(null); setEditAno(null); setShowForm(true); }}
          className="btn-gold flex items-center gap-1.5 py-2 px-4 text-sm">
          <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4"><path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd"/></svg>
          Nova
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="card-premium p-4">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-2 h-2 rounded-full bg-income" />
            <p className="text-white/70 text-xs">A receber</p>
          </div>
          <p className="hv text-income font-bold text-lg">{fmt(totalPendente)}</p>
          <p className="text-white/50 text-[10px] mt-0.5">{periodo.filter(r => !statusMesReceita(r, r._m, r._y).recebida).length} pendentes</p>
        </div>
        <div className="card-premium p-4">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-2 h-2 rounded-full bg-income" />
            <p className="text-white/70 text-xs">Recebidas</p>
          </div>
          <p className="hv text-income font-bold text-lg">{fmt(totalRecebido)}</p>
          <p className="text-white/50 text-[10px] mt-0.5">{periodo.filter(r => statusMesReceita(r, r._m, r._y).recebida).length} confirmadas</p>
        </div>
      </div>

      {/* Busca */}
      <div className="relative mb-3">
        <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-3 pointer-events-none">
          <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd"/>
        </svg>
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Buscar receita..." className="input-premium pl-9" />
        {search && (
          <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-3 hover:text-text-1">
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd"/></svg>
          </button>
        )}
      </div>

      {/* Filtro status */}
      <div className="flex gap-1 mb-3 p-1 rounded-xl" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
        {[['todas','Todas'],['pendentes','A Receber'],['recebidas','Recebidas']].map(([val, lbl]) => (
          <button key={val} onClick={() => setFilter(val)}
            className="flex-1 py-2 rounded-lg text-xs font-semibold transition-all"
            style={filter === val
              ? { background: 'rgba(34,197,94,0.15)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.25)' }
              : { color: 'rgba(255,255,255,0.45)', border: '1px solid transparent' }}>
            {lbl}
          </button>
        ))}
      </div>

      {/* Período — seleção múltipla; vazio = Todos */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <DropdownSelect
          id="mes" label="Todos os meses"
          options={MONTHS_LABEL.map((l, i) => ({ val: String(i + 1), label: l }))}
          selected={selectedMonths}
          onApply={setSelectedMonths}
          selectAllLabel="Todos"
          openDropdown={openDropdown} setOpenDropdown={setOpenDropdown}
        />
        <DropdownSelect
          id="ano" label="Todos os anos"
          options={anosDisponiveis.map(yr => ({ val: String(yr), label: String(yr) }))}
          selected={selectedYears}
          onApply={setSelectedYears}
          selectAllLabel="Todos"
          openDropdown={openDropdown} setOpenDropdown={setOpenDropdown}
        />

        <DropdownSelect
          id="cat" label="Categoria"
          options={[...new Set([...categorias, ...receitas.map(r => r.categoria).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(c => ({ val: c, label: c }))}
          selected={filterCategorias}
          onApply={setFilterCategorias}
          openDropdown={openDropdown} setOpenDropdown={setOpenDropdown}
        />

        <DropdownSelect
          id="dia" label="Dia"
          options={Array.from({ length: 31 }, (_, i) => { const n = String(i + 1); return { val: n, label: `Dia ${n}` }; })}
          selected={filterDias}
          onApply={setFilterDias}
          openDropdown={openDropdown} setOpenDropdown={setOpenDropdown}
        />

        {activeCount > 0 && (
          <button onClick={() => { setFilterCategorias([]); setFilterDias([]); }}
            className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold transition-all"
            style={{ background: 'rgba(244,63,94,0.08)', color: '#f43f5e', border: '1px solid rgba(244,63,94,0.2)' }}>
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd"/></svg>
            Limpar ({activeCount})
          </button>
        )}
      </div>

      {/* Total e quantidade do que está filtrado no momento (busca, status, categoria, dia) */}
      {temFiltroAtivo && (
        <div className="flex items-center justify-between mb-3 px-3 py-2.5 rounded-xl"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
          <span className="text-white/60 text-xs font-medium">
            {qtdFiltrado} {qtdFiltrado === 1 ? 'registro' : 'registros'}
          </span>
          <span className="hv text-white text-sm font-bold">{fmt(totalFiltrado)}</span>
        </div>
      )}

      {/* Lista */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-white/40">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-7 h-7"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          </div>
          <p className="text-sm text-white/60 font-medium">Nenhuma receita neste período</p>
          <p className="text-xs mt-1">Registre suas entradas de renda</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((r, idx) => {
            const st = statusMesReceita(r, r._m, r._y);
            const pi = parcelaInfo(r, r._m, r._y);
            const campos = getCamposMesReceita(r, r._m, r._y);
            const valorMes = parcelaValorMesReceita(r, r._m, r._y);
            return (
              <div key={`${r.id}-${r._m}-${r._y}`} className="card-premium transition-all active:scale-[0.99]">
                <div className="px-4 pt-3.5 pb-3">
                  {/* Linha 1: ícone + nome + valor */}
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ background: st.recebida ? 'rgba(34,197,94,0.15)' : 'rgba(34,197,94,0.08)' }}>
                      <svg viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"
                        style={{ color: '#22c55e', transform: 'rotate(-45deg)' }}>
                        <path fillRule="evenodd" d="M5.293 9.707a1 1 0 010-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 01-1.414 1.414L11 7.414V15a1 1 0 11-2 0V7.414L6.707 9.707a1 1 0 01-1.414 0z" clipRule="evenodd"/>
                      </svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-semibold truncate ${st.recebida ? 'text-white/60 line-through' : 'text-white'}`}>
                        {campos.nome}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="text-[10px] text-white/70">{campos.categoria}</span>
                        {r.recorrencia === 'fixa' && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                            style={{ background: 'rgba(34,197,94,0.12)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.2)' }}>
                            Fixa · {r.periodicidade || 'Mensal'}
                          </span>
                        )}
                        {r.recorrencia === 'parcelar' && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                            style={{ background: 'rgba(34,197,94,0.12)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.2)' }}>
                            {pi ? pi.parcelaAtual : r.parcelaInicial}/{r.totalParcelas}x · {r.periodicidade || 'Mensal'}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <p className="hv text-sm font-bold text-income">{fmt(valorMes)}</p>
                      {st.recebida && st.valorRecebido && st.valorRecebido !== valorMes && (
                        <p className="text-[10px] text-white/50">recebido {fmt(st.valorRecebido)}</p>
                      )}
                    </div>
                  </div>

                  {/* Data */}
                  {r.data && (
                    <div className="flex items-center gap-1.5 mt-2 ml-12">
                      <svg viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3 text-white/35">
                        <path d="M3.5 0a.5.5 0 01.5.5V1h8V.5a.5.5 0 011 0V1h1a2 2 0 012 2v11a2 2 0 01-2 2H2a2 2 0 01-2-2V3a2 2 0 012-2h1V.5a.5.5 0 01.5-.5zM1 4v10a1 1 0 001 1h12a1 1 0 001-1V4H1z"/>
                      </svg>
                      <span className="text-[11px] text-white/70">
                        {r.recorrencia === 'fixa'
                          ? `Desde ${fmtDate(r.data)}`
                          : r.recorrencia === 'parcelar' && pi
                            ? fmtDate(campos.dia ? `${pi.dataAtual.slice(0, 8)}${campos.dia}` : pi.dataAtual)
                            : fmtDate(r.data)}
                      </span>
                      {st.recebida && st.data && (
                        <span className="text-[11px] text-income ml-1">· Recebido {fmtDate(st.data)}</span>
                      )}
                    </div>
                  )}

                  {/* Ações */}
                  <div className="flex items-center justify-between mt-3 ml-12" onClick={e => e.stopPropagation()}>
                    <div>
                      {!st.recebida ? (
                        <button onClick={() => openEfetivar(r.id, r._m, r._y)}
                          className="text-xs font-semibold px-3 py-1 rounded-lg transition-all"
                          style={{ background: 'rgba(34,197,94,0.1)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.2)' }}>
                          Confirmar recebimento
                        </button>
                      ) : (
                        <button onClick={() => desfazer(r.id, r._m, r._y)}
                          className="text-xs text-white/40 hover:text-white/70 transition">
                          ↩ Desfazer
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {confirmId === `${r.id}_${r._m}_${r._y}` ? (
                        <div className="flex items-center gap-1">
                          <span className="text-text-3 text-[11px]">Excluir?</span>
                          <button onClick={() => remover(r.id)} className="text-expense text-xs font-bold px-2 py-1 rounded-lg" style={{ background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.2)' }}>✓</button>
                          <button onClick={() => setConfirmId(null)} className="text-white/40 text-xs px-2 py-1 rounded-lg" style={{ background: 'rgba(255,255,255,0.05)' }}>✕</button>
                        </div>
                      ) : (
                        <AcoesMenu
                          onEdit={() => openEdit(r, r._m, r._y)}
                          onPagamentoParcial={() => openEfetivar(r.id, r._m, r._y)}
                          onDuplicar={(dataStr) => duplicar(r, dataStr, r._m, r._y)}
                          onExcluir={() => setConfirmId(`${r.id}_${r._m}_${r._y}`)}
                          vencimentoAtual={r.data}
                          openUp={idx >= filtered.length - 2}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal formulário */}
      {showForm && createPortal(
        <div className="modal-ov modal-ov--sheet" style={{ zIndex: 50 }}>
          <div className="absolute inset-0 bg-black/75" style={{ backdropFilter: 'blur(8px)' }} />
          <div className="relative w-full max-w-md rounded-[1.5rem] shadow-2xl overflow-x-hidden overflow-y-auto"
            style={{ background: '#0d1117', border: '1px solid rgba(255,255,255,0.08)', maxHeight: '92vh' }}
            onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 flex items-center justify-between px-5 py-4 z-10"
              style={{ background: '#0d1117', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
              <button onClick={() => setShowForm(false)} className="w-11 h-11 flex items-center justify-center rounded-lg text-white/40 hover:text-white hover:bg-white/5 transition">
                <svg viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd"/></svg>
              </button>
              <h3 className="text-white font-semibold">{editId ? 'Editar Receita' : 'Nova Receita'}</h3>
              <button onClick={salvar} disabled={!form.nome.trim() || !form.valor}
                className="btn-gold py-1.5 px-4 text-sm disabled:opacity-40">Salvar</button>
            </div>
            <div className="px-5 py-4 space-y-4">
              <div>
                <label className="text-white/50 text-xs font-medium block mb-1.5">Descrição</label>
                <input value={form.nome} onChange={e => upd({ nome: e.target.value })}
                  placeholder="Ex: Salário, Freelance..." className="input-premium" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-white/50 text-xs font-medium block mb-1.5">Valor</label>
                  <div className="relative">
                    <input type="text" inputMode="numeric" value={displayValor}
                      onChange={e => upd({ valor: e.target.value.replace(/\D/g,'') })}
                      placeholder="R$ 0,00" className="input-premium pr-9" />
                    <button type="button" onClick={() => setShowCalc(true)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-3 hover:text-accent transition">
                      <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                        <path fillRule="evenodd" d="M5 2a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V4a2 2 0 00-2-2H5zm0 2h10v3H5V4zm0 5h2v2H5V9zm3 0h2v2H8V9zm3 0h2v2h-2V9zm-6 4h2v2H5v-2zm3 0h2v2H8v-2zm3 0h2v4h-2v-4z" clipRule="evenodd"/>
                      </svg>
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-white/50 text-xs font-medium block mb-1.5">Data</label>
                  <input type="date" value={form.data} onChange={e => upd({ data: e.target.value })}
                    className="input-premium [color-scheme:dark]" />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-white/50 text-xs font-medium">Categoria</label>
                  <button type="button" onClick={() => setShowCateg(v => !v)}
                    className="text-gold text-xs hover:opacity-80 transition">+ Nova</button>
                </div>
                {showCateg && (
                  <div className="flex gap-2 mb-2">
                    <input autoFocus value={novaCateg} onChange={e => setNovaCateg(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') addCateg(); if (e.key === 'Escape') setShowCateg(false); }}
                      placeholder="Nome..." className="input-premium flex-1" />
                    <button type="button" onClick={addCateg} className="btn-gold py-2 px-3 text-sm">OK</button>
                  </div>
                )}
                <SelectDown
                  value={form.categoria}
                  onChange={v => upd({ categoria: v })}
                  options={categorias}
                  onCreate={criarCategoria}
                  className="input-premium w-full"
                />
              </div>
              <div className="rounded-xl overflow-hidden" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div className="px-4 py-2.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <p className="text-white/40 text-[10px] font-semibold uppercase tracking-widest">Recorrência</p>
                </div>
                {[
                  { val: 'nao',      label: 'Não recorrente',      desc: 'Entrada única, pontual' },
                  { val: 'parcelar', label: 'Parcelar ou repetir', desc: 'Define parcelas e periodicidade' },
                  { val: 'fixa',     label: 'Fixa mensal',         desc: 'Repete todo mês (ex: salário)' },
                ].map((opt, i, arr) => (
                  <div key={opt.val} style={{ borderBottom: i < arr.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                    <label className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-white/2 transition">
                      <div className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${form.recorrencia === opt.val ? 'border-2 border-income' : 'border border-white/30'}`}>
                        {form.recorrencia === opt.val && <div className="w-2 h-2 rounded-full bg-income" />}
                      </div>
                      <div className="flex-1">
                        <p className="text-white text-sm">{opt.label}</p>
                        <p className="text-white/40 text-[10px]">{opt.desc}</p>
                      </div>
                      <input type="radio" className="hidden" checked={form.recorrencia === opt.val} onChange={() => upd({ recorrencia: opt.val })} />
                    </label>
                    {opt.val === 'parcelar' && form.recorrencia === 'parcelar' && (
                      <>
                        <button type="button" onClick={() => setShowParcelas(true)}
                          className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/3 transition"
                          style={{ background: 'rgba(34,197,94,0.04)', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                          <div className="flex items-center gap-2">
                            <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-income"><path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd"/></svg>
                            <span className="text-white text-sm">
                              Parcela {(() => {
                                // Mostra a parcela DESTE mês sendo editado, não o número-base
                                // da receita (sempre o da 1ª parcela) — senão parece que está
                                // editando o lançamento inteiro desde o início, mesmo ao abrir
                                // a edição a partir de uma parcela já recebida no meio/fim da série.
                                if (!editId) return form.parcelaInicial;
                                const original = receitas.find(x => x.id === editId);
                                if (!original) return form.parcelaInicial;
                                const info = parcelaInfo(original, editMes ?? lm, editAno ?? ly);
                                return info ? info.parcelaAtual : form.parcelaInicial;
                              })()}/{form.totalParcelas} · {form.periodicidade}
                            </span>
                          </div>
                          <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-white/40"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd"/></svg>
                        </button>
                        <div className="px-4 py-3" style={{ borderTop: '1px solid rgba(255,255,255,0.04)', background: 'rgba(0,0,0,0.15)' }}>
                          <p className="text-white/40 text-[10px] font-semibold uppercase tracking-widest mb-2">O valor informado é</p>
                          <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid rgba(34,197,94,0.2)' }}>
                            {[['total','Valor total','O total será dividido pelas parcelas'],['parcela','Valor parcela','Cada parcela terá esse valor fixo']].map(([mode, label]) => (
                              <button key={mode} type="button"
                                onClick={() => upd({ valorMode: mode })}
                                className="flex-1 py-2.5 px-2 text-xs font-semibold transition-all text-center"
                                style={form.valorMode === mode ? {
                                  background: 'linear-gradient(135deg, #22c55e, #16a34a)',
                                  color: '#0f172a',
                                } : { color: 'rgba(255,255,255,0.45)', background: 'transparent' }}>
                                {label}
                              </button>
                            ))}
                          </div>
                          <p className="text-white/40 text-[10px] mt-1.5">
                            {form.valorMode === 'total'
                              ? `Cada parcela = valor ÷ ${form.totalParcelas}`
                              : `Total = valor × ${form.totalParcelas}`}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
              <div>
                <label className="text-white/50 text-xs font-medium block mb-1.5">Observação</label>
                <input value={form.observacao} onChange={e => upd({ observacao: e.target.value })}
                  placeholder="Opcional..." className="input-premium" />
              </div>
              <button
                onClick={salvar}
                disabled={!form.nome.trim() || !form.valor}
                className="btn-gold w-full text-center disabled:opacity-40"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      , document.body)}

      {/* Parcelas modal */}
      {showParcelas && createPortal(
        <ConfigurarParcelas
          parcelaInicial={form.parcelaInicial} totalParcelas={form.totalParcelas} periodicidade={form.periodicidade}
          onChange={({ parcelaInicial, totalParcelas, periodicidade }) => upd({ parcelaInicial, totalParcelas, periodicidade })}
          onClose={() => setShowParcelas(false)}
        />,
        document.body
      )}

      {/* Escolha: aplicar edição só neste mês ou daqui em diante (receitas fixas/parceladas) */}
      {pendingEdit && (() => {
        const original = receitas.find(x => x.id === editId);
        const tipo = original?.recorrencia === 'fixa' ? 'fixa' : 'parcelada';
        return createPortal(
          <div className="modal-ov z-[80]">
            <div className="absolute inset-0 bg-black/70" style={{ backdropFilter: 'blur(8px)' }} />
            <div className="relative card-premium p-6 w-full max-w-sm animate-scale-in" style={{ maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
              <h3 className="text-white font-bold text-base mb-2">Como deseja aplicar essas alterações?</h3>
              <p className="text-white/60 text-sm mb-4">
                Essa é uma receita {tipo} e você pode escolher entre aplicar essas alterações apenas para o mês selecionado ({MONTHS_LABEL[(editMes ?? lm) - 1].toLowerCase()}) ou dele em diante.
              </p>
              <div className="flex flex-col gap-2">
                <button onClick={() => finalizarSave(pendingEdit, 'mes')} className="btn-gold w-full text-center text-sm">
                  Apenas no mês selecionado
                </button>
                <button onClick={() => finalizarSave(pendingEdit, 'futuro')} className="btn-ghost w-full text-center text-sm">
                  Mês selecionado em diante
                </button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Modal confirmar recebimento */}
      {efetivId && createPortal(
        <div className="modal-ov z-[70]">
          <div className="absolute inset-0 bg-black/70" style={{ backdropFilter: 'blur(8px)' }} />
          <div className="relative card-premium p-6 w-full max-w-xs animate-scale-in" style={{ maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold mb-1">Confirmar recebimento</h3>
            <p className="text-white/40 text-xs mb-4">Informe a data e o valor recebido</p>
            <div className="mb-3">
              <label className="text-white/50 text-xs block mb-1.5">Data do recebimento</label>
              <input type="date" value={efDate} onChange={e => setEfDate(e.target.value)}
                className="input-premium [color-scheme:dark]" />
            </div>
            <div className="mb-4">
              <label className="text-white/50 text-xs block mb-1.5">Valor recebido (R$)</label>
              <input type="text" inputMode="decimal" value={efValor} onChange={e => setEfValor(e.target.value)}
                className="input-premium" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setEfetivId(null)} className="btn-ghost flex-1">Cancelar</button>
              <button onClick={confirmarEfetivar} className="btn-gold flex-1 text-center">Confirmar</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showCalc && (
        <CalculatorModal
          initialValue={form.valor ? parseInt(form.valor) / 100 : 0}
          onClose={() => setShowCalc(false)}
          onConfirm={(val) => { upd({ valor: Math.round(val * 100).toString() }); setShowCalc(false); }}
        />
      )}
    </div>
  );
}
