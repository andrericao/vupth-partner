import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import PixDoDonoScreen from "../../app/(owner)/(tabs)/pix";
import PixScreen from "../../app/(professional)/pix";
import { api } from "@lib/api";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// faltas-de-teste-da-varredura (DEC-481): a chave e da PESSOA que esta logada (DEC-65). As duas telas
// usam a rota "me" e nunca mandam o id de outra pessoa nem o da loja.
jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), put: jest.fn(), delete: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
}));
jest.setTimeout(20000);

const get = api.get as jest.Mock;
const put = api.put as jest.Mock;
const semChave = () => Promise.reject({ response: { status: 404 } });
const profInicial = useProfessionalStore.getState();
const lojaInicial = useEstablishmentStore.getState();

beforeEach(() => {
  jest.clearAllMocks();
  get.mockImplementation((url: string) =>
    url === "/professional/me/pix" ? semChave() : Promise.resolve({ data: { offers_owner_pix: false } })
  );
  put.mockImplementation(async (_url: string, corpo: unknown) => ({ data: corpo }));
  useProfessionalStore.setState({ professional: { id: "p1", name: "Ana Souza" } as never });
  useEstablishmentStore.setState({ establishment: { id: "e1", name: "Barbearia Um" } as never });
});

afterAll(() => {
  useProfessionalStore.setState(profInicial, true);
  useEstablishmentStore.setState(lojaInicial, true);
});

const salvarEmail = async () => {
  fireEvent.press(await screen.findByTestId("pix-tipo-EMAIL"));
  fireEvent.changeText(screen.getByTestId("pix-chave"), "ana@exemplo.com");
  fireEvent.press(screen.getByTestId("pix-salvar"));
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
  return put.mock.calls[0];
};

describe("Chave Pix do profissional", () => {
  it("lê e grava a chave de quem está logado, com o nome dele, e oferece o Pix do dono", async () => {
    renderWithProvider(<PixScreen />);
    expect(await salvarEmail()).toEqual([
      "/professional/me/pix",
      { key_type: "EMAIL", key: "ana@exemplo.com", holder_name: "Ana Souza" },
    ]);
    expect(screen.getByTestId("oferecer-pix-do-dono")).toBeTruthy();
    expect(get.mock.calls.map(([u]) => u).sort()).toEqual(["/professional/me/owner-pix-offer", "/professional/me/pix"]);
    fireEvent.press(screen.getByTestId("back-button"));
    expect(router.navigate).toHaveBeenCalledWith("/(professional)/settings");
  });
});

describe("Chave Pix do dono (alternativa)", () => {
  it("é a mesma chave da pessoa: mesma rota, sem o interruptor do profissional", async () => {
    renderWithProvider(<PixDoDonoScreen />);
    expect((await salvarEmail())[0]).toBe("/professional/me/pix");
    expect(get.mock.calls.map(([u]) => u)).toEqual(["/professional/me/pix"]);
    expect(screen.queryByTestId("oferecer-pix-do-dono")).toBeNull();
    fireEvent.press(screen.getByTestId("back-button"));
    expect(router.navigate).toHaveBeenCalledWith("/(owner)/menu");
  });

  it("dono que não atende: o titular é o nome da loja", async () => {
    useProfessionalStore.setState({ professional: null });
    renderWithProvider(<PixDoDonoScreen />);
    expect((await salvarEmail())[1]).toMatchObject({ holder_name: "Barbearia Um" });
  });
});
