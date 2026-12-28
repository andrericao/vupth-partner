import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import PassarPosseScreen from "../../app/(owner)/(tabs)/passar-posse";
import { api } from "@lib/api";
import { useAuthStore } from "@store/auth.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";
import { sumiu } from "../test-utils/sumiu";

// faltas-de-teste-da-varredura (DEC-481): pedir e cancelar a posse pela tela, também quando falha.
jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m, aoContaDesativada: jest.fn(),
}));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const { get, post, delete: apagar } = api as unknown as Record<"get" | "post" | "delete", jest.Mock>;
const ROTA = "/establishment/e1/ownership-transfer";
const EQUIPE = "/establishment/e1/professionals";
// Ana ainda nao tem servico: a rota da fila a esconderia (etapa 13, 28/12).
const equipe = [
  { id: "dono", name: "Eu", has_service: true },
  { id: "p1", name: "Ana", has_service: false },
  { id: "p2", name: "Beto", has_service: true },
];
const lerEquipe = jest.fn();
const lerPedido = jest.fn();
const semPedido = { response: { status: 404 } };
const doServidor = (code: string) => ({ response: { status: 409, data: { code } } });
const pedido = { id: "t1", status: "PENDING", professional_id: "p1", professional_name: "Ana", created_at: "2026-12-24" };
const iniciais = [useAuthStore.getState(), useEstablishmentStore.getState()] as const;

const abrir = async () => {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  renderWithProvider(
    <QueryClientProvider client={cliente}>
      <PassarPosseScreen />
    </QueryClientProvider>
  );
  await waitFor(() => expect(get).toHaveBeenCalledWith(ROTA));
};

beforeEach(() => {
  [get, post, apagar, lerEquipe, lerPedido].forEach((f) => f.mockReset());
  lerEquipe.mockResolvedValue({ data: equipe });
  get.mockImplementation((url: string) => {
    if (url === EQUIPE) return lerEquipe();
    if (url === ROTA) return lerPedido();
    throw new Error(`rota inesperada: ${url}`);
  });
  useAuthStore.setState({ user: { id: "dono" } as never });
  useEstablishmentStore.setState({ establishment: { id: "e1" } as never });
});

afterAll(() => {
  useAuthStore.setState(iniciais[0], true);
  useEstablishmentStore.setState(iniciais[1], true);
});

describe("Passar a posse", () => {
  it("mostra a equipe, sem o próprio dono; o pedido feito toma o lugar da lista", async () => {
    lerPedido.mockRejectedValueOnce(semPedido).mockResolvedValueOnce({ data: pedido });
    post.mockResolvedValue({ data: { id: "t1", status: "PENDING" } });
    await abrir();
    fireEvent.press(await screen.findByText("Ana"));
    expect(screen.queryByText("Eu")).toBeNull();
    expect(await screen.findByText("Esperando Ana aceitar a posse da loja.")).toBeTruthy();
    expect(post).toHaveBeenCalledWith(ROTA, { professionalId: "p1" });
    expect(screen.queryByText("Beto")).toBeNull();
    expect(screen.queryByTestId("posse-erro")).toBeNull();
  });

  it.each([
    ["TRANSFER_TARGET_NOT_IN_TEAM", /só quem está na equipe pode receber a posse/],
    ["TRANSFER_ALREADY_PENDING", /Já há um pedido pendente/],
    ["OUTRO", "Não foi possível concluir. Tente de novo."],
  ])("pedido recusado (%s): diz por quê, e a lista segue para tentar de novo", async (code, texto) => {
    lerPedido.mockRejectedValue(semPedido);
    post.mockRejectedValueOnce(doServidor(code)).mockResolvedValueOnce({ data: {} });
    await abrir();
    fireEvent.press(await screen.findByText("Beto"));
    expect(await screen.findByText(texto)).toBeTruthy();
    expect(screen.queryByTestId("posse-pendente")).toBeNull();
    fireEvent.press(screen.getByText("Ana"));
    await sumiu(() => screen.queryByTestId("posse-erro"));
    expect(post).toHaveBeenLastCalledWith(ROTA, { professionalId: "p1" });
  });

  it("cancelar que falha mantém o pedido na tela; na segunda vez, a lista volta", async () => {
    lerPedido.mockResolvedValue({ data: pedido });
    apagar.mockRejectedValueOnce(new Error("sem rede")).mockResolvedValueOnce({});
    await abrir();
    fireEvent.press(await screen.findByText("Cancelar pedido"));
    expect(await screen.findByTestId("posse-erro")).toBeTruthy();
    expect(screen.getByTestId("posse-pendente")).toBeTruthy();
    fireEvent.press(screen.getByText("Cancelar pedido"));
    expect(await screen.findByText("Beto")).toBeTruthy();
    expect(apagar).toHaveBeenCalledTimes(2);
    expect(apagar).toHaveBeenCalledWith("/ownership-transfers/t1");
  });

  it("se não conseguir ler o pedido atual, avisa", async () => {
    lerPedido.mockRejectedValue(new Error("sem rede"));
    await abrir();
    expect(await screen.findByText("Não foi possível concluir. Tente de novo.")).toBeTruthy();
  });

  it("a equipe que não carrega avisa e tenta de novo, sem mandar vincular alguém", async () => {
    lerPedido.mockRejectedValue(semPedido);
    lerEquipe.mockRejectedValue(new Error("sem rede"));
    await abrir();
    expect(await screen.findByText("Não foi possível carregar a equipe.")).toBeTruthy();
    expect(screen.queryByText(/Vincule um profissional/)).toBeNull();
    lerEquipe.mockResolvedValue({ data: equipe });
    fireEvent.press(screen.getByText("Tentar de novo"));
    expect(await screen.findByText("Ana")).toBeTruthy();
    await sumiu(() => screen.queryByTestId("posse-equipe-erro"));
  });

  it("só o dono na loja: diz para vincular alguém antes", async () => {
    lerPedido.mockRejectedValue(semPedido);
    lerEquipe.mockResolvedValue({ data: [equipe[0]] });
    await abrir();
    expect(await screen.findByText(/Vincule um profissional/)).toBeTruthy();
  });
});
