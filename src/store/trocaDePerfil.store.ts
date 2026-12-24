import { create } from "zustand";
import { router } from "expo-router";
import { TROCA, type Perfil } from "@lib/perfilAtual";

type TrocaDePerfilState = {
  /** O perfil em que a pessoa acabou de entrar: acende o aviso curto; null apaga. */
  recemTrocado: Perfil | null;
  apagar: () => void;
};

export const useTrocaDePerfilStore = create<TrocaDePerfilState>((set) => ({
  recemTrocado: null,
  apagar: () => set({ recemTrocado: null }),
}));

/** Vai para o outro perfil, com um toque so (DEC-516). */
export function trocarDePerfil(atual: Perfil) {
  const { para, rota } = TROCA[atual];
  useTrocaDePerfilStore.setState({ recemTrocado: para });
  // replace: o voltar do Android nao devolve ao outro perfil sem a pessoa ver.
  router.replace(rota as any);
}
