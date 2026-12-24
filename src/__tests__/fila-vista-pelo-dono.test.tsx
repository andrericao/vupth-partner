import { Alert } from "react-native";
import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import ProfessionalQueueScreen from "../../app/(owner)/(tabs)/professional-queue";
import { avisar, confirmar } from "@lib/confirmar";
import { useAttendanceStore } from "@store/attendance.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// faltas-de-teste-da-varredura (DEC-481): a fila de um profissional, vista pelo dono.
let mockFila: Record<string, unknown>;
const mockReler = jest.fn();
jest.mock("expo-router", () => ({
  router: { navigate: jest.fn() },
  useLocalSearchParams: () => ({ professionalId: "p1", establishmentId: "e1", professionalName: "Ana" }),
}));
jest.mock("@hooks/useProfessionalQueue", () => ({
  useProfessionalQueue: () => ({ data: mockFila, isLoading: false, refetch: mockReler }),
}));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn() }));
jest.mock("@lib/feedbackDoApp", () => ({ pedirFeedbackDoApp: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@lib/api", () => ({ api: {}, getApiErrorMessage: (_e: unknown, m: string) => m }));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const perguntar = confirmar as jest.Mock;
const ordem: string[] = [];
const acao = (nome: string) => jest.fn(async (id: string) => void ordem.push(`${nome} ${id}`));
const lojaInicial = useEstablishmentStore.getState();
const atendimentoInicial = useAttendanceStore.getState();
const profInicial = useProfessionalStore.getState();
const remover = jest.fn();
let alerta: jest.SpyInstance;

const entrar = (id: string) => useProfessionalStore.setState({ professional: { id } as never });
const fila = (isPaused = false) => ({
  professionalName: "Ana",
  establishmentName: "Barbearia Um",
  size: 1,
  totalRemainingMinutes: 30,
  inAttendance: { id: "a1", clientName: "Bia", services: [{ customName: "Corte" }], totalValue: 32.9, isPaused },
  attendancesInQueue: [],
});

beforeEach(() => {
  jest.clearAllMocks();
  ordem.length = 0;
  mockFila = fila();
  mockReler.mockResolvedValue(undefined);
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  useEstablishmentStore.setState({ removeProfessional: remover });
  useAttendanceStore.setState({
    finishAttendance: acao("finaliza"),
    pauseAttendance: acao("pausa"),
    resumeAttendance: acao("retoma"),
  } as never);
  entrar("p1");
});

afterAll(() => {
  useEstablishmentStore.setState(lojaInicial, true);
  useAttendanceStore.setState(atendimentoInicial, true);
  useProfessionalStore.setState(profInicial, true);
});

describe("Fila do profissional, vista pelo dono", () => {
  it("o atendimento é de outra pessoa: o dono só lê, sem Finalizar nem Pausar", () => {
    entrar("outra");
    renderWithProvider(<ProfessionalQueueScreen />);
    expect(screen.getByText("Bia")).toBeTruthy();
    expect(screen.queryByText("Finalizar")).toBeNull();
    expect(screen.queryByText("Pausar")).toBeNull();
  });

  it("o atendimento é do próprio dono: pausa e relê a fila", async () => {
    renderWithProvider(<ProfessionalQueueScreen />);
    fireEvent.press(screen.getByText("Pausar"));
    await waitFor(() => expect(mockReler).toHaveBeenCalledTimes(1));
    expect(ordem).toEqual(["pausa a1"]);
  });

  it("finalizar um pausado retoma antes: o servidor só finaliza o que está em andamento", async () => {
    mockFila = fila(true);
    renderWithProvider(<ProfessionalQueueScreen />);
    expect(screen.getByText("PAUSADO")).toBeTruthy();
    fireEvent.press(screen.getByText("Finalizar"));
    await waitFor(() => expect(mockReler).toHaveBeenCalledTimes(1));
    expect(ordem).toEqual(["retoma a1", "finaliza a1"]);
  });

  it("finalizar que falha avisa e não relê a fila", async () => {
    useAttendanceStore.setState({ finishAttendance: jest.fn().mockRejectedValue(new Error("500")) } as never);
    renderWithProvider(<ProfessionalQueueScreen />);
    fireEvent.press(screen.getByText("Finalizar"));
    await waitFor(() =>
      expect(avisar).toHaveBeenCalledWith({ titulo: "Erro", mensagem: "Não foi possível finalizar o atendimento." })
    );
    expect(mockReler).not.toHaveBeenCalled();
  });

  it("“Voltar” na pergunta não desvincula", async () => {
    perguntar.mockResolvedValue(false);
    renderWithProvider(<ProfessionalQueueScreen />);
    fireEvent.press(screen.getByText("Desvincular profissional"));
    await waitFor(() => expect(perguntar).toHaveBeenCalledTimes(1));
    expect(remover).not.toHaveBeenCalled();
  });

  it("desvincular que falha avisa e continua na tela", async () => {
    perguntar.mockResolvedValue(true);
    remover.mockRejectedValue(new Error("409"));
    renderWithProvider(<ProfessionalQueueScreen />);
    fireEvent.press(screen.getByText("Desvincular profissional"));
    await waitFor(() =>
      expect(alerta).toHaveBeenCalledWith("Erro", expect.stringContaining("Não foi possível desvincular"))
    );
    expect(remover).toHaveBeenCalledWith("e1", "p1");
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("desvinculado: avisa e volta ao Início", async () => {
    perguntar.mockResolvedValue(true);
    remover.mockResolvedValue(undefined);
    renderWithProvider(<ProfessionalQueueScreen />);
    fireEvent.press(screen.getByText("Desvincular profissional"));
    await waitFor(() => expect(router.navigate).toHaveBeenCalledWith("/(owner)/dashboard"));
    expect(alerta).not.toHaveBeenCalled();
  });
});
