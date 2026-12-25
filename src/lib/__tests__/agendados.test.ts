import { aPartirDeHoje, paramsDosAgendados, agruparPorDia, tituloDoDia, horaDoAgendado, etiquetaDoAgendado } from "../agendados";
import type { AttendanceHistoryItem } from "../types";

const agora = new Date(2026, 9, 23, 10, 0);
const item = (id: string, quando: Date): AttendanceHistoryItem =>
  ({ id, clientName: id, services: [], totalValue: 30, scheduledTime: quando.toISOString() }) as any;

describe("agendados", () => {
  it("pede SCHEDULED de hoje a hoje+90, 100 por pagina", () => {
    expect(paramsDosAgendados("p1", agora)).toEqual({
      professionalId: "p1",
      dateFrom: "2026-10-23",
      dateTo: "2027-01-21",
      status: "SCHEDULED",
      page: 0,
      size: 100,
    });
  });

  it("titulo: Hoje, Amanha e dia da semana com data", () => {
    expect(tituloDoDia("2026-10-23", agora)).toBe("Hoje");
    expect(tituloDoDia("2026-10-24", agora)).toBe("Amanhã");
    expect(tituloDoDia("2026-10-27", agora)).toMatch(/27\/10$/);
  });

  it("agrupa por dia, ordena pelo horario e ignora data invalida", () => {
    const dias = agruparPorDia(
      [
        item("c", new Date(2026, 9, 24, 9, 0)),
        item("b", new Date(2026, 9, 23, 15, 0)),
        item("a", new Date(2026, 9, 23, 11, 0)),
        { ...item("x", agora), scheduledTime: "lixo" },
      ],
      agora
    );
    expect(dias.map((d) => d.titulo)).toEqual(["Hoje", "Amanhã"]);
    expect(dias[0].itens.map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("hora local do agendamento", () => {
    expect(horaDoAgendado(item("a", new Date(2026, 9, 23, 9, 5)))).toBe("09:05");
    expect(horaDoAgendado({ scheduledTime: "" } as any)).toBe("--:--");
  });
});

describe("etiquetaDoAgendado", () => {
  it("so quem precisa pagar adiantado leva a etiqueta", () => {
    expect(etiquetaDoAgendado({ prepay_required: true } as AttendanceHistoryItem)).toBe("Pagamento adiantado");
    expect(etiquetaDoAgendado({ prepay_required: false } as AttendanceHistoryItem)).toBeNull();
    expect(etiquetaDoAgendado({} as AttendanceHistoryItem)).toBeNull();
  });
});

// fuso-da-loja (DEC-519): celular em Brasilia, loja em Manaus (1 h a menos).
describe("agendados na loja de outro fuso", () => {
  const MANAUS = "America/Manaus";
  const na = (id: string, utc: string, time_zone: string | null = MANAUS) =>
    ({ id, clientName: id, services: [], totalValue: 30, scheduledTime: utc, time_zone }) as any;

  it("mostra a hora da loja e a do celular", () => {
    expect(horaDoAgendado(na("a", "2026-12-24T14:00:00Z"))).toBe("10:00 (horário da loja) · 11:00 no seu celular");
    expect(horaDoAgendado(na("a", "2026-12-24T14:00:00Z", null))).toBe("11:00");
  });

  it("23:30 e 00:30 caem no dia da loja, não no do celular", () => {
    // Na loja: 24/12 às 23:30 e 25/12 às 00:30. No celular, os dois já são 25/12.
    const dias = agruparPorDia(
      [na("depois", "2026-12-25T04:30:00Z"), na("antes", "2026-12-25T03:30:00Z")],
      new Date("2026-12-24T15:00:00Z")
    );
    expect(dias.map((d) => [d.dia, d.titulo, d.itens[0].id])).toEqual([
      ["2026-12-24", "Hoje", "antes"],
      ["2026-12-25", "Amanhã", "depois"],
    ]);
  });

  it("à 00:15 do celular, a loja ainda está em ontem: a busca começa lá e nada de hoje some", () => {
    const agora = new Date("2026-12-25T03:15:00Z");
    expect(paramsDosAgendados("p1", agora).dateFrom).toBe("2026-12-24");
    const itens = [
      na("hoje na loja", "2026-12-25T03:30:00Z"),
      na("ontem na loja", "2026-12-24T03:30:00Z"),
      na("ontem em Brasília", "2026-12-24T20:00:00Z", null),
    ];
    expect(aPartirDeHoje(itens, agora).map((i) => i.id)).toEqual(["hoje na loja"]);
  });

  it("o amanhã atravessa o mês e o ano", () => {
    expect(tituloDoDia("2027-01-01", new Date("2027-01-01T03:30:00Z"), MANAUS)).toBe("Amanhã");
    expect(tituloDoDia("2027-01-01", new Date("2027-01-01T03:30:00Z"))).toBe("Hoje");
  });
});
