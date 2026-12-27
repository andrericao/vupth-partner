import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import MyDayScreen from "../../app/(professional)/my-day";
import { api } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { formatarReais } from "@lib/dinheiro";
import { useAttendanceStore } from "@store/attendance.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// faltas-de-teste-da-varredura (DEC-488): Relatórios do profissional, com as stores de verdade.
let mockFila: { professionals: unknown[] } | undefined;
jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));
jest.mock("@hooks/useQueuePolling", () => ({ useQueuePolling: () => ({ data: mockFila }) }));
jest.mock("@hooks/useVoltarAoTopo", () => ({
  useVoltarAoTopo: () => ({ current: null }),
  usePilulaTopo: () => ({ visivel: false, onScroll: jest.fn(), subir: jest.fn() }),
}));
jest.mock("@components/PerfilAtual", () => ({ PerfilAtual: () => null }));
jest.mock("@lib/confirmar", () => ({ ...jest.requireActual("@lib/confirmar"), confirmar: jest.fn() }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), post: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));
jest.setTimeout(30000);
configure({ asyncUtilTimeout: 8000 });

const get = api.get as jest.Mock;
const post = api.post as jest.Mock;
const profissionalInicial = useProfessionalStore.getState();
const atendimentosInicial = useAttendanceStore.getState();

const parcelas = (receives: number) => ({
  client_total: receives + 3, receives, gateway_fee: 1, app_fee: 1, rounding_fee: 1,
  without_split_value: 0, without_split_count: 0, penalty: 0, fit_in_extra: 0, discount: 0,
});
const corte = (id: string, received: boolean) => ({ attendance_id: id, received, parcels: parcelas(30) });
const relatorio = (r: Record<string, unknown> = {}) => ({
  totalAttendances: 2, totalRevenue: 66, avgDurationMinutes: 30, topService: "CORTE_SIMPLES", netRevenue: 60,
  cuts: [corte("a1", true), corte("a2", false)],
  parcels_paid_total: parcelas(30), paymentPendingCount: 1, paymentPendingValue: 32.9,
  ...r,
});
const atendimento = (id: string, clientName: string, status = "FINISHED") => ({
  id, clientName, status, services: [{ id: "s1", customName: "Corte", estimatedMinutes: 30 }],
  totalValue: 33, scheduledTime: "2026-12-25T13:00:00Z", durationInMinutes: 30, payment_status: null,
});
const pendente = { attendance_id: "a2", status: "PENDING", amount: 32.9, client_name: "Bia", finished_at: null, claimed_at: null };

/** O que cada rota responde; um Error faz a rota falhar. */
let rotas: Record<string, unknown>;
const pedidos = (url: string) => get.mock.calls.filter(([u]) => u === url).map(([, c]) => c?.params ?? {});
const abrir = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  renderWithProvider(
    <QueryClientProvider client={qc}>
      <MyDayScreen />
    </QueryClientProvider>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFila = { professionals: [{ id: "p1", queue_count: 3, estimated_wait_minutes: 45 }] };
  rotas = {
    "/professional/me/reports": relatorio(),
    "/professional/me/fee-notice": { show: false, fees_active: true },
    "/professional/me/pending-payments": { awaiting_count: 0, items: [pendente] },
    "/attendances": { items: [atendimento("a1", "Ana")], hasNext: false },
    "/professional/p1/service-items": [],
  };
  get.mockImplementation(async (url: string) => {
    const resposta = url in rotas ? rotas[url] : new Error(`sem resposta: ${url}`);
    if (resposta instanceof Error) throw resposta;
    return { data: resposta };
  });
  post.mockResolvedValue({ data: {} });
  useProfessionalStore.setState({ professional: { id: "p1", establishment_id: "e1" } as never, myServices: [] });
  useAttendanceStore.setState({ history: [] });
});

afterAll(() => {
  useProfessionalStore.setState(profissionalInicial, true);
  useAttendanceStore.setState(atendimentosInicial, true);
});

