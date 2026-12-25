import { Alert, Pressable, Text } from "react-native";
import { act, configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import ProfessionalOnboardingScreen from "../../app/(professional)/onboarding";
import { renderWithProvider } from "../test-utils/renderWithProvider";
import { useProfessionalStore } from "@store/professional.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { useAuthStore } from "@store/auth.store";
import { avisar } from "@lib/confirmar";

jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn() } }));
jest.mock("@lib/confirmar", () => ({ avisar: jest.fn() }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn() },
  aoContaDesativada: jest.fn(),
  getApiErrorMessage: (e: any, padrao: string) => e?.response?.data?.message ?? padrao,
}));
const mockRN = { Pressable, Text };
jest.mock("@components/ScreenHeader", () => ({
  ScreenHeader: ({ title }: { title: string }) => {
    const T = mockRN.Text;
    return <T>{title}</T>;
  },
}));
jest.mock("@components/OnboardingPathChoice", () => ({
  OnboardingPathChoice: ({ onOwnShop, onExistingShop }: any) => {
    const { Pressable: P, Text: T } = mockRN;
    return (
      <>
        <P onPress={onOwnShop}><T>loja propria</T></P>
        <P onPress={onExistingShop}><T>loja que existe</T></P>
      </>
    );
  },
}));

const register = jest.fn();
const requestAffiliation = jest.fn();
const searchByName = jest.fn();
const refreshToken = jest.fn();
const recusa = (code?: string, extra = {}) => ({ response: { status: 409, data: { code, ...extra } } });
const LOJA = { id: "l1", name: "Barbearia do Zé", services: ["Corte"], open_status: "OPEN" };
const OUTRA = { id: "l2", name: "Salão Azul", services: [], open_status: "CLOSED" };

