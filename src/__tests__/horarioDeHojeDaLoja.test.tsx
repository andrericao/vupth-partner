import { fireEvent, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import HorarioDeHojeDaLojaScreen from "../../app/(owner)/(tabs)/horario-de-hoje";
import { antesDeTrabalhar } from "@lib/abrirHoje";
import { api } from "@lib/api";
import { avisar } from "@lib/confirmar";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// dono-define-o-dia (DEC-487).
jest.mock("expo-router", () => ({ router: { navigate: jest.fn(), push: jest.fn(), back: jest.fn() } }));
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useIsFocused: () => true,
}));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), post: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
}));
jest.mock("@lib/confirmar", () => ({ avisar: jest.fn(async () => undefined), confirmar: jest.fn() }));
const mockFetchMine = jest.fn(async () => undefined);
jest.mock("@store/establishment.store", () => ({
  useEstablishmentStore: (sel: (s: unknown) => unknown) =>
    sel({ establishment: { id: "e1" }, fetchMine: mockFetchMine }),
}));

const get = api.get as jest.Mock;
const post = api.post as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  get.mockResolvedValue({ data: { closed_today: true, last_hours: { opens: "18:00:00", closes: "02:00:00" } } });
});

// A primeira montagem do arquivo passa dos 5 s com o PC carregado.
jest.setTimeout(20000);

describe("Horário de hoje, pelo dono", () => {
  it("só o funcionamento; repete, define e diz quando a loja abre", async () => {
    post.mockResolvedValue({ data: { open_status: "CLOSED" } });
    const t = renderWithProvider(<HorarioDeHojeDaLojaScreen />);
    fireEvent.press(await t.findByText("Repetir 18:00 às 02:00"));
    expect(get).toHaveBeenCalledWith("/establishment/e1/hours/today");
    expect(t.queryByText("Almoço")).toBeNull();
    expect(t.queryByText("Jantar")).toBeNull();
    expect(t.getByText("Fecha amanhã, às 02:00.")).toBeTruthy();

    fireEvent.press(t.getByTestId("hoje-abrir"));
    await waitFor(() =>
      expect(avisar).toHaveBeenCalledWith({
        titulo: "Horário de hoje definido",
        mensagem: "A loja abre quando um profissional começar.",
      })
    );
    expect(post).toHaveBeenCalledWith("/establishment/e1/hours/today", { opens: "18:00", closes: "02:00" });
    expect(mockFetchMine).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith("/(owner)/dashboard");
  });

  it("recusado (o fechamento já passou): fica na tela com a mensagem", async () => {
    post.mockRejectedValue(new Error("422"));
    const t = renderWithProvider(<HorarioDeHojeDaLojaScreen />);
    fireEvent.press(await t.findByText("Repetir 18:00 às 02:00"));
    fireEvent.press(t.getByTestId("hoje-abrir"));
    expect(await t.findByText("Não foi possível definir o horário de hoje.")).toBeTruthy();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(avisar).not.toHaveBeenCalled();
  });

  it("depois do dono, o profissional começa: o dia não é mais fechado, e ele segue sem o aviso", async () => {
    get.mockResolvedValue({ data: { closed_today: false, last_hours: { opens: "18:00:00", closes: "02:00:00" } } });
    const perguntar = jest.fn();
    expect(await antesDeTrabalhar("indisponivel", "QUEUE", { perguntar })).toBe("seguir");
    expect(perguntar).not.toHaveBeenCalled();
  });
});
