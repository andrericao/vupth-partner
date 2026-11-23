import { create } from "zustand";

// A CORTINA DE ENTRADA (motion da abertura, 23/11): um circulo da cor da marca nasce
// no V da abertura, cobre a tela e volta para o mesmo ponto revelando o app. E o mesmo
// movimento da referencia do Laboratorio (o circulo nasce e morre no botao que foi
// tocado) aplicado ao V.
//
// Quem manda cobrir e a tela de abertura (app/index.tsx), que sabe quando o portao de
// readiness abriu e para onde navegar. A cortina mora no layout raiz, ACIMA do Slot:
// e o que permite ela sobreviver a troca de rota — a navegacao acontece com a tela
// coberta, e o circulo so entao se abre para revelar a tela de verdade.
export type AlvoDaCortina = {
  /** Centro do V, em coordenadas da janela: o circulo nasce (e morre) aqui. */
  x: number;
  y: number;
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
