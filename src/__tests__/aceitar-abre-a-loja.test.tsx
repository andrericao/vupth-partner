import { act, configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import CutRequestsScreen from "../../app/(professional)/cut-requests";
import { buscarAgendaAberta } from "@lib/agendaAberta";
import { useAttendanceStore } from "@store/attendance.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// aceitar-exige-abrir-a-loja (DEC-587): perguntar, aceitar e so depois abrir.
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() }, useNavigation: () => ({ addListener: () => () => undefined }) }));
jest.mock("@hooks/useVoltarAoTopo", () => ({
  useVoltarAoTopo: () => ({ current: null }),
  usePilulaTopo: () => ({ visivel: false, subir: jest.fn(), onScroll: jest.fn() }),
}));
jest.mock("@hooks/useQueuePolling", () => ({
  useProfessionalsWithQueueQuery: () => ({ data: { open_status: "CLOSED", time_zone: "America/Sao_Paulo" } }),
}));
jest.mock("@hooks/usePendingFitIns", () => ({ usePendingFitIns: () => ({ paraResponder: [] }) }));
jest.mock("@lib/agendaAberta", () => ({ ...jest.requireActual("@lib/agendaAberta"), buscarAgendaAberta: jest.fn() }));
jest.mock("@lib/confirmar", () => ({ avisar: jest.fn(async () => undefined), confirmar: jest.fn(), escolherOpcao: jest.fn() }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(async () => ({ data: {} })) },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));
jest.setTimeout(30000);
configure({ asyncUtilTimeout: 8000 });

const agora = Date.now();
const HORA = 3_600_000;
const pedido = (desired: number) => ({
  id: "c1",
  client_name: "Bia",
  service_item_ids: [],
  status: "PENDING",
  created_at: new Date(agora).toISOString(),
  desired_time: new Date(desired).toISOString(),
  expires_at: new Date(agora + 72 * HORA).toISOString(),
  time_zone: "America/Sao_Paulo",
});
const diaDeHoje = new Date(agora - 3 * HORA).toISOString().slice(0, 10);
const inicialProf = useProfessionalStore.getState();
const inicialAtt = useAttendanceStore.getState();
let ordem: string[];

const abrir = async (work_status: string, desired = agora) => {
  ordem = [];
  useProfessionalStore.setState({
    professional: { id: "p1", establishment_id: "e1", work_status } as never,
    myServices: [],
    fetchMe: jest.fn(async () => undefined),
    updateMyStatus: jest.fn(async (s: string) => void ordem.push(s)) as never,
  });
  useAttendanceStore.setState({
    fetchCutRequests: jest.fn(async () => [pedido(desired)]) as never,
    acceptCutRequest: jest.fn(async () => void ordem.push("aceitou")) as never,
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  renderWithProvider(
    <QueryClientProvider client={qc}>
      <CutRequestsScreen />
    </QueryClientProvider>
  );
  await screen.findByText("Bia");
};
const aceitar = () => fireEvent.press(screen.getByText("Aceitar"));

beforeEach(() => {
  (buscarAgendaAberta as jest.Mock).mockResolvedValue([{ date: diaDeHoje, closed: false, agendaReleased: false }]);
});
afterAll(() => {
  useProfessionalStore.setState(inicialProf, true);
  useAttendanceStore.setState(inicialAtt, true);
});

it("Fora: “Agora não” deixa o pedido esperando; Continuar aceita e só depois abre", async () => {
  await abrir("OFF");
  aceitar();
  expect(await screen.findByText("Abrir a loja")).toBeTruthy();
  expect(ordem).toEqual([]);
  fireEvent.press(screen.getByTestId("abertura-agora-nao"));
  await act(async () => undefined);
  expect(ordem).toEqual([]);

  aceitar();
  fireEvent.press(await screen.findByTestId("abertura-continuar"));
  await waitFor(() => expect(ordem).toEqual(["aceitou", "WORKING"]));
});

it("já trabalhando: aceita sem perguntar", async () => {
  await abrir("WORKING");
  aceitar();
  await waitFor(() => expect(ordem).toEqual(["aceitou"]));
  expect(screen.queryByTestId("confirmar-abertura")).toBeNull();
});

it("pedido de outro dia: aceita sem perguntar e sem abrir a loja", async () => {
  await abrir("OFF", agora + 48 * HORA);
  aceitar();
  await waitFor(() => expect(ordem).toEqual(["aceitou"]));
  expect(screen.queryByTestId("confirmar-abertura")).toBeNull();
});
