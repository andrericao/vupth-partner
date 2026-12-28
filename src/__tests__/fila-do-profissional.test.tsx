import { Alert } from "react-native";
import { act, configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router } from "expo-router";

import ProfessionalQueueScreen from "../../app/(professional)/queue";
import { api } from "@lib/api";
import { buscarAgendaAberta } from "@lib/agendaAberta";
import { avisar, confirmar } from "@lib/confirmar";
import { confirmarComArtigo } from "@lib/confirmarComArtigo";
import { confirmarRecebimento, perguntarPagamento } from "@lib/pagamento";
import { perguntarValorRecebido } from "@lib/bonificacao";
import { mostrarAvisoDeTaxas } from "@lib/avisoDeTaxas";
import { useAuthStore } from "@store/auth.store";
import { useAttendanceStore } from "@store/attendance.store";
import { useIntervalStore } from "@store/interval.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// faltas-de-teste-da-varredura, 24 de 24 (DEC-481): a Fila do profissional, a tela inteira. A store do
// atendimento e a de verdade; a rede e falsa e a fila e a que o servidor devolveria.
let mockProf: Record<string, unknown> | null;
let mockLoja: string;
// Os outros da loja, tambem quem esta Fora: com alguem aqui, "o primeiro" e "o ultimo" existem (DEC-602).
let mockColegas: { id: string }[];
let diaFechado: boolean;
let mockMinutos: number;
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
    data: { id: "e1", open_status: mockLoja, professionals: [...(mockProf ? [mockProf] : []), ...mockColegas] },
    isLoading: false,
    refetch: mockReler,
  }),
}));
jest.mock("@hooks/useLembreteDaAgenda", () => ({ useLembreteDaAgenda: jest.fn() }));
jest.mock("@lib/confirmar", () => ({ ...jest.requireActual("@lib/confirmar"), confirmar: jest.fn(), avisar: jest.fn() }));
jest.mock("@lib/agendaAberta", () => ({ ...jest.requireActual("@lib/agendaAberta"), buscarAgendaAberta: jest.fn() }));
jest.mock("@lib/confirmarComArtigo", () => ({ confirmarComArtigo: jest.fn() }));
jest.mock("@lib/pagamento", () => ({ perguntarPagamento: jest.fn(), confirmarRecebimento: jest.fn() }));
jest.mock("@lib/bonificacao", () => ({
  ...jest.requireActual("@lib/bonificacao"),
  perguntarValorRecebido: jest.fn(),
}));
jest.mock("@lib/avisoDeTaxas", () => ({
  ...jest.requireActual("@lib/avisoDeTaxas"),
  mostrarAvisoDeTaxas: jest.fn(),
}));
jest.mock("@lib/feedbackDoApp", () => ({ pedirFeedbackDoApp: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@lib/fusoDaLoja", () => ({
  ...jest.requireActual("@lib/fusoDaLoja"),
  agoraNaLoja: () => ({ minutos: mockMinutos, dia: "2026-12-26" }),
}));
jest.mock("@lib/api", () => ({
  API_ENV: "test",
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));
jest.setTimeout(30000);
configure({ asyncUtilTimeout: 8000 });

const rede = api as unknown as Record<"get" | "patch" | "delete", jest.Mock>;
const perguntar = confirmar as jest.Mock;
const perguntarComArtigo = confirmarComArtigo as jest.Mock;
const pagamento = perguntarPagamento as jest.Mock;
const recebimento = confirmarRecebimento as jest.Mock;
const valorRecebido = perguntarValorRecebido as jest.Mock;
const profInicial = useProfessionalStore.getState();
const atendimentoInicial = useAttendanceStore.getState();
const refeicoesInicial = useIntervalStore.getState();
const mudarStatus = jest.fn();
const mudarAceitando = jest.fn();
let alerta: jest.SpyInstance;
let refeicoes: Record<string, unknown>[];
let tolerancia: Record<string, unknown>;

const cliente = (id: string, clientName: string, status = "SCHEDULED") => ({
  id,
  clientName,
  services: [{ id: `s-${id}`, customName: "Corte", estimatedMinutes: 30 }],
  totalValue: 32.9,
  estimatedMinutes: 30,
  status,
});
const servidor = (parte: Record<string, unknown>) => {
  mockProf = { id: "p1", name: "Ana", queue_count: 0, estimated_wait_minutes: 0, current_attendance: null, waiting_list: [], ...parte };
};
const profissional = (parte: Record<string, unknown> = {}) =>
  useProfessionalStore.setState({
    professional: { id: "p1", name: "Ana", establishment_id: "e1", work_status: "WORKING", accepting_new: true, ...parte } as never,
  });
const recusa = (status: number, data: Record<string, unknown>) => Object.assign(new Error("recusado"), { response: { status, data } });
const almoco = (parte: Record<string, unknown> = {}) => ({
  intervalId: "r1",
  type: "RECURRENT",
  status: "SCHEDULED",
  description: "Almoço",
  fixedStartTime: "12:00:00",
  durationMinutes: 60,
  ...parte,
});

const abrir = async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  renderWithProvider(
    <QueryClientProvider client={qc}>
      <ProfessionalQueueScreen />
    </QueryClientProvider>
  );
  await act(async () => undefined);
};
const chamadas = () => rede.patch.mock.calls.map(([url]) => url);
const tocarNoMenu = async (nome: string, acao: string) => {
  fireEvent.press(screen.getByLabelText(`Opções de ${nome}`));
  fireEvent.press(await screen.findByTestId(`menu-acao-${acao}`));
  await act(async () => undefined);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockLoja = "OPEN";
  mockColegas = [{ id: "p2" }];
  mockMinutos = 9 * 60;
  diaFechado = false;
  refeicoes = [];
  tolerancia = { can_mark_no_show: false, reason: null, seconds_left: null };
  mockReler.mockImplementation(async () => ({ data: { open_status: mockLoja, professionals: mockProf ? [mockProf] : [] } }));
  rede.get.mockImplementation(async (url: string) => {
    if (url === "/features/me") return { data: { enabled: [] } };
    if (url === "/professional/me/hours/today") return { data: { closed_today: diaFechado } };
    if (url.endsWith("/no-show-status")) return { data: tolerancia };
    if (url.includes("interval")) return { data: refeicoes };
    return { data: [] };
  });
  rede.patch.mockResolvedValue({ data: {} });
  rede.delete.mockResolvedValue({ data: {} });
  (buscarAgendaAberta as jest.Mock).mockResolvedValue([]);
  perguntar.mockResolvedValue(true);
  perguntarComArtigo.mockResolvedValue(true);
  pagamento.mockResolvedValue(undefined);
  recebimento.mockResolvedValue(undefined);
  valorRecebido.mockResolvedValue(undefined);
  (mostrarAvisoDeTaxas as jest.Mock).mockResolvedValue(undefined);
  mudarStatus.mockResolvedValue(undefined);
  mudarAceitando.mockResolvedValue(undefined);
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  useAuthStore.setState({ isAuthenticated: true } as never);
  useAttendanceStore.setState(atendimentoInicial, true);
  useIntervalStore.setState({ ...refeicoesInicial, intervals: [] }, true);
  profissional();
  useProfessionalStore.setState({
    myServices: [{ id: "s1" }] as never,
    fetchMyServices: jest.fn(async () => undefined),
    updateMyStatus: mudarStatus,
    setAcceptingNew: mudarAceitando,
  });
  servidor({});
});

