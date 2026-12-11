import {
  lerAlerta,
  corpoDoRecibo,
  chaveDoAviso,
  marcarMostrado,
  jaMostrado,
  esquecerMostrados,
  JANELA_DO_REPETIDO_MS,
} from "../alertasNoApp";

beforeEach(() => esquecerMostrados());

describe("alertasNoApp", () => {
  it("le o aviso; sem id ou JSON ruim, null", () => {
    expect(lerAlerta('{"id":"a1","title":"T","body":"B","data":{"type":"X"}}')).toEqual({
      id: "a1",
      title: "T",
      body: "B",
      data: { type: "X" },
    });
    expect(lerAlerta('{"id":"a2"}')).toEqual({ id: "a2", title: "", body: "", data: {} });
    expect(lerAlerta('{"title":"sem id"}')).toBeNull();
    expect(lerAlerta("lixo")).toBeNull();
    expect(lerAlerta("null")).toBeNull();
  });

  it("recibo com o id", () => {
    expect(JSON.parse(corpoDoRecibo("a1"))).toEqual({ id: "a1" });
  });

  it("chave = type + atendimento", () => {
    expect(chaveDoAviso({ type: "CUT_REQUESTED", attendanceId: "t1" })).toBe("CUT_REQUESTED|t1");
    expect(chaveDoAviso({ type: "PRICE_POLICY" })).toBe("PRICE_POLICY|");
    expect(chaveDoAviso({})).toBeNull();
    expect(chaveDoAviso(null)).toBeNull();
  });

  it("o push repetido e ignorado so dentro da janela e so para o mesmo atendimento", () => {
    const data = { type: "QUEUE_NEXT_IN_LINE", attendanceId: "t1" };
    expect(jaMostrado(data, 0)).toBe(false);
    marcarMostrado(data, 0);
    expect(jaMostrado(data, 1000)).toBe(true);
    expect(jaMostrado({ ...data, attendanceId: "t2" }, 1000)).toBe(false);
    expect(jaMostrado(data, JANELA_DO_REPETIDO_MS + 1)).toBe(false);
    expect(jaMostrado(data, 0)).toBe(false);
    marcarMostrado({}, 0);
    expect(jaMostrado({}, 0)).toBe(false);
  });
});
