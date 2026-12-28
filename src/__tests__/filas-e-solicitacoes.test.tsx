import { Alert } from "react-native";
import { act, configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router } from "expo-router";
import type { ReactElement } from "react";

import FilasDoDono from "../../app/(owner)/(tabs)/queues";
import Solicitacoes from "../../app/(professional)/cut-requests";
import { api } from "@lib/api";
import { avisar, confirmar, escolherOpcao } from "@lib/confirmar";
import { useAuthStore } from "@store/auth.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// casos-de-teste-por-recurso (DEC-446): as Solicitacoes do profissional e as Filas do dono, a tela inteira.
let mockFilas: Record<string, unknown>;
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
jest.mock("@hooks/useVoltarAoTopo", () => ({
  useVoltarAoTopo: () => ({ current: null }),
  usePilulaTopo: () => ({ visivel: false, subir: jest.fn(), aoRolar: jest.fn() }),
}));
jest.mock("@hooks/useQueuePolling", () => ({
  useQueuePolling: () => mockFilas,
  useProfessionalsWithQueueQuery: () => ({ data: undefined }),
}));
jest.mock("@lib/confirmar", () => ({
  ...jest.requireActual("@lib/confirmar"),
  confirmar: jest.fn(),
  avisar: jest.fn(),
  escolherOpcao: jest.fn(),
}));
jest.mock("@lib/api", () => ({
  API_ENV: "test",
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const rede = api as unknown as Record<"get" | "patch", jest.Mock>;
const profInicial = useProfessionalStore.getState();
const lojaInicial = useEstablishmentStore.getState();
const relerCadastro = jest.fn();
const mudarStatus = jest.fn();
let alerta: jest.SpyInstance;
let pedidos: Record<string, unknown>[];

const HORA = 3_600_000;
const daqui = (ms: number) => new Date(Date.now() + ms).toISOString();
const pedido = (parte: Record<string, unknown> = {}) => ({
  id: "c1",
  status: "PENDING",
  client_name: "Bia",
  service_item_ids: ["s1", "s2"],
  expires_at: daqui(HORA / 6),
  created_at: daqui(-60_000),
  desired_time: null,
  ...parte,
});
const deOutroDia = (parte: Record<string, unknown> = {}) =>
  pedido({ desired_time: daqui(72 * HORA), expires_at: daqui(72 * HORA), ...parte });
const abrir = async (tela: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  renderWithProvider(<QueryClientProvider client={qc}>{tela}</QueryClientProvider>);
  await act(async () => undefined);
};
const buscas = () => rede.get.mock.calls.filter(([url]) => url === "/attendances/cut-requests").length;
const respostas = () => rede.patch.mock.calls.map(([url, corpo]) => [url, corpo]);

beforeEach(() => {
  jest.clearAllMocks();
  pedidos = [pedido()];
  rede.get.mockImplementation(async (url: string) => {
    if (url === "/attendances/cut-requests") return { data: pedidos };
    if (url === "/features/me") return { data: { enabled: [] } };
    return { data: [] };
  });
  rede.patch.mockResolvedValue({ data: {} });
  relerCadastro.mockResolvedValue(undefined);
  mudarStatus.mockResolvedValue(undefined);
  (avisar as jest.Mock).mockResolvedValue(undefined);
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  useAuthStore.setState({ isAuthenticated: true } as never);
  useProfessionalStore.setState({
    professional: { id: "p1", name: "Ana", establishment_id: "e1", work_status: "OFF" } as never,
    myServices: [
      { id: "s1", customName: "Corte", price: 30 },
      { id: "s2", customName: "Barba", price: 20 },
    ] as never,
    fetchMe: relerCadastro,
    updateMyStatus: mudarStatus,
  });
  useEstablishmentStore.setState({ establishment: { id: "e1", name: "Barbearia Um" } as never });
});
afterEach(() => alerta.mockRestore());
afterAll(() => {
  useProfessionalStore.setState(profInicial, true);
  useEstablishmentStore.setState(lojaInicial, true);
});

describe("Solicitações do profissional", () => {
  it("mostra quem pediu, os serviços com a soma e o que acontece ao aceitar", async () => {
    await abrir(<Solicitacoes />);
    expect(await screen.findByText("Bia")).toBeTruthy();
    expect(screen.getByText(/Corte \+ Barba · R\$\s?50,00/)).toBeTruthy();
    expect(screen.getByText("10 min")).toBeTruthy();
    expect(screen.getByText("Quer assim que abrir")).toBeTruthy();
    expect(screen.getByText(/entra no fim da sua fila/)).toBeTruthy();
  });

  it("sem pedido, ou só com pedido vencido: diz que não há nenhum", async () => {
    pedidos = [pedido({ expires_at: daqui(-1000) })];
    await abrir(<Solicitacoes />);
    expect(await screen.findByText("Nenhum pedido de atendimento")).toBeTruthy();
    expect(screen.queryByText("Aceitar")).toBeNull();
  });

  it("a lista não carregou: avisa, e não diz que não há pedido", async () => {
    rede.get.mockRejectedValue(new Error("rede"));
    await abrir(<Solicitacoes />);
    expect(await screen.findByTestId("solicitacoes-erro")).toBeTruthy();
    expect(screen.queryByText("Nenhum pedido de atendimento")).toBeNull();
  });

  it("aceitar o de hoje: relê a lista e põe o profissional em Trabalhando", async () => {
    await abrir(<Solicitacoes />);
    fireEvent.press(await screen.findByText("Aceitar"));
    await waitFor(() => expect(mudarStatus).toHaveBeenCalledWith("WORKING"));
    expect(respostas()).toEqual([["/attendances/cut-requests/c1/accept", undefined]]);
    expect(buscas()).toBe(2);
    expect(avisar).not.toHaveBeenCalled();
  });

  it("aceitar o de outro dia: diz para quando ficou, sem mudar o status", async () => {
    pedidos = [deOutroDia()];
    await abrir(<Solicitacoes />);
    expect(await screen.findByText(/fica agendado para esse dia/)).toBeTruthy();
    fireEvent.press(screen.getByText("Aceitar"));
    await waitFor(() =>
      expect(avisar).toHaveBeenCalledWith({ titulo: "Agendado", mensagem: expect.stringMatching(/^Fica agendado para .+\.$/) })
    );
    await waitFor(() => expect(buscas()).toBe(2));
    expect(mudarStatus).not.toHaveBeenCalled();
  });

  it("recusar: só recusa", async () => {
    await abrir(<Solicitacoes />);
    fireEvent.press(await screen.findByText("Recusar"));
    await waitFor(() => expect(buscas()).toBe(2));
    expect(respostas()).toEqual([["/attendances/cut-requests/c1/refuse", undefined]]);
    expect(mudarStatus).not.toHaveBeenCalled();
  });

  it("dia fechado: antes de liberar, mostra quem entra junto; voltar não aceita ninguém", async () => {
    pedidos = [deOutroDia({ agenda_requested: true })];
    const lista = rede.get.getMockImplementation()!;
    rede.get.mockImplementation(async (url: string) =>
      url.endsWith("/accept-preview") ? { data: [pedidos[0], deOutroDia({ id: "c2", client_name: "Caio" })] } : lista(url)
    );
    (escolherOpcao as jest.Mock).mockResolvedValue(null);
    (confirmar as jest.Mock).mockResolvedValue(false);
    await abrir(<Solicitacoes />);
    expect(await screen.findByText(/abre a agenda desse dia/)).toBeTruthy();
    fireEvent.press(screen.getByText("Aceitar"));
    await waitFor(() => expect(escolherOpcao).toHaveBeenCalledWith(expect.objectContaining({ mensagem: expect.stringContaining("Caio") })));
    await act(async () => undefined);
    expect(rede.patch).not.toHaveBeenCalled();
    expect(avisar).not.toHaveBeenCalled();
  });

  it("o servidor recusou: mostra o erro e libera os botões", async () => {
    rede.patch.mockRejectedValue(new Error("409"));
    await abrir(<Solicitacoes />);
    fireEvent.press(await screen.findByText("Aceitar"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível decidir a solicitação."));
    expect(mudarStatus).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Recusar"));
    await waitFor(() => expect(rede.patch).toHaveBeenCalledTimes(2));
  });
});

describe("Filas do dono", () => {
  const atendimento = (id: string, clientName: string, status: string) => ({
    id,
    clientName,
    status,
    totalValue: 32.9,
    services: [{ customName: "Corte" }, { customName: "Barba" }],
  });
  const profissional = (parte: Record<string, unknown> = {}) => ({
    id: "p1",
    name: "Ana",
    specialty: null,
    queue_count: 1,
    estimated_wait_minutes: 30,
    current_attendance: null,
    waiting_list: [],
    ...parte,
  });
  const filas = (parte: Record<string, unknown>) => {
    mockFilas = { data: undefined, isLoading: false, isError: false, refetch: jest.fn(), ...parte };
  };

  it.each([
    [0, "Ninguém esperando agora"],
    [1, "1 pessoa esperando agora"],
    [3, "3 pessoas esperando agora"],
  ])("com %s na espera, diz “%s”", async (total_in_queue, texto) => {
    filas({ data: { total_in_queue, professionals: [profissional()] } });
    await abrir(<FilasDoDono />);
    expect(screen.getByText(texto)).toBeTruthy();
    expect(screen.queryByText("Nenhum profissional cadastrado")).toBeNull();
  });

  it("toca no profissional: abre quem está na cadeira e na espera, e leva à fila detalhada", async () => {
    filas({
      data: {
        total_in_queue: 1,
        professionals: [
          profissional({ current_attendance: atendimento("a1", "Bia", "PAUSED"), waiting_list: [atendimento("a2", "Caio", "SCHEDULED")] }),
        ],
      },
    });
    await abrir(<FilasDoDono />);
    expect(screen.queryByText("Bia")).toBeNull();
    fireEvent.press(screen.getByText("Ana"));
    expect(screen.getByText("Pausado")).toBeTruthy();
    expect(screen.getByText("Aguardando")).toBeTruthy();
    expect(screen.getAllByText("Corte, Barba")).toHaveLength(2);
    fireEvent.press(screen.getByText("Ver fila detalhada"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/(owner)/professional-queue",
      params: { professionalId: "p1", establishmentId: "e1", professionalName: "Ana" },
    });
  });

  it("profissional sem ninguém: diz isso ao abrir", async () => {
    filas({ data: { total_in_queue: 0, professionals: [profissional({ queue_count: 0 })] } });
    await abrir(<FilasDoDono />);
    fireEvent.press(screen.getByText("Ana"));
    expect(screen.getByText("Nenhum cliente na fila")).toBeTruthy();
  });

  it("loja sem profissional: leva a adicionar", async () => {
    filas({ data: { total_in_queue: 0, professionals: [] } });
    await abrir(<FilasDoDono />);
    expect(screen.getByText("Nenhum profissional cadastrado")).toBeTruthy();
    fireEvent.press(screen.getByText("Adicionar profissional"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/(owner)/add-professional", params: { establishmentId: "e1" } });
  });

  it("não carregou: avisa, e não diz que a loja não tem profissional", async () => {
    filas({ isError: true });
    await abrir(<FilasDoDono />);
    expect(screen.getByTestId("filas-erro")).toBeTruthy();
    expect(screen.queryByText("Nenhum profissional cadastrado")).toBeNull();
    expect(screen.queryByText("Carregando...")).toBeNull();
  });

  it("falhou ao atualizar, com a fila já na tela: a fila continua", async () => {
    filas({ isError: true, data: { total_in_queue: 1, professionals: [profissional()] } });
    await abrir(<FilasDoDono />);
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.queryByTestId("filas-erro")).toBeNull();
  });
});
