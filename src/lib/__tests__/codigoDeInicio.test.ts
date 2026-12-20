import {
  avisoDaResposta,
  codigoValido,
  iniciarAtendimento,
  lerErroDoInicio,
  motivoValido,
  pedeCodigo,
  soDigitos,
} from "../codigoDeInicio";

const erro = (data: any, status = 422) => ({ response: { status, data } });

describe("codigoDeInicio", () => {
  it("codigo: so 3 digitos", () => {
    expect(soDigitos("0a4-29")).toBe("042");
    expect(codigoValido("042")).toBe(true);
    expect(codigoValido("42")).toBe(false);
    expect(codigoValido("04a")).toBe(false);
  });
  it("motivo: ao menos 3 letras", () => {
    expect(motivoValido("  ab ")).toBe(false);
    expect(motivoValido("sem bateria")).toBe(true);
  });
  it("codigo errado usa a mensagem do servidor (tentativas restantes)", () => {
    expect(lerErroDoInicio(erro({ code: "START_CODE_INVALID", message: "Código errado. Restam 3 tentativas." }))).toEqual({
      mensagem: "Código errado. Restam 3 tentativas.",
      travado: false,
      exigeCodigo: true,
    });
    expect(lerErroDoInicio(erro({ code: "START_CODE_INVALID" })).mensagem).toMatch(/Código errado/);
  });
  it("bloqueado e obrigatorio", () => {
    expect(lerErroDoInicio(erro({ code: "START_CODE_LOCKED" })).travado).toBe(true);
    const r = lerErroDoInicio(erro({ code: "START_CODE_REQUIRED" }));
    expect(r.exigeCodigo).toBe(true);
    expect(r.mensagem).toMatch(/tem o app/);
  });
  it("antes da hora marcada mostra a hora quando vem", () => {
    const at = new Date(2026, 11, 10, 14, 30).toISOString();
    expect(lerErroDoInicio(erro({ code: "START_BEFORE_APPOINTMENT", available_at: at }, 409)).mensagem).toContain("(14:30)");
    expect(lerErroDoInicio(erro({ code: "START_BEFORE_APPOINTMENT" }, 409)).mensagem).toMatch(/^Ainda não é a hora marcada\./);
  });
  it("outros erros caem na mensagem padrao", () => {
    expect(lerErroDoInicio({}).mensagem).toMatch(/Sem conexão/);
    expect(lerErroDoInicio(erro({ code: "ATTENDANCE_ALREADY_IN_PROGRESS" }, 409))).toEqual({
      mensagem: "Este atendimento já está em andamento.",
      travado: false,
      exigeCodigo: false,
    });
  });
  it("resposta do cliente", () => {
    expect(avisoDaResposta("START_CONFIRMED")?.titulo).toBe("Início confirmado");
    expect(avisoDaResposta("START_CONTESTED")?.mensagem).toMatch(/não valem/);
    expect(avisoDaResposta("CUT_ACCEPTED")).toBeNull();
    expect(avisoDaResposta(undefined)).toBeNull();
  });

  it("pede o codigo so com a obrigatoriedade ligada (DEC-375), salvo quando has_app e false", () => {
    expect(pedeCodigo({ has_app: false }, true)).toBe(false);
    expect(pedeCodigo({ has_app: true }, true)).toBe(true);
    expect(pedeCodigo({}, true)).toBe(true);
    expect(pedeCodigo({ has_app: true }, false)).toBe(false);
    expect(pedeCodigo({}, false)).toBe(false);
  });
});

describe("iniciarAtendimento (DEC-375)", () => {
  const montar = (ligado: boolean, has_app = true, falha?: unknown) => {
    const iniciar = falha ? jest.fn().mockRejectedValue(falha) : jest.fn().mockResolvedValue({});
    const pedirCodigo = jest.fn().mockResolvedValue(true);
    return { iniciar, pedirCodigo, rodar: () => iniciarAtendimento({ att: { has_app }, ligado, iniciar, pedirCodigo }) };
  };

  it("desligado: inicia direto, sem pedir o codigo", async () => {
    const t = montar(false);
    await expect(t.rodar()).resolves.toBe(true);
    expect(t.iniciar).toHaveBeenCalledTimes(1);
    expect(t.pedirCodigo).not.toHaveBeenCalled();
  });

  it("ligado: pede o codigo e devolve a resposta do modal; cliente sem app inicia direto", async () => {
    const t = montar(true);
    t.pedirCodigo.mockResolvedValueOnce(false);
    await expect(t.rodar()).resolves.toBe(false);
    expect(t.iniciar).not.toHaveBeenCalled();
    const semApp = montar(true, false);
    await expect(semApp.rodar()).resolves.toBe(true);
    expect(semApp.pedirCodigo).not.toHaveBeenCalled();
  });

  it("ligaram agora e o app ainda nao sabe: o servidor exige e o codigo e pedido", async () => {
    const t = montar(false, true, erro({ code: "START_CODE_REQUIRED" }));
    await expect(t.rodar()).resolves.toBe(true);
    expect(t.pedirCodigo).toHaveBeenCalledTimes(1);
  });

  it("desligado e antes da hora marcada: diz a hora, sem falar em codigo", async () => {
    const at = new Date(2026, 11, 10, 14, 30).toISOString();
    const t = montar(false, true, erro({ code: "START_BEFORE_APPOINTMENT", message: "só com o código", available_at: at }, 409));
    await expect(t.rodar()).rejects.toEqual({
      response: { status: 409, data: { message: "Ainda não é a hora marcada (14:30). Inicie quando chegar a hora." } },
    });
    const ligado = erro({ code: "START_BEFORE_APPOINTMENT" }, 409);
    await expect(montar(true, false, ligado).rodar()).rejects.toBe(ligado);
  });

  it("outro erro sobe como veio", async () => {
    const e = erro({ code: "ATTENDANCE_ALREADY_IN_PROGRESS" }, 409);
    await expect(montar(false, true, e).rodar()).rejects.toBe(e);
  });
});
