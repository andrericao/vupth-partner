// troca-de-perfil (PAR-14, DEC-437): quem e dono e profissional ve em qual perfil esta e como trocar.
// Quem tem um papel so nao ve nada: nao ha o que trocar.
export type Perfil = "dono" | "profissional";

export function temOsDoisPerfis(roles?: string[] | null): boolean {
  return !!roles?.includes("OWNER") && !!roles.includes("PROFESSIONAL");
}

/** Para onde o toque leva: sempre o outro perfil. */
export const TROCA: Record<Perfil, { rotulo: string; acessivel: string; rota: string }> = {
  dono: { rotulo: "Ver fila", acessivel: "Ver a sua fila de profissional", rota: "/(professional)/queue" },
  profissional: { rotulo: "Área do dono", acessivel: "Ir para a área do dono", rota: "/(owner)/dashboard" },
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
  return [mensagem, `Abre no seu perfil de ${perfil}.`].filter(Boolean).join("\n\n");
}
