import { Alert } from "react-native";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import MyServicesScreen from "../../app/(professional)/my-services";
import { api } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { formatarReais } from "@lib/dinheiro";
import { useAuthStore } from "@store/auth.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";
import { sumiu } from "../test-utils/sumiu";

// faltas-de-teste-da-varredura (DEC-481): Meus serviços. A store é a de verdade; só a rede é falsa,
// para conferir que o preço MOSTRADO é o ENVIADO.
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: jest.fn(),
}));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn() }));
jest.mock("@hooks/useLimparAoSair", () => ({ useLimparAoSair: jest.fn() }));

const rede = api as unknown as Record<"get" | "post" | "patch" | "delete", jest.Mock>;
const perguntar = confirmar as jest.Mock;
const fetchMyServices = jest.fn(async () => undefined);
const CORTE = {
  id: "s1",
  serviceItemType: "HAIRCUT",
  customName: "Corte da casa",
  estimatedMinutes: 40,
  price: 31.9,
  base_price: 30,
  pro_receives: 29.1,
};
const inicial = useProfessionalStore.getState();
let minimo: number | null;
let chaves: string[];
let alerta: jest.SpyInstance;

const abrir = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return renderWithProvider(
    <QueryClientProvider client={qc}>
      <MyServicesScreen />
    </QueryClientProvider>
  );
};
const mostrado = () => screen.getByTestId("previa-cliente-paga").props.children;
const preencherNovo = (nome: string, preco: string, minutos = "30") => {
  fireEvent.press(screen.getByText("Adicionar serviço"));
  fireEvent.changeText(screen.getByTestId("service-name"), nome);
  fireEvent.changeText(screen.getByTestId("service-price"), preco);
  fireEvent.changeText(screen.getByTestId("service-minutes"), minutos);
};
const salvarNovo = () => fireEvent.press(screen.getByText("Adicionar serviço"));

beforeEach(() => {
  jest.clearAllMocks();
  minimo = null;
  chaves = [];
  useAuthStore.setState({ isAuthenticated: true } as never);
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  rede.get.mockImplementation(async (url: string) =>
    url === "/settings/service-min-price"
      ? { data: { min_price: minimo } }
      : { data: url === "/features/me" ? { enabled: chaves } : {} }
  );
  for (const m of ["post", "patch", "delete"] as const) rede[m].mockResolvedValue({ data: {} });
  useProfessionalStore.setState(
    {
      ...inicial,
      professional: { id: "p1", name: "Ana", specialty: "BARBER", establishment_id: "e1" } as never,
      myServices: [CORTE] as never,
      fetchMyServices,
    },
    true
  );
});

afterAll(() => useProfessionalStore.setState(inicial, true));

// A primeira montagem do arquivo passa dos 5 s com o PC carregado.
jest.setTimeout(20000);

describe("Meus serviços: novo serviço", () => {
  it.each([
    ["Cliente paga tudo", 32.9, 30],
    ["Metade cada", 31.9, 29.1],
    ["Eu pago tudo", 30.9, 28.2],
  ])("%s: o preço mostrado é o enviado", async (opcao, price, pro_receives) => {
    abrir();
    preencherNovo("Corte novo", "3000", "45");
    fireEvent.press(screen.getByText(opcao));
    expect(mostrado()).toBe(formatarReais(price));
    salvarNovo();
    await waitFor(() => expect(rede.post).toHaveBeenCalledTimes(1));
    expect(rede.post).toHaveBeenCalledWith(
      "/professional-queue/p1/add-service-items",
      expect.objectContaining({ customName: "Corte novo", estimatedMinutes: 45, price, pro_receives, base_price: 30 })
    );
    await sumiu(() => screen.queryByTestId("service-price"));
  });

  it("recusado pelo servidor: avisa, e o que foi digitado fica", async () => {
    rede.post.mockRejectedValue(new Error("422"));
    abrir();
    preencherNovo("Corte novo", "3000");
    salvarNovo();
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível adicionar o serviço."));
    expect(screen.getByTestId("service-name").props.value).toBe("Corte novo");
    expect(mostrado()).toBe(formatarReais(32.9));
  });

  it.each([
    ["nome vazio", "", "3000", "30", "Faltou preencher"],
    ["preço vazio", "Corte", "", "30", "Faltou preencher"],
    ["tempo fora de 5 a 480", "Corte", "3000", "4", "Tempo inválido"],
  ])("%s: não envia", async (_caso, nome, preco, minutos, titulo) => {
    abrir();
    preencherNovo(nome, preco, minutos);
    salvarNovo();
    await waitFor(() => expect(alerta).toHaveBeenCalledWith(titulo, expect.any(String)));
    expect(rede.post).not.toHaveBeenCalled();
  });

  it.each([
    [false, 0],
    [true, 1],
  ])("valor no mínimo, resposta %s: %i envio", async (resposta, envios) => {
    minimo = 5;
    perguntar.mockResolvedValue(resposta);
    abrir();
    preencherNovo("Barba", "500");
    salvarNovo();
    await waitFor(() => expect(perguntar).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(rede.post).toHaveBeenCalledTimes(envios));
  });
});

