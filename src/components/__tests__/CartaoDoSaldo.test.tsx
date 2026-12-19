import { fireEvent, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { CartaoDoSaldo } from "../CartaoDoSaldo";
import { buscarSaldo } from "@lib/saldo";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));
jest.mock("@lib/saldo", () => ({ ...jest.requireActual("@lib/saldo"), buscarSaldo: jest.fn() }));

const comQuery = (ui: React.ReactElement) =>
  renderWithProvider(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
  );

describe("CartaoDoSaldo (DEC-410)", () => {
  it("mostra o saldo e abre a tela", async () => {
    (buscarSaldo as jest.Mock).mockResolvedValue({ balance: 1280 });
    const { findByTestId, getByText } = comQuery(<CartaoDoSaldo />);
    fireEvent.press(await findByTestId("cartao-do-saldo"));
    expect(getByText("R$ 1.280,00")).toBeTruthy();
    expect(router.navigate).toHaveBeenCalledWith("/(professional)/saldo");
  });

  it("o servidor sem a rota do saldo: o cartao nao aparece", async () => {
    (buscarSaldo as jest.Mock).mockRejectedValue(new Error("404"));
    const { queryByTestId } = comQuery(<CartaoDoSaldo />);
    await waitFor(() => expect(buscarSaldo).toHaveBeenCalled());
    expect(queryByTestId("cartao-do-saldo")).toBeNull();
  });
});
