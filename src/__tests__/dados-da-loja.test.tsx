import { Alert } from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import DadosDoEstabelecimento from "../../app/(owner)/(tabs)/establishment-data";
import DadosCadastrais from "../../app/(owner)/(tabs)/establishment-registration";
import { useEstablishmentStore } from "@store/establishment.store";
import { editarFoto } from "@lib/fotoDePerfil";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// faltas-de-teste-da-varredura (DEC-481): Dados do estabelecimento e Dados cadastrais, do dono.
jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn() } }));
jest.mock("@lib/api", () => ({
  api: {},
  API_ENV: "staging",
  aoContaDesativada: jest.fn(),
  getApiErrorMessage: (e: any, padrao: string) => e?.response?.data?.message ?? padrao,
}));
jest.mock("@lib/fotoDePerfil", () => ({ editarFoto: jest.fn(), rotaDaFotoDaLoja: (id: string) => `/foto/${id}` }));
jest.mock("@hooks/useAnuncioPronto", () => ({ useAnuncioPronto: jest.fn() }));
let mockEquipe: number | null;
jest.mock("@hooks/useOwnerCompletion", () => ({
  useOwnerCompletion: () => ({
    completion: { basic: { percent: 100 } },
    professionalsCount: mockEquipe,
    detail: null,
    routeFor: () => undefined,
  }),
}));
// Tem teste proprio; aqui so interessa a tela.
const mockVazio = () => null;
jest.mock("@components/CompletionCard", () => ({ CompletionCard: () => mockVazio() }));
jest.mock("@components/CompartilharPerfil", () => ({ CompartilharPerfil: () => mockVazio() }));
jest.mock("@components/QrDoLink", () => ({ QrDoLink: () => mockVazio() }));
let mockEscolher: (acao: string, enquadrar: unknown) => void;
jest.mock("@components/FotoEditavel", () => ({
  FotoEditavel: ({ onEscolher }: any) => {
    mockEscolher = onEscolher;
    return mockVazio();
  },
}));

const inicial = useEstablishmentStore.getState();
const LOJA = { id: "e1", name: "Barbearia Um", phone: "11999990000", instagram: "@um", url_image: null };
const OUTRA = { id: "e2", name: "Filial" };
const updateGeneralInfos = jest.fn();
const deleteEstablishment = jest.fn();
const removeProfessional = jest.fn();
let alerta: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockEquipe = 2;
  for (const f of [updateGeneralInfos, deleteEstablishment, removeProfessional]) f.mockReset().mockResolvedValue(undefined);
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  useEstablishmentStore.setState({
    establishment: LOJA,
    lojas: [LOJA, OUTRA],
    updateGeneralInfos,
    deleteEstablishment,
    removeProfessional,
  } as never);
});
afterEach(() => alerta.mockRestore());
afterAll(() => useEstablishmentStore.setState(inicial, true));

describe("Dados do estabelecimento", () => {
  it.each([
    [2, "2"],
    [0, "0"],
    [null, "—"],
  ])("equipe %s: mostra %s", (equipe, texto) => {
    mockEquipe = equipe;
    renderWithProvider(<DadosDoEstabelecimento />);
    expect(screen.getByText(texto)).toBeTruthy();
  });

  it("cada linha leva a sua tela", () => {
    renderWithProvider(<DadosDoEstabelecimento />);
    for (const [linha, rota] of [
      ["Dados Cadastrais", "/(owner)/establishment-registration"],
      ["Horário de Funcionamento", "/(owner)/establishment-hours"],
      ["Endereço", "/(owner)/onboarding/address"],
      ["Passar a posse", "/(owner)/passar-posse"],
    ]) {
      fireEvent.press(screen.getByLabelText(linha));
      expect(router.push).toHaveBeenLastCalledWith(rota);
    }
  });

  it("foto nova: a loja e a lista de lojas mudam juntas", () => {
    renderWithProvider(<DadosDoEstabelecimento />);
    act(() => mockEscolher("galeria", jest.fn()));
    const pedido = (editarFoto as jest.Mock).mock.calls[0][0];
    expect(pedido).toMatchObject({ temFoto: false, rota: "/foto/e1" });
    act(() => pedido.aoMudar("https://foto"));
    expect(useEstablishmentStore.getState().establishment?.url_image).toBe("https://foto");
    expect(useEstablishmentStore.getState().lojas[0].url_image).toBe("https://foto");
  });

  const pedirExclusao = () => {
    renderWithProvider(<DadosDoEstabelecimento />);
    fireEvent.press(screen.getByTestId("delete-store"));
    fireEvent.changeText(screen.getByTestId("delete-store-password"), "senha-de-teste");
    fireEvent.press(screen.getByTestId("delete-store-confirm"));
  };

  it("excluir: manda a senha", async () => {
    pedirExclusao();
    await waitFor(() => expect(deleteEstablishment).toHaveBeenCalledWith("e1", "senha-de-teste"));
  });

  it("excluir recusado: diz o motivo e fica na tela", async () => {
    deleteEstablishment.mockRejectedValue({ response: { status: 500, data: {} } });
    pedirExclusao();
    expect(await screen.findByTestId("delete-store-error")).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("Dados cadastrais", () => {
  const editar = (campo: string, valor: string) => {
    renderWithProvider(<DadosCadastrais />);
    fireEvent.press(screen.getByText("Editar"));
    fireEvent.changeText(screen.getByPlaceholderText(campo), valor);
    fireEvent.press(screen.getByText("Salvar"));
  };

  it("mostra o que a loja tem", () => {
    renderWithProvider(<DadosCadastrais />);
    expect(screen.getByText("Barbearia Um")).toBeTruthy();
    expect(screen.getByText("(11) 99999-0000")).toBeTruthy();
    expect(screen.getByText("@um")).toBeTruthy();
  });

  it.each([
    ["Nome do estabelecimento", "  Nome novo ", { name: "Nome novo" }],
    ["(11) 99999-0000", "(11) 98888-0000", { phone: "11988880000" }],
    ["(11) 99999-0000", "", { phone: "" }],
    ["@seuestabelecimento", "", { instagram: "" }],
  ])("%s: envia so o que mudou", async (campo, valor, mudou) => {
    editar(campo, valor);
    await waitFor(() => expect(updateGeneralInfos).toHaveBeenCalledWith("e1", mudou));
    expect(alerta).toHaveBeenCalledWith("Dados atualizados", expect.any(String));
  });

  it("nada mudou: fecha a edicao, sem chamar o servidor", () => {
    editar("Nome do estabelecimento", "Barbearia Um");
    expect(updateGeneralInfos).not.toHaveBeenCalled();
    expect(screen.getByText("Editar")).toBeTruthy();
  });

  it("nome curto: avisa e nao envia", () => {
    editar("Nome do estabelecimento", " a ");
    expect(updateGeneralInfos).not.toHaveBeenCalled();
    expect(alerta).toHaveBeenCalledWith("Nome inválido", "Informe um nome válido para o estabelecimento.");
  });

  it("o servidor recusa: mostra o motivo e mantem o que foi digitado", async () => {
    updateGeneralInfos.mockRejectedValue({ response: { data: { message: "Nome em uso" } } });
    editar("Nome do estabelecimento", "Nome novo");
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Nome em uso"));
    expect(screen.getByDisplayValue("Nome novo")).toBeTruthy();
  });
});
