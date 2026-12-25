import { Alert } from "react-native";
import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router } from "expo-router";

import AgendadosScreen from "../../app/(professional)/agendados";
import EstablishmentHoursScreen from "../../app/(owner)/(tabs)/establishment-hours";
import { api } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { cancelarHorario } from "@lib/marcarHorario";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";
import { sumiu } from "../test-utils/sumiu";

// faltas-de-teste-da-varredura (DEC-481): Agendados e Horário da loja, com as stores de verdade.
jest.mock("expo-router", () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
}));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn() }));
jest.mock("@lib/marcarHorario", () => ({ cancelarHorario: jest.fn() }));
jest.setTimeout(20000);
// Com o PC ocupado, reler a lista depois do cancelamento passou de 1 s (medido: 1,3 s), o limite padrao.
configure({ asyncUtilTimeout: 8000 });

const get = api.get as jest.Mock;
const patch = api.patch as jest.Mock;
const cancelar = cancelarHorario as jest.Mock;
const perguntar = confirmar as jest.Mock;
const profInicial = useProfessionalStore.getState();
const lojaInicial = useEstablishmentStore.getState();
let alerta: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  useProfessionalStore.setState({ professional: { id: "p1" } as never });
  useEstablishmentStore.setState({ establishment: { id: "e1", name: "Barbearia Um" } as never });
});

afterAll(() => {
  useProfessionalStore.setState(profInicial, true);
  useEstablishmentStore.setState(lojaInicial, true);
});

describe("Agendados", () => {
  const amanha = new Date();
  amanha.setDate(amanha.getDate() + 1);
  amanha.setHours(12, 0, 0, 0);
  const item = (id: string, clientName: string, booked: boolean) => ({
    id,
    clientName,
    services: [{ customName: "Corte" }],
    totalValue: 32.9,
    estimatedStartTime: amanha.toISOString(),
    booked_by_professional: booked,
  });
  let marcados: unknown[];

  const abrir = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    return renderWithProvider(
      <QueryClientProvider client={qc}>
        <AgendadosScreen />
      </QueryClientProvider>
    );
  };

  beforeEach(() => {
    marcados = [item("a1", "Bia", true), item("a2", "Caio", false)];
    get.mockImplementation(async (url: string) =>
      url === "/attendances" ? { data: { items: [] } } : { data: { intentions: marcados } }
    );
    cancelar.mockResolvedValue(undefined);
  });

  it("lista vazia diz que não há agendamento", async () => {
    marcados = [];
    abrir();
    expect(await screen.findByTestId("agendados-vazio")).toBeTruthy();
  });

  it("a lista que não carrega não diz que está vazia", async () => {
    get.mockRejectedValue(new Error("sem rede"));
    abrir();
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("agendados-vazio")).toBeNull();
  });

  it("só o que o profissional marcou pode ser cancelado aqui; confirmado, some da lista", async () => {
    perguntar.mockResolvedValue(true);
    abrir();
    expect(await screen.findByText("12:00 · Bia")).toBeTruthy();
    expect(screen.getByText("12:00 · Caio")).toBeTruthy();
    expect(screen.getAllByTestId("agendado-cancelar")).toHaveLength(1);
    cancelar.mockImplementation(async () => {
      marcados = marcados.slice(1);
    });
    fireEvent.press(screen.getByTestId("agendado-cancelar"));
    await sumiu(() => screen.queryByText("12:00 · Bia"));
    expect(cancelar.mock.calls).toEqual([["a1"]]);
    expect(screen.getByText("12:00 · Caio")).toBeTruthy();
  });

  it("“Voltar” na pergunta não cancela nada", async () => {
    perguntar.mockResolvedValue(false);
    abrir();
    fireEvent.press(await screen.findByTestId("agendado-cancelar"));
    await waitFor(() => expect(perguntar).toHaveBeenCalledTimes(1));
    expect(cancelar).not.toHaveBeenCalled();
  });

  it("o servidor recusa o cancelamento: avisa, e o cliente continua na lista", async () => {
    perguntar.mockResolvedValue(true);
    cancelar.mockRejectedValue(new Error("409"));
    abrir();
    fireEvent.press(await screen.findByTestId("agendado-cancelar"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível cancelar o horário."));
    expect(screen.getByText("12:00 · Bia")).toBeTruthy();
  });
});

describe("Horário da loja", () => {
  it("a semana que não carrega avisa, e “Tentar de novo” busca outra vez", async () => {
    get.mockRejectedValue(new Error("sem rede"));
    renderWithProvider(<EstablishmentHoursScreen />);
    fireEvent.press(await screen.findByText("Tentar de novo"));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(get).toHaveBeenLastCalledWith("/establishment/e1/hours");
    expect(await screen.findByText("Não foi possível carregar o horário.")).toBeTruthy();
  });

  // Servidor sem a rota da semana (404): o formulário de um horário só.
  const abrirHorarioUnico = async () => {
    get.mockImplementation((url: string) =>
      url.endsWith("/hours")
        ? Promise.reject({ response: { status: 404 } })
        : Promise.resolve({ data: { id: "e1", name: "Barbearia Um", opening_time: "09:00:00", closing_time: "18:00:00" } })
    );
    renderWithProvider(<EstablishmentHoursScreen />);
    await screen.findByDisplayValue("09:00");
  };

  it("salvar que falha avisa e não sai da tela", async () => {
    patch.mockRejectedValue(new Error("500"));
    await abrirHorarioUnico();
    fireEvent.changeText(screen.getByDisplayValue("18:00"), "1900");
    fireEvent.press(screen.getByText("Salvar"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível salvar o horário."));
    expect(patch.mock.calls[0][0]).toBe("/establishment/e1/general-infos");
    expect(router.navigate).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("19:00")).toBeTruthy();
  });

  it("horário incompleto não vai ao servidor", async () => {
    await abrirHorarioUnico();
    fireEvent.changeText(screen.getByDisplayValue("18:00"), "18");
    fireEvent.press(screen.getByText("Salvar"));
    expect(alerta).toHaveBeenCalledWith("Horário inválido", expect.any(String));
    expect(patch).not.toHaveBeenCalled();
  });
});
