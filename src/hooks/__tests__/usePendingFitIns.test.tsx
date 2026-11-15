import { renderHook, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePendingFitIns } from "../usePendingFitIns";
import { listarEncaixes } from "@lib/fitIn";
import { api } from "@lib/api";
import { useAuthStore } from "@store/auth.store";
import { useProfessionalStore } from "@store/professional.store";

jest.mock("@lib/api", () => ({ api: { get: jest.fn() }, getApiErrorMessage: (_e: any, f: string) => f, aoContaDesativada: jest.fn() }));
jest.mock("@lib/fitIn", () => ({
  ...jest.requireActual("@lib/fitIn"),
  listarEncaixes: jest.fn(),
}));

const envolver = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

// PAR-8 (DEC-190): a chave "encaixe" do Recursos (GET /features/me) liga o encaixe.
describe("usePendingFitIns", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useProfessionalStore.setState({ professional: { id: "p1", establishment_id: "l1" } as any });
    (listarEncaixes as jest.Mock).mockResolvedValue([
      { id: "a", status: "PENDING" },
      { id: "b", status: "COUNTERED", lastOfferBy: "PROFESSIONAL" },
      { id: "c", status: "COUNTERED", lastOfferBy: "CLIENT" },
      { id: "d", status: "ACCEPTED" },
    ]);
    useAuthStore.setState({ isAuthenticated: true } as any);
  });

  it("sem a chave encaixe no /features/me: nao consulta a lista", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { enabled: ["outra"] } });
    const { result } = renderHook(() => usePendingFitIns(), { wrapper: envolver });
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/features/me"));
    await Promise.resolve();
    expect(listarEncaixes).not.toHaveBeenCalled();
    expect(result.current.ligado).toBe(false);
  });

  it("com a chave encaixe ligada: consulta e conta", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { enabled: ["encaixe"] } });
    const { result } = renderHook(() => usePendingFitIns(), { wrapper: envolver });
    await waitFor(() => expect(result.current.count).toBe(2));
    expect(result.current.ligado).toBe(true);
  });

  it("o /features/me falhou: fica desligado", async () => {
    (api.get as jest.Mock).mockRejectedValue(new Error("rede"));
    const { result } = renderHook(() => usePendingFitIns(), { wrapper: envolver });
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(result.current.ligado).toBe(false);
  });

  it("desligado: nao consulta e nao conta", async () => {
    const { result } = renderHook(() => usePendingFitIns(false), { wrapper: envolver });
    await Promise.resolve();
    expect(listarEncaixes).not.toHaveBeenCalled();
    expect(result.current.count).toBe(0);
    expect(result.current.paraResponder).toEqual([]);
  });

  it("ligado: conta o pedido novo e a contraproposta do cliente; a dele espera o cliente", async () => {
    const { result } = renderHook(() => usePendingFitIns(true), { wrapper: envolver });
    await waitFor(() => expect(result.current.count).toBe(2));
    expect(result.current.paraResponder.map((p) => p.id)).toEqual(["a", "c"]);
    expect(result.current.esperandoOCliente.map((p) => p.id)).toEqual(["b"]);
    expect(result.current.todos).toHaveLength(4);
  });
});
