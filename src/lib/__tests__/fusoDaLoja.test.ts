import { resumoDoExpediente } from "../expediente";
import { mealSignal } from "../meals";
import { horaDoCorte } from "../pendenciasDoRelatorio";
import {
  agoraNaLoja, dataEHoraComFuso, deslocamentoDaLoja, faixaComFuso, hojeDaLoja, horaComFuso, horaFixaComFuso, horarioDaLojaComFuso, instanteNaLoja, mesmaHoraDaLoja, naLoja, noCelular,
} from "../fusoDaLoja";

// Bateria da DEC-519: loja e celular em fusos diferentes, e a meia-noite. O fuso do celular entra
// pelo getTimezoneOffset (minutos a somar para chegar ao UTC: Brasilia = 180).
const BRASILIA = "America/Sao_Paulo";
const MANAUS = "America/Manaus";
const RIO_BRANCO = "America/Rio_Branco";
const NORONHA = "America/Noronha";
const CELULAR: Record<string, number> = { [BRASILIA]: 180, [MANAUS]: 240, [RIO_BRANCO]: 300, [NORONHA]: 120 };

const celularEm = (fuso: string) =>
  jest.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(CELULAR[fuso]);

afterEach(() => jest.restoreAllMocks());

describe("a hora da loja e a do celular", () => {
  // 13:00 UTC = 10:00 em Brasilia, 09:00 em Manaus, 08:00 em Rio Branco, 11:00 em Noronha.
  const hora: Record<string, string> = { [BRASILIA]: "10:00", [MANAUS]: "09:00", [RIO_BRANCO]: "08:00", [NORONHA]: "11:00" };
  const fusos = Object.keys(hora);
  const pares = fusos.flatMap((loja) => fusos.map((celular) => [loja, celular] as const));

  it.each(pares)("loja em %s, celular em %s", (loja, celular) => {
    celularEm(celular);
    expect(horaComFuso("2026-12-24T13:00:00Z", loja)).toBe(
      loja === celular ? hora[loja] : `${hora[loja]} (horário da loja) · ${hora[celular]} no seu celular`
    );
  });

  it("nomes diferentes com a mesma hora são o mesmo fuso", () => {
    celularEm(MANAUS);
    expect(horaComFuso("2026-12-24T13:00:00Z", "America/Cuiaba")).toBe("09:00");
    celularEm(BRASILIA);
    expect(mesmaHoraDaLoja("2026-12-24T13:00:00Z", "America/Recife")).toBe(true);
  });

  it.each([undefined, null, "", "Marte/Base"])("fuso %s vale Brasília", (fuso) => {
    celularEm(BRASILIA);
    expect(horaComFuso("2026-12-24T13:00:00Z", fuso)).toBe("10:00");
  });

  it.each([undefined, null, "", "não é data"])("sem instante (%s), nada", (instante) => {
    expect(horaComFuso(instante, MANAUS)).toBeNull();
    expect(naLoja(instante, MANAUS)).toBeNull();
    expect(noCelular(instante)).toBeNull();
  });
});

describe("a meia-noite", () => {
  it("23:30 na loja de Manaus já é o dia seguinte no celular de Brasília", () => {
    celularEm(BRASILIA);
    const i = instanteNaLoja("2026-12-24", "23:30", MANAUS);
    expect(i).toBe("2026-12-25T03:30:00.000Z");
    expect(naLoja(i, MANAUS)).toEqual({ dia: "2026-12-24", hora: "23:30", minutos: 1410 });
    expect(noCelular(i)).toEqual({ dia: "2026-12-25", hora: "00:30", minutos: 30 });
  });

  it("00:30 na loja de Brasília ainda é o dia anterior no celular de Rio Branco", () => {
    celularEm(RIO_BRANCO);
    const i = instanteNaLoja("2026-12-25", "00:30", BRASILIA);
    expect(naLoja(i, BRASILIA)!.dia).toBe("2026-12-25");
    expect(noCelular(i)).toEqual({ dia: "2026-12-24", hora: "22:30", minutos: 1350 });
  });

  it("meia-noite em ponto é 00:00 do dia novo, nunca 24:00", () => {
    expect(naLoja("2026-12-25T03:00:00Z", BRASILIA)).toEqual({ dia: "2026-12-25", hora: "00:00", minutos: 0 });
    expect(naLoja("2026-12-25T02:59:59Z", BRASILIA)).toEqual({ dia: "2026-12-24", hora: "23:59", minutos: 1439 });
  });

  it("o mesmo instante é 'hoje' em dias diferentes: vira o ano em Noronha e não em Rio Branco", () => {
    const i = "2027-01-01T02:00:00Z";
    expect(naLoja(i, NORONHA)!.dia).toBe("2027-01-01");
    expect(naLoja(i, BRASILIA)!.dia).toBe("2026-12-31");
    expect(naLoja(i, RIO_BRANCO)!.dia).toBe("2026-12-31");
  });

  it("loja que fecha 23:45 e abre 00:15 mostra as duas horas certas", () => {
    celularEm(NORONHA);
    expect(horarioDaLojaComFuso("2026-12-24", "23:45", MANAUS)).toBe("23:45 (horário da loja) · 01:45 no seu celular");
    expect(horarioDaLojaComFuso("2026-12-24", "00:15", MANAUS)).toBe("00:15 (horário da loja) · 02:15 no seu celular");
  });
});

