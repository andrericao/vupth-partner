import {
  avisoDaResposta,
  codigoValido,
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

  it("pede o codigo, salvo quando has_app e false", () => {
    expect(pedeCodigo({ has_app: false })).toBe(false);
    expect(pedeCodigo({ has_app: true })).toBe(true);
    expect(pedeCodigo({})).toBe(true);
  });
});