afterEach(() => alerta.mockRestore());
afterAll(() => {
  useProfessionalStore.setState(profInicial, true);
  useAttendanceStore.setState(atendimentoInicial, true);
  useIntervalStore.setState(refeicoesInicial, true);
});

describe("Fila: o que aparece", () => {
  it("sem loja: diz que ainda não tem fila", async () => {
    profissional({ establishment_id: null });
    useProfessionalStore.setState({ fetchMe: jest.fn(async () => undefined) });
    await abrir();
    expect(screen.getByText("Você ainda não tem fila")).toBeTruthy();
    expect(screen.queryByText("Lista de Espera")).toBeNull();
  });

  it("sem serviço: fora da lista do servidor, diz que falta cadastrar um", async () => {
    mockProf = null;
    await abrir();
    expect(screen.getByText("Você ainda não aparece para os clientes")).toBeTruthy();
    expect(screen.queryByTestId("adicionar-cliente-topo")).toBeNull();
  });

  it("vazia: avisa, deixa adicionar cliente e não oferece Iniciar", async () => {
    await abrir();
    expect(screen.getByText("Nenhum cliente na fila")).toBeTruthy();
    expect(screen.queryByText("Iniciar próximo")).toBeNull();
    fireEvent.press(screen.getByTestId("adicionar-cliente-topo"));
    expect(router.push).toHaveBeenCalledWith("/(professional)/add-guest");
  });

  it("em atendimento: quem está na cadeira não se repete na espera, e o rodapé pede para finalizar", async () => {
    const bia = cliente("a1", "Bia", "IN_PROGRESS");
    servidor({ current_attendance: bia, waiting_list: [bia, cliente("a2", "Caio")] });
    await abrir();
    expect(screen.getByText("Lista de Espera (1)")).toBeTruthy();
    expect(screen.getAllByLabelText("Opções de Bia")).toHaveLength(1);
    expect(screen.getByText("Finalize para iniciar o próximo")).toBeTruthy();
    expect(screen.queryByText("Iniciar próximo")).toBeNull();
  });
});