beforeEach(() => {
  jest.clearAllMocks();
  register.mockReset().mockResolvedValue(undefined);
  requestAffiliation.mockReset().mockResolvedValue(undefined);
  searchByName.mockReset().mockResolvedValue([LOJA]);
  refreshToken.mockReset().mockResolvedValue(undefined);
  (avisar as jest.Mock).mockResolvedValue(undefined);
  useProfessionalStore.setState({ register, requestAffiliation } as any);
  useEstablishmentStore.setState({ searchByName } as any);
  useAuthStore.setState({ refreshToken } as any);
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

function preencher(nome = " Bia ") {
  renderWithProvider(<ProfessionalOnboardingScreen />);
  fireEvent.changeText(screen.getByTestId("professional-name"), nome);
  fireEvent.press(screen.getByText("Continuar"));
}
async function irParaABusca() {
  preencher();
  fireEvent.press(await screen.findByText("loja que existe"));
  await waitFor(() => expect(searchByName).toHaveBeenCalledWith(""));
}
async function irParaAConfirmacao() {
  await irParaABusca();
  fireEvent.press(await screen.findByText("Barbearia do Zé"));
}

describe("criar o perfil", () => {
  it("sem nome: marca o campo e nao envia", () => {
    preencher("   ");
    expect(screen.getByText("Nome obrigatório")).toBeTruthy();
    expect(register).not.toHaveBeenCalled();
  });

  it("envia o nome limpo e a especialidade; tocar de novo desmarca", async () => {
    renderWithProvider(<ProfessionalOnboardingScreen />);
    fireEvent.changeText(screen.getByTestId("professional-name"), " Bia ");
    fireEvent.press(screen.getByText("Manicure"));
    fireEvent.press(screen.getByText("Manicure"));
    fireEvent.press(screen.getByText("Barbeiro"));
    fireEvent.press(screen.getByText("Continuar"));
    expect(await screen.findByText("Onde você vai atender?")).toBeTruthy();
    expect(register).toHaveBeenCalledWith("Bia", "BARBER");
  });

  it("a renovacao da entrada que falha nao prende a pessoa", async () => {
    refreshToken.mockRejectedValue(new Error("rede"));
    preencher();
    expect(await screen.findByText("Onde você vai atender?")).toBeTruthy();
    expect(register).toHaveBeenCalledWith("Bia", undefined);
  });

  it("o perfil ja existe: segue para a escolha, sem erro", async () => {
    register.mockRejectedValue(recusa("USER_ALREADY_PROFESSIONAL"));
    preencher();
    expect(await screen.findByText("Onde você vai atender?")).toBeTruthy();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it.each([
    ["com os campos", { fieldErrors: { name: "Nome curto" } }, "Confira os dados", "Nome curto"],
    ["sem os campos", { message: "Dados inválidos" }, "Confira os dados", "Dados inválidos"],
  ])("dado invalido, %s: diz o que foi e fica na tela", async (_caso, extra, titulo, texto) => {
    register.mockRejectedValue(recusa("VALIDATION_ERROR", extra));
    preencher();
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(titulo, texto));
    expect(await screen.findByText("Continuar")).toBeTruthy();
  });

  it("outro erro: avisa e fica na tela", async () => {
    register.mockRejectedValue(new Error("rede"));
    preencher();
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", "Não foi possível criar o perfil. Tente novamente."));
  });

  it("loja propria leva ao cadastro da loja", async () => {
    preencher();
    fireEvent.press(await screen.findByText("loja propria"));
    expect(router.push).toHaveBeenCalledWith("/(owner)/onboarding/establishment");
  });
});

describe("buscar a loja", () => {
  it("a lista da entrada que falha: aviso na tela, sem caixa por cima", async () => {
    searchByName.mockRejectedValue(new Error("rede"));
    await irParaABusca();
    expect(await screen.findByTestId("lista-falhou")).toBeTruthy();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("a busca pelo nome que falha nao diz que nao existe", async () => {
    await irParaABusca();
    await screen.findByText("Barbearia do Zé");
    searchByName.mockRejectedValue(new Error("rede"));
    fireEvent.changeText(screen.getByTestId("search-establishment"), "Zé");
    fireEvent(screen.getByTestId("search-establishment"), "submitEditing");
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", "Não foi possível buscar estabelecimentos."));
    expect(await screen.findByTestId("lista-falhou")).toBeTruthy();
    expect(screen.queryByText("Nenhum estabelecimento encontrado.")).toBeNull();
  });

  it("nome que nao existe: diz que nao achou", async () => {
    await irParaABusca();
    searchByName.mockResolvedValue([]);
    fireEvent.changeText(screen.getByTestId("search-establishment"), " Xis ");
    fireEvent(screen.getByTestId("search-establishment"), "submitEditing");
    expect(await screen.findByText("Nenhum estabelecimento encontrado.")).toBeTruthy();
    expect(searchByName).toHaveBeenLastCalledWith("Xis");
  });

  it("a carga lenta da entrada nao apaga o resultado da busca", async () => {
    let soltar: (r: unknown[]) => void = () => {};
    searchByName.mockImplementationOnce(() => new Promise((r) => { soltar = r; }));
    await irParaABusca();
    searchByName.mockResolvedValue([OUTRA]);
    fireEvent.changeText(screen.getByTestId("search-establishment"), "Azul");
    fireEvent(screen.getByTestId("search-establishment"), "submitEditing");
    expect(await screen.findByText("Salão Azul")).toBeTruthy();
    await act(async () => soltar([LOJA]));
    expect(screen.getByText("Salão Azul")).toBeTruthy();
    expect(screen.queryByText("Barbearia do Zé")).toBeNull();
  });

  it("limpar descarta a busca que ainda nao voltou", async () => {
    await irParaABusca();
    await screen.findByText("Barbearia do Zé");
    let falhar: (e: Error) => void = () => {};
    searchByName.mockImplementationOnce(() => new Promise((_r, j) => { falhar = j; }));
    fireEvent.changeText(screen.getByTestId("search-establishment"), "Azul");
    fireEvent(screen.getByTestId("search-establishment"), "submitEditing");
    fireEvent.press(screen.getByLabelText("Limpar busca"));
    await act(async () => falhar(new Error("rede")));
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(screen.queryByTestId("establishment-card")).toBeNull();
  });
});

describe("pedir o vinculo", () => {
  it("envia, avisa e vai para a fila", async () => {
    await irParaAConfirmacao();
    fireEvent.press(screen.getByText("Solicitar vinculação"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(professional)/queue"));
    expect(requestAffiliation).toHaveBeenCalledWith("l1");
    expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Solicitação enviada" }));
  });

  it.each([
    ["AFFILIATION_ALREADY_REQUESTED", "Aviso", /já solicitou/],
    ["PROFESSIONAL_ALREADY_AFFILIATED", "Aviso", /já está vinculado/],
    [undefined, "Erro", /Não foi possível enviar/],
  ])("recusa %s: diz o motivo e fica na tela", async (code, titulo, texto) => {
    requestAffiliation.mockRejectedValue(recusa(code));
    await irParaAConfirmacao();
    fireEvent.press(screen.getByText("Solicitar vinculação"));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(titulo, expect.stringMatching(texto)));
    expect(router.replace).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Voltar e escolher outro"));
    expect(await screen.findByTestId("search-establishment")).toBeTruthy();
  });
});
