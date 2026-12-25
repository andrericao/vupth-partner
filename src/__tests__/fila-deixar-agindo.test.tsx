import { act, configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import ProfessionalQueueScreen from "../../app/(professional)/queue";
import { api } from "@lib/api";
import { useAuthStore } from "@store/auth.store";
import { useAttendanceStore } from "@store/attendance.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// deixar-agindo (DEC-539 a 556, opção B: cadeiras): o ciclo na Fila do profissional. A store do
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
const pintura = (id: string, nome: string, status: string, review_count = 0, ends_at: string | null = null, resto = {}) => ({
  ...base(id, nome, "Pintura"),
  estimatedMinutes: 60,
  status,
  processing: { application_minutes: 15, finishing_minutes: 15, review_count, ends_at, ...resto },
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
    expect(screen.queryByTestId("agindo")).toBeNull();
  });

  it("aplicando: Deixar agindo e Pausar no cartão, Finalizar só no menu; depois, o próximo fica liberado", async () => {
    const espera = [pintura("a2", "Dora", "SCHEDULED")];
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS"), waiting_list: espera });
    await abrir();
    const deixar = await screen.findByTestId("deixar-agindo");
    expect(screen.getByText("Deixe agindo para iniciar o próximo")).toBeTruthy();
    expect(screen.getByText("Pausar")).toBeTruthy();
    expect(screen.queryByText("Finalizar")).toBeNull();
    fireEvent.press(screen.getByLabelText("Opções de Bia"));
    expect(screen.getByText("Finalizar atendimento")).toBeTruthy();
    fireEvent.press(deixar);
    expect(screen.getByText("30 min", { exact: true })).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Mais 5 minutos"));
    depoisDoPatch({ processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(35))], waiting_list: espera });
    fireEvent.press(screen.getByText("Começar"));
    await waitFor(() => expect(chamadas()).toEqual([["/attendances/a1/process", { minutes: 35 }]]));
    expect(await screen.findByText("Agindo (1)")).toBeTruthy();
    expect(screen.getByLabelText("Bia, Faltam 35 min")).toBeTruthy();
    expect(screen.getByText("Ninguém em atendimento. Toque em um cliente para ver.")).toBeTruthy();
    expect(screen.getByText("Iniciar próximo")).toBeTruthy();
  });

  it("cancelar no modal não chama o servidor", async () => {
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS") });
    await abrir();
    fireEvent.press(await screen.findByTestId("deixar-agindo"));
    fireEvent.press(screen.getByText("Cancelar"));
    await waitFor(() => expect(screen.queryByTestId("modal-tempo-agindo")).toBeNull());
    expect(rede.patch).not.toHaveBeenCalled();
  });

  it("alterar o tempo: toca no tempo, salva, e a ordem das cadeiras se refaz", async () => {
    const lia = pintura("a2", "Lia", "PROCESSING", 0, daqui(22));
    servidor({ processing_list: [lia, pintura("a1", "Dora", "PROCESSING", 0, daqui(6))] });
    await abrir();
    const ordem = () => screen.getAllByTestId(/^cadeira-/).map((c) => c.props.testID);
    expect(ordem()).toEqual(["cadeira-a1", "cadeira-a2"]);
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    fireEvent.press(screen.getByTestId("agindo-tempo"));
    expect(screen.getByText("Alterar o tempo")).toBeTruthy();
    for (let i = 0; i < 5; i++) fireEvent.press(screen.getByLabelText("Mais 5 minutos"));
    depoisDoPatch({ processing_list: [pintura("a1", "Dora", "PROCESSING", 0, daqui(31)), lia] });
    fireEvent.press(screen.getByText("Salvar"));
    await waitFor(() => expect(chamadas()).toEqual([["/attendances/a1/processing-time", { minutes: 31 }]]));
    await waitFor(() => expect(ordem()).toEqual(["cadeira-a2", "cadeira-a1"]));
  });

  it("segunda demão: Pausar traz de volta, o outro para e depois volta sozinho", async () => {
    const caio = { ...base("a3", "Caio", "Corte"), status: "IN_PROGRESS" };
    servidor({ current_attendance: caio, processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(-3))] });
    await abrir();
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    expect(screen.queryByLabelText("Opções de Caio")).toBeNull();
    expect(screen.getByText(/^Passou \d min$/)).toBeTruthy();
    depoisDoPatch({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS", 1), paused_attendance: { ...caio, status: "PAUSED" }, processing_list: [] });
    fireEvent.press(screen.getByTestId("agindo-pausar"));
    expect(await screen.findByText("O tempo de Caio parou.")).toBeTruthy();
    expect(screen.getByText("Revisando")).toBeTruthy();
    expect(screen.getByText(/pausado durante a revisão, volta sozinho/)).toBeTruthy();
    expect(screen.queryByText("Pausar")).toBeNull();

    fireEvent.press(await screen.findByText("Deixar agindo mais"));
    expect(screen.getByText("10 min")).toBeTruthy();
    depoisDoPatch({ current_attendance: caio, processing_list: [pintura("a1", "Bia", "PROCESSING", 1, daqui(10))] });
    fireEvent.press(screen.getByText("Começar"));
    expect(await screen.findByText("De volta com Caio.")).toBeTruthy();
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    expect(screen.getByText(/· 1 revisão/)).toBeTruthy();
    fireEvent.press(screen.getByTestId("cadeira-atual"));
    expect(screen.getByLabelText("Opções de Caio")).toBeTruthy();
    expect(chamadas()).toEqual([["/attendances/a1/review", undefined], ["/attendances/a1/process", { minutes: 10 }]]);
  });

  it("uma etapa por vez: avisa de quem é, sem chamar o servidor", async () => {
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS", 1), processing_list: [pintura("a2", "Dora", "PROCESSING", 0, daqui(5))] });
    await abrir();
    fireEvent.press(screen.getByTestId("cadeira-a2"));
    fireEvent.press(screen.getByTestId("agindo-pausar"));
    expect(await screen.findByText("Termine a revisão de Bia primeiro.")).toBeTruthy();
    expect(rede.patch).not.toHaveBeenCalled();
  });

  it("a revisão foi aberta em outro aparelho: o servidor recusa e o aviso é o mesmo", async () => {
    servidor({ processing_list: [pintura("a2", "Dora", "PROCESSING", 0, daqui(5))] });
    await abrir();
    rede.patch.mockRejectedValueOnce({ response: { data: { code: "REVIEW_IN_PROGRESS", client_name: "Bia" } } });
    fireEvent.press(screen.getByTestId("cadeira-a2"));
    fireEvent.press(screen.getByTestId("agindo-pausar"));
    expect(await screen.findByText("Termine a revisão de Bia primeiro.")).toBeTruthy();
  });

  it("finalizar com acabamento: pergunta, começa, e só o fim dele pergunta o pagamento", async () => {
    servidor({ processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(5))] });
    await abrir();
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    fireEvent.press(screen.getByTestId("agindo-finalizar"));
    expect(screen.getByText(/O acabamento leva cerca de 15 min/)).toBeTruthy();
    expect(rede.patch).not.toHaveBeenCalled();
    depoisDoPatch({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS", 0, null, { stage: "FINISHING" }), waiting_list: [base("a2", "Dora", "Barba")] });
    fireEvent.press(screen.getByText("Iniciar acabamento"));
    expect(await screen.findByText("No acabamento")).toBeTruthy();
    expect(screen.queryByTestId("deixar-agindo")).toBeNull();
    expect(screen.queryByText("Pausar")).toBeNull();
    expect(screen.getByText("Finalize para iniciar o próximo")).toBeTruthy();
    expect(perguntarPagamento).not.toHaveBeenCalled();
    depoisDoPatch({});
    fireEvent.press(screen.getByText("Finalizar"));
    await waitFor(() => expect(perguntarPagamento).toHaveBeenCalledWith("a1", { cliente: "Bia" }));
    expect(chamadas().map(([url]) => url)).toEqual(["/attendances/a1/finishing", "/attendances/a1/finish"]);
  });

  it.each([
    ["Finalizar na pergunta", 15],
    ["serviço sem acabamento: nem pergunta", 0],
  ])("finalizar direto de quem está agindo (%s): pergunta o pagamento com o nome dele", async (_caso, finishing_minutes) => {
    servidor({ processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(5), { finishing_minutes })] });
    await abrir();
    depoisDoPatch({ processing_list: [] });
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    fireEvent.press(screen.getByTestId("agindo-finalizar"));
    if (finishing_minutes) fireEvent.press(screen.getByTestId("finalizar-agora"));
    await waitFor(() => expect(perguntarPagamento).toHaveBeenCalledWith("a1", { cliente: "Bia" }));
    expect(chamadas()[0][0]).toBe("/attendances/a1/finish");
    await waitFor(() => expect(screen.queryByTestId("agindo")).toBeNull());
  });
});
