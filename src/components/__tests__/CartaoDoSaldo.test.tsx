import { fireEvent, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { CartaoDoSaldo } from "../CartaoDoSaldo";
import { buscarSaldo } from "@lib/saldo";
import { useReceitaStore } from "@store/receita.store";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@lib/saldo", () => ({ ...jest.requireActual("@lib/saldo"), buscarSaldo: jest.fn() }));

const comQuery = (ui: React.ReactElement) =>
  renderWithProvider(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
  );

describe("CartaoDoSaldo (DEC-410, 477 e 478)", () => {
  beforeEach(() => useReceitaStore.setState({ periodo: "30dias" }));

  it("mostra o saldo e abre a tela", async () => {
    (buscarSaldo as jest.Mock).mockResolvedValue({ balance: 1280, services: 1161.6, bonus: 118.4 });
    const { findByTestId, getByText } = comQuery(<CartaoDoSaldo />);
    fireEvent.press(await findByTestId("cartao-do-saldo"));
    expect(getByText("R$ 1.280,00")).toBeTruthy();
    expect(router.navigate).toHaveBeenCalledWith("/(professional)/saldo");
  });

  it("DEC-477: Serviços e Bonificação somam o Saldo, e cada linha abre o seu detalhe", async () => {
    (buscarSaldo as jest.Mock).mockResolvedValue({ balance: 1280, services: 1161.6, bonus: 118.4 });
    const { findByTestId, getByTestId } = comQuery(<CartaoDoSaldo />);
    fireEvent.press(await findByTestId("linha-servicos"));
    expect(getByTestId("linha-servicos-valor").props.children).toBe("R$ 1.161,60");
    expect(router.navigate).toHaveBeenCalledWith("/(professional)/servicos-recebidos");
    fireEvent.press(getByTestId("linha-bonificacao"));
    expect(getByTestId("linha-bonificacao-valor").props.children).toBe("R$ 118,40");
    expect(router.navigate).toHaveBeenCalledWith("/(professional)/bonificacao");
  });

  it("DEC-478: o nome é Receita do período; trocar o período não abre a tela", async () => {
    (router.navigate as jest.Mock).mockClear();
    (buscarSaldo as jest.Mock).mockImplementation((p: string) =>
      Promise.resolve(p === "7dias" ? { balance: 10, services: 10, bonus: 0 } : { balance: 1280, services: 1161.6, bonus: 118.4 })
    );
    const { findByText, getByText, getByTestId, queryByText } = comQuery(<CartaoDoSaldo />);
    expect(await findByText("Receita do período")).toBeTruthy();
    expect(queryByText("Saldo")).toBeNull();
    expect(getByTestId("periodo-aba-30dias").props.accessibilityState).toEqual({ selected: true });
    fireEvent.press(getByTestId("periodo-aba-7dias"));
    await waitFor(() => expect(getByTestId("cartao-do-saldo-valor").props.children).toBe("R$ 10,00"));
    expect(getByText("R$ 0,00")).toBeTruthy();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("outro período com erro: o cartão fica, com —, para poder trocar de volta", async () => {
    useReceitaStore.setState({ periodo: "60dias" });
    (buscarSaldo as jest.Mock).mockRejectedValue(new Error("500"));
    const { findByTestId, getByTestId } = comQuery(<CartaoDoSaldo />);
    expect((await findByTestId("cartao-do-saldo-valor")).props.children).toBe("—");
    expect(getByTestId("linha-servicos-valor").props.children).toBe("—");
  });

  it("o servidor sem a rota do saldo: o cartao nao aparece", async () => {
    (buscarSaldo as jest.Mock).mockRejectedValue(new Error("404"));
    const { queryByTestId } = comQuery(<CartaoDoSaldo />);
    await waitFor(() => expect(buscarSaldo).toHaveBeenCalled());
    expect(queryByTestId("cartao-do-saldo")).toBeNull();
  });
});
