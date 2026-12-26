import { useQuery } from "@tanstack/react-query";
import { api } from "@lib/api";
import { useAuthStore } from "@store/auth.store";

// Chaves de recurso do Painel (Recursos): GET /features/me devolve as ligadas para a conta.
// encaixe-tela-do-profissional (PAR-8, DEC-190): a chave "encaixe" liga o encaixe; desligada
// (ou sem resposta), nada do encaixe aparece e o app nem pede a lista ao servidor.

export const CHAVE_DO_ENCAIXE = "encaixe";
/** codigo-de-inicio (DEC-375): vem quando o André liga a obrigatoriedade; sem ela, nada de codigo. */
export const CHAVE_DO_CODIGO_DE_INICIO = "codigo_de_inicio";
/** deixar-agindo (DEC-539): desligada, o serviço tem um tempo só, como sempre. */
export const CHAVE_DO_DEIXAR_AGINDO = "deixar_agindo";

/** As chaves ligadas para quem esta logado. Falhou: nenhuma (o recurso fica escondido). */
export async function recursosLigados(): Promise<string[]> {
  try {
    const { data } = await api.get<{ enabled?: string[] }>("/features/me");
    return Array.isArray(data?.enabled) ? data.enabled : [];
  } catch {
    return [];
  }
}

/** A chave esta ligada para esta conta? Cache de 5 min; o mesmo em todas as telas. */
export function useRecurso(chave: string): boolean {
  const logado = useAuthStore((s) => s.isAuthenticated);
  const { data } = useQuery({
    queryKey: ["features-me"],
    queryFn: recursosLigados,
    enabled: logado,
    staleTime: 5 * 60 * 1000,
  });
  return !!data?.includes(chave);
}
