// Funções ainda em teste, liberadas só para a conta do dono. Isto esconde a tela, não é controle
// de acesso (os dados de cada conta continuam protegidos no banco). Guarda um hash, não o e-mail.
const DONO = '7d64f4dd801664c0';

function hash(s) {
  let h = 0xcbf29ce484222325n;
  for (const c of s) { h ^= BigInt(c.codePointAt(0)); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
  return h.toString(16);
}

export const ehDono = (user) => !!user?.email && hash(user.email.trim().toLowerCase()) === DONO;
