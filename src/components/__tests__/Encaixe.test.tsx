import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { AvisoDeEncaixe } from "../AvisoDeEncaixe";
import { ListaDeEncaixes } from "../ListaDeEncaixes";
import { PedidoDeEncaixeTela } from "../PedidoDeEncaixeTela";
import type { ApoioDoEncaixe, PedidoDeEncaixe } from "@lib/fitIn";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), put: jest.fn() },
  getApiErrorMessage: (_e: any, f: string) => f,
}));

// encaixe-tela-do-profissional (PAR-8, DEC-190): as quatro telas do mockup aprovado em 14/11.
jest.setTimeout(20000);

const PEDIDO: PedidoDeEncaixe = {
  id: "f1",
  status: "PENDING",
  aheadCount: 2,
  desiredTime: "2026-11-14T18:10:00Z",
  currentExtra: 20,
  lastOfferBy: "CLIENT",
  attendanceId: null,
  createdAt: "2026-11-14T17:00:00Z",
  professionalShare: 10,
  appShare: 10,
  clientName: null,
  serviceName: null,
  durationMinutes: null,
};

const APOIO: ApoioDoEncaixe = {
  aheadNow: 2,
  behindNow: 1,
  durationMinutes: 30,
  sliceMinutesPerClient: 10,
  absorbedUnnoticed: false,
  estimatedFinish: "2026-11-14T22:10:00Z",
  closesAt: "19:00:00",
  passesClosing: false,
  finishBefore: null,
  mostAffected: null,
};

describe("AvisoDeEncaixe (tela 1)", () => {
  it("sem pedido nao aparece", () => {
    const r = render(<AvisoDeEncaixe pedidos={[]} onAbrir={jest.fn()} />);
    expect(r.queryByTestId("aviso-de-encaixe")).toBeNull();
  });

  it("mostra o primeiro, quantos sao, e o toque abre o pedido", () => {
    const onAbrir = jest.fn();
    const r = render(
      <AvisoDeEncaixe pedidos={[{ ...PEDIDO, clientName: "Rafa" }, { ...PEDIDO, id: "f2" }]} onAbrir={onAbrir} />
    );
    expect(r.getByText("Pedido de encaixe")).toBeTruthy();
    expect(r.getByTestId("aviso-de-encaixe-linha").props.children).toMatch(/^Rafa quer chegar às \d\dh?:?\d\d · \+ R\$ 20,00$/);
    expect(r.getByTestId("aviso-de-encaixe-quantos").props.children).toBe(2);
    fireEvent.press(r.getByTestId("aviso-de-encaixe"));
    expect(onAbrir).toHaveBeenCalledWith("f1");
  });

  it("sem o nome no contrato, 'Um cliente'; um pedido so, sem o numero", () => {
    const r = render(<AvisoDeEncaixe pedidos={[PEDIDO]} onAbrir={jest.fn()} />);
    expect(r.getByTestId("aviso-de-encaixe-linha").props.children).toMatch(/^Um cliente quer chegar/);
    expect(r.queryByTestId("aviso-de-encaixe-quantos")).toBeNull();
  });
});

