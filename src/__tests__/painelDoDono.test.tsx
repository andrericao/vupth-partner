import { Alert, View } from "react-native";
import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import OwnerDashboardScreen from "../../app/(owner)/(tabs)/dashboard";
import { renderWithProvider } from "../test-utils/renderWithProvider";
import { useEstablishmentStore } from "@store/establishment.store";
import { useQueuePolling } from "@hooks/useQueuePolling";
import { avisar, confirmar } from "@lib/confirmar";
import { api } from "@lib/api";
import { MENSAGEM_FECHAR_COM_FILA } from "@lib/fecharComFila";

jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));
jest.mock("@hooks/useQueuePolling", () => ({ useQueuePolling: jest.fn() }));
jest.mock("@hooks/useOwnerCompletion", () => ({ useOwnerCompletion: () => ({ completion: null }) }));
jest.mock("@hooks/useVoltarAoTopo", () => ({
  useVoltarAoTopo: () => ({ current: null }),
  usePilulaTopo: () => ({ visivel: false, onScroll: jest.fn(), subir: jest.fn() }),
}));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn() }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn() },
  API_ENV: "staging",
  aoContaDesativada: jest.fn(),
  getApiErrorMessage: (e: any, padrao: string) => e?.response?.data?.message ?? padrao,
}));
// As faixas e o cabecalho tem teste proprio; aqui so interessa o painel.
const mockVazio = () => null;
jest.mock("@components/ReadinessFaixa", () => ({ ReadinessFaixa: () => mockVazio() }));
jest.mock("@components/CarrosselDeCampanhas", () => ({ CarrosselDeCampanhas: () => mockVazio() }));
jest.mock("@components/AvisoLojaSemPonto", () => ({ AvisoLojaSemPonto: () => mockVazio() }));
jest.mock("@components/FaixaCpfPendente", () => ({ FaixaCpfPendente: () => mockVazio() }));
jest.mock("@components/PerfilAtual", () => ({ PerfilAtual: () => mockVazio() }));
jest.mock("@components/CompartilharNoTopo", () => ({ CompartilharNoTopo: () => mockVazio() }));
jest.mock("@components/PilulaVoltarAoTopo", () => ({ PilulaVoltarAoTopo: () => mockVazio() }));
const mockView = View;
jest.mock("@components/ScreenHeader", () => ({
  ScreenHeader: ({ action }: any) => {
    const V = mockView;
    return <V>{action}</V>;
  },
}));

const updateOpenStatus = jest.fn();
const fetchMine = jest.fn();
const refetch = jest.fn();
const PROF = { id: "p1", name: "Bia", specialty: null, queue_count: 0, is_available: true, current_attendance: null };

type Fila = { open_status?: string; total_in_queue?: number; available_professionals?: number; professionals?: unknown[] } | null;
// null = a fila ainda nao foi lida (undefined cairia no valor padrao).
function montar(open_status: string, fila: Fila = { professionals: [PROF], available_professionals: 1, total_in_queue: 0 }) {
  useEstablishmentStore.setState({
    establishment: { id: "l1", name: "Rei do Corte", open_status } as any,
    updateOpenStatus,
    fetchMine,
  } as any);
  (useQueuePolling as jest.Mock).mockReturnValue({ data: fila ?? undefined, refetch });
  renderWithProvider(<OwnerDashboardScreen />);
}
const recusa = (code?: string, message?: string) => ({ response: { status: 422, data: { code, message } } });

