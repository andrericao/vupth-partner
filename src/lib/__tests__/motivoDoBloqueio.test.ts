import { motivoDoBloqueio } from "../motivoDoBloqueio";

const recusa = (code: string, status = 400) => ({ response: { status, data: { code, message: "Invalid operation" } } });
const INVALIDO = recusa("ATTENDANCE_INVALID_STATUS");

describe("motivoDoBloqueio (atendimento-travado)", () => {
  it("a fila nao o traz mais: diz que foi encerrado, com o codigo, e o card sai", () => {
    expect(motivoDoBloqueio(INVALIDO, "finalizar", null)).toEqual({
      titulo: "Não deu para finalizar",
      mensagem: "Este atendimento já foi encerrado.\n\nCódigo: ATTENDANCE_INVALID_STATUS",
      encerrado: true,
    });
    expect(motivoDoBloqueio(recusa("ATTENDANCE_NOT_FOUND", 404), "pausar", null).encerrado).toBe(true);
  });

  it.each([
    ["PAUSED", "pausar", "Este atendimento está pausado."],
    ["IN_PROGRESS", "retomar", "Este atendimento já está em andamento."],
  ] as const)("ainda em curso como %s: diz isso, e o card fica", (status, acao, motivo) => {
    const b = motivoDoBloqueio(INVALIDO, acao, status);
    expect(b.mensagem).toBe(`${motivo}\n\nCódigo: ATTENDANCE_INVALID_STATUS`);
    expect(b.encerrado).toBe(false);
  });

  it("nao deu para recarregar a fila: texto geral com o codigo, e nada e apagado", () => {
    const b = motivoDoBloqueio(INVALIDO, "pausar", undefined);
    expect(b.mensagem).toBe("Este atendimento não pode mais ser alterado.\n\nCódigo: ATTENDANCE_INVALID_STATUS");
    expect(b.encerrado).toBe(false);
  });

  it("sem internet, ou erro de outro tipo, nunca apaga o card", () => {
    const b = motivoDoBloqueio(new Error("Network Error"), "retomar", null);
    expect(b.titulo).toBe("Não deu para retomar");
    expect(b.mensagem).toMatch(/^Sem conexão/);
    expect(b.mensagem).not.toMatch(/Código/);
    expect(b.encerrado).toBe(false);
    expect(motivoDoBloqueio(recusa("INTERNAL_ERROR", 500), "finalizar", null).encerrado).toBe(false);
  });
});
