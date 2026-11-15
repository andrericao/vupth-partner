import { renderHook, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api } from "@lib/api";
import { useAuthStore } from "@store/auth.store";
import { recursosLigados, useRecurso } from "../recursos";

jest.mock("@lib/api", () => ({ api: { get: jest.fn() }, aoContaDesativada: jest.fn() }));

const envolver = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

// PAR-8 (DEC-190): as chaves do Recursos ligadas para a conta (GET /features/me).
describe("recursos", () => {
  beforeEach(() => jest.clearAllMocks());

  it("devolve as chaves ligadas; resposta torta ou erro: nenhuma", async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { enabled: ["encaixe"] } });
    await expect(recursosLigados()).resolves.toEqual(["encaixe"]);
    (api.get as jest.Mock).mockResolvedValueOnce({ data: {} });
    await expect(recursosLigados()).resolves.toEqual([]);
    (api.get as jest.Mock).mockRejectedValueOnce(new Error("401"));
    await expect(recursosLigados()).resolves.toEqual([]);
  });

  it("useRecurso so consulta logado e diz se a chave esta ligada", async () => {
    useAuthStore.setState({ isAuthenticated: false } as any);
    const { result: fora } = renderHook(() => useRecurso("encaixe"), { wrapper: envolver });
    expect(fora.current).toBe(false);
    expect(api.get).not.toHaveBeenCalled();

    useAuthStore.setState({ isAuthenticated: true } as any);
    (api.get as jest.Mock).mockResolvedValue({ data: { enabled: ["encaixe"] } });
    const { result } = renderHook(() => useRecurso("encaixe"), { wrapper: envolver });
    await waitFor(() => expect(result.current).toBe(true));
  });
});
