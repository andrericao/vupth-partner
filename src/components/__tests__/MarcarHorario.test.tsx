import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router } from "expo-router";
import MarcarHorarioScreen from "../../../app/(professional)/marcar-horario";
import { api } from "@lib/api";
import { confirmar, avisar } from "@lib/confirmar";
import { useProfessionalStore } from "@store/professional.store";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn(), back: jest.fn(), push: jest.fn() } }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), post: jest.fn() },
  getApiErrorMessage: () => "erro",
}));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn(async () => undefined) }));
jest.mock("@store/professional.store", () => {
  const estado = {
    myServices: [{ id: "s1", customName: "Corte", estimatedMinutes: 30, price: 40 }],
    fetchMyServices: jest.fn(),
    professional: { id: "p1", establishment_id: "e1" },
  };
  return { useProfessionalStore: (f: any) => f(estado) };
});
const mockLoja: { data?: { time_zone?: string } } = {};
jest.mock("@hooks/useQueuePolling", () => ({ useProfessionalsWithQueueQuery: () => mockLoja }));
jest.mock("@components/ScreenHeader", () => ({ ScreenHeader: () => null }));

const post = api.post as jest.Mock;
const conflito = { response: { data: { code: "AGENDA_CONFLICT", conflicts: [{ type: "BREAK" }] } } };

function abrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <QueryClientProvider client={client}>
        <MarcarHorarioScreen />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

// amanha, para o teste nao vencer
const amanha = new Date(Date.now() + 86_400_000);
const diaMes = `${String(amanha.getDate()).padStart(2, "0")}${String(amanha.getMonth() + 1).padStart(2, "0")}`;

function preencher() {
  fireEvent.changeText(screen.getByTestId("marcar-nome"), "Maria");
  fireEvent.changeText(screen.getByTestId("marcar-dia"), diaMes);
  fireEvent.changeText(screen.getByTestId("marcar-hora"), "1430");
  fireEvent.press(screen.getByLabelText("Corte"));
}

describe("MarcarHorario", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLoja.data = {};
    (api.get as jest.Mock).mockResolvedValue({ data: [{ client_id: "c1", client_name: "Marcos" }] });
    post.mockResolvedValue({});
    expect(useProfessionalStore).toBeDefined();
  });

  it("sem nome, servico ou data nao envia", () => {
    abrir();
    fireEvent.press(screen.getByText("Marcar"));
    expect(screen.getByTestId("marcar-erro")).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
  });

  it("marca e volta para os agendados", async () => {
    abrir();
    preencher();
    fireEvent.press(screen.getByText("Marcar"));
    await waitFor(() => expect(router.navigate).toHaveBeenCalledWith("/(professional)/agendados"));
    expect(avisar).toHaveBeenCalled();
    expect(post.mock.calls[0][1].tolerance_minutes).toBe(30);
    // A tela nao desmonta: a proxima marcacao nao pode abrir com os dados desta.
    for (const campo of ["marcar-nome", "marcar-dia", "marcar-hora"]) {
      expect(screen.getByTestId(campo).props.value).toBe("");
    }
  });

  it("a tolerancia escolhida vai junto (DEC-313)", async () => {
    abrir();
    preencher();
    fireEvent.press(screen.getByTestId("marcar-tolerancia-15"));
    fireEvent.press(screen.getByText("Marcar"));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].tolerance_minutes).toBe(15);
  });

  it("conflito: pergunta e so remarca com o sim", async () => {
    (confirmar as jest.Mock).mockResolvedValueOnce(true);
    post.mockRejectedValueOnce(conflito);
    abrir();
    preencher();
    fireEvent.press(screen.getByText("Salvar e adicionar outro"));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(post.mock.calls[1][1]).toMatchObject({ confirm_conflict: true });
    await waitFor(() => expect(screen.getByTestId("marcar-nome").props.value).toBe(""));
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("conflito recusado: nao marca", async () => {
    (confirmar as jest.Mock).mockResolvedValueOnce(false);
    post.mockRejectedValueOnce(conflito);
    abrir();
    preencher();
    fireEvent.press(screen.getByText("Marcar"));
    await waitFor(() => expect(confirmar).toHaveBeenCalled());
    expect(post).toHaveBeenCalledTimes(1);
    expect(avisar).not.toHaveBeenCalled();
  });

  it("sugestao de quem tem o app envia o client_id e esconde o telefone", async () => {
    abrir();
    preencher();
    fireEvent.changeText(screen.getByTestId("marcar-nome"), "Mar");
    fireEvent.press(await screen.findByTestId("marcar-sugestao"));
    expect(screen.queryByTestId("marcar-telefone")).toBeNull();
    fireEvent.press(screen.getByText("Marcar"));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1]).toMatchObject({ client_id: "c1" });
  });

  // fuso-da-loja (DEC-519): a hora digitada e a da loja. Celular em Brasilia, loja em Manaus.
  it("loja em Manaus: 14:30 digitado sai como 14:30 de la, e o aviso traz as duas horas", async () => {
    mockLoja.data = { time_zone: "America/Manaus" };
    abrir();
    expect(screen.getByText("Hora da loja (HH:MM)")).toBeTruthy();
    preencher();
    fireEvent.press(screen.getByText("Marcar"));
    await waitFor(() => expect(avisar).toHaveBeenCalled());
    expect(post.mock.calls[0][1].desiredTime).toMatch(/T18:30:00\.000Z$/);
    expect((avisar as jest.Mock).mock.calls[0][0].mensagem).toContain("14:30 (horário da loja) · 15:30 no seu celular");
  });

  it("enquanto a loja nao foi lida, nao marca", () => {
    mockLoja.data = undefined;
    abrir();
    preencher();
    fireEvent.press(screen.getByText("Marcar"));
    expect(screen.getByTestId("marcar-erro")).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
  });
});
