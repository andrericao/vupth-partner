import { waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { AvisoCienciaDePreco } from "../AvisoCienciaDePreco";
import { buscarPolitica } from "@lib/cienciaDePreco";

jest.mock("@lib/cienciaDePreco", () => ({
  ...jest.requireActual("@lib/cienciaDePreco"),
  buscarPolitica: jest.fn(),
}));

const comQuery = (ui: React.ReactElement) =>
  renderWithProvider(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
  );

const MUDANCA = { service_id: "s1", name: "Corte", old_price: 30, new_price: 32.9, pro_receives: 30 };

describe("AvisoCienciaDePreco", () => {
  it("aparece para quem tem preco que muda, com a data X", async () => {
    (buscarPolitica as jest.Mock).mockResolvedValue({
      version: 0, acknowledged: false, deadline_at: "2026-12-25T15:00:00Z", changes: [MUDANCA],
    });
    const { findByTestId, getByText } = comQuery(<AvisoCienciaDePreco />);
    await findByTestId("aviso-ciencia-de-preco");
    expect(getByText("Seus preços mudam em 25/12")).toBeTruthy();
  });

  it("some sem preco que muda", async () => {
    (buscarPolitica as jest.Mock).mockClear().mockResolvedValue({ version: 2, acknowledged: false, changes: [] });
    const { queryByTestId } = comQuery(<AvisoCienciaDePreco />);
    await waitFor(() => expect(buscarPolitica).toHaveBeenCalled());
    expect(queryByTestId("aviso-ciencia-de-preco")).toBeNull();
  });
});
