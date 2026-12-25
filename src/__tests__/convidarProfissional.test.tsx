import { Alert } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import InviteProfessionalScreen from "../../app/(owner)/(tabs)/invite-professional";
import { confirmar } from "@lib/confirmar";
import { sumiu } from "../test-utils/sumiu";

// casos-de-teste-por-recurso (PAR-19, DEC-446): Vinculo → Convidar profissional (dono).
// O Maestro 03 cobre o convite feliz no celular; aqui, a busca, os erros e o convite por e-mail.
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() },
}));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(async () => true) }));

const mockSearch = jest.fn();
const mockInvite = jest.fn();
const mockInviteByEmail = jest.fn();
const mockFetchEmail = jest.fn();
const mockCancelEmail = jest.fn();
let mockEstablishment: { id: string } | null = { id: "e1" };
jest.mock("@store/establishment.store", () => ({
  useEstablishmentStore: (sel: (s: unknown) => unknown) =>
    sel({
      establishment: mockEstablishment,
      searchProfessionals: mockSearch,
      inviteProfessional: mockInvite,
      inviteByEmail: mockInviteByEmail,
      fetchEmailInvitations: mockFetchEmail,
      cancelEmailInvitation: mockCancelEmail,
    }),
}));

const ANA = { id: "p1", name: "Ana", nickname: "Aninha", specialty: null, is_available: true };
const SEM_NOME = { id: "p2", name: null, nickname: null, specialty: null, is_available: true };
const CONVITE = {
  id: "c1", establishmentId: "e1", email: "bia@x.com", status: "PENDING",
  createdAt: "2026-12-22T10:00:00Z", convertedAt: null, affiliationId: null,
};

const metricas = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function abrir() {
  return render(
    <SafeAreaProvider initialMetrics={metricas}>
      <InviteProfessionalScreen />
    </SafeAreaProvider>
  );
}

const erro = (code?: string) => Object.assign(new Error("api"), { response: { status: 409, data: { code } } });

