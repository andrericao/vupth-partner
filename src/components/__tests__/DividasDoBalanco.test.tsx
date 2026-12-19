import { fireEvent, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import {
  DividasDoBalanco,
  dataCurta,
  dataEHora,
  origemDaDivida,
  linhaDaDivida,
  detalheDaDivida,
} from "../DividasDoBalanco";
import { buscarDivida } from "@lib/dividaPorFora";

jest.mock("@lib/dividaPorFora", () => ({
  ...jest.requireActual("@lib/dividaPorFora"),
  buscarDivida: jest.fn(),
}));

const comQuery = (ui: React.ReactElement) =>
  renderWithProvider(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
  );
const BASE = { real: true, open_amount: 0, simulated_amount: 0, limit: 25, over_limit: false, items: [] };

// detalhe-da-divida (Backend #168): a linha pendente com o atendimento dela.
const DIVIDA = {
  attendance_id: "a1",
  amount: 2.9,
  origin: "PAID_OUTSIDE",
  status: "OPEN",
  created_at: "2026-12-10T18:10:00Z",
  service_names: ["Corte", "Barba"],
  client_name: "Ana",
  attendance_at: "2026-12-10T18:00:00Z",
  paid_amount: 50,
  payment_method: "DINHEIRO",
  professional_share: 47.1,
  app_fee: 2.9,
  abated_at: null,
  settled_at: null,
};

describe("DividasDoBalanco (DEC-347)", () => {
  it("sem divida: nada aparece no Balanço", async () => {
    (buscarDivida as jest.Mock).mockClear().mockResolvedValue(BASE);
    const { queryByTestId } = comQuery(<DividasDoBalanco />);
    await waitFor(() => expect(buscarDivida).toHaveBeenCalled());
    expect(queryByTestId("dividas-do-balanco")).toBeNull();
  });

  it("passou do limite: o aviso traz o botao de copiar o Pix", async () => {
    (buscarDivida as jest.Mock).mockResolvedValue({ ...BASE, open_amount: 30, over_limit: true, pix_copy_paste: "pix-do-app", items: [DIVIDA] });
    const { findByTestId, getByText, getByTestId } = comQuery(<DividasDoBalanco />);
    expect(await findByTestId("divida-copiar-pix")).toBeTruthy();
    expect(getByText("Você deve R$ 30,00 ao app")).toBeTruthy();
    expect(getByTestId("divida-a1")).toBeTruthy();
  });

  it("a linha mostra data, valor e servico; tocar abre o modal do atendimento", async () => {
    (buscarDivida as jest.Mock).mockResolvedValue({ ...BASE, open_amount: 2.9, items: [DIVIDA] });
    const abrir = jest.fn().mockResolvedValue(0);
    const { findByText, getByTestId, getByText } = comQuery(<DividasDoBalanco abrir={abrir} />);
    await findByText("Corte, Barba");
    expect(getByText(`${dataCurta(DIVIDA.attendance_at)} · dinheiro`)).toBeTruthy();
    expect(getByText("R$ 2,90")).toBeTruthy();
    fireEvent.press(getByTestId("divida-a1"));
    await waitFor(() => expect(abrir).toHaveBeenCalled());
    const pedido = abrir.mock.calls[0][0];
    expect(pedido.titulo).toBe("Dívida do atendimento");
    expect(pedido.mensagem).toBe("Taxa do app não paga: R$ 2,90, somada à sua dívida.");
    expect(pedido.linhas).toEqual([
      { rotulo: "Serviço", valor: "Corte, Barba" },
      { rotulo: "Cliente", valor: "Ana" },
      { rotulo: "Data e hora", valor: dataEHora(DIVIDA.attendance_at) },
      { rotulo: "Pago", valor: "R$ 50,00" },
      { rotulo: "Forma", valor: "dinheiro" },
      { rotulo: "Sua parte", valor: "R$ 47,10" },
    ]);
  });

  it("Backend antigo, sem o atendimento: cai na data da divida e no titulo de sempre", async () => {
    (buscarDivida as jest.Mock).mockResolvedValue({
      ...BASE,
      items: [{ attendance_id: "a2", amount: 2.9, origin: null, created_at: "2026-10-21T15:00:00Z", simulated: true }],
    });
    const abrir = jest.fn().mockResolvedValue(0);
    const { findByText, getByTestId } = comQuery(<DividasDoBalanco abrir={abrir} />);
    await findByText("Atendimento recebido por fora");
    fireEvent.press(getByTestId("divida-a2"));
    await waitFor(() => expect(abrir).toHaveBeenCalled());
    expect(abrir.mock.calls[0][0].mensagem).toBe("Taxa do app não paga: R$ 2,90, somada à sua dívida (teste).");
    expect(abrir.mock.calls[0][0].linhas).toEqual([
      { rotulo: "Data e hora", valor: dataEHora("2026-10-21T15:00:00Z") },
      { rotulo: "Forma", valor: "fora do app" },
    ]);
  });

  it("datas e formas: valores soltos", () => {
    expect(dataCurta(null)).toBe("—");
    expect(dataCurta("nao e data")).toBe("—");
    expect(dataCurta("2026-10-20T15:00:00Z")).toBe("20/10");
    expect(dataEHora(undefined)).toBe("—");
    expect(dataEHora("2026-10-20T15:00:00Z")).toMatch(/^20\/10 às \d\d:00$/);
    expect(origemDaDivida("cartao")).toBe("cartão");
    expect(origemDaDivida("card")).toBe("cartão");
    expect(origemDaDivida("outro")).toBe("fora do app");
  });
});

describe("abatimento-na-divida (DEC-343) no modal (DEC-347)", () => {
  it("o abatimento aparece com sinal de menos; o pendente diz a abater; o cancelado some", async () => {
    (buscarDivida as jest.Mock).mockResolvedValue({
      ...BASE,
      open_amount: 2.9,
      items: [
        { attendance_id: "d1", amount: 7.9, origin: "PAID_OUTSIDE", status: "OPEN", created_at: "2026-12-10T15:00:00Z" },
        {
          attendance_id: "x1", amount: -5, origin: "ABATEMENT", status: "OPEN", created_at: "2026-12-11T15:00:00Z",
          service_names: ["Corte"], app_fee: null, abated_at: "2026-12-11T15:30:00Z", paid_amount: 30,
        },
        { attendance_id: "x2", amount: -5, origin: "ABATEMENT", status: "PENDING", created_at: "2026-12-12T15:00:00Z" },
        { attendance_id: "x3", amount: -5, origin: "ABATEMENT", status: "CANCELED", created_at: "2026-12-12T16:00:00Z" },
      ],
    });
    const abrir = jest.fn().mockResolvedValue(0);
    const { findByTestId, queryByTestId, getByTestId, getByText, getAllByText } = comQuery(<DividasDoBalanco abrir={abrir} />);
    await findByTestId("abatimento-x1");
    expect(queryByTestId("abatimento-x3")).toBeNull();
    expect(getByText("Corte")).toBeTruthy();
    expect(getByText("A abater da dívida")).toBeTruthy();
    expect(getAllByText("− R$ 5,00")).toHaveLength(2);

    fireEvent.press(getByTestId("abatimento-x1"));
    await waitFor(() => expect(abrir).toHaveBeenCalled());
    expect(abrir.mock.calls[0][0].titulo).toBe("Abatimento da dívida");
    expect(abrir.mock.calls[0][0].mensagem).toBe("R$ 5,00 abatidos da dívida em 11/12.");
    expect(abrir.mock.calls[0][0].linhas).toContainEqual({ rotulo: "Forma", valor: "pelo app" });

    fireEvent.press(getByTestId("abatimento-x2"));
    await waitFor(() => expect(abrir).toHaveBeenCalledTimes(2));
    expect(abrir.mock.calls[1][0].mensagem).toContain("quando o pagamento for confirmado");
  });

  it("abatido de teste, sem abated_at e com valor solto", () => {
    const i = { attendance_id: "x", amount: "x" as any, origin: "ABATEMENT", status: "OPEN", simulated: true, created_at: "2026-12-11T15:00:00Z" };
    expect(linhaDaDivida(i).valor).toBe("− R$ 0,00");
    expect(linhaDaDivida(i).detalhe).toContain("· teste");
    expect(detalheDaDivida(i).mensagem).toBe("R$ 0,00 abatidos da dívida em 11/12 (teste).");
  });
});

describe("multa-e-divida-por-fora (DEC-406): corte de R$ 32,90, multa de R$ 5", () => {
  const porFora = {
    attendance_id: "m1", amount: 7.9, origin: "PAID_OUTSIDE", status: "OPEN",
    created_at: "2026-12-18T15:00:00Z", payment_method: "DINHEIRO",
    service_names: ["Corte"], paid_amount: 37.9, app_fee: 7.9,
  };
  const abatimento = {
    attendance_id: "m2", amount: -5, origin: "ABATEMENT", status: "OPEN",
    created_at: "2026-12-19T15:00:00Z", service_names: ["Corte"], abated_at: "2026-12-19T15:30:00Z",
  };

  it("por fora: a linha da dívida traz 2,90 + 5 = R$ 7,90 e o modal soma à dívida", () => {
    expect(linhaDaDivida(porFora).valor).toBe("R$ 7,90");
    const d = detalheDaDivida(porFora);
    expect(d.mensagem).toContain("R$ 7,90");
    expect(d.linhas).toContainEqual({ rotulo: "Pago", valor: "R$ 37,90" });
  });

  it("pelo app: o abatimento de até R$ 5 aparece com menos na linha e no modal", () => {
    expect(linhaDaDivida(abatimento).valor).toBe("− R$ 5,00");
    expect(detalheDaDivida(abatimento).mensagem).toContain("R$ 5,00 abatidos da dívida");
  });
});
