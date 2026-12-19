import * as SecureStore from "expo-secure-store";
import { queryClient } from "@lib/queryClient";
import { limparCustos } from "@lib/custos";
import { limparUltimaFila } from "@lib/ultimaFila";
import { useAttendanceStore } from "@store/attendance.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { useIntervalStore } from "@store/interval.store";
import { useProfessionalStore } from "@store/professional.store";

/**
 * conferir-dados-ao-sair (Andre, 18/12): tudo o que e da conta e fica no aparelho, menos os tokens.
 * Roda ao sair e antes de guardar a conta que entra (a sessao pode ter caido sozinha, sem o "Sair").
 * As chaves do cache (saldo, foto, pagamentos) nao levam o usuario: sem isto a proxima conta veria os
 * dados da anterior. Ficam so as preferencias do aparelho (tema, fonte, avisos ja vistos).
 */
export async function limparDadosDaConta(): Promise<void> {
  // Primeiro os pedidos em voo: uma resposta atrasada nao regrava a fila.
  await queryClient.cancelQueries().catch(() => {});
  queryClient.clear();

  useEstablishmentStore.getState().reset();
  useProfessionalStore.getState().reset();
  useAttendanceStore.getState().reset();
  useIntervalStore.getState().reset();

  await Promise.all([
    limparUltimaFila(),
    limparCustos(),
    apagarNomeDoDono(),
  ]);
}

async function apagarNomeDoDono(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync("vupth_owner_name");
  } catch {
    // best-effort
  }
}