beforeEach(() => {
  jest.clearAllMocks();
  mockEstablishment = { id: "e1" };
  mockSearch.mockResolvedValue([ANA, SEM_NOME]);
  mockFetchEmail.mockResolvedValue([]);
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

describe("Convidar profissional — busca", () => {
  it("abre buscando todos e mostra nome, apelido e 'Profissional' para quem nao tem nome", async () => {
    abrir();
    expect(await screen.findByText("Ana (Aninha)", {}, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByText("Profissional")).toBeTruthy();
    expect(mockSearch).toHaveBeenCalledWith("");
    expect(mockFetchEmail).toHaveBeenCalledWith("e1");
  }, 30000); // a primeira renderizacao do arquivo e lenta a frio

  it("busca pelo termo digitado e limpa voltando a todos", async () => {
    abrir();
    await screen.findByText("Ana (Aninha)");
    fireEvent.changeText(screen.getByPlaceholderText("Nome do profissional"), "an");
    fireEvent(screen.getByPlaceholderText("Nome do profissional"), "submitEditing");
    await waitFor(() => expect(mockSearch).toHaveBeenLastCalledWith("an"));
    fireEvent.press(screen.getByLabelText("Limpar busca"));
    await waitFor(() => expect(mockSearch).toHaveBeenLastCalledWith(""));
  });

  it("sem resultado avisa; busca que falha alerta", async () => {
    mockSearch.mockResolvedValueOnce([]);
    abrir();
    expect(await screen.findByText("Nenhum profissional encontrado")).toBeTruthy();
    mockSearch.mockRejectedValueOnce(erro());
    fireEvent.changeText(screen.getByPlaceholderText("Nome do profissional"), "x");
    fireEvent(screen.getByPlaceholderText("Nome do profissional"), "submitEditing");
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", expect.any(String)));
  });
});

describe("Convidar profissional — convite pela busca", () => {
  it("convida e troca o botao por 'Convite enviado'", async () => {
    mockInvite.mockResolvedValue(undefined);
    abrir();
    await screen.findByText("Ana (Aninha)");
    fireEvent.press(screen.getAllByText("Convidar")[0]);
    expect(await screen.findByText("Convite enviado")).toBeTruthy();
    expect(mockInvite).toHaveBeenCalledWith("e1", "p1");
    expect(Alert.alert).toHaveBeenCalledWith("Convite enviado", "Ana receberá a solicitação de vinculação.");
  });

  it.each([
    ["PROFESSIONAL_ALREADY_AFFILIATED", "Ana já está vinculado a um estabelecimento."],
    ["AFFILIATION_ALREADY_PENDING", "Já existe uma solicitação pendente com Ana."],
  ])("erro %s: mensagem do lado do dono", async (code, msg) => {
    mockInvite.mockRejectedValue(erro(code));
    abrir();
    await screen.findByText("Ana (Aninha)");
    fireEvent.press(screen.getAllByText("Convidar")[0]);
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Não foi possível convidar", msg));
    expect(screen.queryByText("Convite enviado")).toBeNull();
  });

  it("sem nome: as mensagens falam 'esse profissional'", async () => {
    mockInvite.mockRejectedValue(erro("PROFESSIONAL_ALREADY_AFFILIATED"));
    abrir();
    await screen.findByText("Ana (Aninha)");
    fireEvent.press(screen.getAllByText("Convidar")[1]);
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        "Não foi possível convidar",
        "Esse profissional já está vinculado a um estabelecimento."
      )
    );
  });
});

describe("Convidar profissional — por e-mail", () => {
  async function enviarEmail(email: string) {
    await screen.findByText("Ana (Aninha)");
    fireEvent.changeText(screen.getByTestId("convite-email"), email);
    fireEvent.press(screen.getByTestId("convite-email-enviar"));
  }

  it("quem ja tem conta recebe no app", async () => {
    mockInviteByEmail.mockResolvedValue({ outcome: "INVITATION_SENT" });
    abrir();
    await enviarEmail("ana@x.com");
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith(
        "Convite enviado",
        "ana@x.com já tem conta de profissional e recebeu o convite no app."
      )
    );
    expect(mockInviteByEmail).toHaveBeenCalledWith("e1", "ana@x.com");
    expect(mockFetchEmail).toHaveBeenCalledTimes(2);
  });

  it("quem nao tem conta recebe por e-mail e entra na lista de espera", async () => {
    mockInviteByEmail.mockResolvedValue({ outcome: "EMAIL_SENT" });
    mockFetchEmail.mockResolvedValueOnce([]).mockResolvedValueOnce([CONVITE]);
    abrir();
    await enviarEmail("bia@x.com");
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith("Convite enviado por e-mail", expect.stringContaining("bia@x.com"))
    );
    expect(await screen.findByText("bia@x.com")).toBeTruthy();
  });

  it.each([
    ["VALIDATION_ERROR", "Confira o e-mail digitado."],
    ["PROFESSIONAL_ALREADY_AFFILIATED", "ana@x.com já está vinculado a um estabelecimento."],
    ["AFFILIATION_ALREADY_PENDING", "Já existe uma solicitação pendente com ana@x.com."],
  ])("erro %s no e-mail", async (code, msg) => {
    mockInviteByEmail.mockRejectedValue(erro(code));
    abrir();
    await enviarEmail("ana@x.com");
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Não foi possível convidar", msg));
  });

  it("cancelar convite pendente: confirma e tira da lista", async () => {
    mockFetchEmail.mockResolvedValue([CONVITE]);
    mockCancelEmail.mockResolvedValue(undefined);
    abrir();
    fireEvent.press(await screen.findByTestId("convite-email-cancelar-c1"));
    await waitFor(() => expect(mockCancelEmail).toHaveBeenCalledWith("c1"));
    expect(confirmar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Cancelar convite", destrutivo: true }));
    await sumiu(() => screen.queryByText("bia@x.com"));
  });

  it("Manter nao cancela; cancelar que falha alerta e recarrega", async () => {
    mockFetchEmail.mockResolvedValue([CONVITE]);
    (confirmar as jest.Mock).mockResolvedValueOnce(false);
    abrir();
    fireEvent.press(await screen.findByTestId("convite-email-cancelar-c1"));
    await waitFor(() => expect(confirmar).toHaveBeenCalled());
    expect(mockCancelEmail).not.toHaveBeenCalled();

    mockCancelEmail.mockRejectedValue(erro());
    fireEvent.press(screen.getByTestId("convite-email-cancelar-c1"));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", expect.any(String)));
    expect(screen.getByText("bia@x.com")).toBeTruthy();
  });

  it("lista de pendentes que falha ao carregar so nao aparece", async () => {
    mockFetchEmail.mockRejectedValue(erro());
    abrir();
    expect(await screen.findByText("Ana (Aninha)")).toBeTruthy();
    expect(screen.queryByText("Esperando criar a conta")).toBeNull();
  });

  it("sem loja: nao convida", async () => {
    mockEstablishment = null;
    abrir();
    await screen.findByText("Ana (Aninha)");
    fireEvent.press(screen.getAllByText("Convidar")[0]);
    fireEvent.changeText(screen.getByTestId("convite-email"), "ana@x.com");
    fireEvent.press(screen.getByTestId("convite-email-enviar"));
    expect(mockInvite).not.toHaveBeenCalled();
    expect(mockInviteByEmail).not.toHaveBeenCalled();
  });
});
