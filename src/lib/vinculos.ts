// Solicitacoes de vinculo que ESPERAM O DONO. Ver o teste para o porque de
// contar so REQUEST: o convite (INVITATION) pendente espera o profissional.
export type VinculoResumo = { type: string; status: string };

export function solicitacoesPendentes(lista: VinculoResumo[] | null | undefined): number {
  if (!Array.isArray(lista)) return 0;
  return lista.filter((v) => v.type === "REQUEST" && v.status === "PENDING").length;
}

type VinculoResolvido = { status: string; resolvedAt?: string | null; createdAt?: string | null };

/**
 * O historico do dono (historico-de-vinculo, BAK 7e3e21b): com ?status=ALL a
 * API manda tambem os resolvidos, com `resolvedAt`. Sem os PENDING, do mais
 * recente para o mais antigo; backend sem `resolvedAt` cai no `createdAt`.
 */
export function historicoDeVinculos<T extends VinculoResolvido>(lista: T[] | null | undefined): T[] {
  if (!Array.isArray(lista)) return [];
  const quando = (v: T) => v.resolvedAt ?? v.createdAt ?? "";
  return lista
    .filter((v) => v.status !== "PENDING")
    .sort((a, b) => quando(b).localeCompare(quando(a)));
}

/**
 * "05/10" — o dia em que o vinculo foi resolvido; vazio sem data valida.
 * DEC-274 (hora-em-utc): com fuso explicito ("...Z" ou "-03:00") o dia e o do fuso de quem ve
 * (as 22h de Brasilia o UTC ja esta no dia seguinte). Sem fuso (Backend antigo), o dia do texto.
 */
export function diaDoVinculo(iso: string | null | undefined): string {
  const m = /^\d{4}-(\d{2})-(\d{2})(T[^Z+-]*(Z|[+-]\d{2}:?\d{2}))?/.exec(iso ?? "");
  if (!m) return "";
  if (m[4]) {
    const d = new Date(iso as string);
    if (!isNaN(d.getTime())) {
      return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    }
  }
  return `${m[2]}/${m[1]}`;
}
