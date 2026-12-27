import { Alert } from "react-native";
import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import AgendaScreen from "../../app/(professional)/agenda";
import { api } from "@lib/api";
import { avisar, confirmar } from "@lib/confirmar";
import { DIAS } from "@lib/horarioSemanal";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// recursos-sem-teste (DEC-592): Minha agenda, com o editor, o calendario e as rotas de verdade; so a rede e falsa.
jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), put: jest.fn(), post: jest.fn(), delete: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
}));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn() }));
jest.mock("@hooks/useFusoDaLoja", () => ({
  useFusoDaLoja: () => ({ fuso: "America/Sao_Paulo", pronto: true, outraHora: false }),
}));
jest.setTimeout(30000);
// Maquina carregada: a primeira montagem passa do 1 s padrao.
configure({ asyncUtilTimeout: 8000 });

const rede = api as unknown as Record<"get" | "put" | "post" | "delete", jest.Mock>;
const inicial = useProfessionalStore.getState();
const NATAL = "2030-12-25";
const aberto = { closed: false, opens: "09:00:00", closes: "18:00:00" };
const upcoming = DIAS.map((d, i) => ({ date: `2030-12-0${i + 2}`, day: d.day, exception: false, ...aberto }));
const horarios = (over: object = {}) => ({
  configured: true,
  time_zone: "America/Sao_Paulo",
  weekly: DIAS.map((d) => ({ day: d.day, ...aberto })),
  exceptions: [],
  upcoming,
  ...over,
});
let grade: () => Promise<unknown>;
let calendario: () => Promise<unknown>;

beforeEach(() => {
  // Nao resetAllMocks: ele apaga tambem a imitacao do Switch do React Native, e a tela nao monta.
  jest.clearAllMocks();
  [...Object.values(rede), avisar as jest.Mock].forEach((f) => f.mockReset());
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  (confirmar as jest.Mock).mockResolvedValue(true);
  grade = async () => ({ data: horarios() });
  calendario = async () => ({ data: { days: [] } });
  rede.get.mockImplementation((rota: string) => (rota.endsWith("/agenda") ? calendario() : grade()));
  useProfessionalStore.setState({ professional: { id: "p1" } as never });
});
afterAll(() => useProfessionalStore.setState(inicial, true));

const abrir = () => renderWithProvider(<AgendaScreen />);

it("lê a grade do próprio profissional e volta às Configurações", async () => {
  abrir();
  expect((await screen.findByLabelText("Segunda abre")).props.value).toBe("09:00");
  expect(rede.get).toHaveBeenCalledWith("/professional/p1/hours");
  expect(screen.queryByText(/ainda não montou a sua agenda/)).toBeNull();
  fireEvent.press(screen.getByLabelText("Voltar"));
  expect(router.navigate).toHaveBeenCalledWith("/(professional)/settings");
});

it("sem agenda própria: avisa que vale a da loja e já abre com os horários dela", async () => {
  grade = async () => ({ data: horarios({ configured: false, weekly: [] }) });
  abrir();
  expect(await screen.findByText(/ainda não montou a sua agenda/)).toBeTruthy();
  expect((await screen.findByLabelText("Segunda abre")).props.value).toBe("09:00");
});

it("salva a semana na agenda dele, não na da loja", async () => {
  rede.put.mockResolvedValue({ data: horarios() });
  abrir();
  fireEvent.changeText(await screen.findByLabelText("Segunda abre"), "1000");
  fireEvent.press(screen.getByText("Salvar semana"));
  await waitFor(() => expect(avisar).toHaveBeenCalledWith({ titulo: "Horário salvo", mensagem: "A sua agenda da semana foi atualizada." }));
  const [rota, corpo] = rede.put.mock.calls[0];
  expect(rota).toBe("/professional/me/hours/weekly");
  expect(corpo.days).toHaveLength(7);
  expect(corpo.days[0]).toMatchObject({ day: "MONDAY", opens: "10:00", closes: "18:00" });
});

it("o servidor recusa a semana: diz que não salvou e mantém o que foi digitado", async () => {
  rede.put.mockRejectedValue(new Error("422"));
  abrir();
  fireEvent.changeText(await screen.findByLabelText("Segunda abre"), "1000");
  fireEvent.press(screen.getByText("Salvar semana"));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", "Não foi possível salvar o horário."));
  expect(avisar).not.toHaveBeenCalled();
  expect((await screen.findByLabelText("Segunda abre")).props.value).toBe("10:00");
});

describe("remover uma data especial", () => {
  const comNatal = async () => ({ data: horarios({ exceptions: [{ date: NATAL, closed: true }] }) });

  it("removeu, mas a releitura falhou: a data sai da lista, sem dizer que deu erro", async () => {
    grade = comNatal;
    rede.delete.mockResolvedValue({});
    abrir();
    const botao = await screen.findByLabelText("Remover 25/12/2030");
    grade = async () => Promise.reject(new Error("sem rede"));
    fireEvent.press(botao);
    expect(await screen.findByText(/Nenhuma data especial/)).toBeTruthy();
    expect(rede.delete).toHaveBeenCalledWith(`/professional/me/hours/dates/${NATAL}`);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("o servidor não removeu: avisa, e a data continua", async () => {
    grade = comNatal;
    rede.delete.mockRejectedValue(new Error("500"));
    abrir();
    fireEvent.press(await screen.findByLabelText("Remover 25/12/2030"));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", "Não foi possível remover a data."));
    expect(screen.getByLabelText("Remover 25/12/2030")).toBeTruthy();
  });
});

it("o calendário falhou: Tentar de novo carrega, e o aviso sai da tela", async () => {
  calendario = async () => Promise.reject(new Error("sem rede"));
  abrir();
  expect(await screen.findByText("Não foi possível carregar a sua agenda.")).toBeTruthy();
  calendario = async () => ({ data: { days: [] } });
  fireEvent.press(screen.getByTestId("abrir-agenda-tentar"));
  // Compara um booleano: ao falhar, toBeNull() imprime a arvore inteira do React, e no PC carregado isso gasta a espera.
  await waitFor(() => expect(!!screen.queryByText("Não foi possível carregar a sua agenda.")).toBe(false));
  expect(screen.queryByTestId("abrir-agenda-tentar")).toBeNull();
});
