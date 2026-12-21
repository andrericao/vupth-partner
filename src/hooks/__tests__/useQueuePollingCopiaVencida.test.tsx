import { Text } from "react-native";
import { render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useProfessionalsWithQueueQuery } from "@hooks/useQueuePolling";
import { api } from "@lib/api";
import { useAttendanceStore } from "@store/attendance.store";
import { useProfessionalStore } from "@store/professional.store";

// atendimento-travado (Andre, 20/12): o atendimento terminou por fora do aparelho; a fila buscada no
// servidor, sem ninguem em atendimento, tira a copia que ficava presa na tela.
jest.mock("@lib/api", () => ({ api: { get: jest.fn() } }));
jest.mock("@hooks/useQueueSocket", () => ({ useQueueSocket: jest.fn() }));

function Tela() {
  const q = useProfessionalsWithQueueQuery("e1");
  return <Text testID="estado">{q.isFetchedAfterMount && q.data ? "buscou" : "espera"}</Text>;
}

const buscar = async (guardadoHaMs: number, emCurso: unknown) => {
  (api.get as jest.Mock).mockResolvedValue({
    data: { id: "e1", professionals: [{ id: "p1", current_attendance: emCurso, waiting_list: [] }] },
  });
  useProfessionalStore.setState({ professional: { id: "p1" } as any });
  useAttendanceStore.setState({
    atendimentoIniciado: { id: "a1" } as any,
    atendimentoGuardadoEm: Date.now() - guardadoHaMs,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tela = render(
    <QueryClientProvider client={client}>
      <Tela />
    </QueryClientProvider>
  );
  await waitFor(() => expect(tela.getByTestId("estado").props.children).toBe("buscou"));
  tela.unmount();
  client.clear();
  return useAttendanceStore.getState().atendimentoIniciado?.id ?? null;
};

describe("a fila do servidor tira a copia vencida", () => {
  it("ninguem em atendimento, copia antiga: sai", async () => {
    expect(await buscar(60_000, null)).toBeNull();
  });

  it("acabou de iniciar: a copia fica", async () => {
    expect(await buscar(1_000, null)).toBe("a1");
  });

  it("ainda em atendimento no servidor: a copia fica", async () => {
    expect(await buscar(60_000, { id: "a1", status: "IN_PROGRESS" })).toBe("a1");
  });
});
