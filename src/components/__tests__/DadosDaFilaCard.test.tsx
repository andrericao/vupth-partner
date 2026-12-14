import { fireEvent, render, screen } from "@testing-library/react-native";
import { DadosDaFilaCard } from "../DadosDaFilaCard";

const dados = {
  position_shown: false,
  left: { total: 2, by_client: 2, by_professional: 0, avg_waited_minutes: 10, items: [] },
  sudden_drop: { total: 0, responses: { OK: 0, NEED_TIME: 0, PASS_TURN: 0, LEFT: 0, VACANCY_TAKEN: 0, NO_RESPONSE: 0 } },
  forecast: { attendances: 0, avg_changes: null, first_error_avg_minutes: null, last_error_avg_minutes: null },
};

describe("DadosDaFilaCard", () => {
  it("sem dados nao aparece", () => {
    render(<DadosDaFilaCard dados={undefined} />);
    expect(screen.queryByTestId("dados-da-fila-secao")).toBeNull();
  });

  it("mostra so os blocos com dados", () => {
    render(<DadosDaFilaCard dados={dados} />);
    expect(screen.getByText("A fila do período")).toBeTruthy();
    fireEvent.press(screen.getByText("A fila do período"));
    expect(screen.getByText("2 saídas: 2 por conta do cliente, 0 por você.")).toBeTruthy();
    expect(screen.queryByTestId("dados-da-fila-quedas")).toBeNull();
    expect(screen.queryByTestId("dados-da-fila-previsao")).toBeNull();
  });
});