describe("Meus serviços: editar e remover", () => {
  it("abre com o digitado e a opção gravados, e salva preço, divisão e tempo juntos", async () => {
    abrir();
    fireEvent.press(screen.getByText("Editar"));
    expect(mostrado()).toBe(formatarReais(31.9));
    fireEvent.changeText(screen.getByTestId("edit-service-minutes"), "50");
    fireEvent.press(screen.getByText("Salvar"));
    await waitFor(() =>
      expect(rede.patch).toHaveBeenCalledWith("/professional-queue/p1/service-items/s1", {
        customName: "Corte da casa",
        estimatedMinutes: 50,
        price: 31.9,
        pro_receives: 29.1,
        base_price: 30,
      })
    );
    await sumiu(() => screen.queryByTestId("edit-service-price"));
  });

  it("edição recusada: avisa e continua aberta", async () => {
    rede.patch.mockRejectedValue(new Error("422"));
    abrir();
    fireEvent.press(screen.getByText("Editar"));
    fireEvent.press(screen.getByText("Salvar"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível salvar o serviço."));
    expect(screen.getByTestId("edit-service-price")).toBeTruthy();
  });

  it.each([
    [false, 0],
    [true, 1],
  ])("remover, resposta %s: %i chamada", async (resposta, chamadas) => {
    perguntar.mockResolvedValue(resposta);
    abrir();
    fireEvent.press(screen.getByText("Remover"));
    await waitFor(() => expect(perguntar).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(rede.delete).toHaveBeenCalledTimes(chamadas));
    if (chamadas) expect(rede.delete).toHaveBeenCalledWith("/professional-queue/p1/service-items/s1");
  });

  it("remoção recusada: avisa e o serviço segue na lista", async () => {
    perguntar.mockResolvedValue(true);
    rede.delete.mockRejectedValue(new Error("409"));
    abrir();
    fireEvent.press(screen.getByText("Remover"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível remover o serviço."));
    expect(screen.getByText("Corte da casa")).toBeTruthy();
  });
});

describe("Meus serviços: deixar agindo (DEC-539, mockup aprovado)", () => {
  const PINTURA = { ...CORTE, customName: "Pintura", estimatedMinutes: 60, application_minutes: 15, finishing_minutes: 15 };

  it("chave desligada: um tempo só, e nada do tempo agindo aparece nem é enviado", async () => {
    useProfessionalStore.setState({ myServices: [PINTURA] as never });
    abrir();
    fireEvent.press(screen.getByText("Editar"));
    expect(screen.queryByText("Precisa de tempo para ação?")).toBeNull();
    fireEvent.press(screen.getByText("Salvar"));
    await waitFor(() => expect(rede.patch).toHaveBeenCalledTimes(1));
    expect(rede.patch.mock.calls[0][1]).toMatchObject({ estimatedMinutes: 60 });
    expect(Object.keys(rede.patch.mock.calls[0][1]).join()).not.toMatch(/application|finishing/);
  });

  it("serviço novo: diz o que falta, explica no “i”, mostra o total e envia os três tempos", async () => {
    chaves = ["deixar_agindo"];
    abrir();
    preencherNovo("Pintura", "12000");
    fireEvent(await screen.findByTestId("service-tem-agindo"), "valueChange", true);
    expect(screen.queryByTestId("service-minutes")).toBeNull();
    fireEvent.press(screen.getByTestId("service-info-do-tempo"));
    expect(screen.getByText(/^Tempo para ação é .* você pode atender outro cliente\. Exemplos: pintura, relaxamento, luzes\.$/)).toBeTruthy();
    fireEvent.press(screen.getByText("Entendi"));
    expect(screen.getByText("Informe quantos minutos leva a aplicação.")).toBeTruthy();
    salvarNovo();
    fireEvent.changeText(screen.getByTestId("service-aplicacao"), "15");
    expect(screen.getByText("Informe quantos minutos o produto fica agindo.")).toBeTruthy();
    fireEvent.changeText(screen.getByTestId("service-agindo"), "30");
    expect(screen.getByText("Total: 45 min. Ocupa você por 15 min.")).toBeTruthy();
    fireEvent.changeText(screen.getByTestId("service-acabamento"), "15");
    expect(screen.getByText("Total: 60 min. Ocupa você por 30 min.")).toBeTruthy();
    expect(rede.post).not.toHaveBeenCalled();
    salvarNovo();
    await waitFor(() => expect(rede.post).toHaveBeenCalledTimes(1));
    expect(rede.post.mock.calls[0][1]).toMatchObject({ estimatedMinutes: 60, application_minutes: 15, finishing_minutes: 15 });
  });

  it("editar: abre com os três tempos; desligado, volta a serviço comum", async () => {
    chaves = ["deixar_agindo"];
    useProfessionalStore.setState({ myServices: [PINTURA] as never });
    abrir();
    await waitFor(() => expect(rede.get).toHaveBeenCalledWith("/features/me"));
    await waitFor(() => {
      const cancelar = screen.queryByText("Cancelar");
      if (cancelar) fireEvent.press(cancelar);
      fireEvent.press(screen.getByText("Editar"));
      expect(screen.getByTestId("edit-service-aplicacao").props.value).toBe("15");
    });
    expect(screen.getByTestId("edit-service-agindo").props.value).toBe("30");
    expect(screen.getByTestId("edit-service-acabamento").props.value).toBe("15");
    fireEvent(screen.getByTestId("edit-service-tem-agindo"), "valueChange", false);
    fireEvent.press(screen.getByText("Salvar"));
    await waitFor(() => expect(rede.patch).toHaveBeenCalledTimes(1));
    expect(rede.patch.mock.calls[0][1]).toMatchObject({ estimatedMinutes: 60, clear_application_minutes: true });
  });
});
