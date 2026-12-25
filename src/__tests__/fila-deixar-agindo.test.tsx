import { act, configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import ProfessionalQueueScreen from "../../app/(professional)/queue";
import { api } from "@lib/api";
import { useAuthStore } from "@store/auth.store";
import { useAttendanceStore } from "@store/attendance.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// deixar-agindo (DEC-539 a 542, mockup aprovado): o ciclo na Fila do profissional. A store do
// atendimento é a de verdade; a rede é falsa e a fila é a que o servidor devolveria.
let mockProf: Record<string, unknown>;
const mockReler = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: jest.fn(),
  useNavigation: () => ({ addListener: () => () => undefined }),
}));
jest.mock("@hooks/useVoltarAoTopo", () => ({
  useVoltarAoTopo: () => ({ current: null }),
  usePilulaTopo: () => ({ visivel: false, subir: jest.fn(), aoRolar: jest.fn() }),
}));
jest.mock("@hooks/useQueuePolling", () => ({
  useQueuePolling: () => ({
    data: { id: "e1", open_status: "OPEN", professionals: [mockProf] },
    isLoading: false,
    refetch: mockReler,
  }),
}));
jest.mock("@hooks/useLembreteDaAgenda", () => ({ useLembreteDaAgenda: jest.fn() }));
jest.mock("@lib/pagamento", () => ({
  perguntarPagamento: jest.fn().mockResolvedValue(undefined),
  confirmarRecebimento: jest.fn(),
}));
jest.mock("@lib/avisoDeTaxas", () => ({
  ...jest.requireActual("@lib/avisoDeTaxas"),
  mostrarAvisoDeTaxas: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@lib/feedbackDoApp", () => ({ pedirFeedbackDoApp: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@lib/api", () => ({
  API_ENV: "test",
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
}));
jest.setTimeout(30000);
configure({ asyncUtilTimeout: 8000 });

const rede = api as unknown as Record<"get" | "patch", jest.Mock>;
const { perguntarPagamento } = jest.requireMock("@lib/pagamento") as { perguntarPagamento: jest.Mock };
const profInicial = useProfessionalStore.getState();
const atendimentoInicial = useAttendanceStore.getState();

const base = (id: string, clientName: string, servico: string) => ({
  id,
  clientName,
  services: [{ id: `s-${id}`, customName: servico, estimatedMinutes: 30 }],
  totalValue: 120,
  estimatedMinutes: 30,
  status: "SCHEDULED",
});
const pintura = (id: string, nome: string, status: string, review_count = 0, ends_at: string | null = null) => ({
  ...base(id, nome, "Pintura"),
  estimatedMinutes: 60,
  status,
  processing: { application_minutes: 15, review_count, ends_at },
});
const daqui = (min: number) => new Date(Date.now() + min * 60_000 - 1000).toISOString();
const servidor = (parte: Record<string, unknown>) => {
  mockProf = { id: "p1", name: "Ana", queue_count: 0, estimated_wait_minutes: 0, current_attendance: null, waiting_list: [], ...parte };
};
/** O que o servidor devolve depois do próximo PATCH. */
const depoisDoPatch = (parte: Record<string, unknown>) =>
  rede.patch.mockImplementationOnce(async () => {
    servidor(parte);
    return { data: {} };
  });

const abrir = async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  renderWithProvider(
    <QueryClientProvider client={qc}>
      <ProfessionalQueueScreen />
    </QueryClientProvider>
  );
  await waitFor(() => expect(rede.get).toHaveBeenCalledWith("/features/me"));
  await act(async () => undefined);
};
const chamadas = () => rede.patch.mock.calls.map(([url, corpo]) => [url, corpo]);

beforeEach(() => {
  jest.clearAllMocks();
  mockReler.mockImplementation(async () => ({ data: { open_status: "OPEN", professionals: [mockProf] } }));
  rede.get.mockImplementation(async (url: string) => ({
    data: url === "/features/me" ? { enabled: ["deixar_agindo"] } : [],
  }));
  rede.patch.mockResolvedValue({ data: {} });
  useAuthStore.setState({ isAuthenticated: true } as never);
  useAttendanceStore.setState(atendimentoInicial, true);
  useProfessionalStore.setState({
    professional: { id: "p1", name: "Ana", establishment_id: "e1", work_status: "WORKING", accepting_new: true } as never,
    myServices: [{ id: "s1" }] as never,
    fetchMyServices: jest.fn(async () => undefined),
  });
});

afterAll(() => {
  useProfessionalStore.setState(profInicial, true);
  useAttendanceStore.setState(atendimentoInicial, true);
});

describe("Fila: deixar agindo", () => {
  it("serviço comum: nada muda no cartão", async () => {
    servidor({ current_attendance: { ...base("a1", "Caio", "Corte"), status: "IN_PROGRESS" }, waiting_list: [base("a2", "Dora", "Barba")] });
    await abrir();
    expect(screen.queryByTestId("deixar-agindo")).toBeNull();
    expect(screen.getByText("Finalize para iniciar o próximo")).toBeTruthy();
    expect(screen.queryByTestId("deixando-agir")).toBeNull();
  });

  it("deixa agindo com o tempo escolhido, e o próximo fica liberado", async () => {
    const espera = [pintura("a2", "Dora", "SCHEDULED")];
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS"), waiting_list: espera });
    await abrir();
    expect(screen.getByText("Deixe agindo ou finalize para iniciar o próximo")).toBeTruthy();
    expect(screen.getByText(/ocupa você por 15 min/)).toBeTruthy();
    fireEvent.press(await screen.findByTestId("deixar-agindo"));
    expect(screen.getByText("45 min")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Mais 5 minutos"));
    depoisDoPatch({ processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(50))], waiting_list: espera });
    fireEvent.press(screen.getByText("Começar"));
    await waitFor(() => expect(chamadas()).toEqual([["/attendances/a1/process", { minutes: 50 }]]));
    expect(await screen.findByText("Deixando agir (1)")).toBeTruthy();
    expect(screen.getByText("Faltam 50 min")).toBeTruthy();
    expect(screen.getByText("Iniciar próximo")).toBeTruthy();
  });

  it("cancelar no modal não chama o servidor", async () => {
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS") });
    await abrir();
    fireEvent.press(await screen.findByTestId("deixar-agindo"));
    fireEvent.press(screen.getByText("Cancelar"));
    await waitFor(() => expect(screen.queryByTestId("modal-deixar-agindo")).toBeNull());
    expect(rede.patch).not.toHaveBeenCalled();
  });

  it("revisar com outro em atendimento: ele para, sem Pausar na revisão, e volta sozinho", async () => {
    const caio = { ...base("a3", "Caio", "Corte"), status: "IN_PROGRESS" };
    servidor({ current_attendance: caio, processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(-3))] });
    await abrir();
    expect(screen.getByText(/^Passou \d min$/)).toBeTruthy();
    depoisDoPatch({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS", 1), paused_attendance: { ...caio, status: "PAUSED" }, processing_list: [] });
    fireEvent.press(screen.getByTestId("agindo-revisar-a1"));
    expect(await screen.findByText("O tempo de Caio parou.")).toBeTruthy();
    expect(screen.getByText("Revisando")).toBeTruthy();
    expect(screen.getByText(/pausado durante a revisão, volta sozinho/)).toBeTruthy();
    expect(screen.queryByText("Pausar")).toBeNull();

    fireEvent.press(await screen.findByText("Deixar agindo mais"));
    expect(screen.getByText("10 min")).toBeTruthy();
    depoisDoPatch({ current_attendance: caio, processing_list: [pintura("a1", "Bia", "PROCESSING", 1, daqui(10))] });
    fireEvent.press(screen.getByText("Começar"));
    expect(await screen.findByText("De volta com Caio.")).toBeTruthy();
    expect(screen.getByText(/· 1 revisão/)).toBeTruthy();
    expect(chamadas()).toEqual([["/attendances/a1/review", undefined], ["/attendances/a1/process", { minutes: 10 }]]);
  });

  it("uma revisão por vez: avisa de quem é, sem chamar o servidor", async () => {
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS", 1), processing_list: [pintura("a2", "Dora", "PROCESSING", 0, daqui(5))] });
    await abrir();
    fireEvent.press(screen.getByTestId("agindo-revisar-a2"));
    expect(await screen.findByText("Termine a revisão de Bia primeiro.")).toBeTruthy();
    expect(rede.patch).not.toHaveBeenCalled();
  });

  it("a revisão foi aberta em outro aparelho: o servidor recusa e o aviso é o mesmo", async () => {
    servidor({ processing_list: [pintura("a2", "Dora", "PROCESSING", 0, daqui(5))] });
    await abrir();
    rede.patch.mockRejectedValueOnce({ response: { data: { code: "REVIEW_IN_PROGRESS", client_name: "Bia" } } });
    fireEvent.press(screen.getByTestId("agindo-revisar-a2"));
    expect(await screen.findByText("Termine a revisão de Bia primeiro.")).toBeTruthy();
  });

  it("finalizar direto de quem está agindo: finaliza e pergunta o pagamento com o nome dele", async () => {
    servidor({ processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(5))] });
    await abrir();
    depoisDoPatch({ processing_list: [] });
    fireEvent.press(screen.getByTestId("agindo-finalizar-a1"));
    await waitFor(() => expect(perguntarPagamento).toHaveBeenCalledWith("a1", { cliente: "Bia" }));
    expect(chamadas()[0][0]).toBe("/attendances/a1/finish");
    await waitFor(() => expect(screen.queryByTestId("deixando-agir")).toBeNull());
  });
});
