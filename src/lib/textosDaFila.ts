/** Título e vazio da Fila: quem trabalha só com agenda vê os agendados de hoje (mockup de dia fechado). */
export function textosDaFila(soAgenda: boolean, quantos: number): { titulo: string; vazio: string } {
  const titulo = soAgenda ? "Agendados de hoje" : "Lista de Espera";
  return {
    titulo: quantos > 0 ? `${titulo} (${quantos})` : titulo,
    vazio: soAgenda ? "Ninguém agendado" : "Nenhum cliente na fila",
  };
}
