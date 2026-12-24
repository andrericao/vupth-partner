import { Alert } from "react-native";
import { act, configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import FindEstablishmentScreen from "../../app/(professional)/find-establishment";
import EstablishmentDetailScreen from "../../app/(professional)/establishment-detail";
import { api } from "@lib/api";
import { avisar, confirmar } from "@lib/confirmar";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// faltas-de-teste-da-varredura (DEC-481): buscar loja vinculado, com pedido aberto, com convite e livre.
let mockFoco: (() => void) | undefined;
jest.mock("expo-router", () => ({
  router: { navigate: jest.fn(), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: "e1", name: "Rei do Corte", serviceType: "BARBER", openStatus: "OPEN", listPosition: "1" }),
  useFocusEffect: (f: () => void) => {
    const { useEffect } = jest.requireActual("react");
    mockFoco = f;
    useEffect(f, [f]);
  },
}));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn() }));
jest.mock("@lib/horariosApi", () => ({ buscarHorarios: jest.fn(async () => null) }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), post: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m, aoContaDesativada: jest.fn(),
}));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const { get, post } = api as unknown as Record<"get" | "post", jest.Mock>;
const cancelar = jest.fn();
const LOJA = { id: "e1", name: "Rei do Corte", serviceType: "BARBER", openStatus: "CLOSED" };
const pedido = { id: "a1", status: "PENDING", type: "REQUEST", establishmentName: "Loja Um" };
const iniciais = [useProfessionalStore.getState(), useEstablishmentStore.getState()] as const;
let alerta: jest.SpyInstance;
let vinculos: unknown[];
let lista: jest.Mock;

const abrir = (professional: unknown = { id: "p1" }) => {
  useProfessionalStore.setState({
    professional,
    fetchMe: jest.fn(async () => undefined),
    cancelAffiliation: cancelar,
  } as never);
  renderWithProvider(<FindEstablishmentScreen />);
};

beforeEach(() => {
  jest.clearAllMocks();
  vinculos = [];
  lista = jest.fn(async () => ({ data: [LOJA] }));
  get.mockReset().mockImplementation(async (rota: string) =>
    rota === "/professional/me/affiliations" ? { data: vinculos } : lista()
  );
  post.mockReset().mockResolvedValue({});
  cancelar.mockReset().mockResolvedValue(undefined);
  (confirmar as jest.Mock).mockResolvedValue(true);
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});

afterAll(() => {
  useProfessionalStore.setState(iniciais[0], true);
  useEstablishmentStore.setState(iniciais[1], true);
});

describe("Buscar estabelecimento", () => {
  it("livre: lista as lojas, também a fechada, e o toque abre o detalhe com a posição", async () => {
    abrir();
    fireEvent.press(await screen.findByText("Rei do Corte"));
    expect(screen.getByText("Fechado")).toBeTruthy();
    expect(router.push).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ id: "e1", listPosition: "1" }) })
    );
  });

  it("já vinculado: diz onde atende e não busca", async () => {
    abrir({ id: "p1", establishment_id: "e9", establishment_name: "Loja Nove" });
    expect(await screen.findByText("Você já está vinculado")).toBeTruthy();
    expect(screen.getByText(/Você atende em Loja Nove/)).toBeTruthy();
    expect(lista).not.toHaveBeenCalled();
  });

  it("com pedido aberto: cancelar que falha mantém o pedido; na segunda vez, a lista volta", async () => {
    vinculos = [pedido];
    cancelar.mockRejectedValueOnce(new Error("sem rede"));
    abrir();
    expect(await screen.findByText(/Você já solicitou vinculação a Loja Um/)).toBeTruthy();
    fireEvent.press(screen.getByText("Cancelar solicitação"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível cancelar a solicitação."));
    fireEvent.press(await screen.findByText("Cancelar solicitação"));
    expect(await screen.findByText("Rei do Corte")).toBeTruthy();
    expect(cancelar).toHaveBeenCalledTimes(2);
    expect(cancelar).toHaveBeenLastCalledWith("a1");
  });

  it("convite recebido não é pedido: a busca segue livre", async () => {
    vinculos = [{ ...pedido, type: "INVITATION" }];
    abrir();
    expect(await screen.findByText("Rei do Corte")).toBeTruthy();
    expect(screen.queryByText("Solicitação em andamento")).toBeNull();
  });

  it("lista que falha: ao voltar para a tela, tenta de novo; depois de carregada, não repete", async () => {
    lista.mockRejectedValueOnce(new Error("sem rede"));
    abrir();
    await waitFor(() => expect(lista).toHaveBeenCalledTimes(1));
    expect(await screen.findByPlaceholderText("Nome do estabelecimento")).toBeTruthy();
    await act(async () => mockFoco?.());
    expect(await screen.findByText("Rei do Corte")).toBeTruthy();
    await act(async () => mockFoco?.());
    expect(lista).toHaveBeenCalledTimes(2);
  });
});

describe("Detalhe da loja", () => {
  beforeEach(() => useEstablishmentStore.setState({ fetchEstablishmentById: jest.fn().mockRejectedValue(new Error("sem rede")) } as never));

  it("sem o detalhe, mostra o que veio da lista e deixa pedir", async () => {
    renderWithProvider(<EstablishmentDetailScreen />);
    await waitFor(() => expect(screen.getAllByText("Não informado")).toHaveLength(4));
    expect(screen.getAllByText("Rei do Corte").length).toBeGreaterThan(0);
    fireEvent.press(screen.getByText("Solicitar vinculação"));
    await waitFor(() => expect(router.navigate).toHaveBeenCalledWith("/(professional)/queue"));
    expect(post).toHaveBeenCalledWith("/professional/me/affiliations", { establishmentId: "e1" });
    expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Solicitação enviada" }));
  });

  it("pedido recusado pelo servidor: avisa e fica na tela", async () => {
    post.mockRejectedValue({ response: { status: 409 } });
    renderWithProvider(<EstablishmentDetailScreen />);
    fireEvent.press(screen.getByText("Solicitar vinculação"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível enviar a solicitação."));
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
