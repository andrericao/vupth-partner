type Updates = {
  runtimeVersion?: string | null;
  channel?: string | null;
  updateId?: string | null;
  createdAt?: Date | null;
};

// data-no-formato-brasileiro (28/11): sem locale, o aparelho em ingles mostrava mm/dd/aaaa.
// Sempre dd/mm/aaaa e a hora de Brasilia, qualquer que seja o idioma ou o fuso do aparelho.
const FORMATO = { timeZone: "America/Sao_Paulo" } as const;
const quando = (d: Date) => `${d.toLocaleDateString("pt-BR", FORMATO)} ${d.toLocaleTimeString("pt-BR", FORMATO)}`;

/**
 * A linha da versao na tela Sistema. No aparelho: runtime, canal e o OTA
 * aplicado (id + data/hora de publicacao). Na web o expo-updates nao tem nada
 * disso — vale a versao do app.json e a data/hora do build (Andre, 26/09).
 */
export function linhaDaVersao(a: {
  plataforma: string;
  versaoApp?: string | null;
  updates: Updates;
  /** ISO carimbado pelo build:web (EXPO_PUBLIC_BUILD_TIME). */
  dataDoBuild?: string | null;
  /** Commit carimbado pelo app.config.js (o mesmo que a bateria confere). */
  commit?: string | null;
}): string {
  if (a.plataforma === "web") {
    const data = a.dataDoBuild ? new Date(a.dataDoBuild) : null;
    const partes = [a.versaoApp, "web", data && !isNaN(data.getTime()) ? quando(data) : null, a.commit];
    return partes.filter(Boolean).join(" · ");
  }
  const u = a.updates;
  const ota = u.updateId
    ? `OTA ${u.updateId.slice(0, 8)}${u.createdAt ? ` · ${quando(u.createdAt)}` : ""}`
    : "bundle embutido (nenhum OTA aplicado)";
  return [u.runtimeVersion, u.channel, ota, a.commit].filter(Boolean).join(" · ");
}
