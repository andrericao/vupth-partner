import { corpoDosTempos, faltaNosTempos, lerTempos, resumoDosTempos, temposDoServico, TEMPOS_VAZIOS } from "../tempoAgindo";

const PINTURA = { temAgindo: true, total: "30", aplicacao: "15", agindo: "30", finalizacao: "15" };

describe("os três tempos do serviço (DEC-539/555)", () => {
  it("pintura de 15 + 30 + 15: total 60, ocupa 30", () => {
    expect(resumoDosTempos(PINTURA)).toBe("Total: 60 min. Ocupa você por 30 min.");
    expect(lerTempos(PINTURA)).toEqual({ total: 60, aplicacao: 15, finalizacao: 15 });
  });

  it("a finalização é opcional", () => {
    const semFim = { ...PINTURA, finalizacao: "" };
    expect(faltaNosTempos(semFim)).toBe("");
    expect(resumoDosTempos(semFim)).toBe("Total: 45 min. Ocupa você por 15 min.");
    expect(lerTempos(semFim)).toEqual({ total: 45, aplicacao: 15, finalizacao: 0 });
    expect(temposDoServico({ estimatedMinutes: 45, application_minutes: 15 })).toEqual({ ...semFim, total: "45" });
  });

  it("serviço comum: um tempo só", () => {
    expect(lerTempos(TEMPOS_VAZIOS)).toEqual({ total: 30, aplicacao: null, finalizacao: 0 });
    expect(resumoDosTempos(TEMPOS_VAZIOS)).toBe("");
  });

  it.each([
    [{ ...TEMPOS_VAZIOS, total: "" }, "Informe o tempo do serviço."],
    [{ ...PINTURA, aplicacao: "0" }, "Informe quantos minutos leva a aplicação."],
    [{ ...PINTURA, agindo: "" }, "Informe quantos minutos o produto fica agindo."],
  ])("incompleto %#: diz o que falta e não envia", (t, texto) => {
    expect(faltaNosTempos(t)).toBe(texto);
    expect(resumoDosTempos(t)).toBe("");
    expect(lerTempos(t)).toBeNull();
  });

  it("o total vale de 5 a 480, somados os três", () => {
    expect(lerTempos({ ...PINTURA, aplicacao: "1", agindo: "2", finalizacao: "1" })).toBeNull();
    expect(lerTempos({ ...PINTURA, aplicacao: "240", agindo: "200", finalizacao: "40" })).toEqual({ total: 480, aplicacao: 240, finalizacao: 40 });
    expect(lerTempos({ ...PINTURA, aplicacao: "240", agindo: "200", finalizacao: "41" })).toBeNull();
  });

  it("volta do servidor para a tela", () => {
    expect(temposDoServico({ estimatedMinutes: 60, application_minutes: 15, finishing_minutes: 15 })).toEqual({ ...PINTURA, total: "60" });
    expect(temposDoServico({ estimatedMinutes: 40, application_minutes: null })).toEqual({ ...TEMPOS_VAZIOS, total: "40" });
    expect(temposDoServico({})).toEqual(TEMPOS_VAZIOS);
  });

  it("na edição: grava, tira, ou não manda nada", () => {
    expect(corpoDosTempos({ aplicacao: 15, finalizacao: 15 }, false)).toEqual({ application_minutes: 15, finishing_minutes: 15 });
    expect(corpoDosTempos({ aplicacao: 15, finalizacao: 0 }, true)).toEqual({ application_minutes: 15, finishing_minutes: 0 });
    expect(corpoDosTempos({ aplicacao: null, finalizacao: 0 }, true)).toEqual({ clear_application_minutes: true });
    expect(corpoDosTempos({ aplicacao: null, finalizacao: 0 }, false)).toEqual({});
  });
});
