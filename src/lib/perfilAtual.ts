// troca-de-perfil (PAR-14, DEC-437; PAR-30, DEC-516): quem e dono e profissional ve em qual perfil
// esta e troca pelo rodape. Quem tem um papel so nao ve nada: nao ha o que trocar.
export type Perfil = "dono" | "profissional";

export function temOsDoisPerfis(roles?: string[] | null): boolean {
  return !!roles?.includes("OWNER") && !!roles.includes("PROFESSIONAL");
}

/** Como o app chama cada perfil para a pessoa (DEC-516). */
export const NOME_DO_PERFIL: Record<Perfil, string> = { dono: "proprietário", profissional: "profissional" };

/** Para onde a troca leva: sempre o outro perfil. */
export const TROCA: Record<Perfil, { para: Perfil; rota: string }> = {
  dono: { para: "profissional", rota: "/(professional)/queue" },
  profissional: { para: "dono", rota: "/(owner)/dashboard" },
};

/** O perfil da tela que o aviso abre; null quando a rota nao e de um dos dois. */
export function perfilDaRota(rota?: string | null): Perfil | null {
  if (rota?.startsWith("/(professional)/")) return "profissional";
  if (rota?.startsWith("/(owner)/")) return "dono";
  return null;
}

/** O texto do aviso, dizendo em qual perfil ele abre (so para quem tem os dois). */
export function mensagemComPerfil(mensagem: string, rota: string, roles?: string[] | null): string {
  const perfil = perfilDaRota(rota);
  if (!perfil || !temOsDoisPerfis(roles)) return mensagem;
  return [mensagem, `Abre no seu perfil de ${NOME_DO_PERFIL[perfil]}.`].filter(Boolean).join("\n\n");
}

/** Embaixo de "Ver minha fila como profissional"; null enquanto nao se sabe quantos esperam. */
export function esperandoPorVoce(quantos?: number | null): string | null {
  if (quantos == null) return null;
  if (quantos === 0) return "Ninguém esperando por você";
  return `${quantos} ${quantos === 1 ? "cliente" : "clientes"} esperando por você`;
}
