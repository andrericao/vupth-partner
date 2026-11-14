import { Linking } from "react-native";
import { render, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { LinksLegais, linkLegal } from "../LinksLegais";


// termos-no-rodape (PAR-4, Andre 15/10): Termos de uso e Política de
// privacidade no rodapé. PAR-14 (14/11): as páginas moram no site do Suporte.
describe("LinksLegais", () => {
  it("os links abrem o site do Suporte, em qualquer ambiente", () => {
    expect(linkLegal("termos")).toBe("https://suporte.vupth.com/termos");
    expect(linkLegal("privacidade")).toBe("https://suporte.vupth.com/privacidade");
  });

  it("cada texto abre a sua página", async () => {
    const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    render(<LinksLegais />);
    fireEvent.press(screen.getByText("Termos de uso"));
    fireEvent.press(screen.getByText("Política de privacidade"));
    await waitFor(() => expect(abrir).toHaveBeenCalledTimes(2));
    expect(abrir).toHaveBeenNthCalledWith(1, "https://suporte.vupth.com/termos");
    expect(abrir).toHaveBeenNthCalledWith(2, "https://suporte.vupth.com/privacidade");
  });

  it("sem navegador: não derruba a tela", async () => {
    const abrir = jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("sem"));
    render(<LinksLegais className="mt-2" />);
    fireEvent.press(screen.getByTestId("link-termos"));
    await waitFor(() => expect(abrir).toHaveBeenCalled());
    expect(screen.getByTestId("links-legais")).toBeTruthy();
  });
});
