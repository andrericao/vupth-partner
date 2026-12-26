import { act, renderHook, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PASSO_DO_RELOGIO_MS, usePedidosValidos } from "../usePedidosValidos";
import { usePendingCutRequests } from "../usePendingCutRequests";
import { useAttendanceStore } from "@store/attendance.store";
import { useProfessionalStore } from "@store/professional.store";

jest.mock("@lib/api", () => ({ api: { get: jest.fn() }, getApiErrorMessage: (_e: any, f: string) => f, aoContaDesativada: jest.fn() }));

const AGORA = Date.parse("2026-12-24T12:00:00Z");
const pedido = (id: string, minutos: number | null, status = "PENDING") =>
  ({ id, status, expires_at: minutos === null ? null : new Date(AGORA + minutos * 60_000).toISOString() }) as any;

describe("usePedidosValidos: o relogio anda sem a rede", () => {
  beforeEach(() => jest.useFakeTimers({ now: AGORA }));
  afterEach(() => jest.useRealTimers());

  it("o pedido vencido sai sozinho, sem nova busca", () => {
    const lista = [pedido("a", 1), pedido("b", 5)];
    const { result } = renderHook(() => usePedidosValidos(lista, AGORA));
    expect(result.current.pending.map((p) => p.id)).toEqual(["a", "b"]);
    act(() => { jest.advanceTimersByTime(60_000 + PASSO_DO_RELOGIO_MS); });
    expect(result.current.pending.map((p) => p.id)).toEqual(["b"]);
    expect(result.current.nowMs).toBeGreaterThan(AGORA + 60_000);
    act(() => { jest.advanceTimersByTime(5 * 60_000); });
    expect(result.current.pending).toEqual([]);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("sem prazo (outro dia), sem pedido ou sem lista: o relogio nao liga", () => {
    for (const lista of [[pedido("a", null)], [], undefined, [pedido("x", 5, "REFUSED")]]) {
      const { unmount } = renderHook(() => usePedidosValidos(lista, AGORA));
      expect(jest.getTimerCount()).toBe(0);
      unmount();
    }
  });

  it("a lista que chega acerta a hora do relogio parado", () => {
    const { result, rerender } = renderHook(
      ({ lista, quando }: { lista: any[]; quando: number }) => usePedidosValidos(lista, quando),
      { initialProps: { lista: [] as any[], quando: AGORA } }
    );
    rerender({ lista: [pedido("velho", 1), pedido("novo", 20)], quando: AGORA + 10 * 60_000 });
    expect(result.current.pending.map((p) => p.id)).toEqual(["novo"]);
  });

  it("para ao sair da tela", () => {
    const { unmount } = renderHook(() => usePedidosValidos([pedido("a", 5)], AGORA));
    expect(jest.getTimerCount()).toBe(1);
    unmount();
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("usePendingCutRequests: a contagem do rodape", () => {
  const fetchCutRequests = jest.fn();
  let cliente: QueryClient;
  const montar = () => {
    cliente = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    return renderHook(() => usePendingCutRequests(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
      ),
    });
  };
  const daqui = (minutos: number) => new Date(Date.now() + minutos * 60_000).toISOString();

  beforeEach(() => {
    jest.clearAllMocks();
    useAttendanceStore.setState({ fetchCutRequests } as any);
    useProfessionalStore.setState({ professional: { id: "p1", establishment_id: "l1" } as any });
  });
  afterEach(() => cliente.clear());

  it("conta so os que esperam resposta e nao venceram", async () => {
    fetchCutRequests.mockResolvedValue([
      { id: "a", status: "PENDING", expires_at: daqui(4) },
      { id: "vencido", status: "PENDING", expires_at: daqui(-1) },
      { id: "aceito", status: "ACCEPTED", expires_at: daqui(4) },
      { id: "outro-dia", status: "PENDING", expires_at: null },
    ]);
    const { result, unmount } = montar();
    await waitFor(() => expect(result.current.count).toBe(2));
    expect(result.current.pending.map((p) => p.id)).toEqual(["a", "outro-dia"]);
    unmount();
  });

  it("busca que falha: zero, sem derrubar o rodape", async () => {
    fetchCutRequests.mockRejectedValue(new Error("rede"));
    const { result, unmount } = montar();
    await waitFor(() => expect(cliente.getQueryState(["cut-requests", "p1"])?.status).toBe("error"));
    expect(result.current.count).toBe(0);
    unmount();
  });

  it("sem loja: nao busca", () => {
    useProfessionalStore.setState({ professional: { id: "p1", establishment_id: null } as any });
    const { result, unmount } = montar();
    expect(fetchCutRequests).not.toHaveBeenCalled();
    expect(result.current.count).toBe(0);
    unmount();
  });
});
