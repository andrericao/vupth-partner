import { fireEvent, render, screen } from "@testing-library/react-native";
import { AbasDoRelatorio } from "../AbasDoRelatorio";

// dividas-e-pendentes-no-relatorio (Andre, 29/10; mockup "abas no topo").
describe("AbasDoRelatorio", () => {
  it("duas abas, com o numero no rotulo de Pendentes; Dividas foi para o Balanco (DEC-410)", () => {
    render(<AbasDoRelatorio aba="historico" onMudar={jest.fn()} pendentes={3} />);
    expect(screen.getByText("Histórico")).toBeTruthy();
    expect(screen.getByText("Pendentes · 3")).toBeTruthy();
    expect(screen.queryByTestId("aba-relatorio-dividas")).toBeNull();
  });

  it("sem itens o rotulo vai sem numero", () => {
    render(<AbasDoRelatorio aba="historico" onMudar={jest.fn()} pendentes={0} />);
    expect(screen.getByText("Pendentes")).toBeTruthy();
  });

  it("tocar numa aba avisa qual; a ativa fica selecionada", () => {
    const onMudar = jest.fn();
    render(<AbasDoRelatorio aba="pendentes" onMudar={onMudar} pendentes={1} />);
    expect(screen.getByTestId("aba-relatorio-pendentes").props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId("aba-relatorio-historico").props.accessibilityState).toEqual({ selected: false });
    fireEvent.press(screen.getByTestId("aba-relatorio-historico"));
    expect(onMudar).toHaveBeenCalledWith("historico");
  });

  it("o dot so aparece quando ha 'ja paguei' a conferir", () => {
    const { rerender } = render(<AbasDoRelatorio aba="historico" onMudar={jest.fn()} pendentes={1} />);
    expect(screen.queryByTestId("aba-relatorio-dot")).toBeNull();
    rerender(<AbasDoRelatorio aba="historico" onMudar={jest.fn()} pendentes={1} precisaConferir />);
    expect(screen.getByTestId("aba-relatorio-dot")).toBeTruthy();
  });
});
