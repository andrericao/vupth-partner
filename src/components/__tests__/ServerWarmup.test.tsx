import { AccessibilityInfo, ActivityIndicator, StyleSheet } from "react-native";
import { act, fireEvent, render as renderPuro } from "@testing-library/react-native";
import { renderWithProvider as render } from "../../test-utils/renderWithProvider";
import { coresDoTema } from "@theme/tema";
import { dicaDestaAbertura } from "@lib/dicasDaAbertura";
import { MINIMO_MS, RESPIRACAO, ServerWarmup } from "../ServerWarmup";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { commit: "abc1234" } } },
}));

jest.mock("@lib/dicasDaAbertura", () => ({
  dicaDestaAbertura: jest.fn(async () => ({ titulo: "Titulo de teste", detalhe: "detalhe de teste." })),
}));

// abertura-profissional (PAR-10, DEC-40): a abertura e a da marca — o V e um
// indicador discreto, sem citar servidor nem tempo de espera.
describe("ServerWarmup", () => {
  // abertura-v-pulsando (PAR-2, Andre 15/10): sem spinner, o V pulsa devagar.
  it("abrindo: so o V pulsando, sem spinner e sem falar de servidor", () => {
    const { getByTestId, queryByText, UNSAFE_queryAllByType } = render(<ServerWarmup />);
    const v = getByTestId("abertura-v-pulsando");
    expect(v.props.accessibilityLabel).toBe("Vupth, abrindo");
    expect(UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
    expect(queryByText(/servidor/i)).toBeNull();
    expect(queryByText(/50s/)).toBeNull();
  });

  // abertura-dicas (DEC-232): uma dica no meio; falhou: nao mostra.
  it("abrindo: mostra a dica (titulo com marca-texto na ultima palavra e detalhe); falhou: nao mostra", async () => {
    const { findByTestId, queryByTestId } = render(<ServerWarmup />);
    expect(await findByTestId("abertura-dica-titulo")).toHaveTextContent("Titulo de teste");
    expect(await findByTestId("abertura-dica-detalhe")).toHaveTextContent("detalhe de teste.");
    const falhou = render(<ServerWarmup failed />);
    expect(falhou.queryByTestId("abertura-dica")).toBeNull();
    expect(queryByTestId("abertura-dica")).toBeTruthy();
  });

  it("a respiracao e a B aprovada: ciclo de 3,6 s, escala ate 1,025 e opacidade ate 90%", () => {
    expect(RESPIRACAO.meiaVoltaMs * 2).toBe(3600);
    expect(RESPIRACAO.escala).toBe(1.025);
    expect(RESPIRACAO.opacidadeMin).toBe(0.9);
    expect(MINIMO_MS).toBe(4000);
  });

  // abertura-cores-do-icone (DEC-236): fundo branco, V do icone, marca-texto green + onGreen.
  describe("abertura nas cores do icone (DEC-236)", () => {
    const luz = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const razao = (a: string, b: string) => {
      const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
      return (x + 0.05) / (y + 0.05);
    };
    const cores = coresDoTema("claro");

    it("o fundo e o background (#FFFFFF, igual ao splash nativo) e o V fica sem tinta no claro", () => {
      expect(cores.background).toBe("#FFFFFF");
      const { getByTestId, toJSON } = renderPuro(<ServerWarmup />);
      expect(JSON.stringify(toJSON())).toContain("bg-vupth-background");
      expect(getByTestId("abertura-v-pulsando")).toBeTruthy();
    });

    it("titulo, corpo e marca-texto usam tokens e passam em 4,5:1", () => {
      expect(razao(cores.textPrimary, cores.background)).toBeGreaterThanOrEqual(4.5);
      expect(razao(cores.textSecondary, cores.background)).toBeGreaterThanOrEqual(4.5);
      expect(razao(cores.onGreen, cores.green)).toBeGreaterThanOrEqual(4.5);
    });

    it("o marca-texto usa o par green + onGreen na ultima palavra", async () => {
      const { findByTestId } = renderPuro(<ServerWarmup />);
      const marca = await findByTestId("abertura-dica-marca");
      expect(StyleSheet.flatten(marca.props.style).backgroundColor).toBe(cores.green);
      expect(StyleSheet.flatten(marca.props.children.props.style).color).toBe(cores.onGreen);
      expect(marca.props.children.props.children).toBe("teste");
    });

    it("titulo e corpo pelas classes do tema (textPrimary e textSecondary)", async () => {
      const { findByTestId } = renderPuro(<ServerWarmup />);
      const titulo = await findByTestId("abertura-dica-titulo");
      expect(titulo.props.children[0][0].props.className).toContain("text-vupth-textPrimary");
      expect((await findByTestId("abertura-dica-detalhe")).props.className).toContain("text-vupth-textSecondary");
    });

    it("sem palavra cortada: o marca-texto tem folga vertical e nenhum overflow", async () => {
      const { findByTestId } = renderPuro(<ServerWarmup />);
      const marca = StyleSheet.flatten((await findByTestId("abertura-dica-marca")).props.style);
      expect(marca.overflow).toBeUndefined();
      expect(marca.paddingVertical).toBeGreaterThanOrEqual(2);
    });

    it("palavra sozinha e com acento: o titulo nao se perde", async () => {
      (dicaDestaAbertura as jest.Mock).mockResolvedValueOnce({ titulo: "Veja o relatório", detalhe: "x." });
      const { findByTestId } = renderPuro(<ServerWarmup />);
      expect(await findByTestId("abertura-dica-titulo")).toHaveTextContent("Veja o relatório");
      expect((await findByTestId("abertura-dica-marca")).props.children.props.children).toBe("relatório");
      (dicaDestaAbertura as jest.Mock).mockResolvedValueOnce({ titulo: "Avise", detalhe: "x." });
      const so = renderPuro(<ServerWarmup />);
      expect(await so.findByTestId("abertura-dica-marca")).toBeTruthy();
      expect(so.getByTestId("abertura-dica-titulo")).toHaveTextContent("Avise");
    });

    it("sem barra de carregamento (DEC-237): nem abrindo nem falhou", () => {
      const { queryByTestId } = renderPuro(<ServerWarmup />);
      expect(queryByTestId("abertura-barra")).toBeNull();
      expect(queryByTestId("abertura-barra-cheia")).toBeNull();
      expect(renderPuro(<ServerWarmup failed />).queryByTestId("abertura-barra")).toBeNull();
    });
  });

  it("falhou: explica sem falar de servidor e oferece tentar de novo", () => {
    const onRetry = jest.fn();
    const { getByText, queryByText, queryByTestId } = render(
      <ServerWarmup failed onRetry={onRetry} />
    );
    expect(getByText("Não foi possível abrir o app")).toBeTruthy();
    expect(queryByText(/servidor/i)).toBeNull();
    expect(queryByTestId("abertura-v-pulsando")).toBeNull();
    expect(queryByTestId("abertura-v")).toBeTruthy();
    fireEvent.press(getByText("Tentar de novo"));
    expect(onRetry).toHaveBeenCalled();
  });

  it("falhou sem onRetry: sem o botao", () => {
    const { queryByText } = render(<ServerWarmup failed />);
    expect(queryByText("Tentar de novo")).toBeNull();
  });

  // commit-visivel (Andre, 03/10): o commit a vista antes de qualquer login.
  it("mostra o commit do codigo ja na abertura", () => {
    const { getByTestId } = render(<ServerWarmup />);
    expect(getByTestId("app-commit")).toHaveTextContent("abc1234");
  });

  it("o pulso para quando a tela sai ou falha", () => {
    expect(() => render(<ServerWarmup />).unmount()).not.toThrow();
    expect(() => render(<ServerWarmup failed />).unmount()).not.toThrow();
  });

  // abertura-sem-piscar (18/10): entrada por varredura, pulso de 1 a 0,92 e
  // saida com o V inteiro. O `rerender` do helper com provider troca a arvore
  // inteira e deixa o getByTestId apontando para um no morto: aqui o render puro.
  describe("entrada, pulso e saida", () => {
    const esvaziar = async () => {
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
    };

    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it("o V fica parado (so entra e sai): sem opacidade nem escala animadas no no", () => {
      const { getByTestId } = renderPuro(<ServerWarmup />);
      const estilo = StyleSheet.flatten(getByTestId("abertura-v-pulsando").props.style);
      expect(estilo.opacity).toBeUndefined();
      expect(estilo.transform).toBeUndefined();
      expect(estilo.width).toBe(96);
    });

    it("pronto antes dos 4 s: so sai depois do minimo e avisa quando a saida termina", async () => {
      jest.useFakeTimers();
      const onSaiu = jest.fn();
      const { rerender } = renderPuro(<ServerWarmup onSaiu={onSaiu} />);
      rerender(<ServerWarmup pronto onSaiu={onSaiu} />);
      await esvaziar();
      // Varredura (600 ms) acabou, mas o minimo de 4 s ainda nao: nada de sair.
      await act(async () => {
        jest.advanceTimersByTime(MINIMO_MS - 200);
      });
      await esvaziar();
      expect(onSaiu).not.toHaveBeenCalled();
      // Passou o minimo: comeca a saida (450 ms).
      await act(async () => {
        jest.advanceTimersByTime(300);
      });
      await esvaziar();
      expect(onSaiu).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(600);
      });
      expect(onSaiu).toHaveBeenCalledTimes(1);
    });

    it("o portao abre depois dos 4 s: sai logo que abre, sem esperar mais", async () => {
      jest.useFakeTimers();
      const onSaiu = jest.fn();
      const { rerender } = renderPuro(<ServerWarmup onSaiu={onSaiu} />);
      await esvaziar();
      await act(async () => {
        jest.advanceTimersByTime(MINIMO_MS + 500);
      });
      await esvaziar();
      expect(onSaiu).not.toHaveBeenCalled();
      rerender(<ServerWarmup pronto onSaiu={onSaiu} />);
      await esvaziar();
      await act(async () => {
        jest.advanceTimersByTime(600);
      });
      expect(onSaiu).toHaveBeenCalledTimes(1);
    });

    it("sem pronto: nunca avisa que saiu", async () => {
      jest.useFakeTimers();
      const onSaiu = jest.fn();
      renderPuro(<ServerWarmup onSaiu={onSaiu} />);
      await esvaziar();
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(onSaiu).not.toHaveBeenCalled();
    });

    it("com movimento reduzido: o V ja esta inteiro, a dica parada e a saida imediata apos os 4 s", async () => {
      jest.useFakeTimers();
      jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
      const onSaiu = jest.fn();
      const { rerender, getByTestId } = renderPuro(<ServerWarmup onSaiu={onSaiu} />);
      rerender(<ServerWarmup pronto onSaiu={onSaiu} />);
      await esvaziar();
      expect(onSaiu).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(MINIMO_MS);
      });
      await esvaziar();
      expect(onSaiu).toHaveBeenCalledTimes(1);
      expect(getByTestId("abertura-dica")).toBeTruthy();
    });

    it("falhou depois de pronto nao ser pedido: o V fica parado e inteiro, sem avisar saida", async () => {
      const onSaiu = jest.fn();
      const { getByTestId } = renderPuro(<ServerWarmup failed pronto onSaiu={onSaiu} />);
      await esvaziar();
      expect(getByTestId("abertura-v")).toBeTruthy();
      expect(onSaiu).not.toHaveBeenCalled();
    });

    it("tentar de novo: a falha volta a entrar por varredura", async () => {
      const { rerender, getByTestId, queryByTestId } = renderPuro(<ServerWarmup failed />);
      expect(queryByTestId("abertura-v-pulsando")).toBeNull();
      rerender(<ServerWarmup />);
      await esvaziar();
      expect(getByTestId("abertura-v-pulsando")).toBeTruthy();
    });

    it("desmontar no meio da varredura nao quebra nem avisa ninguem", async () => {
      const onSaiu = jest.fn();
      const { unmount } = renderPuro(<ServerWarmup pronto onSaiu={onSaiu} />);
      unmount();
      await esvaziar();
      expect(onSaiu).not.toHaveBeenCalled();
    });
  });
});
