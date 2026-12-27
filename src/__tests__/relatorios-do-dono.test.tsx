import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import OwnerReportsScreen from "../../app/(owner)/(tabs)/reports";
import { api } from "@lib/api";
import { formatarReais } from "@lib/dinheiro";
import { periodRange } from "@lib/time";
import { useEstablishmentStore } from "@store/establishment.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// faltas-de-teste-da-varredura (DEC-481): Relatórios do dono, com a store de verdade.
let mockFila: { total_in_queue: number; available_professionals: number; professionals: unknown[] };
jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));
jest.mock("@hooks/useQueuePolling", () => ({ useQueuePolling: () => ({ data: mockFila, refetch: jest.fn() }) }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m, aoContaDesativada: jest.fn(),
}));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const get = api.get as jest.Mock;
const lojaInicial = useEstablishmentStore.getState();
const doPeriodo = (id: string, name: string, revenue: number, netRevenue: number | null = revenue) => ({
  id, name, revenue, netRevenue, attendances: 2,
});
const relatorio = (r: Record<string, unknown> = {}) => ({
  totalAttendances: 4,
  totalRevenue: 98.7,
  avgDurationMinutes: 30,
  topService: null,
  topProfessional: null,
  professionals: [doPeriodo("ana", "Ana", 65.8), doPeriodo("bia", "Bia", 32.9)],
  ...r,
});
const abrir = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  renderWithProvider(
    <QueryClientProvider client={qc}>
      <OwnerReportsScreen />
    </QueryClientProvider>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFila = {
    total_in_queue: 3,
    available_professionals: 1,
    professionals: [{ id: "ana", name: "Ana", specialty: "BARBER", queue_count: 3, estimated_wait_minutes: 45 }],
  };
  get.mockResolvedValue({ data: relatorio() });
  useEstablishmentStore.setState({ establishment: { id: "e1", name: "Barbearia Um" } as never, lojas: [] });
});

afterAll(() => useEstablishmentStore.setState(lojaInicial, true));

describe("Relatórios do dono", () => {
  it("as linhas por profissional, com quem já saiu da loja, somam a Receita", async () => {
    abrir();
    expect(await screen.findByText(formatarReais(98.7))).toBeTruthy();
    expect(screen.getByText(formatarReais(65.8))).toBeTruthy();
    expect(screen.getByText(formatarReais(32.9))).toBeTruthy();
    expect(screen.getByText("Bia")).toBeTruthy();
    expect(screen.getByText("Fora da fila da loja")).toBeTruthy();
    expect(screen.getByText("45 min")).toBeTruthy();
  });

  it("“recebe” só aparece quando o servidor manda o valor", async () => {
    get.mockResolvedValue({
      data: relatorio({ professionals: [doPeriodo("ana", "Ana", 65.8, 60), doPeriodo("bia", "Bia", 32.9, null)] }),
    });
    abrir();
    expect(await screen.findByText(`recebe ${formatarReais(60)}`)).toBeTruthy();
    expect(screen.getAllByText(/^recebe /)).toHaveLength(1);
  });

  it("ninguém na loja e ninguém atendeu: diz que não há profissional", async () => {
    mockFila = { total_in_queue: 0, available_professionals: 0, professionals: [] };
    get.mockResolvedValue({ data: relatorio({ totalRevenue: 0, totalAttendances: 0, professionals: [] }) });
    abrir();
    expect(await screen.findByText("Nenhum profissional vinculado")).toBeTruthy();
  });

  it("avisa quantos atendimentos ficaram sem divisão; sem nenhum, não avisa", async () => {
    get.mockResolvedValue({ data: relatorio({ attendancesWithoutSplit: 2 }) });
    abrir();
    expect(await screen.findByText(/^2 atendimentos de serviço com preço antigo/)).toBeTruthy();
    screen.unmount();
    get.mockResolvedValue({ data: relatorio({ attendancesWithoutSplit: 0 }) });
    abrir();
    expect(await screen.findByText(formatarReais(98.7))).toBeTruthy();
    expect(screen.queryByText(/preço antigo/)).toBeNull();
  });

  it("trocar o período pede o relatório desse período", async () => {
    const semana = periodRange("week").dateFrom;
    get.mockImplementation(async (_url: string, { params }: { params: { dateFrom: string } }) => ({
      data: relatorio(params.dateFrom === semana ? { totalRevenue: 500 } : {}),
    }));
    abrir();
    expect(await screen.findByText(formatarReais(98.7))).toBeTruthy();
    fireEvent.press(screen.getByText("Mês"));
    await waitFor(() =>
      expect(get).toHaveBeenLastCalledWith("/establishment/e1/reports", { params: periodRange("month") })
    );
    fireEvent.press(screen.getByText("Semana"));
    await waitFor(() =>
      expect(get).toHaveBeenLastCalledWith("/establishment/e1/reports", { params: periodRange("week") })
    );
    expect(await screen.findByText(formatarReais(500))).toBeTruthy();
  });

  it("o relatório que não carrega avisa", async () => {
    get.mockRejectedValue(new Error("sem rede"));
    abrir();
    expect(await screen.findByText("Não foi possível carregar o relatório.")).toBeTruthy();
    expect(screen.queryByText("Sem expediente no período")).toBeNull();
  });
});
