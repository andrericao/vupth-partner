import { render, fireEvent } from "@testing-library/react-native";
import { NwButton, semAlturaFixa } from "../nw/Button";

// Primitiva NativeWind — nao precisa do GluestackUIProvider (RN puro + className).
describe("NwButton (primitiva NativeWind)", () => {
  it("mostra o titulo e dispara onPress", () => {
    const onPress = jest.fn();
    const view = render(<NwButton title="Salvar" onPress={onPress} />);
    fireEvent.press(view.getByText("Salvar"));
    expect(onPress).toHaveBeenCalled();
  });

  it("isLoading esconde o titulo e desabilita o toque", () => {
    const onPress = jest.fn();
    const view = render(<NwButton title="Salvar" isLoading onPress={onPress} />);
    expect(view.queryByText("Salvar")).toBeNull();
    // disabled: o press nao dispara.
    fireEvent.press(view.getByLabelText("Salvar"));
    expect(onPress).not.toHaveBeenCalled();
  });

  // Pendencia "isDisabled" (07/08): no Gluestack v1 o isDisabled era so visual.
  // Aqui o `disabled` vai direto para o Pressable, que bloqueia o toque de fato.
  it("disabled bloqueia o toque de verdade, nao so na aparencia", () => {
    const onPress = jest.fn();
    const view = render(<NwButton title="Salvar" disabled onPress={onPress} />);
    fireEvent.press(view.getByLabelText("Salvar"));
    expect(onPress).not.toHaveBeenCalled();
  });

  // [marca-vupth] Variantes da identidade nova (design/marca-dev). Entraram
  // SEM teste; sao o par claro brandGreen+forest, que so pode existir nelas.
  it.each(["vupthPrimary", "vupthSecondary", "vupthOutline"] as const)(
    "renderiza a variante %s e dispara onPress",
    (variant) => {
      const onPress = jest.fn();
      const view = render(<NwButton title="Acao" variant={variant} onPress={onPress} />);

      expect(view.getByText("Acao")).toBeTruthy();
      fireEvent.press(view.getByText("Acao"));
      expect(onPress).toHaveBeenCalledTimes(1);
    }
  );

  it("as variantes antigas continuam existindo (a marca nova nao as substituiu)", () => {
    // A adocao e tela por tela: se alguem remover uma variante v1, as telas que
    // ainda a usam quebram calado (o TS pega o nome, nao o visual).
    for (const variant of ["primary", "secondary", "danger", "outlineBrand", "outlineDanger"] as const) {
      const view = render(<NwButton title={variant} variant={variant} />);
      expect(view.getByText(variant)).toBeTruthy();
    }
  });

  // rodape-colado-no-botao (Andre, 08/11): medido no emulador, o Participar ficava a 3,6 dp da
  // borda do cartao (py-4 = 16): o pai reservava o h-12 (48) e o botao desenhava o min-h (54).
  describe("rodape-colado-no-botao: altura fixa sai do botao pilula", () => {
    it("tira h-N, h-[..] e h-px, e mantem o resto", () => {
      expect(semAlturaFixa("h-12 mt-3")).toBe("mt-3");
      expect(semAlturaFixa("flex-1 h-9 mt-0")).toBe("flex-1 mt-0");
      expect(semAlturaFixa("h-[48px] px-6 self-start")).toBe("px-6 self-start");
      expect(semAlturaFixa("h-px")).toBe("");
    });

    it("nao confunde min-h, max-h nem outras classes com h", () => {
      expect(semAlturaFixa("min-h-12 max-h-20 shadow-md mt-2")).toBe("min-h-12 max-h-20 shadow-md mt-2");
    });

    it("toda chamada do app que passa h-N num botao pilula fica sem ela (o respiro do cartao volta)", () => {
      const chamadas = ["h-12 mt-2", "h-12 mt-3", "flex-1 h-11", "h-10 mt-1", "h-9 px-4 mt-0", "h-12 self-start px-6"];
      for (const c of chamadas) expect(semAlturaFixa(c)).not.toMatch(/(^|\s)h-/);
    });

    it("renderiza com a altura fixa pedida sem quebrar", () => {
      const view = render(<NwButton title="Participar" className="h-12 mt-2" />);
      expect(view.getByText("Participar")).toBeTruthy();
    });

    it.each(["vupthGhost", "primary", "vupthOutline"] as const)("%s: a altura fixa pedida nao chega ao botao", (variant) => {
      const view = render(<NwButton title="Ver" testID="b" variant={variant} className="h-9 px-3" />);
      const classes = String(view.getByTestId("b").props.className);
      expect(classes).toContain("px-3");
      expect(classes).not.toMatch(/(^|\s)h-/);
    });
  });
});
