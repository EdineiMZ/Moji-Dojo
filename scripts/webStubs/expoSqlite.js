// Troca do expo-sqlite no build web/desktop (o wasm do wa-sqlite não vem no pacote e o web do expo-sqlite é alpha).
// O banco de frases ganha um adapter próprio na etapa do banco; até lá, a tela de frases mostra o aviso de indisponível.
const unavailable = () => {
  throw new Error('expo-sqlite não está disponível no build web');
};

module.exports = {
  __esModule: true,
  SQLiteProvider: () => null,
  useSQLiteContext: unavailable,
  openDatabaseAsync: unavailable,
  openDatabaseSync: unavailable,
};
