import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";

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
jest.mock("@hooks/useQueuePolling", () => ({
  useProfessionalsWithQueueQuery: () => ({
    data: { professionals: [{ id: "dono", name: "Eu" }, { id: "p1", name: "Ana" }, { id: "p2", name: "Beto" }] },
  }),
}));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const { get, post, delete: apagar } = api as unknown as Record<"get" | "post" | "delete", jest.Mock>;
const ROTA = "/establishment/e1/ownership-transfer";
const semPedido = { response: { status: 404 } };
const doServidor = (code: string) => ({ response: { status: 409, data: { code } } });
const pedido = { id: "t1", status: "PENDING", professional_id: "p1", professional_name: "Ana", created_at: "2026-12-24" };
const iniciais = [useAuthStore.getState(), useEstablishmentStore.getState()] as const;

const abrir = async () => {
  renderWithProvider(<PassarPosseScreen />);
  await waitFor(() => expect(get).toHaveBeenCalledWith(ROTA));
};

beforeEach(() => {
  [get, post, apagar].forEach((f) => f.mockReset());
  useAuthStore.setState({ user: { id: "dono" } as never });
  useEstablishmentStore.setState({ establishment: { id: "e1" } as never });
});

afterAll(() => {
  useAuthStore.setState(iniciais[0], true);
  useEstablishmentStore.setState(iniciais[1], true);
});

describe("Passar a posse", () => {
  it("mostra a equipe, sem o próprio dono; o pedido feito toma o lugar da lista", async () => {
    get.mockRejectedValueOnce(semPedido).mockResolvedValueOnce({ data: pedido });
    post.mockResolvedValue({ data: { id: "t1", status: "PENDING" } });
    await abrir();
    expect(screen.queryByText("Eu")).toBeNull();
    fireEvent.press(screen.getByText("Ana"));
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
    get.mockRejectedValue(semPedido);
    post.mockRejectedValueOnce(doServidor(code)).mockResolvedValueOnce({ data: {} });
    await abrir();
    fireEvent.press(screen.getByText("Beto"));
    expect(await screen.findByText(texto)).toBeTruthy();
    expect(screen.queryByTestId("posse-pendente")).toBeNull();
    fireEvent.press(screen.getByText("Ana"));
    await sumiu(() => screen.queryByTestId("posse-erro"));
    expect(post).toHaveBeenLastCalledWith(ROTA, { professionalId: "p1" });
  });

  it("cancelar que falha mantém o pedido na tela; na segunda vez, a lista volta", async () => {
    get.mockResolvedValue({ data: pedido });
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
    get.mockRejectedValue(new Error("sem rede"));
    await abrir();
    expect(await screen.findByText("Não foi possível concluir. Tente de novo.")).toBeTruthy();
  });
});
