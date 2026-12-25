import { Alert } from "react-native";
import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";

import MealsScreen from "../../app/(professional)/meals";
import { confirmar } from "@lib/confirmar";
import { useIntervalStore } from "@store/interval.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";
import { sumiu } from "../test-utils/sumiu";

// faltas-de-teste-da-varredura (DEC-481): criar, editar, iniciar e apagar uma refeição pela tela.
jest.mock("expo-router", () => ({ router: { navigate: jest.fn() }, useLocalSearchParams: () => ({}) }));
let mockFuso: string | null = null;
jest.mock("@hooks/useFusoDaLoja", () => ({ useFusoDaLoja: () => ({ fuso: mockFuso, pronto: true, outraHora: !!mockFuso }) }));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn() }));
jest.mock("@lib/mealNudge", () => ({
  isMealNudgeDisabled: jest.fn(() => Promise.resolve(false)),
  setMealNudgeDisabled: jest.fn(() => Promise.resolve()),
}));
jest.mock("@lib/api", () => ({ api: {}, getApiErrorMessage: (_e: unknown, m: string) => m, aoContaDesativada: jest.fn() }));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const perguntar = confirmar as jest.Mock;
const loja = {
  fetchIntervals: jest.fn(),
  updateInterval: jest.fn(),
  deleteInterval: jest.fn(),
  createRecurring: jest.fn(),
  startNextInterval: jest.fn(),
};
const almoco = {
  intervalId: "i1",
  type: "RECURRENT",
  description: "Almoço",
  fixedStartTime: "12:00",
  durationMinutes: 60,
  recurrencePattern: "WEEKDAYS",
  status: "SCHEDULED",
};
const iniciais = [useIntervalStore.getState(), useProfessionalStore.getState()] as const;
let alerta: jest.SpyInstance;

const abrir = async (intervals: unknown[] = [almoco]) => {
  useIntervalStore.setState({ ...loja, intervals } as never);
  renderWithProvider(<MealsScreen />);
  await waitFor(() => expect(loja.fetchIntervals).toHaveBeenCalledWith("p1"));
};
const preencher = (hora: string, minutos: string) => {
  fireEvent.changeText(screen.getByPlaceholderText("12:00"), hora);
  fireEvent.changeText(screen.getByPlaceholderText("60"), minutos);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFuso = null;
  Object.values(loja).forEach((f) => f.mockReset().mockResolvedValue(undefined));
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  useProfessionalStore.setState({ professional: { id: "p1" } as never });
});

afterAll(() => {
  useIntervalStore.setState(iniciais[0], true);
  useProfessionalStore.setState(iniciais[1], true);
});

describe("Refeições", () => {
  it("mostra a refeição com hora, duração e dias", async () => {
    await abrir();
    expect(screen.getByText(/^12:00 • 60min • Dias úteis$/)).toBeTruthy();
  });

  it("loja em outro fuso (DEC-519): a hora da loja e a do celular; ao editar, a da loja", async () => {
    mockFuso = "America/Manaus";
    await abrir();
    expect(screen.getByText(/^12:00 \(horário da loja\) · 13:00 no seu celular • 60min/)).toBeTruthy();
    fireEvent.press(screen.getByText("Editar"));
    expect(screen.getByPlaceholderText("12:00").props.value).toBe("12:00");
  });

  it("adiciona com os dias escolhidos e fecha o formulário", async () => {
    await abrir([]);
    fireEvent.press(screen.getByText("Adicionar refeição"));
    fireEvent.changeText(screen.getByPlaceholderText("Ex: Almoço"), " Janta ");
    preencher("1930", "45");
    fireEvent.press(screen.getByText("Todos os dias"));
    fireEvent.press(screen.getByText("Adicionar"));
    await sumiu(() => screen.queryByText("Nova Refeição"));
    expect(loja.createRecurring).toHaveBeenCalledWith("p1", {
      description: "Janta",
      fixedStartTime: "19:30",
      durationMinutes: 45,
      recurrencePattern: "DAILY",
    });
  });

  it.each([
    ["sem nome", "", "1200", "60", "Nome obrigatório"],
    ["hora que não existe", "Almoço", "2590", "60", "Horário inválido"],
    ["duração zero", "Almoço", "1200", "0", "Duração inválida"],
    ["duração acima de 240", "Almoço", "1200", "241", "Duração inválida"],
  ])("%s: avisa e não vai ao servidor", async (_caso, nome, hora, minutos, titulo) => {
    await abrir([]);
    fireEvent.press(screen.getByText("Adicionar refeição"));
    fireEvent.changeText(screen.getByPlaceholderText("Ex: Almoço"), nome);
    preencher(hora, minutos);
    fireEvent.press(screen.getByText("Adicionar"));
    expect(alerta).toHaveBeenCalledWith(titulo, expect.any(String));
    expect(loja.createRecurring).not.toHaveBeenCalled();
  });

  it("editar manda só a hora e a duração; se falha, o que foi digitado continua", async () => {
    loja.updateInterval.mockRejectedValueOnce(new Error("500"));
    await abrir();
    fireEvent.press(screen.getByText("Editar"));
    preencher("1330", "30");
    fireEvent.press(screen.getByText("Salvar"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível salvar a refeição."));
    expect(screen.getByDisplayValue("13:30")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Salvar")).toBeTruthy());
    fireEvent.press(screen.getByText("Salvar"));
    await sumiu(() => screen.queryByText("Salvar"));
    expect(loja.updateInterval).toHaveBeenLastCalledWith("p1", "i1", {
      fixedStartTime: "13:30",
      durationMinutes: 30,
    });
  });

  it("remover só depois de confirmar", async () => {
    await abrir();
    perguntar.mockResolvedValueOnce(false);
    fireEvent.press(screen.getByText("Remover"));
    await waitFor(() => expect(perguntar).toHaveBeenCalledTimes(1));
    expect(loja.deleteInterval).not.toHaveBeenCalled();
    perguntar.mockResolvedValueOnce(true);
    fireEvent.press(screen.getByText("Remover"));
    await waitFor(() => expect(loja.deleteInterval).toHaveBeenCalledWith("p1", "i1"));
  });

  it("iniciar sem refeição que sirva (409) explica o motivo, sem dizer erro", async () => {
    loja.startNextInterval.mockRejectedValue({ response: { status: 409 } });
    await abrir();
    fireEvent.press(screen.getByText("Iniciar refeição agora"));
    await waitFor(() =>
      expect(alerta).toHaveBeenCalledWith("Nenhuma refeição para iniciar", expect.stringContaining("passaram do horário"))
    );
  });

  it("com uma refeição em andamento não oferece iniciar outra", async () => {
    await abrir([{ ...almoco, status: "ACTIVE" }]);
    expect(screen.getByText(/em andamento$/)).toBeTruthy();
    expect(screen.queryByText("Iniciar refeição agora")).toBeNull();
  });
});
