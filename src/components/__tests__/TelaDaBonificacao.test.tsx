import { act, fireEvent, waitFor } from "@testing-library/react-native";
import { RefreshControl } from "react-native";
import { router } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { TelaDaBonificacao } from "../TelaDaBonificacao";
import { BonificacaoDoDono } from "../LinhaDoRelatorio";
import { buscarBonificacao } from "@lib/minhaBonificacao";
import { useReceitaStore } from "@store/receita.store";
import { useAuthStore } from "@store/auth.store";
import { hojeDaLoja } from "@lib/fusoDaLoja";

let mockFocado = true;
jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useIsFocused: () => mockFocado,
}));
jest.mock("@lib/minhaBonificacao", () => ({ ...jest.requireActual("@lib/minhaBonificacao"), buscarBonificacao: jest.fn() }));
const buscar = buscarBonificacao as jest.Mock;

/** O dia de N dias atras: o período é contado de hoje. */
const DIAS = (n: number) => {
  const h = new Date();
  const d = new Date(h.getFullYear(), h.getMonth(), h.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const DIA_MES = (n: number) => DIAS(n).split("-").slice(1).reverse().join("/");

const DADOS = {
  aReceber: 48.2,
  campanhas: [
    {
      id: "verao", nome: "Verão 2026", aberto: 40, pago: 18.5, juntando: 0, aReceber: true, previsto: "2026-12-30",
      periodo: "01/12/2026 a 28/02/2027", pagamentos: [{ dia: DIAS(3), valor: 18.5 }],
    },
    { id: "indique", nome: "Indique e ganhe", aberto: 8.2, pago: 0, juntando: 2, aReceber: false, previsto: null, periodo: null, pagamentos: [] },
    { id: "prima", nome: "Primavera 2026", aberto: 0, pago: 52, juntando: 0, aReceber: false, previsto: null, periodo: null, pagamentos: [{ dia: DIAS(20), valor: 52 }] },
  ],
};

const comQuery = (ui: React.ReactElement) =>
  renderWithProvider(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockFocado = true;
  useReceitaStore.setState({ periodo: "30dias" });
  buscar.mockResolvedValue(DADOS);
  useAuthStore.setState({ user: { id: "u", email: "", roles: ["PROFESSIONAL"] } } as any);
});

// A primeira montagem do arquivo passa dos 5 s com o PC carregado.
jest.setTimeout(20000);

describe("TelaDaBonificacao (DEC-472)", () => {
  it("o Total não muda ao trocar de aba; cada aba mostra as suas campanhas", async () => {
    const t = comQuery(<TelaDaBonificacao onVoltar={jest.fn()} />);
    expect((await t.findByTestId("bonificacao-total")).props.children).toBe("R$ 118,70");
    expect(t.getByTestId("bonificacao-recebido").props.children).toBe("R$ 70,50");
    expect(t.getByTestId("bonificacao-a-receber").props.children).toBe("R$ 48,20");
    expect(t.getByText("A receber · chega em 30/12")).toBeTruthy();
    expect(t.getByText("Juntando · 2 indicações")).toBeTruthy();
    expect(t.queryByText("Primavera 2026")).toBeNull();

    fireEvent.press(t.getByTestId("bonificacao-aba-pagas"));
    expect(t.getByTestId("bonificacao-total").props.children).toBe("R$ 118,70");
    expect(t.getByText("Primavera 2026")).toBeTruthy();
    expect(t.getByText(`Último pagamento em ${DIA_MES(3)}`)).toBeTruthy();
    expect(t.queryByText("Indique e ganhe")).toBeNull();
  });

  it("DEC-478: o período muda o já recebido e as Pagas; o a receber e o detalhe não", async () => {
    const t = comQuery(<TelaDaBonificacao onVoltar={jest.fn()} />);
    fireEvent.press(await t.findByTestId("periodo-aba-7dias"));
    expect((await t.findByTestId("bonificacao-recebido")).props.children).toBe("R$ 18,50");
    expect(t.getByTestId("bonificacao-a-receber").props.children).toBe("R$ 48,20");
    fireEvent.press(t.getByTestId("bonificacao-aba-pagas"));
    expect(t.queryByText("Primavera 2026")).toBeNull();
    fireEvent.press(t.getByTestId("periodo-aba-hoje"));
    expect(await t.findByText("Nenhuma bonificação paga neste período.")).toBeTruthy();
    fireEvent.press(t.getByTestId("bonificacao-aba-abertas"));
    fireEvent.press(t.getByTestId("bonificacao-cartao-0"));
    expect(t.getByText("R$ 58,50")).toBeTruthy();
  });

  it("DEC-479: com a conta pronta, mostra os valores do servidor, sem somar", async () => {
    const [verao] = DADOS.campanhas;
    buscar.mockResolvedValue({ aReceber: 40, recebido: 7.77, total: 47.78, campanhas: [{ ...verao, pagoNoPeriodo: 7.77, total: 61.61 }] });
    const t = comQuery(<TelaDaBonificacao onVoltar={jest.fn()} />);
    expect((await t.findByTestId("bonificacao-total")).props.children).toBe("R$ 47,78");
    expect(t.getByTestId("bonificacao-recebido").props.children).toBe("R$ 7,77");
    fireEvent.press(t.getByTestId("bonificacao-aba-pagas"));
    expect(t.getAllByText("R$ 7,77")).toHaveLength(2);
    fireEvent.press(t.getByTestId("bonificacao-cartao-0"));
    expect(t.getByText("R$ 61,61")).toBeTruthy();
  });

  it("o cartão abre a campanha; o voltar leva à lista e depois sai", async () => {
    const voltar = jest.fn();
    const t = comQuery(<TelaDaBonificacao onVoltar={voltar} />);
    fireEvent.press(await t.findByTestId("bonificacao-cartao-0"));
    expect(t.getByTestId("bonificacao-detalhe-valor").props.children).toBe("R$ 40,00");
    expect(t.getByText("Chega em 30/12")).toBeTruthy();
    expect(t.getByText("01/12/2026 a 28/02/2027")).toBeTruthy();
    expect(t.getByText("R$ 58,50")).toBeTruthy();
    expect(t.getByText(`${DIA_MES(3)} · paga`)).toBeTruthy();
    fireEvent.press(t.getByTestId("back-button"));
    expect(voltar).not.toHaveBeenCalled();
    expect(t.getByTestId("bonificacao-total")).toBeTruthy();
    fireEvent.press(t.getByTestId("back-button"));
    expect(voltar).toHaveBeenCalledTimes(1);
  });

  it("sem pagamento e sem período: diz que não há pagamento e some a linha do período", async () => {
    const t = comQuery(<TelaDaBonificacao onVoltar={jest.fn()} />);
    fireEvent.press(await t.findByTestId("bonificacao-cartao-1"));
    expect(t.getByText("Nenhum pagamento ainda.")).toBeTruthy();
    expect(t.queryByText("Período")).toBeNull();
  });

  it("toda paga: o valor pago e Tudo pago", async () => {
    const t = comQuery(<TelaDaBonificacao onVoltar={jest.fn()} />);
    fireEvent.press(await t.findByTestId("bonificacao-aba-pagas"));
    fireEvent.press(t.getByTestId("bonificacao-cartao-1"));
    expect(t.getByTestId("bonificacao-detalhe-valor").props.children).toBe("R$ 52,00");
    expect(t.getByText("Tudo pago")).toBeTruthy();
    expect(t.getByText(`${DIA_MES(20)} · paga`)).toBeTruthy();
  });

  it("quem sai pelo rodapé com o detalhe aberto volta para a lista", async () => {
    const t = comQuery(<TelaDaBonificacao onVoltar={jest.fn()} />);
    fireEvent.press(await t.findByTestId("bonificacao-cartao-0"));
    mockFocado = false;
    // Tocar em algo da tela refaz o desenho, agora sem o foco (o rodape levou a outra aba).
    await act(async () => t.UNSAFE_getByType(RefreshControl).props.onRefresh());
    expect(t.getByTestId("bonificacao-total")).toBeTruthy();
  });

  it("sem campanhas: as duas frases de vazio", async () => {
    buscar.mockResolvedValue({ aReceber: 0, campanhas: [] });
    const t = comQuery(<TelaDaBonificacao onVoltar={jest.fn()} />);
    expect(await t.findByText("Nenhuma bonificação aberta.")).toBeTruthy();
    fireEvent.press(t.getByTestId("bonificacao-aba-pagas"));
    expect(t.getByText("Nenhuma bonificação paga neste período.")).toBeTruthy();
  });

  it("erro: avisa em vez de mostrar R$ 0,00, e puxar a tela tenta de novo", async () => {
    buscar.mockRejectedValueOnce(new Error("500"));
    const t = comQuery(<TelaDaBonificacao onVoltar={jest.fn()} />);
    expect(await t.findByTestId("bonificacao-erro")).toBeTruthy();
    expect(t.queryByTestId("bonificacao-total")).toBeNull();
    await act(async () => t.UNSAFE_getByType(RefreshControl).props.onRefresh());
    expect(await t.findByTestId("bonificacao-total")).toBeTruthy();
  });
});

describe("BonificacaoDoDono (DEC-477)", () => {
  it("a linha mostra só o já recebido e abre a tela do dono", async () => {
    const t = comQuery(<BonificacaoDoDono />);
    fireEvent.press(await t.findByTestId("linha-bonificacao"));
    expect(t.getByTestId("linha-bonificacao-valor").props.children).toBe("R$ 70,50");
    expect(router.navigate).toHaveBeenCalledWith("/(owner)/bonificacao");
    expect(buscar).toHaveBeenCalledWith(true, "30dias", hojeDaLoja(null));
  });

  it("quem é só dono não pede o balanço; com erro, a linha não aparece", async () => {
    useAuthStore.setState({ user: { id: "u", email: "", roles: ["OWNER"] } } as any);
    buscar.mockRejectedValue(new Error("404"));
    const t = comQuery(<BonificacaoDoDono />);
    await waitFor(() => expect(buscar).toHaveBeenCalledWith(false, "30dias", hojeDaLoja(null)));
    expect(t.queryByTestId("linha-bonificacao")).toBeNull();
  });
});
