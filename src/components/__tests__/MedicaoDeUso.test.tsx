import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { MedicaoDeUso } from "../MedicaoDeUso";
import { ligarMedicao, medicaoDisponivel, medicaoLigadaPelaPessoa } from "@lib/medicao";
import { renderWithProvider } from "../../test-utils/renderWithProvider";

// posthog-no-app (DEC-493): o botão no Perfil do profissional e no Menu do dono.
let mockFocado = true;
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useIsFocused: () => mockFocado,
}));
jest.mock("@lib/medicao", () => ({
  ligarMedicao: jest.fn(),
  medicaoDisponivel: jest.fn(),
  medicaoLigadaPelaPessoa: jest.fn(),
}));
// A primeira montagem do arquivo passa dos 5 s com o PC carregado.
jest.setTimeout(20000);

const disponivel = medicaoDisponivel as jest.Mock;
const escolha = medicaoLigadaPelaPessoa as jest.Mock;
const ligar = ligarMedicao as jest.Mock;
const botao = () => screen.findByTestId("medicao-de-uso");

beforeEach(() => {
  jest.clearAllMocks();
  mockFocado = true;
  disponivel.mockReturnValue(true);
  escolha.mockResolvedValue(true);
  ligar.mockResolvedValue(true);
});

describe("MedicaoDeUso", () => {
  it("com a chave geral desligada o botão não aparece", () => {
    disponivel.mockReturnValue(false);
    renderWithProvider(<MedicaoDeUso />);
    expect(screen.queryByTestId("medicao-de-uso")).toBeNull();
    expect(escolha).not.toHaveBeenCalled();
  });

  it("vem ligado; tocar desliga e guarda", async () => {
    renderWithProvider(<MedicaoDeUso />);
    expect((await botao()).props.value).toBe(true);
    fireEvent(await botao(), "valueChange", false);
    await waitFor(() => expect(ligar).toHaveBeenCalledWith(false));
    expect((await botao()).props.value).toBe(false);
    expect(screen.queryByText(/Não foi possível guardar/)).toBeNull();
  });

  it("mostra a escolha guardada, e só depois de lida", async () => {
    let responder: (v: boolean) => void = () => undefined;
    escolha.mockReturnValue(new Promise<boolean>((r) => (responder = r)));
    renderWithProvider(<MedicaoDeUso />);
    expect(screen.queryByTestId("medicao-de-uso")).toBeNull();
    await act(async () => responder(false));
    expect((await botao()).props.value).toBe(false);
  });

  it("não guardou: avisa até quando a escolha vale", async () => {
    ligar.mockResolvedValue(false);
    renderWithProvider(<MedicaoDeUso />);
    fireEvent(await botao(), "valueChange", false);
    expect(await screen.findByText("Não foi possível guardar: a escolha vale até você fechar o app.")).toBeTruthy();
    expect((await botao()).props.value).toBe(false);
  });

  it("fora da tela não lê a escolha", () => {
    mockFocado = false;
    renderWithProvider(<MedicaoDeUso />);
    expect(escolha).not.toHaveBeenCalled();
  });
});
