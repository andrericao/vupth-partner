import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import FindEstablishmentScreen from "../../app/(professional)/find-establishment";
import { api } from "@lib/api";

// busca-de-loja-em-branco (varredura de QA, DEC-488).
let mockFoco: () => void = () => {};
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { push: jest.fn(), navigate: jest.fn() },
    useFocusEffect: (f: () => void) => {
      mockFoco = f;
      useEffect(() => f(), [f]);
    },
  };
});
jest.mock("@lib/api", () => ({ api: { get: jest.fn() }, getApiErrorMessage: (_e: unknown, m: string) => m }));
jest.mock("@store/professional.store", () => ({
  useProfessionalStore: { getState: () => ({ fetchMe: async () => undefined, professional: { id: "p1" } }) },
}));

const get = api.get as jest.Mock;
const LOJA = { id: "e1", name: "Barbearia Um", serviceType: "BARBERSHOP", openStatus: "OPEN" };
let lojas: () => Promise<unknown>;

const abrir = () =>
  render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}
    >
      <FindEstablishmentScreen />
    </SafeAreaProvider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  get.mockImplementation((url: string) => (url === "/establishment" ? lojas() : Promise.resolve({ data: [] })));
});

// A primeira montagem do arquivo passa dos 5 s com o PC carregado.
jest.setTimeout(20000);

describe("Buscar estabelecimento: a primeira carga falha", () => {
  beforeEach(() => {
    lojas = () => Promise.reject(new Error("rede"));
  });

  it("avisa, e Tentar de novo carrega", async () => {
    abrir();
    expect(await screen.findByText("Não foi possível carregar os estabelecimentos.")).toBeTruthy();
    expect(screen.queryByText("Nenhum estabelecimento encontrado.")).toBeNull();
    lojas = async () => ({ data: [LOJA] });
    fireEvent.press(screen.getByText("Tentar de novo"));
    expect(await screen.findByText("Barbearia Um")).toBeTruthy();
    expect(screen.queryByTestId("lojas-nao-carregaram")).toBeNull();
  });

  it("voltar à tela tenta de novo; depois de carregada, não repete", async () => {
    abrir();
    await screen.findByTestId("lojas-nao-carregaram");
    lojas = async () => ({ data: [LOJA] });
    act(() => mockFoco());
    expect(await screen.findByText("Barbearia Um")).toBeTruthy();
    const pedidos = () => get.mock.calls.filter(([u]) => u === "/establishment").length;
    const antes = pedidos();
    const vinculos = get.mock.calls.length;
    act(() => mockFoco());
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(vinculos));
    expect(pedidos()).toBe(antes);
  });
});
