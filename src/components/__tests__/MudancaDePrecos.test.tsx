import { fireEvent, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { MudancaDePrecos } from "../MudancaDePrecos";
import { buscarPolitica, darCiencia } from "@lib/cienciaDePreco";
import { avisar } from "@lib/confirmar";
import { abrirLink } from "@lib/suporte";

jest.mock("@lib/cienciaDePreco", () => ({
  ...jest.requireActual("@lib/cienciaDePreco"),
  buscarPolitica: jest.fn(),
  darCiencia: jest.fn(),
}));
jest.mock("@lib/confirmar", () => ({ ...jest.requireActual("@lib/confirmar"), avisar: jest.fn() }));
jest.mock("@lib/suporte", () => ({ ...jest.requireActual("@lib/suporte"), abrirLink: jest.fn() }));

const comQuery = (ui: React.ReactElement) =>
  renderWithProvider(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
  );
const AVISO = {
  version: 0,
  acknowledged: false,
  summary: "Taxas novas.",
  deadline_at: "2026-12-25T15:00:00Z",
  changes: [
    { service_id: "s1", name: "Corte", old_price: 30, new_price: 32.9, pro_receives: 30, applies_at: "2026-12-25T15:00:00Z" },
    { service_id: "s2", name: "Barba", old_price: 20, new_price: 22.9, pro_receives: 20, applies_at: "2026-12-27T15:00:00Z" },
  ],
};

describe("MudancaDePrecos (aviso-de-preco-7-dias, DEC-414)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (buscarPolitica as jest.Mock).mockResolvedValue(AVISO);
    (darCiencia as jest.Mock).mockResolvedValue(undefined);
  });

  it("a data X e cada servico: hoje, novo e o que ele recebe; nada fala em bloqueio", async () => {
    const { findByText, getByText, queryByText } = comQuery(<MudancaDePrecos onRevisar={jest.fn()} onEntendi={jest.fn()} />);
    expect(await findByText("Seus preços mudam em 25/12")).toBeTruthy();
    expect(getByText("Hoje R$ 30,00 · novo R$ 32,90")).toBeTruthy();
    expect(getByText("Você recebe R$ 30,00")).toBeTruthy();
    expect(getByText("Você recebe R$ 20,00 · muda em 27/12")).toBeTruthy();
    expect(getByText("Taxas novas.")).toBeTruthy();
    expect(queryByText(/bloque/i)).toBeNull();
  });

  it("Entendi registra a leitura com a mesma versao e sai; Revisar leva aos servicos", async () => {
    const onRevisar = jest.fn();
    const onEntendi = jest.fn();
    const { findByTestId, getByTestId } = comQuery(<MudancaDePrecos onRevisar={onRevisar} onEntendi={onEntendi} />);
    fireEvent.press(await findByTestId("politica-revisar"));
    expect(onRevisar).toHaveBeenCalled();
    fireEvent.press(getByTestId("politica-ciente-botao"));
    await waitFor(() => expect(onEntendi).toHaveBeenCalled());
    expect((darCiencia as jest.Mock).mock.calls[0][0]).toBe(0);
  });

  it("falhou ao registrar: avisa e fica na tela", async () => {
    (darCiencia as jest.Mock).mockRejectedValue(new Error("x"));
    const onEntendi = jest.fn();
    const { findByTestId } = comQuery(<MudancaDePrecos onRevisar={jest.fn()} onEntendi={onEntendi} />);
    fireEvent.press(await findByTestId("politica-ciente-botao"));
    await waitFor(() => expect(avisar).toHaveBeenCalled());
    expect(onEntendi).not.toHaveBeenCalled();
  });

  it("abre os Termos e o Suporte", async () => {
    const { findByTestId, getByTestId } = comQuery(<MudancaDePrecos onRevisar={jest.fn()} onEntendi={jest.fn()} />);
    fireEvent.press(await findByTestId("politica-saiba-mais"));
    expect(abrirLink).toHaveBeenCalled();
    fireEvent.press(getByTestId("politica-termos"));
    expect(await findByTestId("termos-e-privacidade")).toBeTruthy();
  });

  it("ja lido: a lista fica, sem o botao", async () => {
    (buscarPolitica as jest.Mock).mockResolvedValue({ ...AVISO, acknowledged: true });
    const { findByTestId, getByTestId, queryByTestId } = comQuery(<MudancaDePrecos onRevisar={jest.fn()} onEntendi={jest.fn()} />);
    expect(await findByTestId("politica-ciente")).toBeTruthy();
    expect(getByTestId("mudanca-s1")).toBeTruthy();
    expect(queryByTestId("politica-ciente-botao")).toBeNull();
  });

  it("nada a mudar, ou erro: diz em uma linha", async () => {
    (buscarPolitica as jest.Mock).mockResolvedValueOnce({ ...AVISO, changes: [] });
    const vazio = comQuery(<MudancaDePrecos onRevisar={jest.fn()} onEntendi={jest.fn()} />);
    expect(await vazio.findByTestId("politica-vazia")).toBeTruthy();
    vazio.unmount();
    (buscarPolitica as jest.Mock).mockRejectedValueOnce(new Error("x"));
    const erro = comQuery(<MudancaDePrecos onRevisar={jest.fn()} onEntendi={jest.fn()} />);
    expect(await erro.findByTestId("politica-erro")).toBeTruthy();
  });
});
