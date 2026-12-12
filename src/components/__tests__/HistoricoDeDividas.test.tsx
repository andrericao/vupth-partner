import { fireEvent, waitFor } from "@testing-library/react-native";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { HistoricoDeDividas } from "../HistoricoDeDividas";

const HIST = {
  date_from: "2026-12-06",
  date_to: "2026-12-12",
  debt_amount: 7.9,
  abated_amount: 5,
  settled_amount: 2.9,
  items: [
    { attendance_id: "a1", amount: 2.9, origin: "PAID_OUTSIDE", status: "SETTLED", service_names: ["Corte"], created_at: "2026-12-08T15:00:00Z" },
    { attendance_id: "x1", amount: -5, origin: "ABATEMENT", status: "OPEN", abated_at: "2026-12-09T15:00:00Z", created_at: "2026-12-09T15:00:00Z" },
    { attendance_id: "x2", amount: -5, origin: "ABATEMENT", status: "CANCELED", created_at: "2026-12-09T16:00:00Z" },
  ],
};

describe("HistoricoDeDividas (DEC-348)", () => {
  it("sem resposta do Backend: nada", () => {
    const { queryByTestId } = renderWithProvider(<HistoricoDeDividas historico={null} />);
    expect(queryByTestId("historico-de-dividas")).toBeNull();
  });

  it("mostra os totais do periodo e as linhas; cada uma abre o mesmo modal", async () => {
    const abrir = jest.fn().mockResolvedValue(0);
    const { getByTestId, getByText, getAllByText, queryByTestId } = renderWithProvider(
      <HistoricoDeDividas historico={HIST} abrir={abrir} />
    );
    fireEvent.press(getByTestId("historico-de-dividas-titulo"));
    expect(getByText("R$ 7,90")).toBeTruthy();
    expect(getByText("R$ 5,00")).toBeTruthy();
    expect(getAllByText("R$ 2,90")).toHaveLength(2); // Quitado e a linha a1
    expect(getByTestId("historico-divida-a1")).toBeTruthy();
    expect(queryByTestId("historico-abatimento-x2")).toBeNull();
    fireEvent.press(getByTestId("historico-abatimento-x1"));
    await waitFor(() => expect(abrir).toHaveBeenCalled());
    expect(abrir.mock.calls[0][0].mensagem).toBe("R$ 5,00 abatidos da dívida em 09/12.");
  });

  it("periodo sem dividas: diz que nao ha", () => {
    const { getByTestId } = renderWithProvider(
      <HistoricoDeDividas historico={{ ...HIST, debt_amount: 0, abated_amount: 0, settled_amount: 0, items: [] }} />
    );
    fireEvent.press(getByTestId("historico-de-dividas-titulo"));
    expect(getByTestId("historico-de-dividas-vazio")).toBeTruthy();
  });
});