describe("Relatórios do profissional", () => {
  it("“Você recebeu” traz só o recebido, e o que falta vem embaixo", async () => {
    abrir();
    expect(await screen.findByText("Você recebeu")).toBeTruthy();
    expect(screen.getByTestId("relatorio-voce-recebeu")).toHaveTextContent(`Você recebeu${formatarReais(30)}`);
    expect(screen.getByText(`Mais ${formatarReais(32.9)} a receber, de 1 atendimento.`)).toBeTruthy();
    expect(screen.getByText("45 min")).toBeTruthy();
    expect(await screen.findByText("Ana")).toBeTruthy();
  });

  it("nada recebido: o cartão diz “A receber”, e não que recebeu zero", async () => {
    rotas["/professional/me/reports"] = relatorio({ cuts: [corte("a2", false)], parcels_paid_total: parcelas(0) });
    abrir();
    expect(await screen.findByTestId("relatorio-a-receber")).toHaveTextContent(`A receber${formatarReais(32.9)}`);
    expect(screen.queryByText("Você recebeu")).toBeNull();
  });

  it("relatório que não carrega avisa, não mostra zero, e tenta de novo", async () => {
    rotas["/professional/me/reports"] = new Error("sem rede");
    abrir();
    expect(await screen.findByText("Não foi possível carregar o relatório.")).toBeTruthy();
    expect(screen.queryByText("Receita")).toBeNull();
    expect(screen.queryByText("Atendimentos")).toBeNull();
    expect(screen.queryByText("Sem expediente no período")).toBeNull();
    rotas["/professional/me/reports"] = relatorio();
    fireEvent.press(screen.getByText("Tentar novamente"));
    expect(await screen.findByText("Você recebeu")).toBeTruthy();
    expect(screen.getByText("Sem expediente no período")).toBeTruthy();
  });

  it("fila ainda não lida mostra “—”, e não zero", async () => {
    mockFila = undefined;
    abrir();
    await screen.findByText("Você recebeu");
    expect(screen.getAllByText("—")).toHaveLength(2);
  });

  it("pendentes que não carregam não viram “Nenhum pagamento pendente”", async () => {
    rotas["/professional/me/pending-payments"] = new Error("sem rede");
    abrir();
    fireEvent.press(screen.getByTestId("aba-relatorio-pendentes"));
    expect(await screen.findByText("Não foi possível carregar os pagamentos pendentes.")).toBeTruthy();
    expect(screen.queryByTestId("pendentes-vazio")).toBeNull();
    rotas["/professional/me/pending-payments"] = { awaiting_count: 0, items: [] };
    fireEvent.press(screen.getByText("Tentar novamente"));
    expect(await screen.findByText("Nenhum pagamento pendente.")).toBeTruthy();
  });

  it("depois do “Recebi”, o relatório é relido e o “A receber” sai", async () => {
    (confirmar as jest.Mock).mockResolvedValue(true);
    abrir();
    await screen.findByTestId("relatorio-a-receber");
    fireEvent.press(screen.getByTestId("aba-relatorio-pendentes"));
    rotas["/professional/me/reports"] = relatorio({
      cuts: [corte("a1", true), corte("a2", true)], parcels_paid_total: parcelas(60), paymentPendingCount: 0, paymentPendingValue: 0,
    });
    rotas["/professional/me/pending-payments"] = { awaiting_count: 0, items: [] };
    fireEvent.press(await screen.findByTestId("recebi-a2"));
    expect(await screen.findByText("Nenhum pagamento pendente.")).toBeTruthy();
    expect(post).toHaveBeenCalledWith("/attendances/a2/payment/confirm", undefined);
    fireEvent.press(screen.getByTestId("aba-relatorio-historico"));
    await waitFor(() =>
      expect(screen.getByTestId("relatorio-voce-recebeu")).toHaveTextContent(`Você recebeu${formatarReais(60)}`)
    );
    expect(screen.queryByTestId("relatorio-a-receber")).toBeNull();
  });

  it("“Recebi” cancelado não confirma nada", async () => {
    (confirmar as jest.Mock).mockResolvedValue(false);
    abrir();
    fireEvent.press(screen.getByTestId("aba-relatorio-pendentes"));
    fireEvent.press(await screen.findByTestId("recebi-a2"));
    await waitFor(() => expect(confirmar).toHaveBeenCalled());
    expect(post).not.toHaveBeenCalled();
  });

  it("o período e o status escolhidos vão no pedido do histórico", async () => {
    abrir();
    await screen.findByText("Ana");
    rotas["/attendances"] = { items: [], hasNext: false };
    fireEvent.press(screen.getByText("Semana"));
    expect(await screen.findByText("Nenhum atendimento nos últimos 7 dias")).toBeTruthy();
    fireEvent.press(screen.getByText("Cancelados"));
    await waitFor(() => expect(pedidos("/attendances").at(-1)).toMatchObject({ professionalId: "p1", status: "CANCELLED", page: 0 }));
    const { dateFrom, dateTo } = pedidos("/attendances").at(-1);
    expect(dateFrom < dateTo).toBe(true);
    expect(pedidos("/professional/me/reports").at(-1)).toMatchObject({ dateFrom, dateTo });
  });

  it("histórico que não carrega avisa e tenta de novo, sem esconder o relatório", async () => {
    rotas["/attendances"] = new Error("sem rede");
    abrir();
    expect(await screen.findByText("Não foi possível carregar os atendimentos.")).toBeTruthy();
    expect(await screen.findByText("Você recebeu")).toBeTruthy();
    expect(screen.queryByText("Nenhum atendimento hoje")).toBeNull();
    rotas["/attendances"] = { items: [atendimento("a1", "Ana")], hasNext: false };
    fireEvent.press(screen.getByText("Tentar novamente"));
    expect(await screen.findByText("Ana")).toBeTruthy();
  });
});
