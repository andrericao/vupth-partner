import { useEffect, useRef } from "react";

import { medir } from "@lib/medicao";
import { perfilDaMedicao } from "@lib/passosDaMedicao";
import { useAuthStore } from "@store/auth.store";

/** `abriu_o_app`: uma vez por abertura, e so com a pessoa logada (DEC-510). */
export function useMedirAberturaDoApp(): void {
  const papeis = useAuthStore((s) => (s.isAuthenticated ? s.user?.roles : undefined));
  const mediu = useRef(false);
  useEffect(() => {
    if (!papeis || mediu.current) return;
    mediu.current = true;
    void medir("abriu_o_app", { perfil: perfilDaMedicao(papeis) });
  }, [papeis]);
}
