// Versão web do banco local: guarda só em memória, enquanto a aba está aberta.
// O expo-sqlite na web exige configuração extra do servidor (cabeçalhos COOP/COEP)
// que afetaria o app inteiro, e o idoso usa o app no celular. Mesmas funções de
// banco-local.ts.

import type { StatusDose } from '@/domain/doses';
import type { ConfirmacaoNaFila, DoseDoServidor, DoseGuardada, MudancaDoLembrete } from '@/lib/tipos-locais';

const doses = new Map<string, Omit<DoseGuardada, 'confirmadoEmLocal'>>();
const fila = new Map<string, ConfirmacaoNaFila>();

function comFila(d: Omit<DoseGuardada, 'confirmadoEmLocal'>): DoseGuardada {
  return { ...d, confirmadoEmLocal: fila.get(d.id)?.confirmadoEm ?? null };
}

export async function listarDoses(idosoId: string): Promise<DoseGuardada[]> {
  return [...doses.values()]
    .filter((d) => d.idosoId === idosoId)
    .sort((a, b) => a.previstoPara.getTime() - b.previstoPara.getTime())
    .map(comFila);
}

export async function obterDose(doseId: string): Promise<DoseGuardada | null> {
  const d = doses.get(doseId);
  return d ? comFila(d) : null;
}

const ABERTA: readonly StatusDose[] = ['pendente', 'atrasada'];

export async function salvarDosesDoServidor(idosoId: string, vindas: DoseDoServidor[], de: Date, ate: Date) {
  for (const d of vindas) {
    const atual = doses.get(d.id);
    const manterLocal = atual?.alteradaNoAparelho && ABERTA.includes(d.status);
    doses.set(
      d.id,
      manterLocal && atual
        ? {
            ...d,
            status: atual.status,
            etapaAtual: atual.etapaAtual,
            adiamentos: atual.adiamentos,
            adiadoAte: atual.adiadoAte,
            alteradaNoAparelho: true,
          }
        : { ...d, alteradaNoAparelho: false },
    );
  }
  const ids = new Set(vindas.map((d) => d.id));
  for (const d of [...doses.values()]) {
    if (d.idosoId !== idosoId || fila.has(d.id)) continue;
    const naJanela = d.previstoPara >= de && d.previstoPara < ate;
    if (d.previstoPara < de || (naJanela && !ids.has(d.id))) doses.delete(d.id);
  }
}

export async function gravarMudancaDoLembrete(doseId: string, mudanca: Partial<MudancaDoLembrete>) {
  const atual = doses.get(doseId);
  if (atual) doses.set(doseId, { ...atual, ...mudanca, alteradaNoAparelho: true });
}

export async function listarDosesAlteradas(idosoId: string): Promise<DoseGuardada[]> {
  return (await listarDoses(idosoId)).filter((d) => d.alteradaNoAparelho);
}

export async function marcarMudancaEnviada(dose: DoseGuardada) {
  const atual = doses.get(dose.id);
  if (
    atual &&
    atual.status === dose.status &&
    atual.etapaAtual === dose.etapaAtual &&
    atual.adiamentos === dose.adiamentos &&
    atual.adiadoAte?.getTime() === dose.adiadoAte?.getTime()
  ) {
    doses.set(dose.id, { ...atual, alteradaNoAparelho: false });
  }
}

export async function enfileirarConfirmacao(
  item: Pick<ConfirmacaoNaFila, 'doseId' | 'idosoId' | 'fotoUri' | 'confirmadoEm'>,
) {
  if (fila.has(item.doseId)) return false;
  fila.set(item.doseId, { ...item, tentativas: 0, fotoEnviada: false });
  return true;
}

export async function listarFila(idosoId: string): Promise<ConfirmacaoNaFila[]> {
  return [...fila.values()].filter((i) => i.idosoId === idosoId);
}

export async function marcarFotoEnviada(doseId: string) {
  const item = fila.get(doseId);
  if (item) fila.set(doseId, { ...item, fotoEnviada: true });
}

export async function registrarTentativa(doseId: string) {
  const item = fila.get(doseId);
  if (item) fila.set(doseId, { ...item, tentativas: item.tentativas + 1 });
}

export async function concluirConfirmacao(doseId: string, statusNoServidor: StatusDose) {
  fila.delete(doseId);
  const atual = doses.get(doseId);
  if (atual) doses.set(doseId, { ...atual, status: statusNoServidor, alteradaNoAparelho: false });
}

export async function limparBancoLocal(tambemFila: boolean) {
  doses.clear();
  if (tambemFila) fila.clear();
}
