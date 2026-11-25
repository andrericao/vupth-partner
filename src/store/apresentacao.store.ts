import { create } from "zustand";
import * as SecureStore from "expo-secure-store";

// Se a pessoa JA viu a apresentacao de primeira abertura (app/(auth)/apresentacao).
//
// Fica separado do resto porque e o unico "ja vi" do app: some depois da
// primeira vez e nunca mais volta. E o "restored" existe para o app nao decidir
// a rota antes do SecureStore responder — sem ele, uma abertura lenta mostraria
// a apresentacao para quem ja tinha visto.
const CHAVE = "vupth_parceiro_apresentacao_vista";

interface Estado {
  vista: boolean;
  /** false ate o SecureStore responder. */
  restored: boolean;
  marcarVista: () => Promise<void>;
  restaurar: () => Promise<void>;
}

export const useApresentacaoStore = create<Estado>((set) => ({
  vista: false,
  restored: false,

  marcarVista: async () => {
    set({ vista: true });
    try {
      await SecureStore.setItemAsync(CHAVE, "1");
    } catch {}
  },

  restaurar: async () => {
    try {
      const lido = await SecureStore.getItemAsync(CHAVE);
      set({ vista: lido === "1", restored: true });
    } catch {
      // Falha ao ler nao pode prender ninguem numa apresentacao eterna: segue
      // como "ja viu" em vez de repetir a tela a cada abertura.
      set({ vista: true, restored: true });
    }
  },
}));
