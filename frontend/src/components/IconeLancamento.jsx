import React from 'react';
import {
  Home, UtensilsCrossed, Car, HeartPulse, GraduationCap, Clapperboard, CreditCard, Landmark, Receipt,
  Users, Zap, Banknote, Briefcase, TrendingUp, Wallet, ShoppingBag, Gift, Check, Clock, Fuel,
} from 'lucide-react';
import { normalizar } from '../lib/categorias';

// Ícone da categoria (em vez de setas coloridas). Estilo de app de banco: círculo neutro com o
// ícone do assunto e um selinho pequeno só quando há um estado a mostrar (pago/recebido, vencido).
const REGRAS = [
  [/moradia|aluguel|condominio|casa|imovel/, Home],
  [/aliment|mercado|super|restaur|comida|lanche|padaria|ifood/, UtensilsCrossed],
  [/combust|posto|gasolina/, Fuel],
  [/transporte|carro|uber|veicul|moto|onibus/, Car],
  [/saude|farmacia|medic|plano de saude|academia/, HeartPulse],
  [/educa|curso|escola|faculdade|ingles/, GraduationCap],
  [/lazer|cinema|stream|viagem|assinatura|netflix|spotify/, Clapperboard],
  [/cartao|fatura/, CreditCard],
  [/emprestimo|financiamento|banco|divida/, Landmark],
  [/imposto|taxa|tribut|ipva|iptu/, Receipt],
  [/familia|filho|pet/, Users],
  [/conta|servico|luz|energia|agua|internet|telefone|celular/, Zap],
  [/salario|pagamento|renda/, Banknote],
  [/freela|negocio|empresa|servicos prestados|comissao/, Briefcase],
  [/invest|rendimento|dividendo|juros/, TrendingUp],
  [/presente|doac|bonus|premio|reembolso/, Gift],
  [/compra|loja|vestuario|roupa/, ShoppingBag],
];

export function iconeDaCategoria(...textos) {
  const alvo = normalizar(textos.filter(Boolean).join(' '));
  for (const [re, Icone] of REGRAS) if (re.test(alvo)) return Icone;
  return Wallet;
}

// estado: 'pago' (pago/recebido) | 'vencida' | undefined (em aberto)
export default function IconeLancamento({ categoria, nome, estado, tamanho = 40, className = '' }) {
  const Icone = iconeDaCategoria(categoria, nome);
  const px = Math.round(tamanho * 0.5);
  const selo = Math.max(14, Math.round(tamanho * 0.4));
  return (
    <span className={`ic-lanc relative inline-flex flex-shrink-0 items-center justify-center rounded-full ${className}`}
      style={{ width: tamanho, height: tamanho }} aria-hidden="true">
      <Icone size={px} strokeWidth={1.9} />
      {estado === 'pago' && (
        <span className="ic-lanc-selo ic-lanc-selo--ok absolute flex items-center justify-center rounded-full" style={{ width: selo, height: selo, right: -2, bottom: -2 }}>
          <Check size={Math.round(selo * 0.68)} strokeWidth={3.2} />
        </span>
      )}
      {estado === 'vencida' && (
        <span className="ic-lanc-selo ic-lanc-selo--atraso absolute flex items-center justify-center rounded-full" style={{ width: selo, height: selo, right: -2, bottom: -2 }}>
          <Clock size={Math.round(selo * 0.68)} strokeWidth={3} />
        </span>
      )}
    </span>
  );
}