describe("Fila: iniciar e adiantar", () => {
  it("o primeiro começa direto, sem pergunta", async () => {
    servidor({ waiting_list: [cliente("a1", "Bia"), cliente("a2", "Caio")] });
    await abrir();
    fireEvent.press(screen.getByText("Iniciar próximo"));
    await waitFor(() => expect(chamadas()).toEqual(["/attendances/a1/start"]));
    expect(perguntar).not.toHaveBeenCalled();
    expect(mudarStatus).not.toHaveBeenCalled();
  });

  it("quem estava Fora passa a Trabalhando, e a loja que abriu junto é avisada", async () => {
    mockLoja = "CLOSED";
    profissional({ work_status: "OFF" });
    servidor({ waiting_list: [cliente("a1", "Bia")] });
    mudarStatus.mockImplementation(async () => {
      mockLoja = "OPEN";
    });
    await abrir();
    fireEvent.press(screen.getByText("Iniciar próximo"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Loja aberta", expect.any(String)));
    expect(mudarStatus).toHaveBeenCalledWith("WORKING");
  });

  it("Fora, em dia ainda não liberado: pergunta antes; “Agora não” não mexe em ninguém, e Continuar inicia sem “Loja aberta” (DEC-587)", async () => {
    mockLoja = "CLOSED";
    profissional({ work_status: "OFF" });
    servidor({ waiting_list: [cliente("a1", "Bia")] });
    (buscarAgendaAberta as jest.Mock).mockResolvedValue([{ date: "2026-12-26", closed: false, agendaReleased: false }]);
    mudarStatus.mockImplementation(async () => {
      mockLoja = "OPEN";
    });
    await abrir();
    fireEvent.press(screen.getByText("Iniciar próximo"));
    fireEvent.press(await screen.findByTestId("abertura-agora-nao"));
    await act(async () => undefined);
    expect(chamadas()).toEqual([]);
    expect(mudarStatus).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Iniciar próximo"));
    fireEvent.press(await screen.findByTestId("abertura-continuar"));
    await waitFor(() => expect(mudarStatus).toHaveBeenCalledWith("WORKING"));
    expect(chamadas()).toEqual(["/attendances/a1/start"]);
    expect(alerta).not.toHaveBeenCalled();
  });

  it("Fora em dia fechado: Iniciar leva primeiro a Horário de hoje, sem mexer em ninguém (DEC-473)", async () => {
    mockLoja = "CLOSED";
    diaFechado = true;
    profissional({ work_status: "OFF" });
    servidor({ waiting_list: [cliente("a1", "Bia")] });
    await abrir();
    fireEvent.press(screen.getByText("Iniciar próximo"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(professional)/horario-de-hoje?from=queue"));
    expect(perguntar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Hoje é dia fechado" }));
    expect(chamadas()).toEqual([]);
    expect(mudarStatus).not.toHaveBeenCalled();
    expect(screen.queryByTestId("confirmar-abertura")).toBeNull();
  });

  it("o servidor recusou o início: mostra o erro e não muda o status", async () => {
    profissional({ work_status: "OFF" });
    servidor({ waiting_list: [cliente("a1", "Bia")] });
    rede.patch.mockRejectedValueOnce(recusa(500, {}));
    await abrir();
    fireEvent.press(screen.getByText("Iniciar próximo"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Erro ao executar ação."));
    expect(mudarStatus).not.toHaveBeenCalled();
  });

  it("Adiantar com alguém na cadeira: avisa, finaliza o atual e só então inicia o outro", async () => {
    servidor({ current_attendance: cliente("a1", "Bia", "IN_PROGRESS"), waiting_list: [cliente("a2", "Caio"), cliente("a3", "Dora")] });
    await abrir();
    await tocarNoMenu("Dora", "adiantar");
    expect(perguntar).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: "Adiantar cliente",
        mensagem: "Isso finaliza o atendimento de Bia e atende Dora na frente da fila. Continuar?",
      })
    );
    await waitFor(() => expect(chamadas()).toEqual(["/attendances/a1/finish", "/attendances/a3/start"]));
    expect(pagamento).toHaveBeenCalledWith("a1", expect.objectContaining({ cliente: "Bia" }));
  });

  it("Adiantar: cancelar não mexe em ninguém", async () => {
    perguntar.mockResolvedValue(false);
    servidor({ waiting_list: [cliente("a1", "Bia"), cliente("a2", "Caio")] });
    await abrir();
    await tocarNoMenu("Caio", "adiantar");
    expect(perguntar).toHaveBeenCalledWith(expect.objectContaining({ mensagem: "Caio será atendido agora, na frente da fila." }));
    expect(rede.patch).not.toHaveBeenCalled();
  });

  it("Adiantar: se o atual não finaliza, o outro não começa", async () => {
    servidor({ current_attendance: cliente("a1", "Bia", "IN_PROGRESS"), waiting_list: [cliente("a2", "Caio"), cliente("a3", "Dora")] });
    rede.patch.mockRejectedValueOnce(recusa(500, {}));
    await abrir();
    await tocarNoMenu("Dora", "adiantar");
    await waitFor(() => expect(alerta).toHaveBeenCalledTimes(1));
    expect(chamadas()).toEqual(["/attendances/a1/finish"]);
  });
});

describe("Fila: a refeição no caminho", () => {
  beforeEach(() => {
    mockMinutos = 11 * 60 + 45;
    refeicoes = [almoco()];
    servidor({ waiting_list: [cliente("a1", "Bia")] });
  });
  const iniciar = async () => {
    await abrir();
    await waitFor(() => expect(useIntervalStore.getState().intervals).toHaveLength(1));
    fireEvent.press(screen.getByText("Iniciar próximo"));
    await waitFor(() => expect(perguntar).toHaveBeenCalledTimes(1));
    expect(perguntar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: "Almoço às 12:00", confirmar: "Adiantar almoço", cancelar: "Adiar almoço" })
    );
  };

  it("Adiantar almoço: começa a refeição, e o cliente espera", async () => {
    await iniciar();
    await waitFor(() => expect(chamadas()).toHaveLength(1));
    expect(chamadas()[0]).toMatch(/r1\/start$/);
  });

  it("Adiar almoço: começa o atendimento", async () => {
    perguntar.mockResolvedValue(false);
    await iniciar();
    await waitFor(() => expect(chamadas()).toEqual(["/attendances/a1/start"]));
  });

  it("refeição em andamento: a faixa mostra Encerrar", async () => {
    refeicoes = [almoco({ status: "ACTIVE" })];
    await abrir();
    expect(await screen.findByText("Almoço em andamento")).toBeTruthy();
    fireEvent.press(screen.getByText("Encerrar"));
    await waitFor(() => expect(chamadas()).toHaveLength(1));
    expect(chamadas()[0]).toMatch(/r1\/finish$/);
  });
});

describe("Fila: finalizar e receber", () => {
  const emAtendimento = (status = "IN_PROGRESS") => servidor({ current_attendance: cliente("a1", "Bia", status) });

  it("finaliza na hora, sem corpo, e só depois pergunta do pagamento e das taxas", async () => {
    emAtendimento();
    pagamento.mockImplementation(async () => {
      expect(chamadas()).toEqual(["/attendances/a1/finish"]);
    });
    await abrir();
    fireEvent.press(screen.getByText("Finalizar"));
    await waitFor(() => expect(mostrarAvisoDeTaxas).toHaveBeenCalledTimes(1));
    expect(rede.patch.mock.calls[0][1]).toBeUndefined();
    expect(pagamento).toHaveBeenCalledWith("a1", expect.objectContaining({ cliente: "Bia" }));
    expect(recebimento).not.toHaveBeenCalled();
  });

  it("Recebi: confirma com o valor informado", async () => {
    emAtendimento();
    pagamento.mockResolvedValue(true);
    valorRecebido.mockResolvedValue(40);
    await abrir();
    fireEvent.press(screen.getByText("Finalizar"));
    await waitFor(() => expect(recebimento).toHaveBeenCalledWith("a1", 40));
    expect(alerta).not.toHaveBeenCalled();
  });

  it("Não recebi: nada é confirmado", async () => {
    emAtendimento();
    pagamento.mockResolvedValue(false);
    await abrir();
    fireEvent.press(screen.getByText("Finalizar"));
    await waitFor(() => expect(mostrarAvisoDeTaxas).toHaveBeenCalled());
    expect(valorRecebido).not.toHaveBeenCalled();
    expect(recebimento).not.toHaveBeenCalled();
  });

  it("o recebimento falhou: diz que o atendimento foi finalizado e onde marcar", async () => {
    emAtendimento();
    pagamento.mockResolvedValue(true);
    recebimento.mockRejectedValue(new Error("rede"));
    await abrir();
    fireEvent.press(screen.getByText("Finalizar"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Atendimento finalizado", expect.stringContaining("Marque em Relatórios")));
  });

  it("pausado: Finalizar pelo menu retoma antes", async () => {
    emAtendimento("PAUSED");
    await abrir();
    await tocarNoMenu("Bia", "finalizar");
    await waitFor(() => expect(chamadas()).toEqual(["/attendances/a1/resume", "/attendances/a1/finish"]));
  });

  it("já encerrado em outro aparelho: diz o motivo e não pergunta do pagamento", async () => {
    emAtendimento();
    rede.patch.mockImplementationOnce(async () => {
      servidor({});
      throw recusa(409, { code: "ATTENDANCE_INVALID_STATUS" });
    });
    await abrir();
    fireEvent.press(screen.getByText("Finalizar"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith(expect.any(String), expect.stringContaining("Este atendimento já foi encerrado.")));
    expect(pagamento).not.toHaveBeenCalled();
  });
});

describe("Fila: promover, remover e Não chegou", () => {
  beforeEach(() => servidor({ waiting_list: [cliente("a1", "Bia"), cliente("a2", "Caio")] }));

  it.each([
    ["promover", "Promover ao topo", () => expect(chamadas()).toEqual(["/attendances/a2/promote"])],
    ["remover", "Remover da fila", () => expect(rede.delete).toHaveBeenCalledWith("/professional-queue/a2/remove")],
  ])("%s pergunta antes e depois avisa o servidor", async (acao, titulo, conferir) => {
    await abrir();
    await tocarNoMenu("Caio", acao);
    expect(perguntar).toHaveBeenCalledWith(expect.objectContaining({ titulo }));
    await waitFor(conferir);
  });

  it.each(["promover", "remover"])("%s: cancelar não mexe na fila", async (acao) => {
    perguntar.mockResolvedValue(false);
    await abrir();
    await tocarNoMenu("Caio", acao);
    expect(rede.patch).not.toHaveBeenCalled();
    expect(rede.delete).not.toHaveBeenCalled();
  });

  it.each([
    [false, "/attendances/a1/late"],
    [true, "/attendances/a1/no-show"],
  ])("Não chegou, tolerância passada = %s: chama %s", async (passou, rota) => {
    tolerancia = { can_mark_no_show: passou, reason: null, seconds_left: null };
    await abrir();
    await tocarNoMenu("Bia", "nao-chegou");
    await waitFor(() => expect(chamadas()).toEqual([rota]));
  });

  it("Não chegou, sozinho e na tolerância: desativado, só avisa", async () => {
    servidor({ waiting_list: [cliente("a1", "Bia")] });
    tolerancia = { can_mark_no_show: false, reason: "TOO_EARLY", seconds_left: 300, wait_minutes: 10 };
    await abrir();
    fireEvent.press(screen.getByLabelText("Opções de Bia"));
    await waitFor(() => expect(screen.getByTestId("menu-acao-nao-chegou").props.accessibilityState.disabled).toBe(true));
    fireEvent.press(screen.getByTestId("menu-acao-nao-chegou"));
    expect(alerta).toHaveBeenCalledWith("Tolerância", "Tem 10 minutos de tolerância.");
    expect(perguntarComArtigo).not.toHaveBeenCalled();
  });

  it("primeiro agendado do dia: a recusa diz a hora e trava o Não chegou", async () => {
    rede.patch.mockRejectedValueOnce(
      recusa(409, { code: "LATE_TOO_EARLY", available_at: new Date(Date.now() + 3_600_000).toISOString() })
    );
    await abrir();
    await tocarNoMenu("Bia", "nao-chegou");
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Tolerância", expect.stringContaining("a partir das")));
    fireEvent.press(screen.getByLabelText("Opções de Bia"));
    expect((await screen.findByTestId("menu-acao-nao-chegou")).props.accessibilityState.disabled).toBe(true);
  });
});

describe("Fila: status e aceitar clientes", () => {
  const chave = (valor: boolean) => fireEvent(screen.getByTestId("aceitando-novos"), "valueChange", valor);
  const trocarStatus = (para: string) => {
    fireEvent.press(screen.getByLabelText(/^Você está:/));
    fireEvent.press(screen.getByTestId(`status-${para}`));
  };

  it("fechar a fila pergunta; sendo o último, avisa que a loja fechou", async () => {
    mudarAceitando.mockImplementation(async () => {
      mockLoja = "CLOSED";
    });
    await abrir();
    chave(false);
    await waitFor(() => expect(mudarAceitando).toHaveBeenCalledWith(false));
    expect(perguntarComArtigo).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Fechar fila" }));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Loja fechada", expect.any(String)));
  });

  it("loja de um só profissional: ficar Fora não diz “Você era o último” (DEC-602)", async () => {
    mockColegas = [];
    mudarStatus.mockImplementation(async () => {
      mockLoja = "CLOSED";
    });
    await abrir();
    mockReler.mockClear();
    trocarStatus("indisponivel");
    await waitFor(() => expect(mockReler).toHaveBeenCalled());
    await act(async () => undefined);
    expect(mudarStatus).toHaveBeenCalledWith("OFF");
    expect(alerta).not.toHaveBeenCalled();
  });

  it("fechar a fila: cancelar não fecha", async () => {
    perguntarComArtigo.mockResolvedValue(false);
    await abrir();
    chave(false);
    await act(async () => undefined);
    expect(mudarAceitando).not.toHaveBeenCalled();
  });

  it("abrir a fila estando Fora: volta a Trabalhando, sem pergunta", async () => {
    profissional({ work_status: "OFF", accepting_new: false });
    await abrir();
    chave(true);
    await waitFor(() => expect(mudarAceitando).toHaveBeenCalledWith(true));
    expect(mudarStatus).toHaveBeenCalledWith("WORKING");
    expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Você voltou para a fila" }));
    expect(perguntarComArtigo).not.toHaveBeenCalled();
  });

  it("ficar Fora fecha a fila junto; o intervalo não", async () => {
    await abrir();
    trocarStatus("indisponivel");
    await waitFor(() => expect(mudarAceitando).toHaveBeenCalledWith(false));
    expect(mudarStatus).toHaveBeenLastCalledWith("OFF");
    mudarAceitando.mockClear();
    trocarStatus("intervalo");
    await waitFor(() => expect(mudarStatus).toHaveBeenLastCalledWith("ON_BREAK"));
    expect(mudarAceitando).not.toHaveBeenCalled();
  });
});
