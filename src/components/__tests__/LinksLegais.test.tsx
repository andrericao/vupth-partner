import { Linking } from "react-native";
import { render, fireEvent, screen } from "@testing-library/react-native";
import { BotaoTermos, LinksLegais } from "../LinksLegais";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// termos-no-rodape (PAR-4, Andre 15/10): Termos de uso e Política de privacidade no rodapé.
// termos-telas-no-app (PAR-2, DEC-207): os links abrem a tela própria do app, não o site.
describe("LinksLegais", () => {
  it("Termos de uso abre a tela do app na aba Termos de Uso, sem sair para o navegador", () => {
    const abrir = jest.spyOn(Linking, "openURL");
    render(<LinksLegais />);
    expect(screen.queryByTestId("termos-no-app")).toBeNull();
    fireEvent.press(screen.getByTestId("link-termos"));
    expect(screen.getByTestId("termos-no-app")).toBeTruthy();
    expect(screen.getByText("4. Preços e recebimento")).toBeTruthy();
    expect(abrir).not.toHaveBeenCalled();
  });

  it("Política de privacidade abre a mesma tela já na aba Privacidade", () => {
    render(<LinksLegais className="mt-2" />);
    fireEvent.press(screen.getByTestId("link-privacidade"));
    expect(screen.getByText("7. O que o cliente vê")).toBeTruthy();
  });

  it("o voltar da tela fecha e devolve o rodapé", () => {
    render(<LinksLegais />);
    fireEvent.press(screen.getByTestId("link-termos"));
    fireEvent.press(screen.getByLabelText("Voltar"));
    expect(screen.queryByTestId("termos-no-app")).toBeNull();
    expect(screen.getByTestId("links-legais")).toBeTruthy();
  });
});

describe("BotaoTermos", () => {
  it("abre a tela nos Termos de Uso", () => {
    render(<BotaoTermos />);
    expect(screen.getByText("Termos e Privacidade")).toBeTruthy();
    fireEvent.press(screen.getByTestId("botao-termos"));
    expect(screen.getByTestId("termos-no-app")).toBeTruthy();
    expect(screen.getByText("1. Aceitação")).toBeTruthy();
  });
});
