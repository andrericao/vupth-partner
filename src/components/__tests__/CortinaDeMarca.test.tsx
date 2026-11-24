import { AccessibilityInfo, StyleSheet } from "react-native";
import { act, render } from "@testing-library/react-native";
import { router } from "expo-router";
import { coresDoTema } from "@theme/tema";
import { useCortinaStore } from "@store/cortina.store";
import { CortinaDeMarca } from "../CortinaDeMarca";

jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

// A cortina (motion da abertura): uma folha da cor da marca sobe, cobre a abertura e
// continua subindo ate sair, revelando o app de baixo para cima. O que da para provar
// aqui e a ORDEM (navega com a tela coberta e so entao revela) e o reduzir-movimento.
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

  it("com alvo desenha a folha da marca da largura da tela, sem navegar ainda", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    const { getByTestId } = render(<CortinaDeMarca />);
    await act(async () => {
      useCortinaStore.getState().cobrir({ rota: "/login" });
    });
    expect(getByTestId("cortina")).toBeTruthy();
    const folha = StyleSheet.flatten(getByTestId("cortina-folha").props.style);
    expect(folha).toMatchObject({ backgroundColor: cores.green, left: 0, right: 0 });
    expect(folha.height).toBeGreaterThan(600);
    // A navegacao so acontece DEPOIS de cobrir: o corte fica escondido.
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("com movimento reduzido: a troca e seca e a cortina sai na hora", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    const { queryByTestId } = render(<CortinaDeMarca />);
    await act(async () => {
      useCortinaStore.getState().cobrir({ rota: "/(auth)" });
    });
    expect(router.replace).toHaveBeenCalledWith("/(auth)");
    expect(useCortinaStore.getState().alvo).toBeNull();
    expect(queryByTestId("cortina")).toBeNull();
  });
});
