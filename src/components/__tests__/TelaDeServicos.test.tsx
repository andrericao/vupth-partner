import { act, fireEvent, waitFor } from "@testing-library/react-native";
import { RefreshControl } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { TelaDeServicos } from "../TelaDeServicos";
import { buscarExtrato, buscarSaldo } from "@lib/saldo";
import { useReceitaStore } from "@store/receita.store";
import { sumiu } from "../../test-utils/sumiu";
import { hojeDaLoja } from "@lib/fusoDaLoja";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@lib/saldo", () => ({ ...jest.requireActual("@lib/saldo"), buscarSaldo: jest.fn(), buscarExtrato: jest.fn() }));
const saldo = buscarSaldo as jest.Mock;
const extrato = buscarExtrato as jest.Mock;

const SALDO = {
  services: 71.8,
  pending: [
    { type: "COUPON_REFUND", origin: "SERVICE", direction: "IN", amount: 7.1, attendance_id: "a1", expected_on: "2026-12-30" },
    { type: "BONUS", origin: "BONUS", direction: "IN", amount: 5, attendance_id: "a2" },
    { type: "DEBT", origin: "SERVICE", direction: "OUT", amount: 2.9 },
  ],
};
const corte = (id: string, extra = {}) => ({
  date: "2026-12-17", origin: "SERVICE", type: "CUT", direction: "IN", amount: 42.9, title: "Corte", client_first_name: "João", attendance_id: id, ...extra,
});

const montar = (onVoltar = jest.fn()) =>
  renderWithProvider(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TelaDeServicos onVoltar={onVoltar} />
    </QueryClientProvider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  useReceitaStore.setState({ periodo: "30dias" });
  saldo.mockResolvedValue(SALDO);
  extrato.mockResolvedValue({ page: 0, size: 20, total: 2, items: [corte("a1"), corte("a3", { type: "SPLIT_CANCELED", direction: "OUT", amount: 30 })] });
});

// A primeira montagem do arquivo passa dos 5 s com o PC carregado.
jest.setTimeout(20000);

describe("TelaDeServicos (DEC-477)", () => {
  it("soma só o serviço: bonificação e dívida ficam fora do a receber", async () => {
    const t = montar();
    expect((await t.findByTestId("servicos-total")).props.children).toBe("R$ 78,90");
    expect(t.getByTestId("servicos-recebido").props.children).toBe("R$ 71,80");
    expect(t.getByTestId("servicos-a-receber").props.children).toBe("R$ 7,10");
    fireEvent.press(t.getByTestId("servicos-aba-a-receber"));
    expect(t.getByText("Reembolso do cupom")).toBeTruthy();
    expect(t.queryByTestId("servicos-pendente-1")).toBeNull();
  });

  it("segue o período escolhido no cartão, e trocar aqui vale", async () => {
    useReceitaStore.setState({ periodo: "7dias" });
    const t = montar();
    expect(await t.findByText("Já recebido")).toBeTruthy();
    expect(saldo).toHaveBeenCalledWith("7dias", null, hojeDaLoja(null));
    expect(extrato).toHaveBeenCalledWith("7dias", "SERVICE", 0, hojeDaLoja(null));
    fireEvent.press(t.getByTestId("periodo-aba-hoje"));
    await waitFor(() => expect(saldo).toHaveBeenLastCalledWith("hoje", null, hojeDaLoja(null)));
    expect(useReceitaStore.getState().periodo).toBe("hoje");
  });

  it("Recebidos abre primeiro; só a saída leva sinal", async () => {
    const t = montar();
    expect(await t.findByText("Corte · João")).toBeTruthy();
    expect(t.getByText("R$ 42,90")).toBeTruthy();
    expect(t.getByText("− R$ 30,00")).toBeTruthy();
    expect(extrato).toHaveBeenCalledWith("30dias", "SERVICE", 0, hojeDaLoja(null));
  });

  it("Ver mais traz a página seguinte e some no fim", async () => {
    extrato.mockImplementation((_p: string, _o: string, page: number) =>
      Promise.resolve({ page, size: 1, total: 2, items: [corte(`p${page}`, { client_first_name: page ? "Caio" : "João" })] })
    );
    const t = montar();
    fireEvent.press(await t.findByTestId("servicos-ver-mais"));
    expect(await t.findByText("Corte · Caio")).toBeTruthy();
    await sumiu(() => t.queryByTestId("servicos-ver-mais"));
  });

  it("vazio nas duas abas, e o voltar sai", async () => {
    saldo.mockResolvedValue({ services: 0, pending: [] });
    extrato.mockResolvedValue({ page: 0, size: 20, total: 0, items: [] });
    const voltar = jest.fn();
    const t = montar(voltar);
    expect(await t.findByText("Nenhum serviço recebido neste período.")).toBeTruthy();
    fireEvent.press(t.getByTestId("servicos-aba-a-receber"));
    expect(t.getByText("Nada a receber.")).toBeTruthy();
    fireEvent.press(t.getByTestId("back-button"));
    expect(voltar).toHaveBeenCalled();
  });

  it("erro no saldo e na lista avisam, e puxar a tela tenta de novo", async () => {
    saldo.mockRejectedValueOnce(new Error("500"));
    extrato.mockRejectedValue(new Error("500"));
    const t = montar();
    expect(await t.findByTestId("servicos-erro")).toBeTruthy();
    await act(async () => t.UNSAFE_getByType(RefreshControl).props.onRefresh());
    expect(await t.findByTestId("servicos-extrato-erro")).toBeTruthy();
    expect(t.getByTestId("servicos-total")).toBeTruthy();
  });
});
