import { act, configure, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import OwnerReportsScreen from "../../app/(owner)/(tabs)/reports";
import { api } from "@lib/api";
import { formatarReais } from "@lib/dinheiro";
import { abrirSuporte } from "@lib/suporte";
import { AVISO_DO_TETO } from "@lib/tetoDeBusca";
import { useEstablishmentStore } from "@store/establishment.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// recursos-sem-teste (DEC-592): Todas as lojas, o dinheiro do dono com mais de uma loja, dentro da tela.
jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));
jest.mock("@hooks/useQueuePolling", () => ({
  useQueuePolling: () => ({ data: { total_in_queue: 0, available_professionals: 0, professionals: [] }, refetch: jest.fn() }),
}));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m, aoContaDesativada: jest.fn(),
}));
jest.mock("@lib/suporte", () => ({ abrirSuporte: jest.fn() }));
jest.setTimeout(30000);
configure({ asyncUtilTimeout: 8000 });

const get = api.get as jest.Mock;
const inicial = useEstablishmentStore.getState();
const resumo = (gross_revenue: number, over: object = {}) => ({
  finished: 2, cancelled: 1, gross_revenue, professionals_net: 0, gateway_fee: 0, app_fee: 0, ...over,
});
const TODAS = {
  total: resumo(300.5, { finished: 6, professionals_net: 240.4 }),
  stores: [
    { id: "e1", name: "Barbearia Um", summary: resumo(200.5) },
    { id: "e2", name: "Barbearia Dois", summary: resumo(100) },
  ],
  series: [
    { from: "2026-12-25", summary: resumo(120.5) },
    { from: "2026-12-26", summary: resumo(180) },
  ],
};
let lojas: (caminho: URLSearchParams) => Promise<unknown>;
/** Os pedidos do bloco, do primeiro ao ultimo. */
const pedidos = () =>
  get.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith("/owner/me/reports?")).map((u) => new URLSearchParams(u.split("?")[1]));

beforeEach(() => {
  jest.clearAllMocks();
  lojas = async () => ({ data: TODAS });
  get.mockImplementation(async (url: string) => {
    if (url.startsWith("/owner/me/reports?")) return lojas(new URLSearchParams(url.split("?")[1]));
    if (url.endsWith("/reports")) return { data: { totalRevenue: 0, totalAttendances: 0, professionals: [] } };
    throw new Error("404");
  });
  useEstablishmentStore.setState({
    establishment: { id: "e1", name: "Barbearia Um" } as never,
    lojas: [{ id: "e1", name: "Barbearia Um" }, { id: "e2", name: "Barbearia Dois" }] as never,
  });
});
afterAll(() => useEstablishmentStore.setState(inicial, true));

const abrir = () =>
  renderWithProvider(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <OwnerReportsScreen />
    </QueryClientProvider>
  );
const bloco = () => within(screen.getByTestId("relatorio-das-lojas"));

it("com uma loja só, o bloco não aparece nem pede nada", async () => {
  useEstablishmentStore.setState({ lojas: [{ id: "e1", name: "Barbearia Um" }] as never });
  abrir();
  await act(async () => undefined);
  expect(screen.queryByTestId("relatorio-das-lojas")).toBeNull();
  expect(pedidos()).toHaveLength(0);
});

it("mostra o total, cada loja e cada dia, com os valores do servidor", async () => {
  abrir();
  expect(await bloco().findByText(formatarReais(300.5))).toBeTruthy();
  for (const v of [240.4, 200.5, 100, 120.5, 180]) expect(bloco().getByText(formatarReais(v))).toBeTruthy();
  expect(bloco().getByText("25/12")).toBeTruthy();
  expect(pedidos()[0].has("establishmentId")).toBe(false);
});

it("escolher uma loja pede só ela e esconde a lista por loja", async () => {
  abrir();
  expect(await bloco().findByText("Por loja")).toBeTruthy();
  lojas = async () => ({ data: { ...TODAS, total: resumo(100) } });
  fireEvent.press(bloco().getAllByText("Barbearia Dois")[0]);
  expect(await bloco().findByText(formatarReais(100))).toBeTruthy();
  expect(pedidos().at(-1)?.get("establishmentId")).toBe("e2");
  expect(bloco().queryByText("Por loja")).toBeNull();
});

it("enquanto carrega, mostra que está carregando", async () => {
  let responder: (r: unknown) => void = () => undefined;
  lojas = () => new Promise((ok) => (responder = ok));
  abrir();
  expect(await screen.findByTestId("relatorio-das-lojas-carregando")).toBeTruthy();
  await act(async () => responder({ data: TODAS }));
  expect(await bloco().findByText(formatarReais(300.5))).toBeTruthy();
  expect(screen.queryByTestId("relatorio-das-lojas-carregando")).toBeNull();
});

it("puxar a tela atualiza o bloco; se falhou antes, ele carrega", async () => {
  lojas = async () => Promise.reject(new Error("sem rede"));
  abrir();
  expect(await bloco().findByText("Não foi possível carregar o relatório.")).toBeTruthy();
  const puxar = () => act(async () => screen.getByTestId("relatorios-do-dono").props.refreshControl.props.onRefresh());
  lojas = async () => ({ data: TODAS });
  await puxar();
  expect(await bloco().findByText(formatarReais(300.5))).toBeTruthy();
  expect(bloco().queryByText("Não foi possível carregar o relatório.")).toBeNull();
  lojas = async () => ({ data: { ...TODAS, total: resumo(999) } });
  await puxar();
  expect(await bloco().findByText(formatarReais(999))).toBeTruthy();
});

describe("período personalizado", () => {
  const datas = (de: string, ate: string) => {
    fireEvent.press(bloco().getByText("Personalizado"));
    fireEvent.changeText(bloco().getByLabelText("Data inicial"), de);
    fireEvent.changeText(bloco().getByLabelText("Data final"), ate);
  };

  it("com as duas datas certas, pede exatamente esse intervalo", async () => {
    abrir();
    datas("01/11/2026", "30/11/2026");
    await waitFor(() => expect(pedidos().at(-1)?.get("dateFrom")).toBe("2026-11-01"));
    expect(pedidos().at(-1)?.get("dateTo")).toBe("2026-11-30");
  });

  it("invertido ou acima de 12 meses: explica e não pede", async () => {
    abrir();
    await bloco().findByText(formatarReais(300.5));
    const antes = pedidos().length;
    datas("30/11/2026", "01/11/2026");
    expect(bloco().getByText("Digite as duas datas, a inicial antes da final.")).toBeTruthy();
    datas("01/01/2025", "01/11/2026");
    fireEvent.press(bloco().getByText(AVISO_DO_TETO));
    expect(abrirSuporte).toHaveBeenCalledWith("dono");
    expect(pedidos()).toHaveLength(antes);
  });
});
