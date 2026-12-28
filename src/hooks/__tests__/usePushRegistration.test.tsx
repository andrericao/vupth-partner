import { Alert } from "react-native";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";

import { api } from "@lib/api";
import { _zerarToques, irParaODestino } from "@lib/destinoDoAviso";
import { queryClient } from "@lib/queryClient";
import { useAuthStore } from "@store/auth.store";
import { useProfessionalStore } from "@store/professional.store";
import { useUiStore } from "@store/ui.store";
import { useWsDiagnosticsStore } from "@store/wsDiagnostics.store";
import { PUSH_TOKEN_KEY, tratarToqueNoPush, usePushRegistration } from "../usePushRegistration";

// recursos-sem-teste (DEC-592): os botoes da notificacao e o registro do aparelho. A decisao em si
// (qual rota do servidor) esta em pushDecisao.test.ts; aqui, o toque que a dispara.
jest.mock("expo-device", () => ({ isDevice: true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  registerTaskAsync: jest.fn(async () => null),
  dismissNotificationAsync: jest.fn(async () => undefined),
  addNotificationReceivedListener: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(),
  getLastNotificationResponseAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
}));
jest.mock("@lib/pushBackground", () => ({ definirTarefaDoPush: () => true, TAREFA_DO_PUSH: "TAREFA" }));
jest.mock("@lib/destinoDoAviso", () => ({ ...jest.requireActual("@lib/destinoDoAviso"), irParaODestino: jest.fn() }));
jest.mock("@lib/medicao", () => ({ medir: jest.fn() }));
jest.mock("@lib/api", () => ({
  API_ENV: "test",
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));

const nativo = Notifications as unknown as Record<string, jest.Mock>;
const rede = api as unknown as Record<"post" | "patch", jest.Mock>;
const ir = irParaODestino as jest.Mock;
const iniciais = [useProfessionalStore.getState(), useUiStore.getState(), useAuthStore.getState()] as const;
const mudarStatus = jest.fn();
const mostrarFechamento = jest.fn();
let alerta: jest.SpyInstance;
let serie = 0;

const toque = (acao: string, data: object, id = `n${++serie}`) => ({
  actionIdentifier: acao,
  notification: { request: { identifier: id, content: { data } } },
});
const CORPO = "expo.modules.notifications.actions.DEFAULT";
const FECHAR = { type: "CLOSING_PROMPT", graceUntil: "2026-12-26T20:10:00Z" };
const tocar = (...args: Parameters<typeof toque>) => act(async () => tratarToqueNoPush(toque(...args)));

beforeEach(() => {
  jest.clearAllMocks();
  _zerarToques();
  rede.post.mockResolvedValue({ data: {} });
  rede.patch.mockResolvedValue({ data: {} });
  mudarStatus.mockResolvedValue(undefined);
  nativo.addNotificationReceivedListener.mockReturnValue({ remove: jest.fn() });
  nativo.addNotificationResponseReceivedListener.mockReturnValue({ remove: jest.fn() });
  nativo.getLastNotificationResponseAsync.mockResolvedValue(null);
  nativo.getPermissionsAsync.mockResolvedValue({ status: "granted" });
  nativo.getExpoPushTokenAsync.mockResolvedValue({ data: "ExponentPushToken[x]" });
  useProfessionalStore.setState({ updateMyStatus: mudarStatus });
  useUiStore.setState({ showClosingPrompt: mostrarFechamento } as never);
  useAuthStore.setState({ isAuthenticated: false, contaDesativada: false });
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(() => alerta.mockRestore());
afterAll(() => {
  useProfessionalStore.setState(iniciais[0], true);
  useUiStore.setState(iniciais[1], true);
  useAuthStore.setState(iniciais[2], true);
});

describe("O toque nos botões", () => {
  it.each(["OK", "CONTINUAR"])("%s só tira a notificação: não navega nem chama o servidor", async (acao) => {
    await tocar(acao, FECHAR, "n-ok");
    expect(nativo.dismissNotificationAsync).toHaveBeenCalledWith("n-ok");
    expect(ir).not.toHaveBeenCalled();
    expect(mudarStatus).not.toHaveBeenCalled();
    expect(mostrarFechamento).not.toHaveBeenCalled();
  });

  it("Fechar põe Fora e leva à Fila", async () => {
    await tocar("FECHAR_AGORA", FECHAR);
    expect(mudarStatus).toHaveBeenCalledWith("OFF");
    expect(ir).toHaveBeenCalledWith("/(professional)/queue");
    expect(mostrarFechamento).not.toHaveBeenCalled();
  });

  it("Fechar recusado pelo servidor (alguém na cadeira): a Fila mostra o aviso de fechamento", async () => {
    mudarStatus.mockRejectedValue(new Error("409"));
    await tocar("FECHAR_AGORA", FECHAR);
    expect(mostrarFechamento).toHaveBeenCalledWith(FECHAR.graceUntil);
  });

  it.each([
    ["CONFIRMAR", "confirm"],
    ["RECUSAR", "refuse"],
  ])("pagamento, %s: responde ao servidor sem abrir o app", async (acao, rota) => {
    await tocar(acao, { type: "PAYMENT_CLAIMED", attendanceId: "a1" });
    expect(rede.post).toHaveBeenCalledWith(`/attendances/a1/payment/${rota}`);
    expect(ir).not.toHaveBeenCalled();
  });

  it("Aceitar estando Fora: aceita sem abrir o app nem a loja; ele abre depois (DEC-594)", async () => {
    useProfessionalStore.setState({ professional: { id: "p1", work_status: "OFF" } as never });
    await tocar("ACEITAR", { type: "CUT_REQUESTED", cutRequestId: "c1" });
    expect(rede.patch).toHaveBeenCalledTimes(1);
    expect(rede.patch).toHaveBeenCalledWith("/attendances/cut-requests/c1/accept");
    expect(mudarStatus).not.toHaveBeenCalled();
    expect(ir).not.toHaveBeenCalled();
  });

  it("respondeu com o app aberto: a fila e os pedidos são relidos; se falhou, não", async () => {
    const reler = jest.spyOn(queryClient, "invalidateQueries").mockResolvedValue(undefined);
    await tocar("ACEITAR", { type: "CUT_REQUESTED", cutRequestId: "c2" });
    await waitFor(() => expect(reler).toHaveBeenCalledWith({ queryKey: ["professionals-with-queue"] }));
    expect(reler).toHaveBeenCalledWith({ queryKey: ["cut-requests"] });
    expect(reler).toHaveBeenCalledWith({ queryKey: ["pending-payments"] });
    reler.mockClear();
    rede.patch.mockRejectedValue(new Error("rede"));
    await tocar("ACEITAR", { type: "CUT_REQUESTED", cutRequestId: "c3" });
    await waitFor(() => expect(ir).toHaveBeenCalledWith("/(professional)/cut-requests"));
    expect(reler).not.toHaveBeenCalled();
    reler.mockRestore();
  });

  it("a resposta não chegou ao servidor: abre a tela em que ele decide", async () => {
    rede.patch.mockRejectedValue(new Error("rede"));
    await tocar("ACEITAR", { type: "CUT_REQUESTED", cutRequestId: "c1" });
    await waitFor(() => expect(ir).toHaveBeenCalledWith("/(professional)/cut-requests"));
    rede.post.mockRejectedValue(new Error("rede"));
    await tocar("CONFIRMAR", { type: "PAYMENT_CLAIMED", attendanceId: "a1" });
    await waitFor(() => expect(ir).toHaveBeenLastCalledWith("/(professional)/my-day"));
  });

  it("o corpo da notificação abre a tela do aviso; o de fechar mostra também a pergunta", async () => {
    await tocar(CORPO, FECHAR);
    expect(mostrarFechamento).toHaveBeenCalledWith(FECHAR.graceUntil);
    expect(ir).toHaveBeenLastCalledWith("/(professional)/queue");
    expect(nativo.dismissNotificationAsync).not.toHaveBeenCalled();
    await tocar("LIBERAR", { type: "AGENDA_RELEASE_PROMPT" });
    expect(ir).toHaveBeenLastCalledWith("/(professional)/agenda");
  });

  it("aviso que o app não conhece não leva a lugar nenhum", async () => {
    await tocar(CORPO, { type: "ALGO_NOVO" });
    expect(ir).not.toHaveBeenCalled();
  });
});

describe("O app aberto e o que o abriu", () => {
  it("o toque que abriu o app é tratado uma vez só, mesmo chegando pelos dois caminhos", async () => {
    const resposta = toque("FECHAR_AGORA", FECHAR);
    nativo.getLastNotificationResponseAsync.mockResolvedValue(resposta);
    renderHook(() => usePushRegistration());
    await act(async () => nativo.addNotificationResponseReceivedListener.mock.calls[0][0](resposta));
    expect(mudarStatus).toHaveBeenCalledTimes(1);
  });

  it("aviso de ciência vira caixa com OK; o de fechar fica com a tela dele", async () => {
    renderHook(() => usePushRegistration());
    await act(async () => undefined);
    const chegou = nativo.addNotificationReceivedListener.mock.calls[0][0];
    const aviso = (data: object) => ({ request: { content: { title: "Pagamento", body: "Bia pagou", data } } });
    chegou(aviso(FECHAR));
    expect(alerta).not.toHaveBeenCalled();
    chegou(aviso({ type: "PAYMENT_CLAIMED", attendanceId: "a1" }));
    expect(alerta).toHaveBeenCalledWith("Pagamento", "Bia pagou", [{ text: "OK" }]);
  });

  it("os botões cadastrados no aparelho têm os nomes combinados", () => {
    renderHook(() => usePushRegistration());
    const nomes = Object.fromEntries(
      nativo.setNotificationCategoryAsync.mock.calls.map(([c, b]) => [c, b.map((x: { buttonTitle: string }) => x.buttonTitle)])
    );
    expect(nomes).toEqual({
      CIENCIA: ["OK"],
      FECHAMENTO: ["Fechar", "Continuar"],
      ACEITAR_RECUSAR: ["Aceitar", "Recusar"],
      CONFIRMAR_RECUSAR: ["Confirmar", "Não recebi"],
      LIBERAR_AGENDA: ["Liberar"],
    });
  });
});

describe("Registro do aparelho", () => {
  const entrar = () => act(async () => useAuthStore.setState({ isAuthenticated: true }));

  it("sem login não registra; ao entrar, registra uma vez e guarda para o logout", async () => {
    renderHook(() => usePushRegistration());
    await act(async () => undefined);
    expect(rede.post).not.toHaveBeenCalled();
    await entrar();
    await waitFor(() => expect(SecureStore.setItemAsync).toHaveBeenCalledWith(PUSH_TOKEN_KEY, "ExponentPushToken[x]"));
    expect(rede.post).toHaveBeenCalledTimes(1);
    expect(rede.post).toHaveBeenCalledWith("/devices", expect.objectContaining({ token: "ExponentPushToken[x]" }));
  });

  it("sair e entrar de novo registra outra vez", async () => {
    renderHook(() => usePushRegistration());
    await entrar();
    await waitFor(() => expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1));
    await act(async () => useAuthStore.setState({ isAuthenticated: false }));
    await entrar();
    await waitFor(() => expect(rede.post).toHaveBeenCalledTimes(2));
  });

  it("conta desativada não registra ao entrar; ao reativar, registra sem reabrir o app", async () => {
    renderHook(() => usePushRegistration());
    await act(async () => useAuthStore.setState({ isAuthenticated: true, contaDesativada: true }));
    expect(rede.post).not.toHaveBeenCalled();
    await act(async () => useAuthStore.setState({ contaDesativada: false }));
    await waitFor(() => expect(SecureStore.setItemAsync).toHaveBeenCalledWith(PUSH_TOKEN_KEY, "ExponentPushToken[x]"));
    expect(rede.post).toHaveBeenCalledTimes(1);
  });

  it("o servidor recusou: não guarda, não derruba o app e deixa o motivo no diagnóstico", async () => {
    rede.post.mockRejectedValue(new Error("500"));
    renderHook(() => usePushRegistration());
    await entrar();
    await waitFor(() => expect(useWsDiagnosticsStore.getState().push?.estado).toBe("falhou"));
    expect(useWsDiagnosticsStore.getState().pushEnvio).toBe("falhou");
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it("sem permissão: não registra", async () => {
    nativo.getPermissionsAsync.mockResolvedValue({ status: "denied" });
    nativo.requestPermissionsAsync.mockResolvedValue({ status: "denied" });
    renderHook(() => usePushRegistration());
    await entrar();
    await waitFor(() => expect(useWsDiagnosticsStore.getState().push?.estado).toBe("sem-permissao"));
    expect(rede.post).not.toHaveBeenCalled();
  });
});
