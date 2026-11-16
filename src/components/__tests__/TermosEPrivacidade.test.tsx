import { render, fireEvent, screen } from "@testing-library/react-native";
import {
  ModalDosTermos,
  PRIVACIDADE,
  TERMOS,
  TermosEPrivacidade,
  VERSAO_DO_TEXTO,
} from "../TermosEPrivacidade";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// termos-telas-no-app (PAR-2, DEC-207): a tela própria do Partner, com as abas, e o texto da parte
// "Profissional e dono" de suporte.vupth.com (um texto por tipo de usuário; a fonte é o Suporte).
describe("TermosEPrivacidade", () => {
  it("abre nos Termos de Uso com as seções do profissional e do dono", () => {
    render(<TermosEPrivacidade />);
    expect(screen.getByText("Termos e Privacidade")).toBeTruthy();
    for (const s of TERMOS.flatMap((g) => g.secoes)) expect(screen.getByText(s.titulo)).toBeTruthy();
    expect(screen.queryByText("7. O que o cliente vê")).toBeNull();
    expect(screen.getByText(VERSAO_DO_TEXTO)).toBeTruthy();
    expect(screen.getByTestId("aba-uso").props.accessibilityState).toMatchObject({ selected: true });
  });

  it("a aba Privacidade troca o texto", () => {
    render(<TermosEPrivacidade />);
    fireEvent.press(screen.getByTestId("aba-privacidade"));
    for (const s of PRIVACIDADE.flatMap((g) => g.secoes)) expect(screen.getByText(s.titulo)).toBeTruthy();
    expect(screen.queryByText("4. Preços e recebimento")).toBeNull();
    fireEvent.press(screen.getByTestId("aba-uso"));
    expect(screen.getByText("4. Preços e recebimento")).toBeTruthy();
  });

  it("pode abrir direto na Privacidade e o voltar chama onBack", () => {
    const voltar = jest.fn();
    render(<TermosEPrivacidade abaInicial="privacidade" onBack={voltar} />);
    expect(screen.getByText("6. O que coletamos, para que e com quem compartilhamos")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Voltar"));
    expect(voltar).toHaveBeenCalled();
  });

  it("é o texto do profissional, não o do cliente (DEC-207)", () => {
    const tudo = JSON.stringify([TERMOS, PRIVACIDADE]);
    expect(tudo).not.toContain("Uso da fila");
    expect(tudo).not.toContain("multa de R$ 3,00");
    expect(tudo).toContain("chave Pix");
    expect(tudo).not.toMatch(/Veja [A-Z]/); // os "Veja ..." do site são links para os artigos
  });

  it("o modal fica fechado sem aba", () => {
    render(<ModalDosTermos aba={null} onFechar={jest.fn()} />);
    expect(screen.queryByTestId("termos-no-app")).toBeNull();
  });
});
