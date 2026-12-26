import { Alert } from "react-native";
import { act, configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";

import NovaLojaScreen from "../../app/(owner)/nova-loja";
import EstablishmentScreen from "../../app/(owner)/onboarding/establishment";
import { api } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { MSG_TETO_DE_LOJAS } from "@lib/multiLoja";
import { SERVICE_TYPES } from "@lib/serviceTypes";
import { useAuthStore } from "@store/auth.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// recursos-sem-teste (DEC-592): as duas portas de criar loja, a primeira e a "Adicionar outra loja".
let mockFrom: string | undefined;
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn() },
  useLocalSearchParams: () => ({ from: mockFrom }),
}));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn() }));
jest.mock("@lib/api", () => ({
  API_ENV: "test",
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));
jest.setTimeout(30000);
configure({ asyncUtilTimeout: 8000 });

const lerRede = api.get as jest.Mock;
const criar = jest.fn();
const renovar = jest.fn();
const TIPO = SERVICE_TYPES[0];
const iniciais = [useAuthStore.getState(), useEstablishmentStore.getState(), useProfessionalStore.getState()] as const;
let alerta: jest.SpyInstance;

const recusa = (data: object) => Object.assign(new Error("recusado"), { response: { status: 409, data } });
const preencher = (nome: string | null, tipo = true) => {
  if (nome !== null) fireEvent.changeText(screen.getByPlaceholderText(/^Rei do Corte/), nome);
  if (tipo) fireEvent.press(screen.getByText(TIPO.label));
};
const enviar = (botao: string) => act(async () => void fireEvent.press(screen.getByText(botao)));

beforeEach(() => {
  jest.resetAllMocks();
  mockFrom = undefined;
  criar.mockResolvedValue(undefined);
  renovar.mockResolvedValue(undefined);
  (SecureStore.setItemAsync as jest.Mock).mockResolvedValue(undefined);
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  useAuthStore.setState({ user: { roles: ["OWNER"] } as never, refreshToken: renovar as never });
  useEstablishmentStore.setState({ quickCreate: criar, establishment: { id: "e1" } as never });
  useProfessionalStore.setState({ professional: null });
});
afterEach(() => alerta.mockRestore());
afterAll(() => {
  useAuthStore.setState(iniciais[0], true);
  useEstablishmentStore.setState(iniciais[1], true);
  useProfessionalStore.setState(iniciais[2], true);
});

describe("Adicionar outra loja", () => {
  const BOTAO = "Criar loja";

  it("diz só o que falta: o nome, o tipo ou os dois", async () => {
    renderWithProvider(<NovaLojaScreen />);
    await enviar(BOTAO);
    expect(screen.getByText("Nome obrigatório")).toBeTruthy();
    expect(screen.getByText("Escolha o tipo de loja")).toBeTruthy();
    preencher("Centro", false);
    expect(screen.queryByText("Nome obrigatório")).toBeNull();
    await enviar(BOTAO);
    expect(screen.getByText("Escolha o tipo de loja")).toBeTruthy();
    expect(criar).not.toHaveBeenCalled();
  });

  it("cria com o nome sem espaços nas pontas e volta ao Menu", async () => {
    renderWithProvider(<NovaLojaScreen />);
    preencher("  Centro ");
    await enviar(BOTAO);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(owner)/menu"));
    expect(criar).toHaveBeenCalledWith("Centro", TIPO.value);
  });

  it("no teto de lojas, diz o limite", async () => {
    criar.mockRejectedValue(recusa({ code: "OWNER_STORE_LIMIT" }));
    renderWithProvider(<NovaLojaScreen />);
    preencher("Centro");
    await enviar(BOTAO);
    expect(alerta).toHaveBeenCalledWith("Erro", MSG_TETO_DE_LOJAS);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("quem atende em loja de outra pessoa sai dela primeiro (DEC-513)", async () => {
    useAuthStore.setState({ user: { roles: ["OWNER", "PROFESSIONAL"] } as never });
    lerRede.mockImplementation(async (url: string) =>
      url === "/professional/me" ? { data: { establishment_id: "x9", establishment_name: "Loja da Bia" } } : { data: [{ id: "e1" }] }
    );
    (confirmar as jest.Mock).mockResolvedValue(true);
    renderWithProvider(<NovaLojaScreen />);
    preencher("Centro");
    await enviar(BOTAO);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(professional)/settings-vinculo"));
    expect(confirmar).toHaveBeenCalledWith(expect.objectContaining({ mensagem: "Para criar uma loja, saia de Loja da Bia primeiro." }));
    expect(criar).not.toHaveBeenCalled();
  });
});

describe("Dados da loja, a primeira", () => {
  const BOTAO = "Criar estabelecimento";
  const proximo = {
    pathname: "/(owner)/onboarding/also-professional",
    params: { establishmentId: "e1", ownerName: "Ana" },
  };
  const nomeDaPessoa = (nome: string) => fireEvent.changeText(screen.getByPlaceholderText("Ex: João Silva"), nome);

  it("o erro aparece só no campo que falta", async () => {
    renderWithProvider(<EstablishmentScreen />);
    nomeDaPessoa("Ana");
    preencher(null);
    await enviar(BOTAO);
    expect(screen.getAllByText("Nome obrigatório")).toHaveLength(1);
    expect(screen.queryByText("Escolha o tipo de loja")).toBeNull();
    expect(criar).not.toHaveBeenCalled();
  });

  it("cria, renova o acesso e segue para “você também atende?”", async () => {
    renderWithProvider(<EstablishmentScreen />);
    nomeDaPessoa(" Ana ");
    preencher("Centro");
    await enviar(BOTAO);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(proximo));
    expect(criar).toHaveBeenCalledWith("Centro", TIPO.value);
    expect(renovar).toHaveBeenCalledTimes(1);
  });

  it("loja criada e o resto falhou: segue, e não diz que não criou", async () => {
    renovar.mockRejectedValue(new Error("rede"));
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValue(new Error("cheio"));
    renderWithProvider(<EstablishmentScreen />);
    nomeDaPessoa("Ana");
    preencher("Centro");
    await enviar(BOTAO);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(proximo));
    expect(alerta).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: "VALIDATION_ERROR", fieldErrors: { name: "Nome muito curto" } }, "Erro de validação", "Nome muito curto"],
    [{ code: "VALIDATION_ERROR" }, "Erro de validação", "Confira os dados da loja."],
    [{}, "Erro", "Não foi possível criar o estabelecimento. Tente novamente."],
  ])("recusada pelo servidor (%j): diz o motivo e fica na tela", async (data, titulo, texto) => {
    criar.mockRejectedValue(recusa(data));
    renderWithProvider(<EstablishmentScreen />);
    nomeDaPessoa("Ana");
    preencher("Centro");
    await enviar(BOTAO);
    expect(alerta).toHaveBeenCalledWith(titulo, texto);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("quem já atende vê o próprio nome, sem as saídas de quem está sem loja", () => {
    mockFrom = "professional";
    useProfessionalStore.setState({ professional: { id: "p1", name: "Ana" } as never });
    renderWithProvider(<EstablishmentScreen />);
    expect(screen.getByDisplayValue("Ana")).toBeTruthy();
    expect(screen.queryByTestId("saidas-sem-loja")).toBeNull();
  });
});
