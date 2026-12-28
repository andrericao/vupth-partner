import { act, configure, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import ProfessionalQueueScreen from "../../app/(professional)/queue";
import { api } from "@lib/api";
import { useAuthStore } from "@store/auth.store";
import { useAttendanceStore } from "@store/attendance.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// deixar-agindo (DEC-539 a 567: cadeiras e trilha): o ciclo na Fila do profissional. A store do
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
  aoContaDesativada: jest.fn(),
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
    expect(screen.queryByTestId("trilha")).toBeNull();
    expect(screen.getByText("Finalize para iniciar o próximo")).toBeTruthy();
    expect(screen.queryByTestId("agindo")).toBeNull();
  });

  it("aplicando: Iniciar começa a agir direto com o tempo do cadastro, Finalizar só no menu; depois, o próximo fica liberado", async () => {
    const espera = [pintura("a2", "Dora", "SCHEDULED")];
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS"), waiting_list: espera });
    await abrir();
    const iniciar = await screen.findByTestId("trilha-iniciar");
    expect(screen.getByText("Aplicação")).toBeTruthy();
    expect(screen.getByText("Acabamento")).toBeTruthy();
    expect(screen.getByTestId("trilha-falta").props.children.join("")).toBe("15 min");
    expect(screen.getByText("Deixe agindo para iniciar o próximo")).toBeTruthy();
    expect(screen.getByText("Pausar")).toBeTruthy();
    expect(screen.queryByText("Finalizar")).toBeNull();
    fireEvent.press(screen.getByLabelText("Opções de Bia"));
    expect(screen.getByText("Finalizar atendimento")).toBeTruthy();
    depoisDoPatch({ processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(30))], waiting_list: espera });
    fireEvent.press(iniciar);
    expect(screen.queryByTestId("modal-tempo-agindo")).toBeNull();
    await waitFor(() => expect(chamadas()).toEqual([["/attendances/a1/process", undefined]]));
    expect(await screen.findByText("Agindo (1)")).toBeTruthy();
    expect(screen.getByLabelText("Bia, Faltam 30 min")).toBeTruthy();
    expect(screen.getByText("Ninguém em atendimento. Toque em um cliente para ver.")).toBeTruthy();
    expect(screen.getByText("Iniciar próximo")).toBeTruthy();
  });

  it("o cartão abre com a trilha; recolhe pela seta ou tocando fora, e rolar não recolhe", async () => {
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS") });
    await abrir();
    const aberta = () => !!screen.queryByTestId("trilha-etapa-1");
    const toque = (alvo: string, de: number, ate: number) => {
      const ev = (pageY: number) => ({ nativeEvent: { pageY }, stopPropagation: () => undefined });
      fireEvent(screen.getByTestId(alvo), "touchStart", ev(de));
      fireEvent(screen.getByTestId(alvo), "touchEnd", ev(ate));
    };
    await screen.findByTestId("trilha");
    expect(aberta()).toBe(true);
    toque("trilha", 100, 100);
    toque("fila-conteudo", 100, 300);
    expect(aberta()).toBe(true);
    toque("fila-conteudo", 100, 102);
    expect(aberta()).toBe(false);
    expect(screen.getByText("● Aplicação · 15 min")).toBeTruthy();
    expect(screen.getByTestId("trilha-iniciar")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Abrir as etapas de Bia"));
    expect(aberta()).toBe(true);
    fireEvent.press(screen.getByTestId("trilha-seta"));
    expect(aberta()).toBe(false);
  });

  it("pausar e retomar na aplicação continuam no cartão", async () => {
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS") });
    await abrir();
    depoisDoPatch({ current_attendance: pintura("a1", "Bia", "PAUSED") });
    fireEvent.press(await screen.findByText("Pausar"));
    expect(await screen.findByText("Retomar")).toBeTruthy();
    expect(screen.getByText("● Pausado · 15 min")).toBeTruthy();
  });

  it("chave desligada no meio: quem está em revisão ainda finaliza pela trilha", async () => {
    rede.get.mockImplementation(async (url: string) => ({ data: url === "/features/me" ? { enabled: [] } : [] }));
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS", 1) });
    await abrir();
    expect(screen.queryByTestId("trilha-iniciar")).toBeNull();
    expect(screen.getByTestId("trilha-finalizar")).toBeTruthy();
  });

  it("alterar o tempo: toca no tempo, salva, e a ordem das cadeiras se refaz", async () => {
    const lia = pintura("a2", "Lia", "PROCESSING", 0, daqui(22));
    servidor({ processing_list: [lia, pintura("a1", "Dora", "PROCESSING", 0, daqui(6))] });
    await abrir();
    const ordem = () => screen.getAllByTestId(/^cadeira-/).map((c) => c.props.testID);
    expect(ordem()).toEqual(["cadeira-a1", "cadeira-a2"]);
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    fireEvent.press(screen.getByTestId("trilha-tempo"));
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
    expect(screen.getByTestId("trilha-falta")).toHaveTextContent("0 min"); // a cadeira mostra o mesmo tempo
    depoisDoPatch({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS", 1), paused_attendance: { ...caio, status: "PAUSED" }, processing_list: [] });
    fireEvent.press(screen.getByTestId("trilha-pausar"));
    expect(await screen.findByText("O tempo de Caio parou.")).toBeTruthy();
    expect(screen.getByText("Aplicação · 2ª demão")).toBeTruthy();
    expect(screen.getByText(/pausado, volta sozinho/)).toBeTruthy();
    // A etapa 2 volta a ser a proxima: o tracejado e um desenho, e nao uma borda, que o Android deixava quadrada.
    expect(within(screen.getByTestId("trilha-etapa-2")).getByTestId("anel-tracejado")).toBeTruthy();
    expect(within(screen.getByTestId("trilha-etapa-1")).queryByTestId("anel-tracejado")).toBeNull();
    expect(screen.queryByText("Pausar")).toBeNull();

    depoisDoPatch({ current_attendance: caio, processing_list: [pintura("a1", "Bia", "PROCESSING", 1, daqui(30))] });
    fireEvent.press(await screen.findByTestId("trilha-iniciar"));
    expect(await screen.findByText("De volta com Caio.")).toBeTruthy();
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    expect(screen.getByText("Aplicação · 2ª demão")).toBeTruthy();
    fireEvent.press(screen.getByTestId("cadeira-atual"));
    expect(screen.getByLabelText("Opções de Caio")).toBeTruthy();
    expect(chamadas()).toEqual([["/attendances/a1/review", undefined], ["/attendances/a1/process", undefined]]);
  });

  it("tocar na cadeira de outro cliente abre o cartão dele com as etapas (etapa 25, 27/12)", async () => {
    servidor({ current_attendance: pintura("a2", "Dora", "IN_PROGRESS"), processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(5))] });
    await abrir();
    const ev = { nativeEvent: { pageY: 100 }, stopPropagation: () => undefined };
    // O toque de verdade: alem do press, o fim do toque sobe ate a fila se ninguem o parar.
    const tocar = (id: string) => {
      fireEvent(screen.getByTestId(id), "touchStart", ev);
      fireEvent.press(screen.getByTestId(id));
      fireEvent(screen.getByTestId(id), "touchEnd", ev);
    };
    await screen.findByTestId("trilha");
    tocar("cadeira-a1");
    expect(screen.getByLabelText("Opções de Bia")).toBeTruthy();
    expect(screen.getByTestId("trilha-tempo")).toBeTruthy();
    tocar("fila-conteudo");
    expect(screen.queryByTestId("trilha-tempo")).toBeNull();
    tocar("cadeira-atual");
    expect(screen.getByLabelText("Opções de Dora")).toBeTruthy();
    expect(screen.getByTestId("trilha-etapa-1")).toBeTruthy();
  });

  it("recolher vale só para aquele cliente: o próximo atendimento vem aberto", async () => {
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS") });
    await abrir();
    fireEvent.press(await screen.findByTestId("trilha-seta"));
    expect(screen.queryByTestId("trilha-etapa-1")).toBeNull();
    servidor({ current_attendance: pintura("a2", "Dora", "IN_PROGRESS") });
    act(() => useProfessionalStore.setState({ myServices: [{ id: "s1" }] as never }));
    expect(await screen.findByLabelText("Opções de Dora")).toBeTruthy();
    expect(screen.getByTestId("trilha-etapa-1")).toBeTruthy();
  });

  it("o toque no cartão de quem age (DEC-572): recolhido abre as etapas, aberto mostra Finalizar e Remover", async () => {
    servidor({ processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(5))] });
    await abrir();
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    fireEvent.press(screen.getByTestId("trilha-seta"));
    expect(screen.queryByTestId("trilha-etapa-1")).toBeNull();
    fireEvent.press(screen.getByLabelText("Abrir as etapas de Bia"));
    expect(screen.getByTestId("trilha-etapa-1")).toBeTruthy();
    expect(screen.queryByTestId("menu-acao-remover")).toBeNull();
    fireEvent.press(screen.getByLabelText("Opções de Bia"));
    expect(screen.getAllByTestId(/^menu-acao-/).map((x) => x.props.testID)).toEqual(["menu-acao-finalizar", "menu-acao-remover"]);
  });

  it("uma etapa por vez: avisa de quem é, sem chamar o servidor", async () => {
    servidor({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS", 1), processing_list: [pintura("a2", "Dora", "PROCESSING", 0, daqui(5))] });
    await abrir();
    fireEvent.press(screen.getByTestId("cadeira-a2"));
    fireEvent.press(screen.getByTestId("trilha-pausar"));
    expect(await screen.findByText("Termine a revisão de Bia primeiro.")).toBeTruthy();
    expect(rede.patch).not.toHaveBeenCalled();
  });

  it("a revisão foi aberta em outro aparelho: o servidor recusa e o aviso é o mesmo", async () => {
    servidor({ processing_list: [pintura("a2", "Dora", "PROCESSING", 0, daqui(5))] });
    await abrir();
    rede.patch.mockRejectedValueOnce({ response: { data: { code: "REVIEW_IN_PROGRESS", client_name: "Bia" } } });
    fireEvent.press(screen.getByTestId("cadeira-a2"));
    fireEvent.press(screen.getByTestId("trilha-pausar"));
    expect(await screen.findByText("Termine a revisão de Bia primeiro.")).toBeTruthy();
  });

  it("acabamento: Iniciar começa, e só o fim dele pergunta o pagamento", async () => {
    servidor({ processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(5))] });
    await abrir();
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    depoisDoPatch({ current_attendance: pintura("a1", "Bia", "IN_PROGRESS", 0, null, { stage: "FINISHING", application_spent_minutes: 18, processing_spent_minutes: 41 }), waiting_list: [base("a2", "Dora", "Barba")] });
    fireEvent.press(screen.getByTestId("trilha-iniciar"));
    expect(await screen.findByTestId("trilha-finalizar")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("agindo")).toBeNull());
    expect(screen.queryByTestId("trilha-iniciar")).toBeNull();
    expect(screen.queryByText("Pausar")).toBeNull();
    expect(screen.getByText("18 min")).toBeTruthy();
    expect(screen.getByText("41 min")).toBeTruthy();
    // O verde do ✓ tambem e desenho: como fundo, no Android a etapa 2 saia quadrada.
    const feitas = [1, 2, 3].map((n) => !!within(screen.getByTestId(`trilha-bola-${n}`)).queryByTestId("anel-disco"));
    expect(feitas).toEqual([true, true, false]);
    expect(screen.getByText("Finalize para iniciar o próximo")).toBeTruthy();
    expect(perguntarPagamento).not.toHaveBeenCalled();
    depoisDoPatch({});
    fireEvent.press(screen.getByTestId("trilha-finalizar"));
    await waitFor(() => expect(perguntarPagamento).toHaveBeenCalledWith("a1", { cliente: "Bia" }));
    expect(chamadas().map(([url]) => url)).toEqual(["/attendances/a1/finishing", "/attendances/a1/finish"]);
  });

  it.each([15, 0])("finalizar direto de quem está agindo, com acabamento de %d min: pergunta o pagamento com o nome dele", async (finishing_minutes) => {
    servidor({ processing_list: [pintura("a1", "Bia", "PROCESSING", 0, daqui(5), { finishing_minutes })] });
    await abrir();
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    expect(!!screen.queryByTestId("trilha-iniciar")).toBe(finishing_minutes > 0);
    expect(!!screen.queryByTestId("trilha-etapa-3")).toBe(finishing_minutes > 0);
    depoisDoPatch({ processing_list: [] });
    fireEvent.press(screen.getByTestId("trilha-finalizar"));
    await waitFor(() => expect(perguntarPagamento).toHaveBeenCalledWith("a1", { cliente: "Bia" }));
    expect(chamadas()[0][0]).toBe("/attendances/a1/finish");
    await waitFor(() => expect(screen.queryByTestId("agindo")).toBeNull());
  });

  // qr-do-pix-no-profissional (DEC-525): sem app, quem estava agindo tambem paga pelo QR.
  it("finalizar direto de quem está agindo e não tem o app oferece o QR do Pix", async () => {
    servidor({ processing_list: [{ ...pintura("a1", "Bia", "PROCESSING", 0, daqui(5)), has_app: false }] });
    await abrir();
    fireEvent.press(screen.getByTestId("cadeira-a1"));
    depoisDoPatch({ processing_list: [] });
    fireEvent.press(screen.getByTestId("trilha-finalizar"));
    await waitFor(() =>
      expect(perguntarPagamento).toHaveBeenCalledWith("a1", { cliente: "Bia", mostrarQr: expect.any(Function) })
    );
  });
});
