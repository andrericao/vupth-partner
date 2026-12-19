import { fireEvent, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { SaldoDoProfissional } from "../SaldoDoProfissional";
import { buscarExtrato, buscarSaldo } from "@lib/saldo";
import { buscarDivida } from "@lib/dividaPorFora";

jest.mock("@lib/saldo", () => ({
  ...jest.requireActual("@lib/saldo"),
  buscarSaldo: jest.fn(),
  buscarExtrato: jest.fn(),
}));

jest.mock("@lib/dividaPorFora", () => ({
  ...jest.requireActual("@lib/dividaPorFora"),
  buscarDivida: jest.fn(),
}));

const SALDO = {
  date_from: "2026-12-01",
  date_to: "2026-12-31",
  balance: 1280,
  services: 1240,
  bonus: 40,
  to_receive: 40,
  to_pay: 5,
  pending_count: 2,
  pending: [
    { type: "BONUS", direction: "IN", amount: 40, campaign_name: "Natal 2026", expected_on: "2026-12-23" },
    { type: "DEBT", direction: "OUT", amount: 5 },
  ],
};
const LINHAS = [
  { date: "2026-12-17", origin: "SERVICE", type: "CUT", direction: "IN", amount: 42.9, title: "Corte", client_first_name: "João",
    paid_outside: false, paid_amount: 45.8, parts: [{ type: "SERVICE", owner: "PROFESSIONAL", amount: 42.9 }, { type: "APP_FEE", owner: "APP", amount: 2.9 }] },
  { date: "2026-12-15", origin: "SERVICE", type: "DEBT_ABATEMENT", direction: "OUT", amount: 5 },
];

const comQuery = (ui: React.ReactElement) =>
  renderWithProvider(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
  );

describe("SaldoDoProfissional (DEC-399)", () => {
  beforeEach(() => {
    (buscarSaldo as jest.Mock).mockReset().mockResolvedValue(SALDO);
    (buscarDivida as jest.Mock).mockReset().mockResolvedValue(null);
    (buscarExtrato as jest.Mock).mockReset().mockResolvedValue({ page: 0, size: 20, total: 2, items: LINHAS });
  });

  it("aba Saldo: total do mes, extrato com sinal e cor, aba Balanço", async () => {
    const { getByTestId, getByText, findByText } = comQuery(<SaldoDoProfissional />);
    expect(await findByText("R$ 1.280,00")).toBeTruthy();
    expect(getByText("Este mês ⌄")).toBeTruthy();
    expect(getByText("Recebido")).toBeTruthy();
    expect(await findByText("Corte · João")).toBeTruthy();
    expect(getByText("+ R$ 42,90")).toBeTruthy();
    expect(getByText("− R$ 5,00")).toBeTruthy();
    expect(getByText("Balanço")).toBeTruthy();
    expect(buscarSaldo).toHaveBeenCalledWith("mes", null);
    fireEvent.press(getByTestId("saldo-origem-BONUS"));
    await waitFor(() => expect(buscarSaldo).toHaveBeenLastCalledWith("mes", "BONUS"));
    await waitFor(() => expect(buscarExtrato).toHaveBeenLastCalledWith("mes", "BONUS", 0));
  });

  it("troca o periodo pelo seletor", async () => {
    const escolher = jest.fn().mockResolvedValue("mes-passado");
    const { getByTestId, findByText } = comQuery(<SaldoDoProfissional escolher={escolher} />);
    await findByText("R$ 1.280,00");
    fireEvent.press(getByTestId("saldo-periodo"));
    await waitFor(() => expect(buscarSaldo).toHaveBeenLastCalledWith("mes-passado", null));
    expect(await findByText("Mês passado ⌄")).toBeTruthy();
  });

  it("cancelar o seletor nao muda o periodo", async () => {
    const escolher = jest.fn().mockResolvedValue(null);
    const { getByTestId, findByText } = comQuery(<SaldoDoProfissional escolher={escolher} />);
    await findByText("R$ 1.280,00");
    fireEvent.press(getByTestId("saldo-periodo"));
    await waitFor(() => expect(escolher).toHaveBeenCalled());
    expect(await findByText("Este mês ⌄")).toBeTruthy();
  });

  it("a linha com as partes abre o detalhe; a que nao tem partes nao abre", async () => {
    const abrir = jest.fn().mockResolvedValue(0);
    const { findByTestId, getByTestId } = comQuery(<SaldoDoProfissional abrir={abrir} />);
    fireEvent.press(await findByTestId("saldo-linha-1"));
    expect(abrir).not.toHaveBeenCalled();
    fireEvent.press(getByTestId("saldo-linha-0"));
    expect(abrir).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: "Corte · João",
        linhas: [
          { rotulo: "Cliente pagou", valor: "R$ 45,80" },
          { rotulo: "Taxa do app", valor: "− R$ 2,90" },
          { rotulo: "Você recebeu", valor: "R$ 42,90" },
        ],
      })
    );
  });

  it("o i abre e fecha o aviso de que o valor e calculado pelo app", async () => {
    const { findByTestId, getByText, queryByTestId, getByTestId } = comQuery(<SaldoDoProfissional />);
    expect(queryByTestId("saldo-info-texto")).toBeNull();
    fireEvent.press(await findByTestId("saldo-info"));
    expect(getByText("Confira o valor no próprio Asaas.")).toBeTruthy();
    fireEvent.press(getByTestId("saldo-info"));
    expect(queryByTestId("saldo-info-texto")).toBeNull();
  });

  it("aba Balanço: a receber, a pagar, liquido e o fluxo em aberto; avisa a tela da troca", async () => {
    const onAba = jest.fn();
    const { getByTestId, findByText, getByText } = comQuery(<SaldoDoProfissional onAba={onAba} />);
    await findByText("R$ 1.280,00");
    fireEvent.press(getByTestId("saldo-aba-balanco"));
    expect(onAba).toHaveBeenCalledWith("balanco");
    expect(getByTestId("balanco-a-receber").props.children).toBe("R$ 40,00");
    expect(getByTestId("balanco-a-pagar").props.children).toBe("R$ 5,00");
    expect(getByTestId("balanco-liquido").props.children).toBe("+ R$ 35,00");
    expect(getByText("bonificação · paga quarta, 23/12")).toBeTruthy();
    expect(getByText("Dívida com o app")).toBeTruthy();
  });

  it("as dividas ficam no Balanço, com o detalhe ao tocar; na aba Saldo nao (DEC-410)", async () => {
    (buscarDivida as jest.Mock).mockResolvedValue({
      real: true, open_amount: 7.9, simulated_amount: 0, limit: 25, over_limit: false,
      items: [{ attendance_id: "a1", amount: 7.9, origin: "PAID_OUTSIDE", status: "OPEN", created_at: "2026-12-18T15:00:00Z" }],
    });
    const abrir = jest.fn().mockResolvedValue(0);
    const { getByTestId, findByTestId, findByText, queryByTestId } = comQuery(<SaldoDoProfissional abrir={abrir} />);
    await findByText("R$ 1.280,00");
    expect(queryByTestId("dividas-do-balanco")).toBeNull();
    fireEvent.press(getByTestId("saldo-aba-balanco"));
    fireEvent.press(await findByTestId("divida-a1"));
    await waitFor(() => expect(abrir).toHaveBeenCalled());
    expect(abrir.mock.calls[0][0].titulo).toBe("Dívida do atendimento");
  });

  it("deve mais do que tem a receber: liquido negativo", async () => {
    (buscarSaldo as jest.Mock).mockResolvedValue({ ...SALDO, to_receive: 0, to_pay: 7.9 });
    const { getByTestId, findByText } = comQuery(<SaldoDoProfissional />);
    await findByText("R$ 1.280,00");
    fireEvent.press(getByTestId("saldo-aba-balanco"));
    expect(getByTestId("balanco-liquido").props.children).toBe("− R$ 7,90");
  });

  it("sem nada: os textos de vazio", async () => {
    (buscarSaldo as jest.Mock).mockResolvedValue({ ...SALDO, balance: 0, to_receive: 0, to_pay: 0, pending_count: 0, pending: [] });
    (buscarExtrato as jest.Mock).mockResolvedValue({ page: 0, size: 20, total: 0, items: [] });
    const { getByTestId, findByTestId } = comQuery(<SaldoDoProfissional />);
    expect(await findByTestId("saldo-vazio")).toBeTruthy();
    fireEvent.press(getByTestId("saldo-aba-balanco"));
    expect(getByTestId("balanco-vazio")).toBeTruthy();
    expect(getByTestId("balanco-liquido").props.children).toBe("R$ 0,00");
  });

  it("mais linhas que a pagina: Ver mais pede a proxima", async () => {
    (buscarExtrato as jest.Mock).mockResolvedValueOnce({ page: 0, size: 20, total: 3, items: LINHAS });
    (buscarExtrato as jest.Mock).mockResolvedValueOnce({
      page: 1, size: 20, total: 3, items: [{ ...LINHAS[0], client_first_name: "Pedro" }],
    });
    const { findByTestId, findByText } = comQuery(<SaldoDoProfissional />);
    fireEvent.press(await findByTestId("saldo-ver-mais"));
    expect(await findByText("Corte · Pedro")).toBeTruthy();
    expect(buscarExtrato).toHaveBeenLastCalledWith("mes", null, 1);
  });

  it("erro do servidor: avisa", async () => {
    (buscarSaldo as jest.Mock).mockRejectedValue(new Error("x"));
    const { findByTestId } = comQuery(<SaldoDoProfissional />);
    expect(await findByTestId("saldo-erro")).toBeTruthy();
  });
});
