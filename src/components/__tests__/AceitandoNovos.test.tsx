import { fireEvent } from "@testing-library/react-native";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { AceitandoNovos } from "../AceitandoNovos";

describe("AceitandoNovos", () => {
  it("mostra o rotulo curto, sem a legenda (ela virou dica de acessibilidade)", () => {
    const { getByText, queryByText } = renderWithProvider(
      <AceitandoNovos aceitando onToggle={jest.fn()} />
    );
    getByText("Libera a fila");
    expect(queryByText("Clientes novos podem entrar na fila.")).toBeNull();
  });

  it("aberta: a dica diz que dá para entrar", () => {
    const { getByTestId } = renderWithProvider(
      <AceitandoNovos aceitando onToggle={jest.fn()} />
    );
    expect(getByTestId("aceitando-novos").props.accessibilityHint).toBe("Clientes novos podem entrar na fila.");
  });

  it("fechada: a legenda diz o que acontece com quem JA esta", () => {
    // O medo de fechar e "e quem esta esperando?". A legenda responde antes de
    // perguntarem.
    const { getByTestId } = renderWithProvider(
      <AceitandoNovos aceitando={false} onToggle={jest.fn()} />
    );
    expect(getByTestId("aceitando-novos").props.accessibilityHint).toBe("Fechada para clientes novos. Quem já está na fila continua.");
  });

  it("a chave reflete o estado, nao so a legenda", () => {
    const { getByTestId } = renderWithProvider(
      <AceitandoNovos aceitando={false} onToggle={jest.fn()} />
    );
    expect(getByTestId("aceitando-novos").props.value).toBe(false);
  });

  it("só agenda: o texto e a dica falam da agenda (DEC-583)", () => {
    const { getByText, getByTestId } = renderWithProvider(
      <AceitandoNovos aceitando soAgenda onToggle={jest.fn()} />
    );
    getByText("Agenda liberada");
    expect(getByTestId("aceitando-novos").props.accessibilityHint).toBe("Clientes novos podem agendar para hoje.");
  });

  it("só agenda, fechada: a dica diz que quem já agendou continua (DEC-583)", () => {
    const { getByTestId } = renderWithProvider(
      <AceitandoNovos aceitando={false} soAgenda onToggle={jest.fn()} />
    );
    expect(getByTestId("aceitando-novos").props.accessibilityHint).toBe(
      "Hoje está fechado para clientes novos. Quem já agendou continua."
    );
  });

  it("mexer na chave avisa quem chamou", () => {
    const onToggle = jest.fn();
    const { getByTestId } = renderWithProvider(
      <AceitandoNovos aceitando onToggle={onToggle} />
    );
    fireEvent(getByTestId("aceitando-novos"), "valueChange", false);
    expect(onToggle).toHaveBeenCalled();
  });
});
