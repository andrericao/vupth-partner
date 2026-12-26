import { useEffect, useState } from "react";

/** A hora, refeita de tempos em tempos: para contas de "quanto falta". */
export function useAgora(aCadaMs = 5_000): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), aCadaMs);
    return () => clearInterval(t);
  }, [aCadaMs]);
  return agora;
}