beforeEach(() => {
  jest.clearAllMocks();
  fetchMine.mockResolvedValue(undefined);
  updateOpenStatus.mockResolvedValue(undefined);
  (confirmar as jest.Mock).mockResolvedValue(false);
  (avisar as jest.Mock).mockResolvedValue(undefined);
  (api.get as jest.Mock).mockResolvedValue({ data: { closed_today: false } });
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("abrir a loja", () => {
  it("dia normal, com alguem trabalhando: abre sem perguntar", async () => {
    montar("CLOSED");
    expect(screen.getByText("FECHADO")).toBeTruthy();
    fireEvent.press(screen.getByText("Abrir estabelecimento"));
    await waitFor(() => expect(updateOpenStatus).toHaveBeenCalledWith("l1", "OPEN"));
    expect(confirmar).not.toHaveBeenCalled();
    expect(avisar).not.toHaveBeenCalled();
  });

  it("ninguem trabalhando: o servidor recusa e o aviso diz quando a loja abre", async () => {
    updateOpenStatus.mockRejectedValue(recusa("ESTABLISHMENT_NOBODY_WORKING"));
    montar("TEMPORARILY_CLOSED", { professionals: [{ ...PROF, is_available: false }] });
    expect(screen.getByText("PAUSADO")).toBeTruthy();
    fireEvent.press(screen.getByText("Reabrir agora"));
    await waitFor(() =>
      expect(avisar).toHaveBeenCalledWith({
        titulo: "Ninguém trabalhando",
        mensagem: "A loja abre quando um profissional começar.",
      })
    );
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("dia fechado: Agora nao para; Definir horario leva a Horario de hoje, sem abrir", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { closed_today: true } });
    montar("CLOSED");
    fireEvent.press(screen.getByText("Abrir estabelecimento"));
    await waitFor(() =>
      expect(confirmar).toHaveBeenCalledWith(
        expect.objectContaining({ titulo: "Hoje é dia fechado", confirmar: "Definir horário", cancelar: "Agora não" })
      )
    );
    await waitFor(() => expect(screen.getByText("Abrir estabelecimento")).toBeTruthy());
    expect(router.push).not.toHaveBeenCalled();
    (confirmar as jest.Mock).mockResolvedValue(true);
    fireEvent.press(screen.getByText("Abrir estabelecimento"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(owner)/horario-de-hoje"));
    expect(updateOpenStatus).not.toHaveBeenCalled();
  });

  it("fila ainda nao lida: a lista nao diz que nao ha ninguem", async () => {
    montar("CLOSED", null);
    expect(screen.queryByText("Nenhum profissional vinculado")).toBeNull();
    expect(screen.queryByText(/cadastrado/)).toBeNull();
    fireEvent.press(screen.getByText("Abrir estabelecimento"));
    await waitFor(() => expect(updateOpenStatus).toHaveBeenCalled());
  });
});

// dono-define-o-dia (DEC-487): "A loja abre quando um profissional começar" tem de aparecer no selo.
describe("o status que muda sem o dono tocar", () => {
  it("um profissional comecou: a fila diz OPEN, e o painel rele a loja", async () => {
    fetchMine.mockImplementation(async () =>
      useEstablishmentStore.setState({ establishment: { id: "l1", name: "Rei do Corte", open_status: "OPEN" } as any })
    );
    montar("CLOSED", { open_status: "OPEN", professionals: [PROF] });
    expect(await screen.findByText("ABERTO")).toBeTruthy();
    expect(screen.queryByText("Abrir estabelecimento")).toBeNull();
  });

  it("fila e loja iguais: so a leitura de sempre, ao abrir a tela", () => {
    montar("OPEN", { open_status: "OPEN", professionals: [PROF] });
    expect(fetchMine).toHaveBeenCalledTimes(1);
  });
});

describe("a recusa do servidor leva ao caminho certo", () => {
  const casos = [
    ["ESTABLISHMENT_NOT_READY", "Estabelecimento sem profissional pronto", { pathname: "/(owner)/add-professional", params: { establishmentId: "l1" } }],
    ["ESTABLISHMENT_HOURS_REQUIRED", "Defina o horário de funcionamento", "/(owner)/establishment-hours"],
    ["ESTABLISHMENT_HAS_ACTIVE_ATTENDANCES", "Ainda há clientes na fila", "/(owner)/queues"],
  ] as const;

  it.each(casos)("%s", async (code, titulo, rota) => {
    updateOpenStatus.mockRejectedValue(recusa(code));
    montar("CLOSED");
    fireEvent.press(screen.getByText("Abrir estabelecimento"));
    await waitFor(() => expect(confirmar).toHaveBeenCalledWith(expect.objectContaining({ titulo })));
    expect(router.push).not.toHaveBeenCalled();
    (confirmar as jest.Mock).mockResolvedValue(true);
    await waitFor(() => expect(screen.getByText("Abrir estabelecimento")).toBeTruthy());
    fireEvent.press(screen.getByText("Abrir estabelecimento"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(rota));
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("outro erro: mostra a mensagem dele e o botao volta", async () => {
    updateOpenStatus.mockRejectedValue(recusa(undefined, "Servidor fora"));
    montar("CLOSED");
    fireEvent.press(screen.getByText("Abrir estabelecimento"));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", "Servidor fora"));
    await waitFor(() => expect(screen.getByText("Abrir estabelecimento")).toBeTruthy());
  });
});

describe("encerrar e pausar", () => {
  it.each([
    ["na fila", { total_in_queue: 2, professionals: [{ ...PROF, queue_count: 2 }] }],
    ["na cadeira", { total_in_queue: 0, professionals: [{ ...PROF, current_attendance: { id: "a1" } }] }],
  ])("com gente %s, nao encerra: aponta o Pausar entrada", (_onde, fila) => {
    montar("OPEN", fila);
    fireEvent.press(screen.getByText("Encerrar o dia"));
    expect(Alert.alert).toHaveBeenCalledWith("Ainda tem gente na fila", expect.stringContaining("Pausar entrada"));
    expect(updateOpenStatus).not.toHaveBeenCalled();
  });

  it("pausar vale mesmo com gente na fila", async () => {
    montar("OPEN", { total_in_queue: 2, professionals: [PROF] });
    fireEvent.press(screen.getByText("Pausar entrada"));
    await waitFor(() => expect(updateOpenStatus).toHaveBeenCalledWith("l1", "TEMPORARILY_CLOSED"));
  });

  it("alguem entrou na fila no meio do caminho (409): a frase pedida, em atencao", async () => {
    updateOpenStatus.mockRejectedValue(recusa("ESTABLISHMENT_HAS_ACTIVE_ATTENDANCES"));
    montar("OPEN");
    fireEvent.press(screen.getByText("Encerrar o dia"));
    await waitFor(() =>
      expect(confirmar).toHaveBeenCalledWith(expect.objectContaining({ mensagem: MENSAGEM_FECHAR_COM_FILA, tipo: "atencao" }))
    );
    expect(updateOpenStatus).toHaveBeenCalledWith("l1", "CLOSED");
  });
});

describe("os caminhos do painel", () => {
  it("o card da fila e o do profissional abrem as telas deles", () => {
    montar("OPEN", { total_in_queue: 3, available_professionals: 1, professionals: [{ ...PROF, queue_count: 3 }] });
    fireEvent.press(screen.getByText("na fila agora"));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/(owner)/queues", params: { establishmentId: "l1" } });
    expect(screen.getByText("1 cadastrado")).toBeTruthy();
    fireEvent.press(screen.getByText("Bia"));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: "/(owner)/professional-queue",
      params: { professionalId: "p1", establishmentId: "l1", professionalName: "Bia" },
    });
  });

  it("loja sem profissional: oferece adicionar", () => {
    montar("CLOSED", { professionals: [] });
    expect(screen.getByText("Nenhum profissional vinculado")).toBeTruthy();
    fireEvent.press(screen.getByText("Adicionar profissional"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/(owner)/add-professional", params: { establishmentId: "l1" } });
  });

  it("sem loja: oferece criar", () => {
    (useQueuePolling as jest.Mock).mockReturnValue({ data: undefined, refetch });
    useEstablishmentStore.setState({ establishment: null, fetchMine } as any);
    renderWithProvider(<OwnerDashboardScreen />);
    fireEvent.press(screen.getByText("Criar estabelecimento"));
    expect(router.push).toHaveBeenCalledWith("/(owner)/onboarding/establishment");
  });
});
