import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { FaixaCpfPendente } from "../FaixaCpfPendente";
import { AvisoDeSeteDias } from "../AvisoDeSeteDias";
import { useProfessionalStore } from "@store/professional.store";

// faixa-cpf-pendente (DEC-273, BAK 94ba79d6).
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
const mockBuscar = jest.fn();
jest.mock("@lib/gateway", () => ({
  ...jest.requireActual("@lib/gateway"),
  buscarGateway: () => mockBuscar(),
}));

const comQuery = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

describe("FaixaCpfPendente", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useProfessionalStore.setState({ professional: { id: "p" } as any });
  });

  it("com a trava valendo para quem esta logado: a faixa, que leva ao perfil no campo do CPF", async () => {
    mockBuscar.mockResolvedValue({ connected: true, cpf_required: true, cpf_pending: true });
    const { findByTestId } = comQuery(<FaixaCpfPendente />);
    const faixa = await findByTestId("faixa-cpf-pendente");
    expect(faixa).toHaveTextContent("Mais ninguém pode entrar na sua fila até você informar o CPF.");
    fireEvent.press(faixa);
    expect(router.push).toHaveBeenCalledWith({ pathname: "/(professional)/settings-account", params: { aviso: "cpf" } });
  });

  it("a loja do dono marcada CPF_PENDING mostra a faixa mesmo sem o gateway", async () => {
    mockBuscar.mockResolvedValue({ connected: false });
    const { findByTestId } = comQuery(<FaixaCpfPendente hiddenReason="CPF_PENDING" />);
    expect(await findByTestId("faixa-cpf-pendente")).toBeTruthy();
  });

  it("antes da trava, com CPF informado ou loja visivel: nada", async () => {
    for (const g of [
      { connected: true, cpf_required: false, cpf_pending: true },
      { connected: true, cpf_required: true, cpf_pending: false },
      { connected: false },
    ]) {
      mockBuscar.mockResolvedValue(g);
      const r = comQuery(<FaixaCpfPendente hiddenReason={null} />);
      await waitFor(() => expect(mockBuscar).toHaveBeenCalled());
      expect(r.queryByTestId("faixa-cpf-pendente")).toBeNull();
      r.unmount();
      mockBuscar.mockClear();
    }
  });

  it("com a trava valendo, o aviso dos 7 dias sai: as duas faixas nunca aparecem juntas", async () => {
    mockBuscar.mockResolvedValue({ connected: true, cpf_required: true, cpf_pending: true, notice: { changes_at: "2026-11-17T10:00:00" } });
    const r = comQuery(
      <>
        <FaixaCpfPendente />
        <AvisoDeSeteDias />
      </>
    );
    expect(await r.findByTestId("faixa-cpf-pendente")).toBeTruthy();
    expect(r.queryByTestId("aviso-7-dias")).toBeNull();
  });
});
