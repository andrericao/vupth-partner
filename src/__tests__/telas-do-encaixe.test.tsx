import { act, configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router } from "expo-router";

import EncaixeScreen from "../../app/(professional)/encaixe";
import EncaixesScreen from "../../app/(professional)/encaixes";
import { api } from "@lib/api";
import { buscarAgendaAberta } from "@lib/agendaAberta";
import { useAuthStore } from "@store/auth.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// recursos-sem-teste (DEC-592): as telas do encaixe, o pedido e a lista. As partes estao em Encaixe.test.tsx.
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: "f1" }),
}));
jest.mock("@hooks/useQueuePolling", () => ({
  useProfessionalsWithQueueQuery: () => ({ data: { open_status: "CLOSED", time_zone: "America/Sao_Paulo" } }),
}));
jest.mock("@lib/agendaAberta", () => ({ ...jest.requireActual("@lib/agendaAberta"), buscarAgendaAberta: jest.fn() }));
jest.mock("@lib/api", () => ({
  API_ENV: "test",
  api: { get: jest.fn(), put: jest.fn(), post: jest.fn(), patch: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));
jest.setTimeout(30000);
configure({ asyncUtilTimeout: 8000 });

const rede = api as unknown as Record<"get" | "put", jest.Mock>;
const iniciais = [useAuthStore.getState(), useProfessionalStore.getState()] as const;
const mudarStatus = jest.fn();
let chaves: string[];
let pedido: Record<string, unknown> | Error;
let lista: unknown[] | Error;

const PEDIDO = {
  id: "f1",
  status: "PENDING",
  ahead_count: 2,
  desired_time: "2026-12-26T18:10:00Z",
  current_extra: 20,
  last_offer_by: "CLIENT",
  created_at: "2026-12-26T17:00:00Z",
  client_name: "Bia",
};
const erro = (status?: number) => Object.assign(new Error("falhou"), { response: status ? { status } : undefined });
const dar = (x: unknown) => {
  if (x instanceof Error) throw x;
  return { data: x };
};
const abrir = (Tela: () => React.JSX.Element) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  renderWithProvider(
    <QueryClientProvider client={qc}>
      <Tela />
    </QueryClientProvider>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  chaves = ["encaixe"];
  pedido = PEDIDO;
  lista = [PEDIDO];
  rede.get.mockImplementation(async (url: string) => {
    if (url === "/features/me") return { data: { enabled: chaves } };
    if (url === "/attendances/fit-in-requests") return dar(lista);
    if (url === "/attendances/fit-in-requests/f1") return dar(pedido);
    throw erro(404);
  });
  rede.put.mockResolvedValue({ data: { ...PEDIDO, status: "ACCEPTED" } });
  mudarStatus.mockResolvedValue(undefined);
  (buscarAgendaAberta as jest.Mock).mockResolvedValue([]);
  useAuthStore.setState({ isAuthenticated: true });
  useProfessionalStore.setState({
    professional: { id: "p1", establishment_id: "e1", work_status: "WORKING" } as never,
    fetchMe: jest.fn(async () => undefined),
    updateMyStatus: mudarStatus,
  });
});
afterAll(() => {
  useAuthStore.setState(iniciais[0], true);
  useProfessionalStore.setState(iniciais[1], true);
});

describe("Pedido de encaixe", () => {
  it("aceito por quem já trabalha: responde e vai para a lista, sem mexer no status", async () => {
    abrir(EncaixeScreen);
    fireEvent.press(await screen.findByTestId("encaixe-aceitar"));
    await waitFor(() => expect(router.navigate).toHaveBeenCalledWith("/(professional)/encaixes"));
    expect(rede.put).toHaveBeenCalledWith("/attendances/fit-in-requests/f1/accept");
    expect(mudarStatus).not.toHaveBeenCalled();
  });

  it("aceito por quem estava Fora: começa a trabalhar depois do aceite (DEC-587)", async () => {
    useProfessionalStore.setState({ professional: { id: "p1", establishment_id: "e1", work_status: "OFF" } as never });
    abrir(EncaixeScreen);
    fireEvent.press(await screen.findByTestId("encaixe-aceitar"));
    await waitFor(() => expect(mudarStatus).toHaveBeenCalledWith("WORKING"));
    expect(rede.put.mock.invocationCallOrder[0]).toBeLessThan(mudarStatus.mock.invocationCallOrder[0]);
  });

  it("já respondido: diz isso e não oferece Aceitar", async () => {
    pedido = { ...PEDIDO, status: "DECLINED" };
    abrir(EncaixeScreen);
    expect(await screen.findByTestId("encaixe-ja-respondido")).toBeTruthy();
    expect(screen.queryByTestId("encaixe-aceitar")).toBeNull();
  });

  it("não existe mais: diz que não encontrou", async () => {
    pedido = erro(404);
    abrir(EncaixeScreen);
    await waitFor(() => expect(rede.get).toHaveBeenCalledWith("/attendances/fit-in-requests/f1"));
    expect(await screen.findByText("Pedido não encontrado")).toBeTruthy();
    expect(screen.queryByTestId("encaixe-nao-carregou")).toBeNull();
  });

  it("sem rede: diz que não carregou, e não que o pedido sumiu", async () => {
    pedido = erro();
    abrir(EncaixeScreen);
    expect(await screen.findByTestId("encaixe-nao-carregou")).toBeTruthy();
    expect(screen.queryByText("Pedido não encontrado")).toBeNull();
  });
});

describe("Lista de encaixes", () => {
  it("o toque abre o pedido", async () => {
    abrir(EncaixesScreen);
    fireEvent.press(await screen.findByTestId("encaixe-item-f1"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/(professional)/encaixe", params: { id: "f1" } });
  });

  it("vazia só quando o servidor disse que não há", async () => {
    lista = [];
    abrir(EncaixesScreen);
    expect(await screen.findByTestId("encaixes-vazio")).toBeTruthy();
  });

  it("sem rede: avisa que não carregou", async () => {
    lista = erro();
    abrir(EncaixesScreen);
    expect(await screen.findByTestId("encaixes-erro")).toBeTruthy();
    expect(screen.queryByTestId("encaixes-vazio")).toBeNull();
  });

  it("com o recurso desligado, não consulta os pedidos", async () => {
    chaves = [];
    abrir(EncaixesScreen);
    await waitFor(() => expect(rede.get).toHaveBeenCalledWith("/features/me"));
    await act(async () => undefined);
    expect(rede.get).not.toHaveBeenCalledWith("/attendances/fit-in-requests");
  });
});
