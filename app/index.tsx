import { useEffect, useState, useCallback } from "react";
import { ServerWarmup } from "@components/ServerWarmup";
import { useAuthStore } from "@store/auth.store";
import { getEntryRoute } from "@lib/routing";
import { useApresentacaoStore } from "@store/apresentacao.store";
import { waitForBackend } from "@lib/readiness";
import { ambienteDaApiConfere } from "@lib/ambienteDaApi";
import { useCortinaStore } from "@store/cortina.store";

type WarmupPhase = "warming" | "failed" | "ready";

export default function RootIndex() {
  const isLoading = useAuthStore((s) => s.isLoading);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);

  // Portao de cold start: so liberamos login/cadastro depois que o backend
  // responde readiness UP (ver src/lib/readiness.ts + CLAUDE.md / PRD_BACKEND 18c).
  const [phase, setPhase] = useState<WarmupPhase>("warming");

  const warmUp = useCallback(async () => {
    setPhase("warming");
    // Sem minimo de splash (abertura-sem-piscar, 18/10): o minimo de 3,4 s era
    // espera inventada, mesmo com o servidor quente. O unico tempo fixo e a
    // varredura de entrada do V (0,6 s), que o ServerWarmup espera por conta propria.
    const ok = await waitForBackend();
    // F20 (DEC-184): o build de producao nao segue se a API disser staging.
    const ambienteOk = ok && (await ambienteDaApiConfere());
    setPhase(ambienteOk ? "ready" : "failed");
  }, []);

  useEffect(() => {
    // portao de readiness on-mount; setPhase e o efeito desejado.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    warmUp();
  }, [warmUp]);

  // Tokens locais (SecureStore) carregam em paralelo; nao dependem do backend.
  useEffect(() => {
    useAuthStore.getState().loadStoredTokens();
  }, []);

  // O "ja viu a apresentacao" tambem: quem chega pela primeira vez ve a
  // introducao antes da escolha de papel (ver getEntryRoute).
  useEffect(() => {
    void useApresentacaoStore.getState().restaurar();
  }, []);

  const cobrir = useCortinaStore((s) => s.cobrir);
  // "Pronto" espera tambem o token local (SecureStore): sem isso a abertura sairia e
  // sobraria um <Loading /> por cima da Home.
  const pronto = phase === "ready" && !isLoading;

  // A cortina (no layout raiz) cobre a tela, navega por baixo e sobe revelando o app.
  // Ver src/components/CortinaDeMarca.tsx.
  const aoSair = useCallback(() => {
    const roles = user?.roles ?? [];
    cobrir({
      rota: getEntryRoute({
        isAuthenticated,
        roles,
        apresentacaoVista: useApresentacaoStore.getState().vista,
      }),
    });
  }, [cobrir, isAuthenticated, user]);

  if (phase === "failed") return <ServerWarmup failed onRetry={warmUp} />;
  return <ServerWarmup pronto={pronto} onSaiu={aoSair} />;
}
