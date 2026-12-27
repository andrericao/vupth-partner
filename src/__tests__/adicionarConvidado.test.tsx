import { Alert } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router } from "expo-router";

import AddGuestScreen from "../../app/(professional)/add-guest";
import { avisar } from "@lib/confirmar";

// casos-de-teste-por-recurso (PAR-19, DEC-446): Atendimento → Adicionar cliente sem app.
// O Maestro 09 cobre o caminho feliz no celular; aqui, as validacoes e os erros.
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() },
}));
jest.mock("@lib/confirmar", () => ({ avisar: jest.fn(async () => undefined) }));

const mockFetchServices = jest.fn();
let mockProfessional: { id?: string; establishment_id?: string } | null = { id: "p1", establishment_id: "e1" };
const SERVICOS = [
  { id: "s1", customName: "Corte", estimatedMinutes: 30, price: 40 },
  { id: "s2", customName: "Barba", estimatedMinutes: 20, price: 25 },
];
jest.mock("@store/professional.store", () => ({
  useProfessionalStore: (sel: (s: unknown) => unknown) =>
    sel({ professional: mockProfessional, myServices: SERVICOS, fetchMyServices: mockFetchServices }),
}));
const mockAdd = jest.fn();
jest.mock("@store/attendance.store", () => ({
  useAttendanceStore: (sel: (s: unknown) => unknown) => sel({ addGuestAttendance: mockAdd }),
}));

const metricas = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function abrir() {
  const qc = new QueryClient();
  const invalidar = jest.spyOn(qc, "invalidateQueries");
  render(
    <QueryClientProvider client={qc}>
      <SafeAreaProvider initialMetrics={metricas}>
        <AddGuestScreen />
      </SafeAreaProvider>
    </QueryClientProvider>
  );
  return { invalidar };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockProfessional = { id: "p1", establishment_id: "e1" };
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

describe("Adicionar cliente sem app", () => {
  it("carrega os servicos ao abrir", () => {
    abrir();
    expect(mockFetchServices).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Cliente sem cadastro no app")).toBeTruthy();
  });

  it("sem nome e sem servico: avisa e nao chama a API", () => {
    abrir();
    fireEvent.press(screen.getByText("Adicionar na Fila"));
    expect(screen.getByText("Nome obrigatório")).toBeTruthy();
    expect(screen.getByText("Informe o nome e selecione ao menos 1 serviço.")).toBeTruthy();
    expect(mockAdd).not.toHaveBeenCalled();
  });

  it("com nome e sem servico: ainda nao adiciona", () => {
    abrir();
    fireEvent.changeText(screen.getByTestId("guest-name"), "Maria");
    fireEvent.press(screen.getByText("Adicionar na Fila"));
    expect(screen.queryByText("Nome obrigatório")).toBeNull();
    expect(screen.getByText("Informe o nome e selecione ao menos 1 serviço.")).toBeTruthy();
    expect(mockAdd).not.toHaveBeenCalled();
  });

  it("adiciona com o nome sem espacos e os servicos marcados, recarrega a fila, avisa e volta", async () => {
    mockAdd.mockResolvedValue(undefined);
    const { invalidar } = abrir();
    fireEvent.changeText(screen.getByTestId("guest-name"), "  Maria  ");
    fireEvent.press(screen.getByLabelText("Corte"));
    fireEvent.press(screen.getByLabelText("Barba"));
    fireEvent.press(screen.getByLabelText("Barba")); // desmarca
    fireEvent.press(screen.getByText("Adicionar na Fila"));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(mockAdd).toHaveBeenCalledWith({
      professionalId: "p1",
      establishmentId: "e1",
      serviceItemIds: ["s1"],
      clientName: "Maria",
    });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["professionals-with-queue", "e1"] });
    expect(avisar).toHaveBeenCalledWith({ titulo: "Adicionado", mensagem: "Maria entrou na fila." });
  });

  it("depois de adicionar, a tela fica limpa para o proximo cliente", async () => {
    mockAdd.mockResolvedValue(undefined);
    abrir();
    fireEvent.changeText(screen.getByTestId("guest-name"), "Maria");
    fireEvent.press(screen.getByLabelText("Corte"));
    fireEvent.press(screen.getByText("Adicionar na Fila"));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId("guest-name").props.value).toBe(""));
    // O mesmo toque no servico marca, e nao desmarca o do cliente anterior.
    fireEvent.changeText(screen.getByTestId("guest-name"), "Joana");
    fireEvent.press(screen.getByLabelText("Corte"));
    fireEvent.press(screen.getByText("Adicionar na Fila"));
    await waitFor(() => expect(mockAdd).toHaveBeenCalledTimes(2));
    expect(mockAdd.mock.calls[1][0]).toMatchObject({ clientName: "Joana", serviceItemIds: ["s1"] });
  });

  it("profissional sem estabelecimento: alerta e nao chama a API", () => {
    mockProfessional = { id: "p1" };
    abrir();
    fireEvent.changeText(screen.getByTestId("guest-name"), "Maria");
    fireEvent.press(screen.getByLabelText("Corte"));
    fireEvent.press(screen.getByText("Adicionar na Fila"));
    expect(Alert.alert).toHaveBeenCalledWith("Erro", "Profissional não vinculado a um estabelecimento.");
    expect(mockAdd).not.toHaveBeenCalled();
  });

  it("a API recusa: alerta com a mensagem e fica na tela", async () => {
    mockAdd.mockRejectedValue(Object.assign(new Error("api"), { response: { status: 500, data: {} } }));
    abrir();
    fireEvent.changeText(screen.getByTestId("guest-name"), "Maria");
    fireEvent.press(screen.getByLabelText("Corte"));
    fireEvent.press(screen.getByText("Adicionar na Fila"));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect((Alert.alert as jest.Mock).mock.calls[0][0]).toBe("Erro");
    expect(router.back).not.toHaveBeenCalled();
    expect(avisar).not.toHaveBeenCalled();
    expect(screen.getByTestId("guest-name").props.value).toBe("Maria");
  });

  it("Cancelar volta e descarta o que foi digitado", () => {
    abrir();
    fireEvent.changeText(screen.getByTestId("guest-name"), "Maria");
    fireEvent.press(screen.getByText("Cancelar"));
    expect(router.back).toHaveBeenCalled();
    expect(screen.getByTestId("guest-name").props.value).toBe("");
  });
});
