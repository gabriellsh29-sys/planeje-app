// Paleta única do app: o verde da marca em variações + um teal e um cinza para dar separação.
// Usada em gráficos, ranking, PDF e metas, para as cores "conversarem" entre si.
// Ordem pensada para fatias vizinhas de uma rosca ficarem distinguíveis (escuro / claro / teal alternados).
export const PALETA_VERDE = ['#22c55e', '#0f766e', '#86efac', '#15803d', '#5eead4', '#4d7c0f', '#bbf7d0', '#64748b'];

// Estados (semântica, não decoração): sucesso verde, atenção âmbar suave, perigo rosa suave.
export const COR_OK = '#22c55e';
export const COR_ATENCAO = '#fbbf24';
export const COR_PERIGO = '#fb7185';

// Escolha de cor das metas: tons calmos do mesmo nível de saturação.
export const CORES_META = ['#22c55e', '#14b8a6', '#38bdf8', '#818cf8', '#c084fc', '#fb7185', '#fbbf24', '#94a3b8'];

export const corDaFatia = (i) => PALETA_VERDE[i % PALETA_VERDE.length];
