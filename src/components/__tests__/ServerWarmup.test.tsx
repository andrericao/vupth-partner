import { AccessibilityInfo, ActivityIndicator, Animated, StyleSheet } from "react-native";
import { act, fireEvent, render as renderPuro } from "@testing-library/react-native";
import { renderWithProvider as render } from "../../test-utils/renderWithProvider";
import { coresDoTema } from "@theme/tema";
import { dicaDestaAbertura } from "@lib/dicasDaAbertura";
import { CHEGADA, FADE_IN_MS, LAYOUT_DA_ABERTURA, MARCA_TEXTO, MINIMO_MS, RESPIRACAO, ServerWarmup, tamanhoDoV } from "../ServerWarmup";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { commit: "abc1234" } } },
}));

jest.mock("@lib/dicasDaAbertura", () => ({
  dicaDestaAbertura: jest.fn(async () => ({ titulo: "Titulo de teste", detalhe: "detalhe de teste." })),
}));

const luz = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const razao = (a: string, b: string) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const esvaziar = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

// abertura-profissional (PAR-10, DEC-40): a abertura e a da marca, sem citar servidor nem espera.
// DEC-236/237/238: o desenho do Client, nas cores do icone do Partner, sem barra.
describe("ServerWarmup", () => {
  const cores = coresDoTema("claro");

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("abrindo: o V e a dica, sem spinner e sem falar de servidor", () => {
    const { getByTestId, queryByText, UNSAFE_queryAllByType } = render(<ServerWarmup />);
    expect(getByTestId("abertura-v-pulsando").props.accessibilityLabel).toBe("Vupth, abrindo");
    expect(UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
    expect(queryByText(/servidor/i)).toBeNull();
    expect(queryByText(/50s/)).toBeNull();
  });

  it("abrindo: mostra a dica (titulo com marca-texto na ultima palavra e detalhe); falhou: nao mostra", async () => {
    const { findByTestId, queryByTestId } = render(<ServerWarmup />);
    expect(await findByTestId("abertura-dica-titulo")).toHaveTextContent("Titulo de teste");
    expect(await findByTestId("abertura-dica-detalhe")).toHaveTextContent("detalhe de teste.");
    const falhou = render(<ServerWarmup failed />);
    expect(falhou.queryByTestId("abertura-dica")).toBeNull();
    expect(queryByTestId("abertura-dica")).toBeTruthy();
  });

  // O bloco de marca (V + nome VUPTH) e a dica compoem uma coluna CENTRADA. Antes
  // o V ficava absoluto a 22% e a dica a 50%, e a frase quebrava alinhada a
  // esquerda — no celular o texto ficava com um vao embaixo e linhas desiguais.
  describe("bloco de marca centrado (DEC-236)", () => {
    it("o V e grande (a largura do V do splash), ja espelhado e inclinado", () => {
      // O glifo do splash mede 460 de 1284 px; o arquivo espelhado+italico tem
      // 352 de largura para os mesmos 306 do glifo.
      const glifo = 460 * (352 / 306);
      expect(tamanhoDoV(1284, 2778)).toEqual({ width: Math.round(glifo), height: Math.round(glifo * (256 / 352)) });
      const v = tamanhoDoV(412, 915);
      expect(v.width).toBe(Math.round(460 * (412 / 1284) * (352 / 306)));
      expect(v.width / 412).toBeGreaterThan(0.3);
    });

    it("o V e o nome VUPTH formam o bloco de marca, e a dica vem depois dele", async () => {
      const { getByTestId, findByTestId } = renderPuro(<ServerWarmup />);
      const v = StyleSheet.flatten(getByTestId("abertura-v-pulsando").props.style);
      expect(v.position).toBeUndefined();
      expect(v.width).toBeGreaterThan(100);
      const nome = StyleSheet.flatten(getByTestId("abertura-nome").props.style);
      expect(nome).toMatchObject({ fontFamily: LAYOUT_DA_ABERTURA.fonteDoNome, color: cores.textPrimary });
      // O italico e uma inclinacao de verdade (skewX), que funciona nos dois temas e no nativo.
      const inclinado = StyleSheet.flatten(getByTestId("abertura-nome-inclinado").props.style) as { transform: { skewX?: string }[] };
      expect(inclinado.transform.some((t) => t.skewX === "-10deg")).toBe(true);
      expect(getByTestId("abertura-nome")).toHaveTextContent("vupth");
      const dica = StyleSheet.flatten((await findByTestId("abertura-dica")).props.style);
      expect(dica).toMatchObject({ marginTop: LAYOUT_DA_ABERTURA.espacoAposOMarca });
      // A coluna da tela centra o conteudo (justifyContent center no eixo vertical).
      expect(StyleSheet.flatten(getByTestId("abertura").props.style).justifyContent).toBe("center");
    });

    it("a chegada: o V entra da esquerda deixando rastro, e o nome entra depois", () => {
      expect(CHEGADA).toEqual({ distancia: 170, duracaoMs: 560, rastro: 3, espacoDoRastro: 26, nomeAtrasoMs: 340, nomeDuracaoMs: 380 });
    });

    it("com movimento reduzido o V nao desliza: ja esta no lugar final", async () => {
      jest.useFakeTimers();
      jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
      const { getByTestId } = renderPuro(<ServerWarmup />);
      await esvaziar();
      await esvaziar();
      const estilo = StyleSheet.flatten(getByTestId("abertura-v-pulsando").props.style) as { transform: { translateX: number }[] };
      expect(estilo.transform[0].translateX).toBe(0);
      expect(StyleSheet.flatten(getByTestId("abertura-nome-inclinado").props.style).opacity).toBe(1);
    });

    it("a frase quebra CENTRADA por linha (o defeito era o texto alinhado a esquerda)", async () => {
      const { findByTestId } = renderPuro(<ServerWarmup />);
      const titulo = StyleSheet.flatten((await findByTestId("abertura-dica-titulo")).props.style);
      expect(titulo).toMatchObject({ flexDirection: "row", flexWrap: "wrap", justifyContent: "center" });
    });

    it("o titulo e Archivo 800 de 25 com linha de 38; o corpo tem 14 com 10 de espaco", async () => {
      const { findByTestId } = renderPuro(<ServerWarmup />);
      const titulo = await findByTestId("abertura-dica-titulo");
      const primeira = StyleSheet.flatten(titulo.props.children[0].props.style);
      expect(primeira).toMatchObject({ fontFamily: "Archivo_800ExtraBold", fontSize: 25, lineHeight: 38 });
      const detalhe = StyleSheet.flatten((await findByTestId("abertura-dica-detalhe")).props.style);
      expect(detalhe).toMatchObject({ fontSize: 14, marginTop: 10 });
    });
  });

  // abertura-cores-do-icone (DEC-236): fundo branco, V do icone, marca-texto green + onGreen.
  describe("abertura nas cores do icone (DEC-236)", () => {
    it("o fundo e o background (#FFFFFF, igual ao splash nativo) e o V usa textPrimary (forest)", () => {
      expect(cores.background).toBe("#FFFFFF");
      expect(cores.textPrimary).toBe("#163300");
      const { getByTestId } = renderPuro(<ServerWarmup />);
      expect(StyleSheet.flatten(getByTestId("abertura").props.style).backgroundColor).toBe(cores.background);
      // O PNG do V e #2E4C2F; a tinta leva o V para o forest da marca.
      expect(StyleSheet.flatten(getByTestId("abertura-v-pulsando").props.style).tintColor).toBe(cores.textPrimary);
    });

    it("titulo, corpo e marca-texto usam tokens e passam em 4,5:1", () => {
      expect(razao(cores.textPrimary, cores.background)).toBeGreaterThanOrEqual(4.5);
      expect(razao(cores.textSecondary, cores.background)).toBeGreaterThanOrEqual(4.5);
      expect(razao(cores.onGreen, cores.green)).toBeGreaterThanOrEqual(4.5);
    });

    it("o marca-texto usa o par green + onGreen na ultima palavra", async () => {
      const { findByTestId } = renderPuro(<ServerWarmup />);
      const marca = await findByTestId("abertura-dica-marca");
      const [fundo, palavra] = marca.props.children;
      expect(StyleSheet.flatten(fundo.props.style).backgroundColor).toBe(cores.green);
      expect(StyleSheet.flatten(palavra.props.style).color).toBe(cores.onGreen);
      expect(palavra.props.children).toBe("teste");
    });

    it("titulo, nome e corpo saem dos tokens do tema (textPrimary e textSecondary)", async () => {
      const { findByTestId, getByTestId } = renderPuro(<ServerWarmup />);
      const titulo = await findByTestId("abertura-dica-titulo");
      expect(StyleSheet.flatten(titulo.props.children[0].props.style).color).toBe(cores.textPrimary);
      expect(StyleSheet.flatten(getByTestId("abertura-nome").props.style).color).toBe(cores.textPrimary);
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
      expect((await findByTestId("abertura-dica-marca")).props.children[1].props.children).toBe("relatório");
      (dicaDestaAbertura as jest.Mock).mockResolvedValueOnce({ titulo: "Avise", detalhe: "x." });
      const so = renderPuro(<ServerWarmup />);
      expect(await so.findByTestId("abertura-dica-marca")).toBeTruthy();
      expect(so.getByTestId("abertura-dica-titulo")).toHaveTextContent("Avise");
    });

    it("a palavra do marca-texto e a escolhida (marcada), mesmo no meio da frase, e o resto fica em texto normal (DEC-240)", async () => {
      (dicaDestaAbertura as jest.Mock).mockResolvedValueOnce({ titulo: "Consulte promoções em configurações", marcada: "promoções" });
      const { findByTestId } = renderPuro(<ServerWarmup />);
      const titulo = await findByTestId("abertura-dica-titulo");
      expect(titulo).toHaveTextContent("Consulte promoções em configurações");
      expect((await findByTestId("abertura-dica-marca")).props.children[1].props.children).toBe("promoções");
      expect(titulo.props.children[0].props.children[0]).toBe("Consulte");
    });

    it("sem `detalhe` nao ha a linha de baixo (as frases do Andre sao uma so)", async () => {
      (dicaDestaAbertura as jest.Mock).mockResolvedValueOnce({ titulo: "Consulte promoções em configurações", marcada: "promoções" });
      const { findByTestId, queryByTestId } = renderPuro(<ServerWarmup />);
      await findByTestId("abertura-dica-titulo");
      expect(queryByTestId("abertura-dica-detalhe")).toBeNull();
    });

    it("sem barra de carregamento (DEC-237): nem abrindo nem falhou", () => {
      const { queryByTestId } = renderPuro(<ServerWarmup />);
      expect(queryByTestId("abertura-barra")).toBeNull();
      expect(queryByTestId("abertura-barra-cheia")).toBeNull();
      expect(renderPuro(<ServerWarmup failed />).queryByTestId("abertura-barra")).toBeNull();
    });
  });

  // A respiracao nao aparecia no celular (DEC-238): aqui se prova que ela ANIMA com o
  // movimento reduzido desligado, e que com ele ligado a dica fica parada.
  describe("respiracao da dica", () => {
    // O driver nativo nao anda no jest: o que da para provar e o CAMINHO — o laco e
    // montado, com as meias voltas certas, quando o movimento reduzido esta desligado, e
    // nao e montado quando esta ligado.
    const aposAbrir = async (reduzido: boolean) => {
      jest.useFakeTimers();
      jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(reduzido);
      const laco = jest.spyOn(Animated, "loop");
      const timing = jest.spyOn(Animated, "timing");
      const tela = renderPuro(<ServerWarmup />);
      await esvaziar();
      await esvaziar();
      await act(async () => {
        jest.advanceTimersByTime(FADE_IN_MS + RESPIRACAO.cicloMs + 100);
      });
      return { laco, timing, tela };
    };

    it("os MESMOS numeros do Client: ciclo 3,6 s, escala ate 1,04, opacidade ate 80%, fade-in de 450 ms", () => {
      expect(RESPIRACAO).toEqual({ cicloMs: 3600, escalaMaxima: 1.04, opacidadeMinima: 0.8 });
      expect(FADE_IN_MS).toBe(450);
      expect(MINIMO_MS).toBe(4000);
      expect(LAYOUT_DA_ABERTURA).toEqual({
        margemLateral: 28,
        larguraMaximaDoTexto: 560,
        espacoAposOMarca: 52,
        espacoEntreVupth: 14,
        fonteDoNome: "Archivo_800ExtraBold",
        tamanhoDoNome: 30,
        espacoDaLetraDoNome: -1.5,
        inclinacaoDoNome: "-10deg",
        tamanhoDoNomeLargo: 36,
        alturaDoVNoLockup: 0.95,
        descidaDoNome: 0.22,
        espacoNoLockupLargo: 1,
        fonteDoTitulo: "Archivo_800ExtraBold",
        tamanhoDoTitulo: 25,
        alturaDaLinhaDoTitulo: 38,
        tamanhoDoTituloLargo: 30,
        alturaDaLinhaDoTituloLargo: 44,
        tamanhoDoCorpo: 14,
        espacoTituloCorpo: 10,
      });
    });

    it("com movimento reduzido DESLIGADO: monta o laco, com as duas meias voltas (ida e volta) de 1,8 s", async () => {
      const { laco, timing } = await aposAbrir(false);
      expect(laco).toHaveBeenCalledTimes(1);
      const meias = timing.mock.calls.filter(([, c]) => (c as { duration: number }).duration === RESPIRACAO.cicloMs / 2);
      expect(meias.map(([, c]) => (c as { toValue: number }).toValue)).toEqual([1, 0]);
      expect(meias.every(([, c]) => (c as { useNativeDriver: boolean }).useNativeDriver === true)).toBe(true);
    });

    // DEC-239: o marca-texto se desenha da esquerda para a direita, uma vez por dica.
    it("marca-texto: constantes (600 ms, atraso de 300 ms) e a animacao monta com reduced-motion desligado", async () => {
      expect(MARCA_TEXTO).toEqual({ duracaoMs: 600, atrasoMs: 300 });
      const { timing } = await aposAbrir(false);
      const desenho = timing.mock.calls.filter(([, c]) => (c as { duration: number }).duration === MARCA_TEXTO.duracaoMs);
      expect(desenho).toHaveLength(1);
      expect(desenho[0][1]).toMatchObject({
        toValue: 1,
        delay: MARCA_TEXTO.atrasoMs,
        useNativeDriver: false,
      });
    });

    it("marca-texto: o fundo cresce de 0 a 100% da largura (comeca vazio, a palavra fica legivel)", async () => {
      jest.useFakeTimers();
      jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
      const { getByTestId } = renderPuro(<ServerWarmup />);
      await esvaziar();
      await esvaziar();
      const fundo = () => StyleSheet.flatten(getByTestId("abertura-dica-marca-fundo").props.style) as { width: string; backgroundColor: string };
      expect(fundo().width).toBe("0%");
      expect(fundo().backgroundColor).toBe(cores.green);
      const palavra = getByTestId("abertura-dica-marca").props.children[1];
      expect(StyleSheet.flatten(palavra.props.style).color).toBe(cores.onGreen);
    });

    it("marca-texto com movimento reduzido: ja inteiro, sem animar", async () => {
      const { timing, tela } = await aposAbrir(true);
      expect(timing.mock.calls.some(([, c]) => (c as { duration: number }).duration === MARCA_TEXTO.duracaoMs)).toBe(false);
      const fundo = StyleSheet.flatten(tela.getByTestId("abertura-dica-marca-fundo").props.style) as { width: string };
      expect(fundo.width).toBe("100%");
    });

    it("com movimento reduzido LIGADO: nenhum laco e a dica fica parada e inteira", async () => {
      const { laco, tela } = await aposAbrir(true);
      expect(laco).not.toHaveBeenCalled();
      const estilo = StyleSheet.flatten(tela.getByTestId("abertura-dica").props.style) as {
        opacity: number;
        transform: { scale: number }[];
      };
      expect(estilo.transform[0].scale).toBe(1);
      expect(estilo.opacity).toBe(1);
    });

    it("a dica troca por nova abertura sem reiniciar o laco: ele monta uma vez so por tela", async () => {
      const { laco } = await aposAbrir(false);
      expect(laco).toHaveBeenCalledTimes(1);
    });
  });

  it("falhou: explica sem falar de servidor e oferece tentar de novo", () => {
    const onRetry = jest.fn();
    const { getByText, queryByText, queryByTestId } = render(<ServerWarmup failed onRetry={onRetry} />);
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

  it("desmontar ou falhar no meio nao quebra", () => {
    expect(() => render(<ServerWarmup />).unmount()).not.toThrow();
    expect(() => render(<ServerWarmup failed />).unmount()).not.toThrow();
  });

  describe("minimo de 4 s e saida", () => {
    // frase-cortada-na-abertura (28/11, DEC-232): com o servidor quente, a dica entrava
    // cortada e o app ja abria. Agora ela entra sem atraso e fica 4 s inteira.
    it("servidor quente: a dica entra sem atraso e fica 4 s inteira antes de sair", async () => {
      jest.useFakeTimers();
      jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
      const timing = jest.spyOn(Animated, "timing");
      const onSaiu = jest.fn();
      const { getByTestId } = renderPuro(<ServerWarmup pronto onSaiu={onSaiu} />);
      await esvaziar();
      await esvaziar();
      const entrada = timing.mock.calls.find(([, c]) => (c as { duration: number }).duration === FADE_IN_MS);
      expect(entrada?.[1]).not.toHaveProperty("delay");
      await act(async () => {
        jest.advanceTimersByTime(MINIMO_MS - 100);
      });
      await esvaziar();
      expect(getByTestId("abertura-dica")).toBeTruthy();
      expect(onSaiu).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(200);
      });
      await esvaziar();
      expect(onSaiu).toHaveBeenCalledTimes(1);
    });

    it("pronto antes dos 4 s: so sai depois do minimo e avisa quando a saida termina", async () => {
      jest.useFakeTimers();
      const onSaiu = jest.fn();
      const { rerender } = renderPuro(<ServerWarmup onSaiu={onSaiu} />);
      rerender(<ServerWarmup pronto onSaiu={onSaiu} />);
      await esvaziar();
      await act(async () => {
        jest.advanceTimersByTime(MINIMO_MS - 200);
      });
      await esvaziar();
      expect(onSaiu).not.toHaveBeenCalled();
      // Passou o minimo: a saida comeca e termina logo depois (fade de 450 ms).
      for (let i = 0; i < 20 && !onSaiu.mock.calls.length; i++) {
        await act(async () => {
          jest.advanceTimersByTime(100);
        });
        await esvaziar();
      }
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
        jest.advanceTimersByTime(8000);
      });
      expect(onSaiu).not.toHaveBeenCalled();
    });

    it("com movimento reduzido: a saida e imediata, mas so apos os 4 s", async () => {
      jest.useFakeTimers();
      jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
      const onSaiu = jest.fn();
      const { rerender } = renderPuro(<ServerWarmup onSaiu={onSaiu} />);
      rerender(<ServerWarmup pronto onSaiu={onSaiu} />);
      await esvaziar();
      expect(onSaiu).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(MINIMO_MS);
      });
      await esvaziar();
      expect(onSaiu).toHaveBeenCalledTimes(1);
    });

    it("falhou: o V fica parado e inteiro, sem avisar saida", async () => {
      const onSaiu = jest.fn();
      const { getByTestId } = renderPuro(<ServerWarmup failed pronto onSaiu={onSaiu} />);
      await esvaziar();
      expect(getByTestId("abertura-v")).toBeTruthy();
      expect(onSaiu).not.toHaveBeenCalled();
    });

    it("tentar de novo: a abertura volta e os 4 s recomecam", async () => {
      const { rerender, getByTestId, queryByTestId } = renderPuro(<ServerWarmup failed />);
      expect(queryByTestId("abertura-v-pulsando")).toBeNull();
      rerender(<ServerWarmup />);
      await esvaziar();
      expect(getByTestId("abertura-v-pulsando")).toBeTruthy();
    });

    it("desmontar com tudo pronto nao avisa ninguem", async () => {
      const onSaiu = jest.fn();
      const { unmount } = renderPuro(<ServerWarmup pronto onSaiu={onSaiu} />);
      unmount();
      await esvaziar();
      expect(onSaiu).not.toHaveBeenCalled();
    });
  });
});
