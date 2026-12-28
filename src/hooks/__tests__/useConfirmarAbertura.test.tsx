import { Pressable } from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import { api } from "@lib/api";
import { buscarAgendaAberta } from "@lib/agendaAberta";
import { useConfirmarAbertura, type RespostaDaAbertura } from "../useConfirmarAbertura";
import { renderWithProvider } from "../../test-utils/renderWithProvider";

// confirmacao-ao-abrir (DEC-582), como no mockup.
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
jest.mock("@lib/agendaAberta", () => ({ buscarAgendaAberta: jest.fn() }));
jest.mock("@lib/api", () => ({ api: { get: jest.fn() } }));
jest.setTimeout(20000);

const agenda = buscarAgendaAberta as jest.Mock;
const guardado = SecureStore.getItemAsync as jest.Mock;
const MANAUS = "America/Manaus";
let resposta: RespostaDaAbertura | undefined;

const guardar = (r: RespostaDaAbertura) => {
  resposta = r;
};

function Tela() {
  const { perguntar, modal } = useConfirmarAbertura();
  return (
    <>
      <Pressable testID="fechada" onPress={() => void perguntar(false, MANAUS).then(guardar)} />
      <Pressable testID="aberta" onPress={() => void perguntar(true, MANAUS).then(guardar)} />
      {modal}
    </>
  );
}
const tocar = (id: string) => act(async () => void fireEvent.press(screen.getByTestId(id)));
const pedir = async (lojaAberta = false) => {
  resposta = undefined;
  await tocar(lojaAberta ? "aberta" : "fechada");
};

beforeEach(() => {
  jest.resetAllMocks();
  // 03:30 UTC: em Manaus ainda e o dia 26; em Brasilia ja e 27.
  jest.useFakeTimers({ now: new Date("2026-12-27T03:30:00Z") });
  guardado.mockResolvedValue(null);
  (api.get as jest.Mock).mockRejectedValue({ response: { status: 404 } });
  agenda.mockResolvedValue([{ date: "2026-12-26", agendaReleased: false }]);
  renderWithProvider(<Tela />);
});
afterEach(() => jest.useRealTimers());

it("dia ainda não liberado: pergunta antes; Continuar segue e não esconde", async () => {
  await pedir();
  expect(agenda).toHaveBeenCalledWith("2026-12-26", "2026-12-26");
  expect(screen.getByText("Abrir a loja")).toBeTruthy();
  expect(screen.getByText("Ao abrir a loja, a agenda de hoje ficará liberada para os clientes. Deseja continuar?")).toBeTruthy();
  expect(resposta).toBeUndefined();
  await tocar("abertura-continuar");
  expect(resposta).toBe("confirmou");
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  expect(screen.queryByTestId("confirmar-abertura")).toBeNull();
});

it("loja já aberta por outro: a pergunta fala em começar", async () => {
  await pedir(true);
  expect(screen.getByText("Começar a trabalhar")).toBeTruthy();
  expect(screen.getByText(/^Ao começar, a agenda de hoje ficará liberada/)).toBeTruthy();
});

it("Agora não para, e “Não ver mais” só vale junto de Continuar", async () => {
  await pedir();
  await tocar("abertura-nao-ver-mais");
  await tocar("abertura-agora-nao");
  expect(resposta).toBe("parar");
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();

  await pedir();
  expect(screen.getByTestId("abertura-nao-ver-mais").props.accessibilityState.checked).toBe(false);
  await tocar("abertura-nao-ver-mais");
  await tocar("abertura-continuar");
  expect(resposta).toBe("confirmou");
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith("confirmar_abertura_oculto", "1");
});

it("ele fechou a agenda hoje, ou é dia fechado: não promete liberar", async () => {
  (api.get as jest.Mock).mockResolvedValueOnce({ data: { agenda_released: false, agenda_closed_today: true } });
  await pedir();
  expect(resposta).toBe("seguir");
  agenda.mockResolvedValueOnce([{ date: "2026-12-26", closed: true, agendaReleased: false }]);
  await pedir();
  expect(resposta).toBe("seguir");
});

it("escondida, dia já liberado ou sem resposta do servidor: segue sem perguntar", async () => {
  guardado.mockResolvedValueOnce("1");
  await pedir();
  expect(resposta).toBe("calado");
  expect(agenda).not.toHaveBeenCalled();
  agenda.mockResolvedValueOnce([{ date: "2026-12-26", agendaReleased: true }]);
  await pedir();
  expect(resposta).toBe("seguir");
  agenda.mockRejectedValueOnce(new Error("rede"));
  await pedir();
  expect(resposta).toBe("seguir");
  agenda.mockReturnValueOnce(new Promise(() => undefined));
  await pedir();
  expect(resposta).toBeUndefined();
  await act(async () => void jest.advanceTimersByTime(3000));
  await waitFor(() => expect(resposta).toBe("seguir"));
  expect(screen.queryByTestId("confirmar-abertura")).toBeNull();
});
