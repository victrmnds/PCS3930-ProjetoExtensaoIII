// Atalhos para os tipos gerados em database.ts (que é sobrescrito por
// `npm run db:types` e não deve ser editado à mão).

import type { Database } from './database';

type Public = Database['public'];

export type { Database };
export type Tabela<T extends keyof Public['Tables']> = Public['Tables'][T]['Row'];
export type NovaLinha<T extends keyof Public['Tables']> = Public['Tables'][T]['Insert'];
export type Enum<T extends keyof Public['Enums']> = Public['Enums'][T];
