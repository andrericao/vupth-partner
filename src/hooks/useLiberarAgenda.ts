import { Alert } from "react-native";
import { getApiErrorMessage } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { useProfessionalStore } from "@store/professional.store";

/**
 * "Liberar agenda" de quem trabalha só com agenda (DEC-458 e 473). null = trabalha com fila, ou o
 * Backend ainda não manda o campo: aí vale o interruptor da fila.
 */
export function useLiberarAgenda(): { liberada: boolean; alternar: () => Promise<void> } | null {
  const modo = useProfessionalStore((s) => s.professional?.operation_mode);
  const liberada = useProfessionalStore((s) => s.professional?.accepting_appointments ?? null);
  const mudar = useProfessionalStore((s) => s.setAcceptingAppointments);
  if (modo !== "AGENDA_ONLY" || liberada === null) return null;

  const alternar = async () => {
    if (liberada) {
      const ok = await confirmar({
        titulo: "Fechar agenda",
        mensagem: "Ninguém novo agenda direto; quem já agendou continua.",
        confirmar: "Fechar",
        tipo: "atencao",
      });
      if (!ok) return;
    }
    try {
      await mudar(!liberada);
    } catch (error) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível atualizar a agenda."));
    }
  };
  return { liberada, alternar };
}
