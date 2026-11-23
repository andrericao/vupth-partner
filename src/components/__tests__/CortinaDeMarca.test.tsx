import { AccessibilityInfo, StyleSheet } from "react-native";
import { act, render } from "@testing-library/react-native";
import { router } from "expo-router";
import { coresDoTema } from "@theme/tema";
import { useCortinaStore } from "@store/cortina.store";
import { CortinaDeMarca } from "../CortinaDeMarca";

jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

// A cortina (motion da abertura): o circulo nasce no centro do V, cobre, a navegacao
// acontece por baixo e ele volta revelando o app. O que da para provar aqui e a ORDEM
// (navega com a tela coberta e so entao revela) e o reduzir-movimento.
describe("CortinaDeMarca", () => {
  const cores = coresDoTema("claro");

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useCortinaStore.getState().encerrar();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    useCortinaStore.getState().encerrar();
  });

  it("sem alvo nao desenha nada (a abertura ainda nao pediu)", () => {
    const { queryByTestId } = render(<CortinaDeMarca />);
    expect(queryByTestId("cortina")).toBeNull();
  });

  it("com alvo desenha o circulo da marca centrado no V, sem navegar ainda", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    const { getByTestId } = render(<CortinaDeMarca />);
    await act(async () => {
      useCortinaStore.getState().cobrir({ x: 120, y: 300, rota: "/login" });
    });
    expect(getByTestId("cortina")).toBeTruthy();
    const circulo = StyleSheet.flatten(getByTestId("cortina-circulo").props.style);
    expect(circulo).toMatchObject({ backgroundColor: cores.green, borderRadius: circulo.width / 2 });
    // O centro do V cai no centro da caixa: left + raio = x.
    expect(circulo.left).toBeCloseTo(120 - circulo.width / 2, 0);
    expect(circulo.top).toBeCloseTo(300 - circulo.height / 2, 0);
    // A navegacao so acontece DEPOIS de cobrir: o corte fica escondido.
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("com movimento reduzido: a troca e seca e a cortina sai na hora", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    const { queryByTestId } = render(<CortinaDeMarca />);
    await act(async () => {
      useCortinaStore.getState().cobrir({ x: 120, y: 300, rota: "/(auth)" });
    });
    expect(router.replace).toHaveBeenCalledWith("/(auth)");
    expect(useCortinaStore.getState().alvo).toBeNull();
    expect(queryByTestId("cortina")).toBeNull();
  });
});
