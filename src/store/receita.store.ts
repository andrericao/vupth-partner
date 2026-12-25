import { create } from "zustand";
import { PERIODO_PADRAO, type Periodo } from "@lib/saldo";

// receita-do-periodo (DEC-478): um periodo so para o cartao de Relatorios e as telas Receita do
// período, Serviços e Bonificação, para o numero ser o mesmo la dentro. So na memoria: a cada
// abertura do app volta ao padrao.
type ReceitaState = { periodo: Periodo; trocar: (periodo: Periodo) => void };

export const useReceitaStore = create<ReceitaState>((set) => ({
  periodo: PERIODO_PADRAO,
  trocar: (periodo) => set({ periodo }),
}));
