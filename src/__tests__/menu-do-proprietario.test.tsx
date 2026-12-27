import { act, configure, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router } from "expo-router";

import Menu from "../../app/(owner)/(tabs)/menu";
import { api } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { abrirCadastroDaLoja } from "@lib/sairAntesDeCriar";
import { sentryLigado } from "@lib/sentry";
import { abrirSuporte } from "@lib/suporte";
import { useAuthStore } from "@store/auth.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// casos-de-teste-por-recurso (DEC-446): o Menu do proprietario. O "Sair da loja" fica de fora: espera a
// resposta do Andre (R29).
let mockPendente = false;
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock("@hooks/useVoltarAoTopo", () => ({
  useVoltarAoTopo: () => ({ current: null }),
  usePilulaTopo: () => ({ visivel: false, subir: jest.fn(), aoRolar: jest.fn() }),
}));
jest.mock("@hooks/useOwnerCompletion", () => ({ useOwnerCompletion: () => ({ completion: {} }) }));
jest.mock("@lib/completion", () => ({
  ...jest.requireActual("@lib/completion"),
  hasAnyPending: () => mockPendente,
}));
jest.mock("@components/MedicaoDeUso", () => ({ MedicaoDeUso: () => null }));
jest.mock("@lib/confirmar", () => ({ ...jest.requireActual("@lib/confirmar"), confirmar: jest.fn() }));
jest.mock("@lib/sairAntesDeCriar", () => ({ abrirCadastroDaLoja: jest.fn() }));
jest.mock("@lib/suporte", () => ({ ...jest.requireActual("@lib/suporte"), abrirSuporte: jest.fn() }));
jest.mock("@lib/sentry", () => ({ ...jest.requireActual("@lib/sentry"), sentryLigado: jest.fn() }));
jest.mock("@lib/api", () => ({
  API_ENV: "test",
  api: { get: jest.fn(), post: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const buscar = api.get as jest.Mock;
const perguntar = confirmar as jest.Mock;
const lojaInicial = useEstablishmentStore.getState();
const contaInicial = useAuthStore.getState();
const sair = jest.fn();
const trocarDeLoja = jest.fn();
const loja = (n: number) => ({ id: `l${n}`, name: `Loja ${n}` });
const comLojas = (total: number) => {
  const lojas = Array.from({ length: total }, (_, i) => loja(i + 1));
  useEstablishmentStore.setState({ establishment: (lojas[0] ?? null) as never, lojas: lojas as never, selecionarLoja: trocarDeLoja });
};
const abrir = async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  renderWithProvider(
    <QueryClientProvider client={qc}>
      <Menu />
    </QueryClientProvider>
  );
  await act(async () => undefined);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockPendente = false;
  buscar.mockResolvedValue({ data: [] });
  sair.mockResolvedValue(undefined);
  (sentryLigado as jest.Mock).mockReturnValue(false);
  useAuthStore.setState({ isAuthenticated: true, logout: sair });
  comLojas(1);
});
afterAll(() => {
  useEstablishmentStore.setState(lojaInicial, true);
  useAuthStore.setState(contaInicial, true);
});

describe("Menu do proprietário", () => {
  const LOJA = { establishmentId: "l1" };
  it.each([
    ["Profissionais", { pathname: "/(owner)/add-professional", params: LOJA }],
    ["Atendimentos", "/(owner)/attendances"],
    ["Relatórios", "/(owner)/reports"],
    ["Dados do estabelecimento", { pathname: "/(owner)/establishment-data", params: LOJA }],
    ["Dados pessoais", { pathname: "/(professional)/settings-account", params: { from: "owner" } }],
    ["Promoções", "/(owner)/promocoes?from=owner"],
    ["Chave Pix (alternativa)", "/(owner)/pix"],
    ["Aparência", { pathname: "/(owner)/aparencia", params: { from: "owner" } }],
    ["Versão do app", { pathname: "/(owner)/sistema", params: { from: "owner" } }],
  ])("%s abre a tela certa", async (item, destino) => {
    await abrir();
    fireEvent.press(screen.getByLabelText(item));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith(destino);
  });

  it("sem loja carregada: some o que depende dela", async () => {
    comLojas(0);
    await abrir();
    for (const item of ["Profissionais", "Dados do estabelecimento", "Adicionar outra loja"]) {
      expect(screen.queryByLabelText(item)).toBeNull();
    }
    expect(screen.getByLabelText("Atendimentos")).toBeTruthy();
    expect(buscar).not.toHaveBeenCalled();
  });

  it("com uma loja só, não há troca; com duas, tocar na outra troca", async () => {
    await abrir();
    expect(screen.getByText("LOJA")).toBeTruthy();
    expect(screen.queryByLabelText("Loja 1")).toBeNull();
    screen.unmount();
    comLojas(2);
    await abrir();
    expect(screen.getByText("SUAS LOJAS")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Loja 2"));
    expect(trocarDeLoja).toHaveBeenCalledWith("l2");
  });

  it("Adicionar outra loja confere o vínculo antes, e some com cinco lojas", async () => {
    await abrir();
    fireEvent.press(screen.getByLabelText("Adicionar outra loja"));
    const [abrirCadastro, irParaVinculo] = (abrirCadastroDaLoja as jest.Mock).mock.calls[0];
    expect(router.push).not.toHaveBeenCalled();
    abrirCadastro();
    expect(router.push).toHaveBeenLastCalledWith("/(owner)/nova-loja");
    irParaVinculo();
    expect(router.push).toHaveBeenLastCalledWith("/(professional)/settings-vinculo");
    screen.unmount();
    comLojas(5);
    await abrir();
    expect(screen.queryByLabelText("Adicionar outra loja")).toBeNull();
  });

  it("solicitações de vínculo paradas viram número em Profissionais", async () => {
    buscar.mockResolvedValue({
      data: [
        { type: "REQUEST", status: "PENDING" },
        { type: "REQUEST", status: "PENDING" },
        { type: "REQUEST", status: "ACCEPTED" },
        { type: "INVITE", status: "PENDING" },
      ],
    });
    await abrir();
    const numero = await screen.findByTestId("menu-badge-profissionais");
    expect(within(numero).getByText("2")).toBeTruthy();
    expect(buscar).toHaveBeenCalledWith("/establishment/l1/affiliations");
  });

  it("cadastro incompleto acende o ponto em Dados do estabelecimento", async () => {
    await abrir();
    expect(screen.queryByTestId("menu-dot-dados-do-estabelecimento")).toBeNull();
    screen.unmount();
    mockPendente = true;
    await abrir();
    expect(screen.getByTestId("menu-dot-dados-do-estabelecimento")).toBeTruthy();
  });

  it("Suporte, Dicas e Termos abrem sem sair do Menu", async () => {
    await abrir();
    fireEvent.press(screen.getByLabelText("Suporte"));
    expect(abrirSuporte).toHaveBeenCalledWith("dono");
    fireEvent.press(screen.getByLabelText("Dicas do Vupth"));
    expect(await screen.findByTestId("dicas-do-vupth")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Termos e Privacidade"));
    expect(await screen.findByTestId("termos-no-app")).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("Reportar problema só aparece com o Sentry ligado", async () => {
    await abrir();
    expect(screen.queryByLabelText("Reportar problema")).toBeNull();
    screen.unmount();
    (sentryLigado as jest.Mock).mockReturnValue(true);
    await abrir();
    fireEvent.press(screen.getByLabelText("Reportar problema"));
    expect(await screen.findByTestId("reportar-enviar")).toBeTruthy();
  });

  it("Sair da conta pergunta antes: cancelar fica, confirmar sai e volta à entrada", async () => {
    perguntar.mockResolvedValueOnce(false);
    await abrir();
    fireEvent.press(screen.getByText("Sair da conta"));
    await act(async () => undefined);
    expect(sair).not.toHaveBeenCalled();
    perguntar.mockResolvedValueOnce(true);
    fireEvent.press(screen.getByText("Sair da conta"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(auth)"));
    expect(sair).toHaveBeenCalledTimes(1);
  });
});
