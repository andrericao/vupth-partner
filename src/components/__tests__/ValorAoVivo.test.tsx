import { render, screen } from "@testing-library/react-native";
import { ValorAoVivo } from "../ValorAoVivo";
import { calculatePricing, voceRecebeDoPreco } from "@lib/pricing";
import { formatarReais } from "@lib/dinheiro";

describe("ValorAoVivo (valor-visivel-com-teclado)", () => {
  it("sem preco, nada aparece", () => {
    render(<ValorAoVivo pricing={null} taxasAtivas={false} />);
    expect(screen.queryByTestId("valor-ao-vivo")).toBeNull();
  });

  it.each([false, true])("mostra o que o cliente paga e o que voce recebe (taxas ativas: %s)", (taxasAtivas) => {
    const pricing = calculatePricing(30, 0);
    render(<ValorAoVivo pricing={pricing} taxasAtivas={taxasAtivas} />);
    expect(screen.getByTestId("valor-ao-vivo")).toBeTruthy();
    expect(screen.getAllByText(formatarReais(pricing.clientPrice)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(formatarReais(voceRecebeDoPreco(pricing, taxasAtivas))).length).toBeGreaterThan(0);
  });

  it("muda enquanto a pessoa digita (preco novo, valor novo)", () => {
    const { rerender } = render(<ValorAoVivo pricing={calculatePricing(30, 0)} taxasAtivas={false} />);
    const novo = calculatePricing(45, 0);
    rerender(<ValorAoVivo pricing={novo} taxasAtivas={false} />);
    expect(screen.getAllByText(formatarReais(novo.clientPrice)).length).toBeGreaterThan(0);
  });

  it("aceita testID proprio (edicao do servico)", () => {
    render(<ValorAoVivo pricing={calculatePricing(30, 0)} taxasAtivas={false} testID="edit-valor-ao-vivo" />);
    expect(screen.getByTestId("edit-valor-ao-vivo")).toBeTruthy();
  });
});
