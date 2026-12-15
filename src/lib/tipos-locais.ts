// Tipos do que fica guardado no aparelho (RNF03, RNF04). Usados pelas duas
// versões do banco local: banco-local.ts (SQLite) e banco-local.web.ts (memória).

import type { DoseLembrete, ItemDaFila } from '@/domain/lembretes';

/** Uma dose da janela de 48 h, com o que as telas e os lembretes precisam mostrar. */
export type DoseGuardada = DoseLembrete & {
  idosoId: string;
  remedioId: string;
  nome: string;
  dosagem: string;
  /** Caminho da foto do remédio no bucket "fotos" (caminhoFoto.remedio). */
  fotoRemedioPath: string | null;
  /** Há um "Daqui a pouco" ou uma mudança de etapa que ainda não chegou ao servidor. */
  alteradaNoAparelho: boolean;
};

/** Dose como vem do servidor, antes de juntar com o que só existe no aparelho. */
export type DoseDoServidor = Omit<DoseGuardada, 'confirmadoEmLocal' | 'alteradaNoAparelho'>;

/** Confirmação feita no aparelho e ainda não enviada (RNF04). A chave é a dose. */
export type ConfirmacaoNaFila = ItemDaFila & {
  idosoId: string;
  /** Foto guardada no aparelho até o envio. */
  fotoUri: string;
  fotoEnviada: boolean;
};

export type MudancaDoLembrete = Pick<DoseGuardada, 'status' | 'etapaAtual' | 'adiamentos' | 'adiadoAte'>;
