import { StyleSheet } from "react-native";
import { fireEvent, waitFor } from "@testing-library/react-native";
import { renderWithProvider as render } from "../../test-utils/renderWithProvider";
import { EnviarFeedback } from "../EnviarFeedback";

const mockEnviar = jest.fn();
jest.mock("@lib/feedbackPorEmail", () => ({
  FEEDBACK_MAX: 1000,
  enviarFeedback: (t: string) => mockEnviar(t),
}));
const mockAvisar = jest.fn(async (_o?: unknown) => {});
jest.mock("@lib/confirmar", () => ({ avisar: (o: unknown) => mockAvisar(o) }));

describe("EnviarFeedback", () => {
  beforeEach(() => jest.clearAllMocks());

  it("enviar so habilita com texto; envia, agradece e fecha", async () => {
    mockEnviar.mockResolvedValue({ ok: true });
    const onFechar = jest.fn();
    const { getByTestId } = render(<EnviarFeedback visivel onFechar={onFechar} />);
    fireEvent.changeText(getByTestId("feedback-texto"), "Muito bom");
    fireEvent.press(getByTestId("feedback-enviar"));
    await waitFor(() => expect(onFechar).toHaveBeenCalled(), { timeout: 4000 });
    expect(mockEnviar).toHaveBeenCalledWith("Muito bom");
    expect(mockAvisar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Obrigado" }));
  });

  it("falha: avisa o motivo e mantem a caixa aberta", async () => {
    mockEnviar.mockResolvedValue({ ok: false, mensagem: "Tente amanhã" });
    const onFechar = jest.fn();
    const { getByTestId } = render(<EnviarFeedback visivel onFechar={onFechar} />);
    fireEvent.changeText(getByTestId("feedback-texto"), "oi");
    fireEvent.press(getByTestId("feedback-enviar"));
    await waitFor(() => expect(mockAvisar).toHaveBeenCalledWith({ titulo: "Não enviou", mensagem: "Tente amanhã" }));
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("feedback-caixa-maior: convida a escrever, em caixa grande", () => {
    const { getByTestId, getByText, getByPlaceholderText } = render(<EnviarFeedback visivel onFechar={jest.fn()} />);
    expect(getByText("Queremos ouvir você")).toBeTruthy();
    expect(getByPlaceholderText(/Pode escrever à vontade/)).toBeTruthy();
    const caixa = getByTestId("feedback-texto");
    expect(caixa.props.multiline).toBe(true);
    expect(caixa.props.maxLength).toBe(1000);
    expect(StyleSheet.flatten(caixa.props.style).minHeight).toBeGreaterThanOrEqual(100);
  });

  it("cancelar-cortado-no-feedback: a caixa tem teto, para o Cancelar caber inteiro", () => {
    const { getByTestId } = render(<EnviarFeedback visivel onFechar={jest.fn()} />);
    const estilo = StyleSheet.flatten(getByTestId("feedback-texto").props.style);
    expect(estilo.maxHeight).toBeLessThanOrEqual(140);
    expect(estilo.maxHeight).toBeGreaterThanOrEqual(estilo.minHeight);
    fireEvent.changeText(getByTestId("feedback-texto"), "linha\n".repeat(30));
    expect(getByTestId("feedback-cancelar")).toBeTruthy();
  });

  it("o contador so aparece perto do teto", () => {
    const { getByTestId, queryByTestId } = render(<EnviarFeedback visivel onFechar={jest.fn()} />);
    fireEvent.changeText(getByTestId("feedback-texto"), "a".repeat(899));
    expect(queryByTestId("feedback-contador")).toBeNull();
    fireEvent.changeText(getByTestId("feedback-texto"), "a".repeat(900));
    expect(getByTestId("feedback-contador").props.children).toBe("900/1000");
  });

  it("cancelar fecha sem enviar", () => {
    const onFechar = jest.fn();
    const { getByTestId } = render(<EnviarFeedback visivel onFechar={onFechar} />);
    fireEvent.press(getByTestId("feedback-cancelar"));
    expect(onFechar).toHaveBeenCalled();
    expect(mockEnviar).not.toHaveBeenCalled();
  });
});
