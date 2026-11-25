import { StyleSheet, Text } from "react-native";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { varsDoTema } from "@theme/tema";
import { ModalBase, ALTURA_MAXIMA_DO_MODAL } from "../ModalBase";

// No jest o `vars()` do NativeWind devolve vazio; aqui vira identidade para o
// teste poder ler as variaveis no style.
jest.mock("nativewind", () => ({ vars: (v: object) => v }));

describe("ModalBase", () => {
  it("titulo e corpo rolam; o rodape com os botoes fica fora da rolagem", () => {
    const { getByTestId, getByText } = renderWithProvider(
      <ModalBase visible aoFechar={() => {}} titulo="Titulo" rodape={<Text>Botao</Text>}>
        <Text>Corpo</Text>
      </ModalBase>
    );
    const corpo = getByTestId("modal-corpo");
    expect(corpo).toContainElement(getByText("Titulo"));
    expect(corpo).toContainElement(getByText("Corpo"));
    expect(corpo).not.toContainElement(getByText("Botao"));
    expect(getByTestId("modal-rodape")).toContainElement(getByText("Botao"));
  });

  // modais-no-escuro (25/11): o Modal fica fora da arvore da tela (outra janela
  // no aparelho, portal no <body> na web) e nao herda as variaveis do tema — sem
  // elas aqui dentro, todo modal do app abre no CLARO mesmo com o app no escuro.
  it("leva as variaveis do tema para dentro do modal", () => {
    const { getByTestId } = renderWithProvider(
      <ModalBase visible aoFechar={() => {}} titulo="T" testID="cartao" rodape={null} />
    );
    const estilo = StyleSheet.flatten(getByTestId("modal-fundo").props.style) as Record<string, string>;
    expect(estilo["--vupth-background"]).toBe(varsDoTema("claro")["--vupth-background"]);
  });

  it("limita a altura a uma fracao da tela", () => {
    expect(ALTURA_MAXIMA_DO_MODAL).toBeGreaterThan(0.5);
    expect(ALTURA_MAXIMA_DO_MODAL).toBeLessThan(1);
    const { getByTestId } = renderWithProvider(
      <ModalBase visible aoFechar={() => {}} titulo="T" testID="cartao" rodape={null} />
    );
    expect(getByTestId("cartao").props.style).toEqual(expect.objectContaining({ maxHeight: expect.any(Number) }));
  });
});
