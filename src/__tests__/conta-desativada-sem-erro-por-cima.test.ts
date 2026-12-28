import MockAdapter from "axios-mock-adapter";

import { api, getApiErrorMessage } from "@lib/api";
import { instalarDialogoNativo } from "@lib/alertNativo";
import { useAuthStore } from "@store/auth.store";
import { useDialogoStore } from "@store/dialogo.store";

jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

// Xiaomi, etapa 13.41 (28/12): "So consultar", tocar em Abrir estabelecimento. O
// "Reativar" abria e o "Erro" da propria tela aparecia por cima dele.
describe("conta desativada: so o Reativar, sem o Erro por cima", () => {
  const mock = new MockAdapter(api);
  const alvo = { alert: jest.fn() };
  instalarDialogoNativo({ plataforma: "android", alvo: alvo as any, hostMontado: () => true });

  beforeEach(() => {
    mock.reset();
    useDialogoStore.getState().fechar();
    useAuthStore.setState({ contaDesativada: true, avisoDeReativar: null });
  });
  afterAll(() => mock.restore());

  const tocar = async (code: string, onPress?: () => void) => {
    mock.onPatch("/loja").reply(403, { code });
    await api.patch("/loja").catch((e) =>
      alvo.alert("Erro", getApiErrorMessage(e, "Não foi possível."), onPress ? [{ text: "OK", onPress }] : undefined)
    );
    await Promise.resolve();
  };

  it("o 403 da conta desativada abre o Reativar e nenhum aviso; quem esperava o OK segue", async () => {
    const seguir = jest.fn();
    await tocar("ACCOUNT_DEACTIVATED", seguir);
    expect(useAuthStore.getState().avisoDeReativar).toBe("bloqueado");
    expect(useDialogoStore.getState().atual).toBeNull();
    expect(seguir).toHaveBeenCalledTimes(1);
  });

  it("os outros erros seguem aparecendo", async () => {
    await tocar("ACCESS_DENIED");
    expect(useAuthStore.getState().avisoDeReativar).toBeNull();
    expect(useDialogoStore.getState().atual?.titulo).toBe("Erro");
  });
});
