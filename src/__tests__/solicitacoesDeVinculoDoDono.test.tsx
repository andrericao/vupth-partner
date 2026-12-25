import { Alert } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";

import OwnerAffiliationsScreen from "../../app/(owner)/(tabs)/affiliations";
import { api } from "@lib/api";

// faltas-de-teste-da-varredura (DEC-481) e solicitacoes-da-outra-loja: aceitar, rejeitar, falhar e trocar de loja.
let mockLoja = "e1";
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { navigate: jest.fn() },
    useLocalSearchParams: () => ({ establishmentId: mockLoja }),
    useFocusEffect: (efeito: () => void) => useEffect(() => efeito(), [efeito]),
  };
});
jest.mock("@lib/api", () => ({ api: { get: jest.fn(), patch: jest.fn() }, getApiErrorMessage: (_e: unknown, m: string) => m }));
// A primeira montagem do arquivo passa dos 5 s com o PC carregado.
jest.setTimeout(20000);

const get = api.get as jest.Mock;
const patch = api.patch as jest.Mock;
const pedido = (id: string, professionalName: string, status = "PENDING") => ({
  id, professionalName, status, type: "REQUEST", createdAt: "2026-12-20T12:00:00Z", resolvedAt: null,
});
const VAZIA = "Nenhuma solicitação recebida ainda.";
const FALHOU = "Não foi possível carregar as solicitações. Puxe a tela para tentar de novo.";
const tocar = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
const METRICAS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

// O cliente e a arvore ficam: so a loja do parametro muda, como na aba que segue montada.
const abrir = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const arvore = () => (
    <SafeAreaProvider initialMetrics={METRICAS}>
      <QueryClientProvider client={qc}>
        <OwnerAffiliationsScreen />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
  const tela = render(arvore());
  return { trocarLoja: (id: string) => { mockLoja = id; tela.rerender(arvore()); } };
};

beforeEach(() => {
  jest.clearAllMocks();
  mockLoja = "e1";
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  patch.mockReset().mockResolvedValue({ data: {} });
  get.mockReset().mockImplementation(async (u: string) => ({ data: u.includes("/e2/") ? [pedido("b", "Bia")] : [pedido("a", "Ana")] }));
});

describe("Solicitações de vínculo", () => {
  it.each([["Aceitar", "accept"], ["Rejeitar", "reject"]])("%s chama a rota do pedido e relê a lista", async (botao, verbo) => {
    abrir();
    await screen.findByText("Ana");
    get.mockResolvedValue({ data: [] });
    tocar(botao);
    await waitFor(() => expect(patch).toHaveBeenCalledWith(`/affiliations/a/${verbo}`));
    expect(await screen.findByText(VAZIA)).toBeTruthy();
  });

  it.each([["Aceitar", "Erro ao aceitar."], ["Rejeitar", "Erro ao rejeitar."]])("%s que falha avisa, e o pedido fica", async (botao, mensagem) => {
    patch.mockRejectedValue(new Error("409"));
    abrir();
    await screen.findByText("Ana");
    tocar(botao);
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", mensagem));
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("trocar de loja tira na hora os pedidos da outra", async () => {
    const { trocarLoja } = abrir();
    await screen.findByText("Ana");
    trocarLoja("e2");
    expect(screen.queryByText("Ana")).toBeNull();
    expect(await screen.findByText("Bia")).toBeTruthy();
  });

  it("a resposta atrasada da loja anterior não troca a lista", async () => {
    let atrasada: (r: unknown) => void = () => undefined;
    get.mockImplementationOnce(() => new Promise((r) => (atrasada = r)));
    const { trocarLoja } = abrir();
    trocarLoja("e2");
    await screen.findByText("Bia");
    await act(async () => atrasada({ data: [pedido("a", "Ana")] }));
    expect(screen.queryByText("Ana")).toBeNull();
    expect(screen.getByText("Bia")).toBeTruthy();
  });

  it("não carregou: diz isso, e não que não há solicitação", async () => {
    get.mockRejectedValue(new Error("rede"));
    abrir();
    expect(await screen.findByText(FALHOU)).toBeTruthy();
    expect(screen.queryByText(VAZIA)).toBeNull();
  });

  it("falhou ao reler: a lista que estava na tela fica", async () => {
    abrir();
    await screen.findByText("Ana");
    get.mockRejectedValue(new Error("rede"));
    tocar("Rejeitar");
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", "Não foi possível carregar as solicitações."));
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.queryByText(FALHOU)).toBeNull();
  });
});
