import { Alert } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getApiErrorMessage } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { useProfessionalStore } from "@store/professional.store";

const ROTA = "/professional/me/hours/today";
type Hoje = { agenda_released?: boolean };

/**
 * toggle-agenda-do-dia (DEC-583): "Agenda liberada" de quem trabalha so com agenda. Desligar fecha so o dia
 * de hoje, so para clientes novos; amanha volta ao que a semana diz. `null` = trabalha com fila, e vale o
 * interruptor dela (DEC-585). `liberada: null` = nada a mostrar: esta Fora, ou o servidor nao respondeu.
 */
export function useAgendaLiberada(): { liberada: boolean | null; alternar: () => Promise<void> } | null {
  const cliente = useQueryClient();
  const eu = useProfessionalStore((s) => s.professional);
  const soAgenda = eu?.operation_mode === "AGENDA_ONLY";
  const emCena = eu?.work_status === "WORKING" || eu?.work_status === "ON_BREAK";
  // O status entra na chave: abrir a loja muda a resposta.
  const chave = ["agenda-de-hoje", eu?.id, eu?.work_status];
  const { data } = useQuery({
    queryKey: chave,
    queryFn: async () => (await api.get<Hoje>(ROTA)).data ?? {},
    enabled: soAgenda && emCena,
  });
  if (!soAgenda) return null;
  const liberada = emCena ? (data?.agenda_released ?? null) : null;

  const alternar = async () => {
    if (liberada) {
      const ok = await confirmar({
        titulo: "Fechar agenda de hoje",
        mensagem: "Ninguém novo agenda para hoje; quem já agendou continua.",
        confirmar: "Fechar",
        tipo: "atencao",
      });
      if (!ok) return;
    }
    try {
      const { data: nova } = await api.patch<Hoje>(ROTA, { agenda_released: !liberada });
      cliente.setQueryData(chave, nova);
    } catch (error) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível atualizar a agenda."));
    }
  };
  return { liberada, alternar };
}
