import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import OwnerAttendancesScreen from "../../app/(owner)/(tabs)/attendances";
import { api } from "@lib/api";
import { formatarReais } from "@lib/dinheiro";
import { periodRange } from "@lib/time";
import { useAttendanceStore } from "@store/attendance.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// total-so-do-que-carregou (DEC-479, DEC-488): o total e o do servidor, com qualquer numero de paginas.
jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
}));
jest.setTimeout(20000);

const get = api.get as jest.Mock;
const lojaInicial = useEstablishmentStore.getState();
const item = (id: string, status: string) => ({
  id,
  clientName: `Cliente ${id}`,
  professionalName: "Ana",
  status,
  scheduledTime: "2026-12-23T12:00:00Z",
  services: [],
  totalValue: 32.9,
});
let receita: (dateFrom: string) => Promise<unknown>;
let hasNext: boolean;

const abrir = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  renderWithProvider(
    <QueryClientProvider client={qc}>
      <OwnerAttendancesScreen />
    </QueryClientProvider>
  );
};
const total = () => screen.queryByTestId("atendimentos-total")?.props.children ?? null;

beforeEach(() => {
  jest.clearAllMocks();
  hasNext = true;
  receita = async () => ({ data: { totalRevenue: 987.6 } });
  get.mockImplementation((url: string, { params }: { params: Record<string, string> }) =>
    url === "/establishment/e1/reports"
      ? receita(params.dateFrom)
      : Promise.resolve({ data: { items: [item(`${params.page}`, params.status ?? "FINISHED")], hasNext } })
  );
  useEstablishmentStore.setState({ establishment: { id: "e1", name: "Barbearia Um" } as never });
  useAttendanceStore.setState({ history: [] });
});

afterAll(() => useEstablishmentStore.setState(lojaInicial, true));

describe("Atendimentos do dono: o total", () => {
  it("é o do servidor, com páginas por carregar, e não muda ao carregar mais", async () => {
    abrir();
    await waitFor(() => expect(total()).toBe(formatarReais(987.6)));
    fireEvent.press(screen.getByTestId("atendimentos-carregar-mais"));
    expect(await screen.findByText("Cliente 1")).toBeTruthy();
    expect(total()).toBe(formatarReais(987.6));
  });

  it("trocar o período pede a receita desse período", async () => {
    const hoje = periodRange("day").dateFrom;
    receita = async (dateFrom) => ({ data: { totalRevenue: dateFrom === hoje ? 10 : 987.6 } });
    abrir();
    await waitFor(() => expect(total()).toBe(formatarReais(987.6)));
    fireEvent.press(screen.getByTestId("atendimentos-periodo-day"));
    await waitFor(() => expect(total()).toBe(formatarReais(10)));
  });

  it("em Cancelados não mostra a receita dos finalizados", async () => {
    abrir();
    await waitFor(() => expect(total()).toBe(formatarReais(987.6)));
    fireEvent.press(screen.getByText("Cancelados"));
    await waitFor(() => expect(total()).toBe(formatarReais(0)));
  });

  it("o servidor não respondeu a receita: só soma com a lista inteira", async () => {
    receita = () => Promise.reject(new Error("sem rede"));
    abrir();
    expect(await screen.findByText("Cliente 0")).toBeTruthy();
    expect(total()).toBeNull();
    hasNext = false;
    fireEvent.press(screen.getByTestId("atendimentos-carregar-mais"));
    await waitFor(() => expect(total()).toBe(formatarReais(65.8)));
  });
});
