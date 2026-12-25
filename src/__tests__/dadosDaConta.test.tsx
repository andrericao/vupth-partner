import { Alert, Pressable, Text } from "react-native";
import { act, configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import SettingsAccountScreen from "../../app/(professional)/settings-account";
import { renderWithProvider } from "../test-utils/renderWithProvider";
import { sumiu } from "../test-utils/sumiu";
import { useProfessionalStore } from "@store/professional.store";
import { useAuthStore } from "@store/auth.store";
import { useEstablishmentStore } from "@store/establishment.store";

jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const mockInvalidar = jest.fn();
jest.mock("expo-router", () => ({ router: { replace: jest.fn(), navigate: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock("@react-navigation/native", () => ({ useIsFocused: jest.fn() }));
jest.mock("@tanstack/react-query", () => ({ ...jest.requireActual("@tanstack/react-query"), useQueryClient: () => ({ invalidateQueries: mockInvalidar }) }));
jest.mock("@lib/confirmar", () => ({ avisar: jest.fn() }));
jest.mock("@lib/gateway", () => ({ CHAVE_GATEWAY: ["gateway"] }));
jest.mock("@lib/fotoDePerfil", () => ({ editarFoto: jest.fn(), ROTA_DO_PERFIL: "/x" }));
jest.mock("@hooks/useMinhaFoto", () => ({ useMinhaFoto: () => ({ uri: null, trocar: jest.fn() }) }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn() },
  API_ENV: "staging",
  aoContaDesativada: jest.fn(),
  getApiErrorMessage: (e: any, padrao: string) => e?.response?.data?.message ?? padrao,
}));
const mockRN = { Pressable, Text };
const mockNada = () => null;
jest.mock("@components/FotoEditavel", () => ({ FotoEditavel: () => mockNada() }));
jest.mock("@components/CompartilharPerfil", () => ({ CompartilharPerfil: () => mockNada() }));
jest.mock("@components/QrDoLink", () => ({ QrDoLink: () => mockNada() }));
jest.mock("@components/ScreenHeader", () => ({
  ScreenHeader: ({ title }: { title: string }) => {
    const T = mockRN.Text;
    return <T>{title}</T>;
  },
}));
// As duas caixas tem teste proprio: aqui, o que a tela faz com a senha e com o erro.
const mockCaixa = (rotulo: string) =>
  function Caixa({ visible, error, onConfirm }: any) {
    const { Pressable: P, Text: T } = mockRN;
    if (!visible) return null;
    return (
      <>
        <P onPress={() => onConfirm("Senha@1")}><T>{`confirmar ${rotulo}`}</T></P>
        {error ? <T>{error}</T> : null}
      </>
    );
  };
jest.mock("@components/ExcluirContaModal", () => ({ ExcluirContaModal: (p: any) => mockCaixa("excluir")(p) }));
jest.mock("@components/DesativarContaModal", () => ({ DesativarContaModal: (p: any) => mockCaixa("desativar")(p) }));

const acoes = {
  updateMyProfile: jest.fn(), updateNickname: jest.fn(), setContactPhone: jest.fn(), setInstagram: jest.fn(), setCpf: jest.fn(),
};
const conta = { updateEmail: jest.fn(), updatePassword: jest.fn(), deleteAccount: jest.fn(), deactivateAccount: jest.fn() };
const recusa = (code?: string, message?: string) => ({ response: { status: 409, data: { code, message } } });
const PROF = { id: "p1", name: "Bia", nickname: "Bi", contact_phone: "11988887777", instagram: null, cpf: null };

beforeEach(() => {
  jest.clearAllMocks();
  for (const f of [...Object.values(acoes), ...Object.values(conta)]) f.mockReset().mockResolvedValue(undefined);
  (useLocalSearchParams as jest.Mock).mockReturnValue({});
  (useIsFocused as jest.Mock).mockReturnValue(true);
  useProfessionalStore.setState({ professional: PROF, ...acoes } as any);
  useAuthStore.setState({ user: { email: "bia@example.com", roles: ["PROFESSIONAL"] }, ...conta } as any);
  useEstablishmentStore.setState({ establishment: null } as any);
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

const montar = () => renderWithProvider(<SettingsAccountScreen />);
// Ordem dos campos na tela: nome, apelido, telefone, Instagram, CPF, e-mail.
const editar = (n: number) => fireEvent.press(screen.getAllByText("Editar")[n]);
const salvar = () => fireEvent.press(screen.getByText("Salvar"));
const digitar = (placeholder: string, texto: string) => fireEvent.changeText(screen.getByPlaceholderText(placeholder), texto);
const avisou = (titulo: string, texto?: unknown) =>
  waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(titulo, texto ?? expect.any(String)));

describe("trocar a senha", () => {
  const preencher = (atual: string, nova: string, repete = nova) => {
    montar();
    fireEvent.press(screen.getByText("Alterar"));
    digitar("Senha atual", atual);
    digitar("De 6 a 64 caracteres", nova);
    digitar("Confirmar nova senha", repete);
    salvar();
  };

  it.each([
    ["sem a atual", "", "Nova@123", "Nova@123", "Informe sua senha atual."],
    ["nova fraca", "Velha@1", "abcdef", "abcdef", /Pelo menos um número/],
    ["repeticao diferente", "Velha@1", "Nova@123", "Nova@124", "As senhas não coincidem."],
  ])("%s: diz no campo e nao envia", (_caso, atual, nova, repete, texto) => {
    preencher(atual, nova, repete);
    expect(screen.getByText(texto)).toBeTruthy();
    expect(conta.updatePassword).not.toHaveBeenCalled();
  });

  it("certa: envia a atual e a nova, avisa e fecha o campo", async () => {
    preencher("Velha@1", "Nova@123");
    await avisou("Senha alterada");
    expect(conta.updatePassword).toHaveBeenCalledWith("Velha@1", "Nova@123");
    await sumiu(() => screen.queryByPlaceholderText("Senha atual"));
  });

  it("senha atual errada: mostra o motivo e o campo segue aberto", async () => {
    conta.updatePassword.mockRejectedValue(recusa("CURRENT_PASSWORD_INVALID", "Senha atual incorreta"));
    preencher("Errada@1", "Nova@123");
    await avisou("Erro", "Senha atual incorreta");
    expect(screen.getByPlaceholderText("Senha atual")).toBeTruthy();
  });
});

describe("e-mail, nome, apelido, telefone, Instagram e CPF", () => {
  it("e-mail: invalido nao envia; valido vai sem espacos; em uso, diz", async () => {
    montar();
    editar(5);
    digitar("voce@email.com", "bia@");
    salvar();
    expect(screen.getByText("Informe um e-mail válido.")).toBeTruthy();
    expect(conta.updateEmail).not.toHaveBeenCalled();
    conta.updateEmail.mockRejectedValueOnce(recusa("EMAIL_IN_USE", "E-mail já usado"));
    digitar("voce@email.com", " nova@example.com ");
    salvar();
    await avisou("Erro", "E-mail já usado");
    await waitFor(() => expect(screen.getByText("Salvar")).toBeTruthy());
    salvar();
    await avisou("E-mail atualizado");
    expect(conta.updateEmail).toHaveBeenLastCalledWith("nova@example.com");
  });

  it("nome: curto nao envia; certo vai limpo", async () => {
    montar();
    editar(0);
    digitar("Seu nome", " B ");
    salvar();
    expect(screen.getByText("Informe um nome válido.")).toBeTruthy();
    digitar("Seu nome", " Bia Souza ");
    salvar();
    await avisou("Nome atualizado");
    expect(acoes.updateMyProfile).toHaveBeenCalledWith({ name: "Bia Souza" });
  });

  it("apelido vazio remove; o campo abre com o atual", async () => {
    montar();
    editar(1);
    expect(screen.getByPlaceholderText("Ex.: Dedeco").props.value).toBe("Bi");
    digitar("Ex.: Dedeco", "  ");
    salvar();
    await avisou("Apelido atualizado", "Seu apelido foi removido.");
    expect(acoes.updateNickname).toHaveBeenCalledWith("");
  });

  it("telefone: sem DDD nao envia; vazio remove", async () => {
    montar();
    editar(2);
    fireEvent.changeText(screen.getByTestId("telefone-de-contato"), "98888777");
    salvar();
    expect(screen.getByText(/com DDD/)).toBeTruthy();
    expect(acoes.setContactPhone).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByTestId("telefone-de-contato"), "");
    salvar();
    await avisou("Telefone de contato", expect.stringContaining("removido"));
  });

  it("Instagram: salva e avisa", async () => {
    montar();
    editar(3);
    fireEvent.changeText(screen.getByTestId("instagram-do-profissional"), "@bia");
    salvar();
    await avisou("Instagram", expect.stringContaining("salvo"));
    expect(acoes.setInstagram).toHaveBeenCalledWith("@bia");
  });

  it("CPF: digito errado nao envia; certo salva e atualiza a faixa e a loja", async () => {
    const fetchMine = jest.fn().mockResolvedValue(undefined);
    useEstablishmentStore.setState({ establishment: { id: "l1" }, fetchMine } as any);
    montar();
    editar(4);
    fireEvent.changeText(screen.getByTestId("cpf-do-profissional"), "11111111111");
    salvar();
    expect(screen.getByText(/CPF inválido/)).toBeTruthy();
    expect(acoes.setCpf).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByTestId("cpf-do-profissional"), "52998224725");
    salvar();
    await avisou("CPF", "Seu CPF foi salvo.");
    expect(mockInvalidar).toHaveBeenCalledWith({ queryKey: ["gateway"] });
    expect(fetchMine).toHaveBeenCalled();
  });

  it("CPF recusado pelo servidor: a frase certa", async () => {
    acoes.setCpf.mockRejectedValue(recusa("CPF_INVALID", "x"));
    montar();
    editar(4);
    fireEvent.changeText(screen.getByTestId("cpf-do-profissional"), "52998224725");
    salvar();
    await avisou("Erro", "CPF inválido. Confira os 11 números.");
  });
});

describe("quem ve o que, e como chega", () => {
  it("dono sem perfil profissional: so e-mail e senha", () => {
    useProfessionalStore.setState({ professional: null } as any);
    (useLocalSearchParams as jest.Mock).mockReturnValue({ from: "owner" });
    montar();
    expect(screen.getByText("Dados pessoais")).toBeTruthy();
    expect(screen.queryByText("Apelido")).toBeNull();
    expect(screen.getAllByText("Editar")).toHaveLength(1);
  });

  it("o Atualizar do CPF abre o campo tambem na segunda visita", () => {
    const tela = montar();
    expect(screen.queryByTestId("cpf-do-profissional")).toBeNull();
    const visita = (focado: boolean, params: object) => {
      (useIsFocused as jest.Mock).mockReturnValue(focado);
      (useLocalSearchParams as jest.Mock).mockReturnValue(params);
      tela.rerender(
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
          <SettingsAccountScreen />
        </SafeAreaProvider>
      );
    };
    visita(false, {});
    visita(true, { editar: "cpf", aviso: "cpf" });
    expect(screen.getByTestId("cpf-do-profissional")).toBeTruthy();
    expect(screen.getByText("Informe seu CPF")).toBeTruthy();
    visita(false, { editar: "cpf" });
    expect(screen.queryByTestId("cpf-do-profissional")).toBeNull();
    visita(true, { editar: "cpf" });
    expect(screen.getByTestId("cpf-do-profissional")).toBeTruthy();
  });

  it("sair da tela apaga a senha digitada", () => {
    montar();
    fireEvent.press(screen.getByText("Alterar"));
    digitar("Senha atual", "Velha@1");
    (useIsFocused as jest.Mock).mockReturnValue(false);
    act(() => useAuthStore.setState({ user: { email: "b2@example.com", roles: [] } } as any));
    expect(screen.queryByPlaceholderText("Senha atual")).toBeNull();
  });
});

describe("desativar e excluir a conta", () => {
  it.each([
    ["desativar", "deactivate-account", "deactivateAccount", "ACCOUNT_DEACTIVATE_NOT_ALLOWED", /fila em andamento/],
    ["excluir", "delete-account", "deleteAccount", "ACCOUNT_DELETE_NOT_ALLOWED", /atendimento em andamento/],
    ["excluir", "delete-account", "deleteAccount", "OWNER_MUST_TRANSFER", /ainda é dono de uma loja/],
  ] as const)("%s com 409: diz o motivo, fica na tela; depois sai", async (rotulo, botao, acao, code, texto) => {
    conta[acao].mockRejectedValueOnce(recusa(code));
    montar();
    fireEvent.press(screen.getByTestId(botao));
    fireEvent.press(screen.getByText(`confirmar ${rotulo}`));
    expect(await screen.findByText(texto)).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText(`confirmar ${rotulo}`));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(auth)"));
    expect(conta[acao]).toHaveBeenLastCalledWith("Senha@1");
  });
});
