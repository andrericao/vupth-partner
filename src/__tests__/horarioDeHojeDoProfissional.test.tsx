import { Alert } from "react-native";
import { act, configure, fireEvent, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";

import HorarioDeHojeScreen from "../../app/(professional)/horario-de-hoje";
import { api } from "@lib/api";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// abrir-loja-em-dia-fechado (DEC-476), com os avisos das DEC-584 e 602.
const mockFila = { data: {} as unknown, refetch: jest.fn() };
jest.mock("expo-router", () => ({ router: { navigate: jest.fn() }, useLocalSearchParams: () => ({ from: "queue" }) }));
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useIsFocused: () => true,
}));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@hooks/useQueuePolling", () => ({ useProfessionalsWithQueueQuery: () => mockFila }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), post: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const inicial = useProfessionalStore.getState();
const abrirHoje = jest.fn();
let alerta: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  (api.get as jest.Mock).mockResolvedValue({ data: { closed_today: true, last_hours: { opens: "09:00:00", closes: "18:00:00" } } });
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
  abrirHoje.mockResolvedValue(undefined);
  mockFila.refetch.mockResolvedValue({ data: { open_status: "OPEN" } });
  useProfessionalStore.setState({ professional: { id: "p1", establishment_id: "e1" } as never, abrirHoje });
});
afterAll(() => useProfessionalStore.setState(inicial, true));

const abrir = async (equipe: string[]) => {
  mockFila.data = { open_status: "CLOSED", professionals: equipe.map((id) => ({ id })) };
  const t = renderWithProvider(<HorarioDeHojeScreen />);
  fireEvent.press(await t.findByText("Repetir 09:00 às 18:00"));
  fireEvent.press(t.getByTestId("hoje-abrir"));
  return t;
};

it("o primeiro de vários abre o dia, volta à Fila e lê “Loja aberta”", async () => {
  await abrir(["p1", "p2"]);
  await waitFor(() => expect(alerta).toHaveBeenCalledWith("Loja aberta", expect.any(String)));
  expect(abrirHoje).toHaveBeenCalledWith({ opens: "09:00", closes: "18:00", lunch: null, dinner: null });
  expect(router.navigate).toHaveBeenCalledWith("/(professional)/queue");
});

it.each([
  ["loja de um só (DEC-602)", ["p1"], null],
  ["“Não ver mais” (DEC-584)", ["p1", "p2"], "1"],
])("%s: abre sem o aviso", async (_caso, equipe, oculto) => {
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(oculto);
  await abrir(equipe);
  await waitFor(() => expect(router.navigate).toHaveBeenCalledWith("/(professional)/queue"));
  await act(async () => undefined);
  expect(alerta).not.toHaveBeenCalled();
});

it("recusado: fica na tela com a mensagem", async () => {
  abrirHoje.mockRejectedValue(new Error("422"));
  const t = await abrir(["p1"]);
  expect(await t.findByText("Não foi possível abrir hoje.")).toBeTruthy();
  expect(router.navigate).not.toHaveBeenCalled();
});
