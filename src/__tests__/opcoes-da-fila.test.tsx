import { Alert } from "react-native";
import * as SecureStore from "expo-secure-store";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";

import QueueOptionsScreen from "../../app/(professional)/queue-options";
import { buscarAgendaAberta } from "@lib/agendaAberta";
import { avisar } from "@lib/confirmar";
import { confirmarComArtigo } from "@lib/confirmarComArtigo";
import { useIntervalStore } from "@store/interval.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// faltas-de-teste-da-varredura (DEC-481): a tela Opcoes da fila. O modo recusado (409), a loja que
// fecha junto quando o ultimo sai, e "Fora" fechando a fila.
const mockFila = { data: { open_status: "OPEN", professionals: [] } as unknown, refetch: jest.fn() };

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn() },
}));
jest.mock("expo-secure-store", () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@hooks/useQueuePolling", () => ({ useProfessionalsWithQueueQuery: () => mockFila }));
jest.mock("@hooks/usePendingCutRequests", () => ({ usePendingCutRequests: () => ({ count: 0 }) }));
jest.mock("@hooks/usePendingFitIns", () => ({ usePendingFitIns: () => ({ count: 0 }) }));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn(), confirmarComSaibaMais: jest.fn() }));
jest.mock("@lib/agendaAberta", () => ({ ...jest.requireActual("@lib/agendaAberta"), buscarAgendaAberta: jest.fn() }));
jest.mock("@lib/confirmarComArtigo", () => ({ confirmarComArtigo: jest.fn() }));
jest.mock("@lib/api", () => ({ api: { get: jest.fn() }, getApiErrorMessage: (_e: unknown, m: string) => m, aoContaDesativada: jest.fn() }));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const acoes = {
  updateMyStatus: jest.fn(),
  setAcceptingNew: jest.fn(),
  setOperationMode: jest.fn(),
  setShowPosition: jest.fn(),
  fetchMyServices: jest.fn(),
};
const iniciais = [useProfessionalStore.getState(), useIntervalStore.getState()] as const;
let alerta: jest.SpyInstance;

// Quem aparece na loja, inclusive Fora: com mais alguém, o "último" existe (DEC-602).
let equipe: { id: string }[];
const abrir = (eu: object = {}, loja: string | null = "OPEN") => {
  mockFila.data = loja ? { open_status: loja, professionals: equipe } : undefined;
  useProfessionalStore.setState({
    professional: { id: "p1", establishment_id: "e1", work_status: "WORKING", accepting_new: true, ...eu },
    ...acoes,
  } as never);
  renderWithProvider(
    <QueryClientProvider client={new QueryClient()}>
      <QueueOptionsScreen />
    </QueryClientProvider>
  );
};
const depois = (loja: string | null) =>
  mockFila.refetch.mockResolvedValue({ data: loja ? { open_status: loja, professionals: equipe } : undefined });
const titulos = () => alerta.mock.calls.map((c) => c[0]);

beforeEach(() => {
  jest.resetAllMocks();
  equipe = [{ id: "p1" }, { id: "p2" }];
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  Object.values(acoes).forEach((a) => a.mockResolvedValue(undefined));
  (avisar as jest.Mock).mockResolvedValue(undefined);
  (buscarAgendaAberta as jest.Mock).mockResolvedValue([]);
  useIntervalStore.setState({ intervals: [], fetchIntervals: jest.fn().mockResolvedValue(undefined) } as never);
  depois("OPEN");
});

afterAll(() => {
  useProfessionalStore.setState(iniciais[0], true);
  useIntervalStore.setState(iniciais[1], true);
});

describe("Fechar e reabrir a fila", () => {
  const fechar = (sim = true) => {
    (confirmarComArtigo as jest.Mock).mockResolvedValue(sim);
    fireEvent.press(screen.getByLabelText("Fechar fila"));
  };

  it("desistir na pergunta não fecha", async () => {
    abrir();
    fechar(false);
    await waitFor(() => expect(confirmarComArtigo).toHaveBeenCalledTimes(1));
    expect(acoes.setAcceptingNew).not.toHaveBeenCalled();
  });

  it("sendo o último, avisa que a loja fechou junto", async () => {
    abrir();
    depois("CLOSED");
    fechar();
    await waitFor(() => expect(titulos()).toEqual(["Loja fechada"]));
    expect(acoes.setAcceptingNew).toHaveBeenCalledWith(false);
  });

  it.each([
    ["só ele na lista", [{ id: "p1" }]],
    ["lista vazia, porque ele ainda não tem serviço", []],
  ])("loja de um só profissional (%s): fecha sem o aviso de último (DEC-602)", async (_caso, lista) => {
    equipe = lista;
    abrir();
    depois("CLOSED");
    fechar();
    await waitFor(() => expect(mockFila.refetch).toHaveBeenCalledTimes(1));
    await mockFila.refetch.mock.results[0].value;
    await Promise.resolve();
    expect(acoes.setAcceptingNew).toHaveBeenCalledWith(false);
    expect(alerta).not.toHaveBeenCalled();
  });

  it.each([
    ["há mais gente atendendo", "OPEN", "OPEN"],
    ["a loja já estava fechada", "CLOSED", "CLOSED"],
    ["a leitura depois falhou", "OPEN", null],
  ])("quando %s, não diz que a loja fechou", async (_caso, antes, agora) => {
    abrir({}, antes);
    depois(agora);
    fechar();
    await waitFor(() => expect(mockFila.refetch).toHaveBeenCalledTimes(1));
    await mockFila.refetch.mock.results[0].value;
    await Promise.resolve();
    expect(alerta).not.toHaveBeenCalled();
  });

  it("recusado pelo servidor, mostra o erro", async () => {
    abrir();
    acoes.setAcceptingNew.mockRejectedValue(new Error("500"));
    fechar();
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível atualizar a fila."));
  });

  it("reabrir estando Fora volta a Trabalhando antes de abrir", async () => {
    abrir({ work_status: "OFF", accepting_new: false });
    fireEvent.press(screen.getByLabelText("Reabrir fila"));
    await waitFor(() => expect(acoes.setAcceptingNew).toHaveBeenCalledWith(true));
    expect(acoes.updateMyStatus).toHaveBeenCalledWith("WORKING");
    expect(confirmarComArtigo).not.toHaveBeenCalled();
  });
});

