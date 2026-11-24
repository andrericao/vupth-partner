import { create } from "zustand";

// A CORTINA DE ENTRADA (motion da abertura, 23/11): uma folha da cor da marca sobe,
// cobre a abertura e continua subindo ate sair, revelando o app de baixo para cima —
// como uma cortina passando na frente da tela.
//
// Quem manda cobrir e a tela de abertura (app/index.tsx), que sabe quando o portao de
// readiness abriu e para onde navegar. A cortina mora no layout raiz, ACIMA do Slot:
// e o que permite ela sobreviver a troca de rota — a navegacao acontece com a tela
// coberta, e o circulo so entao se abre para revelar a tela de verdade.
export type AlvoDaCortina = {
  /** Rota que entra por baixo da cortina. */
  rota: string;
};

type Estado = {
  alvo: AlvoDaCortina | null;
  cobrir: (alvo: AlvoDaCortina) => void;
  encerrar: () => void;
};

export const useCortinaStore = create<Estado>((set) => ({
  alvo: null,
  cobrir: (alvo) => set({ alvo }),
  encerrar: () => set({ alvo: null }),
}));
