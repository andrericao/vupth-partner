import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { SeletorDeServicos } from "../SeletorDeServicos";
import { formatarReais } from "@lib/dinheiro";

// faltas-de-teste-da-varredura (DEC-481): o total do que esta marcado.
jest.setTimeout(20000);

const SERVICOS = [
  { id: "a", customName: "Corte", estimatedMinutes: 30, price: 32.9 },
  { id: "b", customName: "Barba", estimatedMinutes: 20, price: 10.1 },
  { id: "c", customName: "Sobrancelha", estimatedMinutes: 10, price: 0.2 },
];

function Tela({ servicos = SERVICOS }: { servicos?: typeof SERVICOS }) {
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  return (
    <SeletorDeServicos
      servicos={servicos}
      escolhidos={escolhidos}
      onAlternar={(id) => setEscolhidos((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]))}
    />
  );
}
const tocar = (nome: string) => fireEvent.press(screen.getByLabelText(nome));

describe("SeletorDeServicos", () => {
  it("o total e a contagem acompanham cada toque, até desmarcar tudo", () => {
    render(<Tela />);
    expect(screen.queryByText("Total:")).toBeNull();

    tocar("Corte");
    tocar("Barba");
    expect(screen.getByText("Serviços (2 selecionados)")).toBeTruthy();
    expect(screen.getByText(formatarReais(43))).toBeTruthy();
    tocar("Sobrancelha");
    expect(screen.getByText(formatarReais(43.2))).toBeTruthy();

    tocar("Corte");
    tocar("Sobrancelha");
    expect(screen.getByText("Serviços (1 selecionado)")).toBeTruthy();
    expect(screen.getByLabelText("Barba").props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByLabelText("Corte").props.accessibilityState).toMatchObject({ selected: false });
    // O preco da Barba na lista e no total.
    expect(screen.getAllByText(formatarReais(10.1))).toHaveLength(2);

    tocar("Barba");
    expect(screen.queryByText("Total:")).toBeNull();
  });

  it("sem serviço cadastrado, diz o que fazer", () => {
    render(<Tela servicos={[]} />);
    expect(screen.getByText("Nenhum serviço cadastrado. Adicione serviços primeiro.")).toBeTruthy();
  });
});
