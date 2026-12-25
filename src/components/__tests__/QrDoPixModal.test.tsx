import { fireEvent, render, screen } from "@testing-library/react-native";
import { QrDoPixModal } from "../QrDoPixModal";

jest.setTimeout(20000);

const PIX = { codigo: "000201", valor: 32.9, cliente: "Ana", chave: "joao@example.com", tipoDaChave: "E-mail", titular: "João" };
const montar = (extra = {}) => {
  const aoTerminar = jest.fn();
  render(<QrDoPixModal pix={{ ...PIX, ...extra }} aoTerminar={aoTerminar} />);
  return aoTerminar;
};

describe("QrDoPixModal (DEC-525)", () => {
  it("mostra o QR, o valor, a chave por extenso e de quem e", () => {
    montar();
    expect(screen.getByText("Pix de Ana")).toBeTruthy();
    expect(screen.getByTestId("qr-do-pix-codigo")).toBeTruthy();
    expect(screen.getByText(/32,90/)).toBeTruthy();
    expect(screen.getByText("Chave Pix · E-mail")).toBeTruthy();
    expect(screen.getByText("joao@example.com")).toBeTruthy();
    expect(screen.getByText("Em nome de João")).toBeTruthy();
    // O que o mockup aprovado mostra (DEC-533): a frase e os botoes.
    expect(screen.getByText("Mostre o QR code para o cliente pagar.")).toBeTruthy();
    expect(screen.getByText("Recebi")).toBeTruthy();
    expect(screen.getByText("Fechar")).toBeTruthy();
    expect(screen.queryByText(/Não recebi/)).toBeNull(); // DEC-537
    expect(screen.getByTestId("qr-do-pix-codigo-v")).toBeTruthy(); // o V no centro
  });

  it("Recebi responde true; Fechar responde false", () => {
    const recebeu = montar();
    fireEvent.press(screen.getByTestId("qr-do-pix-recebi"));
    expect(recebeu).toHaveBeenCalledWith(true);
    screen.unmount();
    const fechou = montar();
    fireEvent.press(screen.getByTestId("qr-do-pix-fechar"));
    expect(fechou).toHaveBeenCalledWith(false);
  });

  it("sem tipo, titular ou cliente; e sem a chave fica so o QR", () => {
    montar({ cliente: null, tipoDaChave: null, titular: null });
    expect(screen.getByText("Pix do atendimento")).toBeTruthy();
    expect(screen.getByText("Chave Pix")).toBeTruthy();
    expect(screen.queryByText(/Em nome de/)).toBeNull();
    screen.unmount();
    montar({ chave: null });
    expect(screen.getByTestId("qr-do-pix-codigo")).toBeTruthy();
    expect(screen.queryByTestId("qr-do-pix-chave")).toBeNull();
  });
});
