import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api } from "@lib/api";
import { useAuthStore } from "@store/auth.store";
import { PortaoDosTermos } from "../PortaoDosTermos";
import { sumiu } from "../../test-utils/sumiu";

jest.mock("nativewind", () => ({ vars: (v: object) => v }));
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => insets }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), post: jest.fn() },
  getApiErrorMessage: (_e: any, fallback: string) => fallback,
  aoContaDesativada: jest.fn(),
}));

const get = api.get as jest.Mock;
const post = api.post as jest.Mock;

function montar(sair = jest.fn(), avisoDoCpf = jest.fn().mockResolvedValue(false)) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <PortaoDosTermos sair={sair} avisoDoCpf={avisoDoCpf} />
    </QueryClientProvider>
  );
  return { sair, avisoDoCpf };
}

const esperar = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

// leitura-obrigatoria-na-virada (PAR-19, DEC-323): termos sem saida ate o "Li".
describe("PortaoDosTermos", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    useAuthStore.setState({ isAuthenticated: true });
  });

  it("gateway ligado e termos nao lidos: a tela cobre o app, com o texto e o Li", async () => {
    get.mockResolvedValue({ data: { version: "2026-11-15", required: true, read_at: null } });
    montar();
    expect(await screen.findByTestId("portao-dos-termos")).toBeTruthy();
    expect(screen.getByTestId("termos-e-privacidade")).toBeTruthy();
    expect(screen.getByTestId("portao-dos-termos-motivo")).toBeTruthy();
    // sem saida: a tela dos termos nao tem o voltar
    expect(screen.queryByTestId("back-button")).toBeNull();
  });

  it("botao-li-acima-da-barra: o rodape do Li fica acima da barra do Android", async () => {
    insets.bottom = 48;
    get.mockResolvedValue({ data: { version: "2026-11-15", required: true } });
    montar();
    const rodape = await screen.findByTestId("portao-dos-termos-rodape");
    expect(rodape.props.style).toEqual(expect.objectContaining({ paddingBottom: 72 }));
    insets.bottom = 0;
  });

  it("o Li registra a versao e a tela some", async () => {
    get
      .mockResolvedValueOnce({ data: { version: "2026-11-15", required: true } })
      .mockResolvedValue({ data: { version: "2026-11-15", required: false, read_at: "2026-12-11T18:00:00Z" } });
    post.mockResolvedValue({});
    montar();
    fireEvent.press(await screen.findByTestId("portao-dos-termos-li"));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/profile/me/terms-reading", { version: "2026-11-15" }));
    await sumiu(() => screen.queryByTestId("portao-dos-termos"));
  });

  it("versao velha: pede para reabrir o app e a tela fica", async () => {
    get.mockResolvedValue({ data: { version: "2027-01-01", required: true } });
    post.mockRejectedValue({ response: { status: 409, data: { code: "TERMS_VERSION_OUTDATED" } } });
    montar();
    fireEvent.press(await screen.findByTestId("portao-dos-termos-li"));
    expect(await screen.findByText(/versão mais nova dos termos/)).toBeTruthy();
    expect(screen.getByTestId("portao-dos-termos")).toBeTruthy();
  });

  it("outro erro no Li: mensagem de tentar de novo", async () => {
    get.mockResolvedValue({ data: { version: "2026-11-15", required: true } });
    post.mockRejectedValue(new Error("rede"));
    montar();
    fireEvent.press(await screen.findByTestId("portao-dos-termos-li"));
    expect(await screen.findByText("Não foi possível registrar a leitura. Tente de novo.")).toBeTruthy();
  });

  it("nada a ler (gateway desligado ou ja lido): nada aparece", async () => {
    get.mockResolvedValue({ data: { version: "2026-11-15", required: false } });
    montar();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(get).toHaveBeenCalled();
    expect(screen.queryByTestId("portao-dos-termos")).toBeNull();
  });

  it("deslogado: nem pergunta ao servidor", async () => {
    useAuthStore.setState({ isAuthenticated: false });
    montar();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(get).not.toHaveBeenCalled();
    expect(screen.queryByTestId("portao-dos-termos")).toBeNull();
  });

  it("tela aberta: o aviso do CPF espera o Li; depois do Li, ele abre", async () => {
    get
      .mockResolvedValueOnce({ data: { version: "2026-11-15", required: true } })
      .mockResolvedValue({ data: { version: "2026-11-15", required: false } });
    post.mockResolvedValue({});
    const { avisoDoCpf } = montar();
    fireEvent.press(await screen.findByTestId("portao-dos-termos-li"));
    expect(avisoDoCpf).not.toHaveBeenCalled();
    await waitFor(() => expect(avisoDoCpf).toHaveBeenCalledTimes(1));
  });

  it("nada a ler: o aviso do CPF abre na abertura", async () => {
    get.mockResolvedValue({ data: { version: "2026-11-15", required: false } });
    const { avisoDoCpf } = montar();
    await waitFor(() => expect(avisoDoCpf).toHaveBeenCalledTimes(1));
  });

  it("a leitura falhou: nao trava, e o aviso do CPF segue", async () => {
    get.mockRejectedValue(new Error("rede"));
    const { avisoDoCpf } = montar();
    await waitFor(() => expect(avisoDoCpf).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("portao-dos-termos")).toBeNull();
  });

  it("o Voltar do Android fecha o app", async () => {
    get.mockResolvedValue({ data: { version: "2026-11-15", required: true } });
    const { sair } = montar();
    const tela = await screen.findByTestId("portao-dos-termos");
    expect(tela).toBeTruthy();
    const { UNSAFE_getByType } = screen;
    const { Modal } = jest.requireActual("react-native");
    UNSAFE_getByType(Modal).props.onRequestClose();
    expect(sair).toHaveBeenCalled();
  });

  it("voltou ao app: pergunta de novo a leitura e o aviso do dia", async () => {
    const { AppState } = jest.requireActual("react-native");
    const ouvintes: ((s: string) => void)[] = [];
    const espia = jest.spyOn(AppState, "addEventListener").mockImplementation((_t: any, f: any) => {
      ouvintes.push(f);
      return { remove: jest.fn() } as any;
    });
    get.mockResolvedValue({ data: { version: "2026-11-15", required: false } });
    const { avisoDoCpf } = montar();
    await waitFor(() => expect(avisoDoCpf).toHaveBeenCalledTimes(1));
    const chamadas = get.mock.calls.length;
    await act(async () => {
      ouvintes[ouvintes.length - 1]("background");
      ouvintes[ouvintes.length - 1]("active");
    });
    await esperar();
    expect(get.mock.calls.length).toBeGreaterThan(chamadas);
    expect(avisoDoCpf).toHaveBeenCalledTimes(2);
    espia.mockRestore();
  });
});