it("data e hora do histórico: o dia é o da loja", () => {
  celularEm(BRASILIA);
  expect(dataEHoraComFuso("2026-12-25T03:30:00Z", MANAUS)).toBe("24/12/2026 23:30 (horário da loja) · 00:30 no seu celular");
  expect(dataEHoraComFuso("2026-12-25T03:30:00Z", null)).toBe("25/12/2026 00:30");
  expect(dataEHoraComFuso("", MANAUS)).toBe("");
});

describe("a refeição é na hora da loja", () => {
  const almoco = [{ status: "SCHEDULED", fixedStartTime: "12:00" }];

  it("12:00 de Manaus é 13:00 no celular de Brasília", () => {
    celularEm(BRASILIA);
    const agora = new Date("2026-12-24T16:00:00Z");
    expect(horaFixaComFuso("12:00", MANAUS, agora)).toBe("12:00 (horário da loja) · 13:00 no seu celular");
    expect(horaFixaComFuso("12:00", BRASILIA, agora)).toBe("12:00");
    expect(horaFixaComFuso("--:--", MANAUS, agora)).toBe("--:--");
    expect(mealSignal(almoco, agoraNaLoja(MANAUS, agora).minutos)).toEqual({ phase: "agora", minutesUntil: 0 });
  });

  it("às 12:00 do celular ainda faltam 60 min na loja: nada acende", () => {
    const agora = new Date("2026-12-24T15:00:00Z");
    expect(mealSignal(almoco, agoraNaLoja(MANAUS, agora).minutos)).toBeNull();
    expect(mealSignal(almoco, agoraNaLoja(BRASILIA, agora).minutos)).toEqual({ phase: "agora", minutesUntil: 0 });
  });

  it("o aviso de uma vez por dia usa o dia da loja, não o do celular", () => {
    expect(agoraNaLoja(MANAUS, new Date("2026-12-25T03:15:00Z"))).toEqual({ dia: "2026-12-24", hora: "23:15", minutos: 1395 });
  });
});

describe("expediente, cortes e encaixe: as duas horas", () => {
  const dia = (end: string | null) => [{ date: "2026-12-24", start: "2026-12-24T12:00:00Z", end, workedMinutes: 60 }];
  beforeEach(() => celularEm(BRASILIA));

  it("a faixa inteira aparece nos dois relógios, também com o turno aberto", () => {
    expect(resumoDoExpediente(dia("2026-12-24T22:00:00Z"), "day", MANAUS)!.valor).toBe(
      "08:00–18:00 (horário da loja) · 09:00–19:00 no seu celular"
    );
    expect(resumoDoExpediente(dia(null), "day", MANAUS)!.valor).toBe(
      "08:00–agora (horário da loja) · 09:00–agora no seu celular"
    );
    expect(resumoDoExpediente(dia(null), "day", BRASILIA)!.valor).toBe("09:00–agora");
  });

  it("expediente que passa da meia-noite", () => {
    expect(faixaComFuso("2026-12-25T00:00:00Z", "2026-12-25T04:30:00Z", MANAUS)).toBe(
      "20:00–00:30 (horário da loja) · 21:00–01:30 no seu celular"
    );
    expect(faixaComFuso(null, "2026-12-25T04:30:00Z", MANAUS)).toBeNull();
  });

  it("a hora do corte é a da loja", () => {
    expect(horaDoCorte({ finished_at: "2026-12-25T03:30:00Z" }, MANAUS)).toBe("23:30 (horário da loja) · 00:30 no seu celular");
    expect(horaDoCorte({ finished_at: null }, MANAUS)).toBe("");
  });
});

it("o calendário começa no dia da loja: 00:15 de 01/01 no celular ainda é 31/12 em Manaus", () => {
  const agora = new Date("2027-01-01T03:15:00Z");
  const d = hojeDaLoja(MANAUS, agora);
  expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2026, 12, 31]);
  expect(hojeDaLoja(null, agora).getDate()).toBe(1);
});

describe("ida e volta", () => {
  it.each([BRASILIA, MANAUS, RIO_BRANCO, NORONHA])("todas as meias horas do dia em %s", (fuso) => {
    for (let m = 0; m < 1440; m += 30) {
      const hora = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      expect(naLoja(instanteNaLoja("2028-02-29", hora, fuso), fuso)).toEqual({ dia: "2028-02-29", hora, minutos: m });
    }
  });

  it("a diferença é a do instante: Brasília no horário de verão de 2018", () => {
    expect(deslocamentoDaLoja(new Date("2018-12-24T12:00:00Z"), BRASILIA)).toBe(-120);
    expect(deslocamentoDaLoja(new Date("2018-07-24T12:00:00Z"), BRASILIA)).toBe(-180);
    expect(instanteNaLoja("2018-12-24", "10:00", BRASILIA)).toBe("2018-12-24T12:00:00.000Z");
  });

  it("data que não existe não vira outra", () => {
    expect(instanteNaLoja("2026-02-30", "10:00", MANAUS)).toBeNull();
    expect(instanteNaLoja("2026-12-24", "", MANAUS)).toBeNull();
    expect(horarioDaLojaComFuso("2026-12-24", "", MANAUS)).toBe("");
  });
});