describe("Trocar o status", () => {
  it("Fora fecha a fila junto e, sendo o último, a loja", async () => {
    abrir();
    depois("CLOSED");
    fireEvent.press(screen.getByLabelText("Fora"));
    await waitFor(() => expect(titulos()).toEqual(["Loja fechada"]));
    expect(acoes.updateMyStatus).toHaveBeenCalledWith("OFF");
    expect(acoes.setAcceptingNew).toHaveBeenCalledWith(false);
    expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Fila fechada junto" }));
  });

  it("loja de um só: Fora fecha a fila e a loja sem “Você era o último”, e voltar não diz “Loja aberta” (DEC-602)", async () => {
    equipe = [{ id: "p1" }];
    abrir();
    depois("CLOSED");
    fireEvent.press(screen.getByLabelText("Fora"));
    await waitFor(() => expect(mockFila.refetch).toHaveBeenCalledTimes(1));
    expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Fila fechada junto" }));
    await mockFila.refetch.mock.results[0].value;
    await Promise.resolve();
    expect(alerta).not.toHaveBeenCalled();
    screen.unmount();

    abrir({ work_status: "OFF" }, "CLOSED");
    depois("OPEN");
    fireEvent.press(screen.getByLabelText("Trabalhando"));
    await waitFor(() => expect(mockFila.refetch).toHaveBeenCalledTimes(2));
    await mockFila.refetch.mock.results[1].value;
    await Promise.resolve();
    expect(alerta).not.toHaveBeenCalled();
  });

  describe("de Fora para Trabalhando, com o dia ainda não liberado (DEC-582)", () => {
    const abrirFora = () => {
      (buscarAgendaAberta as jest.Mock).mockImplementation(async (dia: string) => [{ date: dia, agendaReleased: false }]);
      abrir({ work_status: "OFF" }, "CLOSED");
      depois("OPEN");
      fireEvent.press(screen.getByLabelText("Trabalhando"));
    };

    it("Agora não: continua Fora", async () => {
      abrirFora();
      fireEvent.press(await screen.findByTestId("abertura-agora-nao"));
      await waitFor(() => expect(screen.queryByTestId("confirmar-abertura")).toBeNull());
      expect(acoes.updateMyStatus).not.toHaveBeenCalled();
    });

    it("“Não ver mais” esconde também o “Loja aberta”; dia já liberado só mostra ele (DEC-584)", async () => {
      (SecureStore.getItemAsync as jest.Mock).mockResolvedValue("1");
      abrirFora();
      await waitFor(() => expect(mockFila.refetch).toHaveBeenCalled());
      expect(acoes.updateMyStatus).toHaveBeenCalledWith("WORKING");
      expect(alerta).not.toHaveBeenCalled();
      screen.unmount();

      (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
      (buscarAgendaAberta as jest.Mock).mockResolvedValue([]);
      abrir({ work_status: "OFF" }, "CLOSED");
      fireEvent.press(screen.getByLabelText("Trabalhando"));
      await waitFor(() => expect(titulos()).toEqual(["Loja aberta"]));
    });

    it("Continuar: começa, sem repetir “Loja aberta”", async () => {
      abrirFora();
      fireEvent.press(await screen.findByTestId("abertura-continuar"));
      await waitFor(() => expect(mockFila.refetch).toHaveBeenCalled());
      expect(acoes.updateMyStatus).toHaveBeenCalledWith("WORKING");
      expect(alerta).not.toHaveBeenCalled();
    });
  });

  it("Intervalo não fecha a fila", async () => {
    abrir();
    fireEvent.press(screen.getByLabelText("Intervalo"));
    await waitFor(() => expect(mockFila.refetch).toHaveBeenCalled());
    expect(acoes.updateMyStatus).toHaveBeenCalledWith("ON_BREAK");
    expect(acoes.setAcceptingNew).not.toHaveBeenCalled();
  });

  it("recusado pelo servidor, mostra o erro e não mexe na fila", async () => {
    abrir();
    acoes.updateMyStatus.mockRejectedValue(new Error("409"));
    fireEvent.press(screen.getByLabelText("Fora"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível mudar o status."));
    expect(acoes.setAcceptingNew).not.toHaveBeenCalled();
  });
});

describe("Funcionamento", () => {
  it("modo recusado (já atendeu hoje) explica e libera o botão de novo", async () => {
    abrir();
    acoes.setOperationMode.mockRejectedValue(new Error("409"));
    fireEvent.press(screen.getByTestId("modo-AGENDA_ONLY"));
    await waitFor(() => expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Funcionamento" })));
    expect(acoes.setOperationMode).toHaveBeenCalledWith("AGENDA_ONLY");
    await waitFor(() =>
      expect(screen.getByTestId("modo-AGENDA_ONLY").props.accessibilityState).toEqual({ checked: false, disabled: false })
    );
  });

  it("sem loja, não aparece", () => {
    abrir({ establishment_id: null });
    expect(screen.queryByTestId("modo-QUEUE")).toBeNull();
  });
});
