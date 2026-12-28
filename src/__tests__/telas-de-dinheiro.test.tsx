import type { ComponentType } from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import BonificacaoDoDono from "../../app/(owner)/(tabs)/bonificacao";
import BonificacaoScreen from "../../app/(professional)/bonificacao";
import CienciaDePrecoScreen from "../../app/(professional)/ciencia-de-preco";
import CustosScreen from "../../app/(professional)/custos";
import PromocoesScreen from "../../app/(professional)/promocoes";
import SaldoScreen from "../../app/(professional)/saldo";
import ServicosRecebidosScreen from "../../app/(professional)/servicos-recebidos";
import { CHAVE_POLITICA } from "@lib/cienciaDePreco";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// recursos-sem-teste (DEC-592): as telas pequenas do dinheiro. Cada componente ja tem o seu teste; aqui, a
// ligacao: de onde vem o dado, para onde cada botao leva e o que e relido.
const mockProps: Record<string, any> = {};
// Funcao declarada, e nao const: os jest.mock rodam nos imports, antes das const.
function mockDuble(nome: string) {
  return {
    [nome]: (props: object) => {
      mockProps[nome] = props;
      return null;
    },
  };
}
let mockAoFocar: () => void = () => undefined;
jest.mock("expo-router", () => ({
  router: { navigate: jest.fn() },
  useLocalSearchParams: jest.fn(),
  useFocusEffect: (efeito: () => void) => {
    mockAoFocar = efeito;
  },
}));
jest.mock("@components/QuantoCobrar", () => mockDuble("QuantoCobrar"));
jest.mock("@components/MudancaDePrecos", () => mockDuble("MudancaDePrecos"));
jest.mock("@components/PromocoesEmSecoes", () => mockDuble("PromocoesEmSecoes"));
jest.mock("@components/Cupom", () => mockDuble("Cupom"));
jest.mock("@components/CreditosDeCupom", () => mockDuble("CreditosDeCupom"));
jest.mock("@components/SaldoDoProfissional", () => mockDuble("SaldoDoProfissional"));
jest.mock("@components/TelaDaBonificacao", () => mockDuble("TelaDaBonificacao"));
jest.mock("@components/TelaDeServicos", () => mockDuble("TelaDeServicos"));

const inicial = useProfessionalStore.getState();
const params = useLocalSearchParams as jest.Mock;
let reler: jest.SpyInstance;

const abrir = (Tela: ComponentType) => {
  const cliente = new QueryClient();
  reler = jest.spyOn(cliente, "invalidateQueries");
  renderWithProvider(
    <QueryClientProvider client={cliente}>
      <Tela />
    </QueryClientProvider>
  );
};
const voltar = () => fireEvent.press(screen.getByLabelText("Voltar"));

beforeEach(() => {
  jest.clearAllMocks();
  params.mockReturnValue({});
});
afterAll(() => useProfessionalStore.setState(inicial, true));

it.each<[string, ComponentType]>([
  ["Quanto cobrar?", CustosScreen],
  ["Saldo", SaldoScreen],
])("%s: Voltar leva a Relatórios", (_nome, Tela) => {
  abrir(Tela);
  voltar();
  expect(router.navigate).toHaveBeenCalledWith("/(professional)/my-day");
});

it.each<[string, ComponentType, string, string]>([
  ["Bonificação do profissional", BonificacaoScreen, "TelaDaBonificacao", "/(professional)/my-day"],
  ["Bonificação do dono", BonificacaoDoDono, "TelaDaBonificacao", "/(owner)/reports"],
  ["Serviços recebidos", ServicosRecebidosScreen, "TelaDeServicos", "/(professional)/my-day"],
])("%s: volta aos Relatórios de quem abriu", (_nome, Tela, componente, rota) => {
  abrir(Tela);
  mockProps[componente].onVoltar();
  expect(router.navigate).toHaveBeenCalledWith(rota);
});

it("Quanto cobrar? compara com os serviços do profissional, também quando eles chegam depois", () => {
  useProfessionalStore.setState({ myServices: [] });
  abrir(CustosScreen);
  expect(mockProps.QuantoCobrar.servicos).toEqual([]);
  const servicos = [{ id: "s1", customName: "Corte", price: 40 }] as never;
  act(() => useProfessionalStore.setState({ myServices: servicos }));
  expect(mockProps.QuantoCobrar.servicos).toBe(servicos);
});

it("Saldo: o título acompanha a aba", () => {
  abrir(SaldoScreen);
  expect(screen.getByText("Receita do período")).toBeTruthy();
  act(() => mockProps.SaldoDoProfissional.onAba("balanco"));
  expect(screen.getByText("Balanço")).toBeTruthy();
  expect(screen.queryByText("Receita do período")).toBeNull();
});

describe("Mudança de preços", () => {
  it("Revisar leva aos serviços; Entendi e Voltar, à Fila", () => {
    abrir(CienciaDePrecoScreen);
    mockProps.MudancaDePrecos.onRevisar();
    expect(router.navigate).toHaveBeenLastCalledWith("/(professional)/my-services?from=precos");
    mockProps.MudancaDePrecos.onEntendi();
    expect(router.navigate).toHaveBeenLastCalledWith("/(professional)/queue");
    voltar();
    expect(router.navigate).toHaveBeenCalledTimes(3);
    expect(router.navigate).toHaveBeenLastCalledWith("/(professional)/queue");
  });

  it("voltou de Meus serviços: relê os preços", () => {
    abrir(CienciaDePrecoScreen);
    act(() => mockAoFocar());
    expect(reler).toHaveBeenCalledWith({ queryKey: CHAVE_POLITICA });
  });
});

describe("Promoções", () => {
  it.each([
    ["profissional", {}, "/(professional)/settings"],
    ["dono", { from: "owner" }, "/(owner)/menu"],
  ])("%s: Voltar leva ao menu dele", (_quem, p, rota) => {
    params.mockReturnValue(p);
    abrir(PromocoesScreen);
    voltar();
    expect(router.navigate).toHaveBeenCalledWith(rota);
  });

  it("o cartão da Home abre a campanha tocada", () => {
    params.mockReturnValue({ campanha: "c1" });
    abrir(PromocoesScreen);
    expect(mockProps.PromocoesEmSecoes.campanhaAberta).toBe("c1");
  });

  it("cupom ativado: as seções e o carrossel da Home leem de novo", async () => {
    abrir(PromocoesScreen);
    const antes = mockProps.PromocoesEmSecoes.versao;
    act(() => mockProps.Cupom.aoAtivar({ id: "c1" }));
    await waitFor(() => expect(mockProps.PromocoesEmSecoes.versao).toBe(antes + 1));
    expect(reler).toHaveBeenCalledWith({ queryKey: ["campanhas-ativas"] });
  });
});