describe("PedidoDeEncaixeTela (telas 2 e 3)", () => {
  const montar = (extra: Partial<Parameters<typeof PedidoDeEncaixeTela>[0]> = {}) => {
    const acoes = {
      aceitar: jest.fn().mockResolvedValue({ ...PEDIDO, status: "ACCEPTED" }),
      recusar: jest.fn().mockResolvedValue({ ...PEDIDO, status: "DECLINED" }),
      contrapor: jest.fn().mockResolvedValue({ ...PEDIDO, status: "COUNTERED", lastOfferBy: "PROFESSIONAL" }),
      apoio: jest.fn().mockResolvedValue(APOIO),
      confirmarImpl: jest.fn().mockResolvedValue(true),
      aoResponder: jest.fn(),
    };
    const r = render(<PedidoDeEncaixeTela pedido={PEDIDO} {...acoes} {...extra} />);
    return { r, ...acoes, ...extra };
  };

  it("mostra o adicional, a divisao e o efeito na fila que o Backend mandou", async () => {
    const { r } = montar();
    expect(r.getByTestId("encaixe-adicional").props.children).toBe("+ R$ 20,00");
    expect(r.getByTestId("encaixe-quando").props.children).toMatch(/com 2 na frente$/);
    expect(r.getByTestId("encaixe-voce-recebe").props.children).toBe("R$ 10,00");
    expect(r.getByTestId("encaixe-taxa-do-app").props.children).toBe("R$ 10,00");
    expect((await r.findByTestId("encaixe-absorvem")).props.children).toBe("3 clientes absorvem");
    expect(r.getByText("10 min a mais para cada um, sem aviso a eles")).toBeTruthy();
    expect(r.queryByTestId("encaixe-passa-do-fechamento")).toBeNull();
  });

  it("antes de aceitar: \"Agora não\" na abertura da loja deixa o pedido como está (DEC-587)", async () => {
    const antesDeAceitar = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const { r, aceitar, aoResponder } = montar({ antesDeAceitar });
    await r.findByTestId("encaixe-apoio");
    fireEvent.press(r.getByTestId("encaixe-aceitar"));
    await waitFor(() => expect(antesDeAceitar).toHaveBeenCalledTimes(1));
    expect(aceitar).not.toHaveBeenCalled();
    fireEvent.press(r.getByTestId("encaixe-aceitar"));
    await waitFor(() => expect(aoResponder).toHaveBeenCalledTimes(1));
    expect(aceitar).toHaveBeenCalledWith("f1");
  });

  it("Aceitar responde e devolve o pedido aceito", async () => {
    const { r, aceitar, aoResponder, confirmarImpl } = montar();
    await r.findByTestId("encaixe-apoio");
    fireEvent.press(r.getByTestId("encaixe-aceitar"));
    await waitFor(() => expect(aoResponder).toHaveBeenCalledWith(expect.objectContaining({ status: "ACCEPTED" })));
    expect(aceitar).toHaveBeenCalledWith("f1");
    expect(confirmarImpl).not.toHaveBeenCalled();
  });

  it("passando do fechamento: o aviso aparece e o Aceitar pede confirmacao; sem confirmar, nada", async () => {
    const { r, aceitar, confirmarImpl } = montar({
      apoio: jest.fn().mockResolvedValue({ ...APOIO, passesClosing: true }),
      confirmarImpl: jest.fn().mockResolvedValue(false),
    });
    expect(await r.findByTestId("encaixe-passa-do-fechamento")).toBeTruthy();
    fireEvent.press(r.getByTestId("encaixe-aceitar"));
    await waitFor(() => expect(confirmarImpl).toHaveBeenCalled());
    expect(aceitar).not.toHaveBeenCalled();
  });

  it("com os campos do BAK-14: nome, servico com duracao, fim de antes e o mais afetado", async () => {
    const { r } = montar({
      pedido: { ...PEDIDO, clientName: "Rafa", serviceName: "Corte", durationMinutes: 30 },
      apoio: jest.fn().mockResolvedValue({
        ...APOIO,
        finishBefore: "2026-11-14T21:40:00Z",
        mostAffected: { name: "Edu", before: "2026-11-14T18:35:00Z", after: "2026-11-14T18:45:00Z" },
      }),
    });
    expect(r.getByText("Rafa · Corte (30 min)")).toBeTruthy();
    expect((await r.findByTestId("encaixe-voce-termina")).props.children).toMatch(/→/);
    expect(r.getByTestId("encaixe-mais-afetado").props.children).toMatch(/^Mais afetado: Edu .+ → .+$/);
  });

  it("Recusar responde; erro do Backend aparece na tela", async () => {
    const recusar = jest.fn().mockRejectedValue(new Error("409"));
    const { r, aoResponder } = montar({ recusar });
    fireEvent.press(r.getByTestId("encaixe-recusar"));
    expect(await r.findByTestId("encaixe-erro")).toBeTruthy();
    expect(aoResponder).not.toHaveBeenCalled();
  });

  it("Contrapropor abre o modal com os atalhos e envia o valor escolhido", async () => {
    const { r, contrapor, aoResponder } = montar();
    fireEvent.press(r.getByTestId("encaixe-contrapor"));
    expect(r.getByText("O cliente ofereceu R$ 20,00. Quanto você quer?")).toBeTruthy();
    expect(r.getByTestId("encaixe-contraproposta").props.value).toBe("30");
    fireEvent.press(r.getByTestId("encaixe-atalho-25"));
    expect(r.getByTestId("encaixe-contraproposta").props.value).toBe("25");
    fireEvent.press(r.getByTestId("encaixe-enviar-valor"));
    await waitFor(() => expect(contrapor).toHaveBeenCalledWith("f1", 25));
    expect(aoResponder).toHaveBeenCalledWith(expect.objectContaining({ status: "COUNTERED" }));
  });
});

describe("ListaDeEncaixes (tela 4)", () => {
  it("separa Responder, Esperando o cliente e Encerrados; so os de Responder abrem", () => {
    const onAbrir = jest.fn();
    const r = render(
      <ListaDeEncaixes
        onAbrir={onAbrir}
        pedidos={[
          PEDIDO,
          { ...PEDIDO, id: "c", status: "COUNTERED", lastOfferBy: "CLIENT" },
          { ...PEDIDO, id: "m", status: "COUNTERED", lastOfferBy: "PROFESSIONAL", currentExtra: 30 },
          { ...PEDIDO, id: "a", status: "ACCEPTED" },
          { ...PEDIDO, id: "x", status: "CANCELLED" },
        ]}
      />
    );
    expect(r.getByText("RESPONDER · 2")).toBeTruthy();
    expect(r.getByText("ESPERANDO O CLIENTE · 1")).toBeTruthy();
    expect(r.getByText("ENCERRADOS HOJE · 2")).toBeTruthy();
    expect(r.getByText("Novo")).toBeTruthy();
    expect(r.getByText("contraproposta do cliente")).toBeTruthy();
    expect(r.getByText("sua contraproposta")).toBeTruthy();
    expect(r.getByText("o cliente desistiu")).toBeTruthy();
    fireEvent.press(r.getByTestId("encaixe-item-c"));
    expect(onAbrir).toHaveBeenCalledWith("c");
  });

  it("sem pedido, diz que nao ha", () => {
    const r = render(<ListaDeEncaixes pedidos={[]} onAbrir={jest.fn()} />);
    expect(r.getByTestId("encaixes-vazio")).toBeTruthy();
  });
});
