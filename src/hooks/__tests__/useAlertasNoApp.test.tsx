import { renderHook, act } from "@testing-library/react-native";
import { AppState } from "react-native";
import { router } from "expo-router";
import { useAlertasNoApp, mostrarAlerta } from "../useAlertasNoApp";
import { avisar, confirmar } from "@lib/confirmar";
import { jaMostrado, esquecerMostrados } from "@lib/alertasNoApp";
import { useUiStore } from "@store/ui.store";
import { useAuthStore } from "@store/auth.store";

const clientes: any[] = [];
jest.mock("@stomp/stompjs", () => ({
  Client: jest.fn().mockImplementation((cfg: any) => {
    const c = {
      cfg,
      connectHeaders: {},
      activate: jest.fn(),
      deactivate: jest.fn(),
      publish: jest.fn(),
      subscribe: jest.fn((destino: string, fn: any) => {
        c.destino = destino;
        c.aoReceber = fn;
      }),
      destino: "",
      aoReceber: null as any,
    };
    clientes.push(c);
    return c;
  }),
}));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(async () => "tok") }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@lib/api", () => ({ ...jest.requireActual("@lib/api"), WS_URL: "ws://x" }));
jest.mock("@lib/socketAuth", () => ({ needsRefresh: () => false, tokenRecusado: () => true }));
jest.mock("@lib/confirmar", () => ({ avisar: jest.fn(async () => undefined), confirmar: jest.fn(async () => true) }));
jest.mock("@store/establishment.store", () => ({
  useEstablishmentStore: { getState: () => ({ establishment: { id: "loja" } }) },
}));

let aoMudar: (estado: string) => void = () => {};
const remover = jest.fn();

beforeEach(() => {
  clientes.length = 0;
  jest.clearAllMocks();
  esquecerMostrados();
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_e: any, fn: any) => {
    aoMudar = fn;
    return { remove: remover } as any;
  });
  useAuthStore.setState({ isAuthenticated: true } as any);
});

describe("useAlertasNoApp", () => {
  it("com o app aberto assina os alertas, manda o recibo e marca o aviso", async () => {
    renderHook(() => useAlertasNoApp());
    const c = clientes[0];
    expect(c.activate).toHaveBeenCalled();
    await c.cfg.beforeConnect();
    expect(c.connectHeaders).toEqual({ Authorization: "Bearer tok" });
    c.cfg.onConnect();
    expect(c.destino).toBe("/user/queue/alerts");
    await act(async () => {
      c.aoReceber({ body: JSON.stringify({ id: "a1", title: "Oi", body: "B", data: { type: "PRICE_POLICY" } }) });
    });
    expect(c.publish).toHaveBeenCalledWith({ destination: "/app/alerts/ack", body: '{"id":"a1"}' });
    expect(jaMostrado({ type: "PRICE_POLICY" })).toBe(true);
    expect(router.push).toHaveBeenCalledWith("/(professional)/ciencia-de-preco");
    c.aoReceber({ body: "lixo" });
    expect(c.publish).toHaveBeenCalledTimes(1);
  });

  it("no fundo desliga; ao voltar liga de novo; o token recusado pede renovacao", async () => {
    const refresh = jest.fn(async () => undefined);
    useAuthStore.setState({ refreshToken: refresh } as any);
    const { unmount } = renderHook(() => useAlertasNoApp());
    clientes[0].cfg.onStompError({ headers: { message: "INVALID_TOKEN" } });
    await clientes[0].cfg.beforeConnect();
    expect(refresh).toHaveBeenCalled();
    act(() => aoMudar("background"));
    expect(clientes[0].deactivate).toHaveBeenCalled();
    act(() => aoMudar("active"));
    expect(clientes).toHaveLength(2);
    unmount();
    expect(remover).toHaveBeenCalled();
    expect(clientes[1].deactivate).toHaveBeenCalled();
  });

  it("deslogado nao conecta", () => {
    useAuthStore.setState({ isAuthenticated: false } as any);
    renderHook(() => useAlertasNoApp());
    expect(clientes).toHaveLength(0);
  });
});

describe("mostrarAlerta", () => {
  it("CLOSING_PROMPT abre o 'quer fechar?' com a carencia", async () => {
    await mostrarAlerta({ id: "1", title: "", body: "", data: { type: "CLOSING_PROMPT", graceUntil: "g" } });
    expect(useUiStore.getState().closingGraceUntil).toBe("g");
  });

  it("sem rota: aviso com OK; sem texto: nada; OK nao navega", async () => {
    await mostrarAlerta({ id: "1", title: "T", body: "B", data: { type: "DESCONHECIDO" } });
    expect(avisar).toHaveBeenCalledWith({ titulo: "T", mensagem: "B" });
    await mostrarAlerta({ id: "2", title: "", body: "", data: { type: "DESCONHECIDO" } });
    expect(avisar).toHaveBeenCalledTimes(1);
    (confirmar as jest.Mock).mockResolvedValueOnce(false);
    await mostrarAlerta({ id: "3", title: "T", body: "B", data: { type: "CUT_REQUESTED" } });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("quem e dono e profissional le em qual perfil o aviso abre (DEC-437)", async () => {
    useAuthStore.setState({ user: { roles: ["OWNER", "PROFESSIONAL"] } } as any);
    await mostrarAlerta({ id: "4", title: "T", body: "B", data: { type: "CUT_REQUESTED" } });
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ mensagem: "B\n\nAbre no seu perfil de profissional." })
    );
    expect(router.push).toHaveBeenCalledWith("/(professional)/cut-requests");
    useAuthStore.setState({ user: null } as any);
  });
});
