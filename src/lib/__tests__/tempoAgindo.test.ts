import { corpoDaAplicacao, faltaNosTempos, lerTempos, resumoDosTempos, temposDoServico, TEMPOS_VAZIOS } from "../tempoAgindo";

const PINTURA = { temAgindo: true, total: "30", aplicacao: "15", agindo: "45" };

describe("os dois tempos do serviço (DEC-539/540)", () => {
  it("pintura de 15 + 45: total 60, ocupa 15", () => {
    expect(resumoDosTempos(PINTURA)).toBe("Total: 60 min. Ocupa você por 15 min.");
    expect(lerTempos(PINTURA)).toEqual({ total: 60, aplicacao: 15 });
  });

  it("serviço comum: um tempo só", () => {
    expect(lerTempos(TEMPOS_VAZIOS)).toEqual({ total: 30, aplicacao: null });
    expect(resumoDosTempos(TEMPOS_VAZIOS)).toBe("");
  });

  it.each([
    [{ ...TEMPOS_VAZIOS, total: "" }, "Informe o tempo do serviço."],
    [{ ...PINTURA, aplicacao: "0" }, "Informe quantos minutos a aplicação ocupa você."],
    [{ ...PINTURA, agindo: "" }, "Informe quantos minutos o produto fica agindo."],
  ])("incompleto %#: diz o que falta e não envia", (t, texto) => {
    expect(faltaNosTempos(t)).toBe(texto);
    expect(resumoDosTempos(t)).toBe("");
    expect(lerTempos(t)).toBeNull();
  });

  it("o total vale de 5 a 480, somados os dois", () => {
    expect(lerTempos({ ...PINTURA, aplicacao: "1", agindo: "3" })).toBeNull();
    expect(lerTempos({ ...PINTURA, aplicacao: "240", agindo: "240" })).toEqual({ total: 480, aplicacao: 240 });
    expect(lerTempos({ ...PINTURA, aplicacao: "240", agindo: "241" })).toBeNull();
  });

  it("volta do servidor para a tela", () => {
    expect(temposDoServico({ estimatedMinutes: 60, application_minutes: 15 })).toEqual({ ...PINTURA, total: "60" });
    expect(temposDoServico({ estimatedMinutes: 40, application_minutes: null })).toEqual({ ...TEMPOS_VAZIOS, total: "40" });
    expect(temposDoServico({})).toEqual(TEMPOS_VAZIOS);
  });

  it("na edição: grava, tira, ou não manda nada", () => {
    expect(corpoDaAplicacao(15, false)).toEqual({ application_minutes: 15 });
    expect(corpoDaAplicacao(null, true)).toEqual({ clear_application_minutes: true });
    expect(corpoDaAplicacao(null, false)).toEqual({});
  });
});
