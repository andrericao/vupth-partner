import { estadoNaSelecao, estadoNosHorarios, nomeDaData, resumoDaLiberacao } from "../abrirAgendaEmDoisPassos";
import type { DiaDaAgenda } from "@lib/agendaAberta";

const dia = (extra: Partial<DiaDaAgenda> = {}): DiaDaAgenda => ({
  date: "2026-12-25", closed: false, opens: "09:00", closes: "18:00", storeOpen: true, openedByMe: false, agendaReleased: false, ...extra,
});

describe("estadoNaSelecao (1 de 2)", () => {
  it("passado ou sem dado do servidor: apagado", () => {
    expect(estadoNaSelecao("2026-12-20", "2026-12-22", dia(), false)).toBe("apagado");
    expect(estadoNaSelecao("2026-12-25", "2026-12-22", undefined, false)).toBe("apagado");
  });
  it("liberado por mim: liberado; tocado, selecionado para mudar o horario (DEC-485)", () => {
    expect(estadoNaSelecao("2026-12-25", "2026-12-22", dia({ openedByMe: true }), false)).toBe("liberado");
    expect(estadoNaSelecao("2026-12-25", "2026-12-22", dia({ openedByMe: true }), true)).toBe("selecionado");
  });
  it("loja fechada ou dia fechado: apagado", () => {
    expect(estadoNaSelecao("2026-12-25", "2026-12-22", dia({ storeOpen: false }), false)).toBe("apagado");
    expect(estadoNaSelecao("2026-12-25", "2026-12-22", dia({ closed: true }), false)).toBe("apagado");
  });
  it("semana montada: o dia em que o cliente agenda direto e liberado; marcado, selecionado (DEC-456)", () => {
    expect(estadoNaSelecao("2026-12-25", "2026-12-22", dia({ agendaReleased: true }), false)).toBe("liberado");
    expect(estadoNaSelecao("2026-12-25", "2026-12-22", dia({ agendaReleased: true }), true)).toBe("selecionado");
  });
  it("loja aberta hoje num dia fechado: hoje e liberado; outro dia fechado segue apagado (DEC-456)", () => {
    const aberto = dia({ agendaReleased: true, closed: true, storeOpen: false, opens: null, closes: null });
    expect(estadoNaSelecao("2026-12-25", "2026-12-25", aberto, false)).toBe("liberado");
    expect(estadoNaSelecao("2026-12-25", "2026-12-22", aberto, false)).toBe("apagado");
  });
  it("livre: nao liberado, ou selecionado se marcado; hoje conta", () => {
    expect(estadoNaSelecao("2026-12-22", "2026-12-22", dia(), false)).toBe("nao-liberado");
    expect(estadoNaSelecao("2026-12-25", "2026-12-22", dia(), true)).toBe("selecionado");
  });
});

describe("estadoNosHorarios (2 de 2)", () => {
  it("so o escolhido aparece; o resto apaga", () => {
    expect(estadoNosHorarios(true)).toBe("selecionado");
    expect(estadoNosHorarios(false)).toBe("apagado");
  });
});

describe("nomeDaData", () => {
  it("dia da semana e dd/mm, sem o fuso mudar o dia", () => {
    expect(nomeDaData("2026-12-25")).toBe("Sexta, 25/12");
    expect(nomeDaData("2027-01-05")).toBe("Terça, 05/01");
    expect(nomeDaData("2026-12-27")).toBe("Domingo, 27/12");
  });
});

describe("resumoDaLiberacao", () => {
  it("um dia, horario da semana", () => {
    expect(resumoDaLiberacao(["2026-12-25"], [])).toBe(
      "1 dia fica aberto para os clientes marcarem: Sexta, 25/12. Todos com o horário da semana."
    );
  });
  it("varios dias e os de horario proprio", () => {
    expect(
      resumoDaLiberacao(["2026-12-25", "2026-12-28"], [{ date: "2026-12-28", opens: "10:00", closes: "16:00" }])
    ).toBe(
      "2 dias ficam abertos para os clientes marcarem: Sexta, 25/12 · Segunda, 28/12. Horário próprio: Segunda, 28/12 (10:00 às 16:00)."
    );
  });
});
