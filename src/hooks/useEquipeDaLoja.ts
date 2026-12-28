import { useQuery } from "@tanstack/react-query";
import { api } from "@lib/api";

/**
 * Todos os vinculados à loja, também quem ainda não cadastrou serviço: a rota da fila
 * (professionals-with-queue) esconde essa pessoa.
 */
export function useEquipeDaLoja(establishmentId: string | null) {
  return useQuery({
    queryKey: ["equipe-da-loja", establishmentId],
    queryFn: async () => {
      const { data } = await api.get<{ id: string; name: string }[]>(`/establishment/${establishmentId}/professionals`);
      return data;
    },
    enabled: !!establishmentId,
  });
}
