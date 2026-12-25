type AoVivo = {
  id: string;
  name: string;
  specialty?: string | null;
  queue_count: number;
  estimated_wait_minutes: number;
};
type DoPeriodo = { id: string; name: string; revenue: number; attendances: number; netRevenue?: number | null };

export type LinhaPorProfissional = {
  id: string;
  name: string;
  specialty: string | null;
  revenue: number;
  attendances: number;
  netRevenue: number | null;
  /** null = atendeu no periodo, mas nao esta na fila da loja agora (saiu, ou ficou sem servico). */
  fila: { naFila: number; esperaMin: number } | null;
};

/**
 * "Por profissional" do relatorio do dono (relatorio-esconde-quem-saiu, DEC-488): quem esta na loja
 * agora e, depois, quem atendeu no periodo e nao esta mais. Sem o segundo grupo a soma das linhas
 * nao fechava com a Receita.
 */
export function linhasPorProfissional(aoVivo: AoVivo[], doPeriodo: DoPeriodo[]): LinhaPorProfissional[] {
  const porId = new Map(doPeriodo.map((p) => [p.id, p]));
  const agora = new Set(aoVivo.map((p) => p.id));
  const linha = (p: { id: string; name: string }, specialty: string | null, fila: LinhaPorProfissional["fila"]) => {
    const r = porId.get(p.id);
    return {
      id: p.id,
      name: p.name,
      specialty,
      revenue: r?.revenue ?? 0,
      attendances: r?.attendances ?? 0,
      netRevenue: r?.netRevenue ?? null,
      fila,
    };
  };
  return [
    ...aoVivo.map((p) =>
      linha(p, p.specialty ?? null, { naFila: p.queue_count, esperaMin: p.estimated_wait_minutes })
    ),
    ...doPeriodo.filter((p) => !agora.has(p.id)).map((p) => linha(p, null, null)),
  ];
}
