import { fireEvent, waitFor } from "@testing-library/react-native";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { SaldoDoProfissional } from "../SaldoDoProfissional";
import { buscarExtrato, buscarSaldo } from "@lib/saldo";

jest.mock("@lib/saldo", () => ({
  ...jest.requireActual("@lib/saldo"),
  buscarSaldo: jest.fn(),
  buscarExtrato: jest.fn(),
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
  { date: "2026-12-17", origin: "SERVICE", type: "CUT", direction: "IN", amount: 42.9, title: "Corte", client_first_name: "João" },
  { date: "2026-12-15", origin: "SERVICE", type: "DEBT_ABATEMENT", direction: "OUT", amount: 5 },
];

describe("SaldoDoProfissional (DEC-399)", () => {
  beforeEach(() => {
    (buscarSaldo as jest.Mock).mockReset().mockResolvedValue(SALDO);
    (buscarExtrato as jest.Mock).mockReset().mockResolvedValue({ page: 0, size: 20, total: 2, items: LINHAS });
  });

  it("aba Saldo: total do mes, extrato com sinal e cor, Pendentes com a contagem", async () => {
    const { getByTestId, getByText, findByText } = renderWithProvider(<SaldoDoProfissional />);
    expect(await findByText("R$ 1.280,00")).toBeTruthy();
    expect(getByText("Este mês ⌄")).toBeTruthy();
    expect(await findByText("Corte · João")).toBeTruthy();
    expect(getByText("+ R$ 42,90")).toBeTruthy();
    expect(getByText("− R$ 5,00")).toBeTruthy();
    expect(getByText("Pendentes (2)")).toBeTruthy();
    expect(buscarSaldo).toHaveBeenCalledWith("mes", null);
    fireEvent.press(getByTestId("saldo-origem-BONUS"));
    await waitFor(() => expect(buscarSaldo).toHaveBeenLastCalledWith("mes", "BONUS"));
    await waitFor(() => expect(buscarExtrato).toHaveBeenLastCalledWith("mes", "BONUS", 0));
  });

  it("troca o periodo pelo seletor", async () => {
    const escolher = jest.fn().mockResolvedValue("mes-passado");
    const { getByTestId, findByText } = renderWithProvider(<SaldoDoProfissional escolher={escolher} />);
    await findByText("R$ 1.280,00");
    fireEvent.press(getByTestId("saldo-periodo"));
    await waitFor(() => expect(buscarSaldo).toHaveBeenLastCalledWith("mes-passado", null));
    expect(await findByText("Mês passado ⌄")).toBeTruthy();
  });

  it("cancelar o seletor nao muda o periodo", async () => {
    const escolher = jest.fn().mockResolvedValue(null);
    const { getByTestId, findByText } = renderWithProvider(<SaldoDoProfissional escolher={escolher} />);
    await findByText("R$ 1.280,00");
    fireEvent.press(getByTestId("saldo-periodo"));
    await waitFor(() => expect(escolher).toHaveBeenCalled());
    expect(await findByText("Este mês ⌄")).toBeTruthy();
  });

  it("aba Pendentes: a receber com a quarta do pagamento e a pagar com a divida", async () => {
    const { getByTestId, findByText, getByText } = renderWithProvider(<SaldoDoProfissional />);
    await findByText("R$ 1.280,00");
    fireEvent.press(getByTestId("saldo-aba-pendentes"));
    expect(getByText("A receber")).toBeTruthy();
    expect(getByText("bonificação · paga quarta, 23/12")).toBeTruthy();
    expect(getByText("Dívida com o app")).toBeTruthy();
    expect(getByTestId("pendentes-a-pagar-total").props.children).toBe("R$ 5,00");
  });

  it("sem nada: os textos de vazio", async () => {
    (buscarSaldo as jest.Mock).mockResolvedValue({ ...SALDO, balance: 0, to_receive: 0, to_pay: 0, pending_count: 0, pending: [] });
    (buscarExtrato as jest.Mock).mockResolvedValue({ page: 0, size: 20, total: 0, items: [] });
    const { getByTestId, findByTestId, getByText } = renderWithProvider(<SaldoDoProfissional />);
    expect(await findByTestId("saldo-vazio")).toBeTruthy();
    expect(getByText("Pendentes")).toBeTruthy();
    fireEvent.press(getByTestId("saldo-aba-pendentes"));
    expect(getByTestId("pendentes-vazio")).toBeTruthy();
  });

  it("mais linhas que a pagina: Ver mais pede a proxima", async () => {
    (buscarExtrato as jest.Mock).mockResolvedValueOnce({ page: 0, size: 20, total: 3, items: LINHAS });
    (buscarExtrato as jest.Mock).mockResolvedValueOnce({
      page: 1, size: 20, total: 3, items: [{ ...LINHAS[0], client_first_name: "Pedro" }],
    });
    const { findByTestId, findByText } = renderWithProvider(<SaldoDoProfissional />);
    fireEvent.press(await findByTestId("saldo-ver-mais"));
    expect(await findByText("Corte · Pedro")).toBeTruthy();
    expect(buscarExtrato).toHaveBeenLastCalledWith("mes", null, 1);
  });

  it("erro do servidor: avisa", async () => {
    (buscarSaldo as jest.Mock).mockRejectedValue(new Error("x"));
    const { findByTestId } = renderWithProvider(<SaldoDoProfissional />);
    expect(await findByTestId("saldo-erro")).toBeTruthy();
  });
});
