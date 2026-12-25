import { api } from "@lib/api";
import {
  maskDiaMes,
  montarHorario,
  marcarHorario,
  cancelarHorario,
  buscarClientesConhecidos,
  sugestoes,
  conflitosDoErro,
  textoDoConflito,
} from "../marcarHorario";
import { buscarAgendados, agendadoDaIntencao } from "../agendados";

jest.mock("@lib/api", () => ({ api: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }));
const { get, post, delete: apagar } = api as unknown as Record<"get" | "post" | "delete", jest.Mock>;

const agora = new Date(2026, 11, 9, 10, 0);

beforeEach(() => jest.clearAllMocks());

describe("montarHorario", () => {
  it("mascara DD/MM", () => {
    expect(maskDiaMes("1")).toBe("1");
    expect(maskDiaMes("1512x")).toBe("15/12");
  });

  it("monta o instante no relogio da loja; janeiro marcado em dezembro e do ano seguinte", () => {
    expect(montarHorario("15/12", "14:30", agora)).toEqual({ iso: new Date(2026, 11, 15, 14, 30).toISOString() });
    expect(montarHorario("05/01", "09:00", agora)).toEqual({ iso: new Date(2027, 0, 5, 9, 0).toISOString() });
  });

  it.each([
    ["15", "14:30", "Informe o dia como DD/MM."],
    ["15/12", "99:00", "Informe a hora como HH:MM."],
    ["31/02", "10:00", "Essa data não existe."],
    ["09/12", "09:00", "Esse horário já passou."],
    ["20/06", "10:00", "Dá para marcar até 90 dias à frente."],
  ])("recusa %s %s", (dia, hora, erro) => {
    expect(montarHorario(dia, hora, agora)).toEqual({ erro });
  });
});

describe("chamadas", () => {
  const base = { nome: " Maria ", serviceItemIds: ["s1"], desiredTime: "2026-12-15T17:30:00.000Z" };

  it("sem app: nome e telefone; com app: so o client_id; o conflito aceito vai junto", async () => {
    await marcarHorario({ ...base, telefone: " (11) 91234-5678 " });
    expect(post).toHaveBeenLastCalledWith("/attendances/intentions/professional/me", {
      client_name: "Maria",
      client_phone: "(11) 91234-5678",
      serviceItemIds: ["s1"],
      desiredTime: base.desiredTime,
    });
    await marcarHorario({ ...base, clientId: "c1", confirmarConflito: true, toleranciaMin: 0 });
    expect(post).toHaveBeenLastCalledWith("/attendances/intentions/professional/me", {
      client_id: "c1",
      serviceItemIds: ["s1"],
      desiredTime: base.desiredTime,
      tolerance_minutes: 0,
      confirm_conflict: true,
    });
  });

  it("cancela pelo id e le os clientes conhecidos", async () => {
    await cancelarHorario("a1");
    expect(apagar).toHaveBeenCalledWith("/attendances/intentions/professional/me/a1");
    get.mockResolvedValueOnce({ data: [{ client_id: null, client_name: "João", client_phone: "x" }] });
    await expect(buscarClientesConhecidos()).resolves.toEqual([{ clientId: null, nome: "João", telefone: "x" }]);
  });

  it("sugere sem acento nem caixa, no maximo 4", () => {
    const todos = ["João", "Joana", "Joaquim", "Joel", "Jonas"].map((nome) => ({ clientId: null, nome, telefone: null }));
    expect(sugestoes(todos, "joa").map((c) => c.nome)).toEqual(["João", "Joana", "Joaquim"]);
    expect(sugestoes(todos, "jo")).toHaveLength(4);
    expect(sugestoes(todos, "  ")).toEqual([]);
  });

  it("le o 409 de conflito e escreve o que o causou", () => {
    expect(conflitosDoErro({ response: { data: { code: "OUTRO" } } })).toBeNull();
    const conflitos = conflitosDoErro({
      response: {
        data: {
          code: "AGENDA_CONFLICT",
          conflicts: [
            { type: "APPOINTMENT", start: new Date(2026, 11, 15, 14, 0).toISOString(), client_name: "Ana" },
            { type: "BREAK" },
            { type: "OUTSIDE_HOURS" },
          ],
        },
      },
    });
    expect(textoDoConflito(conflitos!)).toBe(
      "Já há Ana às 14:00.\nCai em um intervalo seu.\nFica fora do horário de atendimento."
    );
    expect(textoDoConflito([])).toBe("Há um conflito neste horário.");
  });
});

describe("lista de agendados (90 dias)", () => {
  it("soma a fila (todas as paginas) com os horarios futuros, sem repetir", async () => {
    const pagina = Array.from({ length: 100 }, (_, i) => ({ id: `f${i}` }));
    get.mockImplementation(async (url: string, opts?: any) => {
      if (url === "/attendances") return { data: { items: opts.params.page === 0 ? pagina : [{ id: "ultimo" }] } };
      return { data: { intentions: [{ id: "ultimo" }, { id: "futuro", desiredTime: "2027-01-10T12:00:00Z" }] } };
    });
    const itens = await buscarAgendados("p1", agora);
    expect(itens).toHaveLength(102);
    expect(itens[101]).toMatchObject({ id: "futuro", scheduledTime: "2027-01-10T12:00:00Z" });
  });

  it("a intencao vira item da lista, com telefone e quem marcou", () => {
    expect(
      agendadoDaIntencao({ id: "i", estimatedStartTime: "e", booked_by_professional: true, client_phone: "t" })
    ).toMatchObject({ scheduledTime: "e", booked_by_professional: true, client_phone: "t", services: [] });
  });
});

// fuso-da-loja (DEC-519): celular em Brasilia, loja em Manaus (1 h a menos).
describe("marcar na loja de outro fuso", () => {
  const MANAUS = "America/Manaus";

  it("23:30 e 00:30 são as da loja", () => {
    expect(montarHorario("15/12", "23:30", agora, MANAUS)).toEqual({ iso: "2026-12-16T03:30:00.000Z" });
    expect(montarHorario("16/12", "00:30", agora, MANAUS)).toEqual({ iso: "2026-12-16T04:30:00.000Z" });
  });

  it("à 00:15 do celular, 23:30 da véspera ainda dá para marcar na loja", () => {
    const viradaDoAno = new Date("2027-01-01T03:15:00Z"); // 23:15 de 31/12 em Manaus
    expect(montarHorario("31/12", "23:30", viradaDoAno, MANAUS)).toEqual({ iso: "2027-01-01T03:30:00.000Z" });
    expect(montarHorario("31/12", "23:00", viradaDoAno, MANAUS)).toEqual({ erro: "Esse horário já passou." });
    expect(montarHorario("01/01", "00:30", viradaDoAno, MANAUS)).toEqual({ iso: "2027-01-01T04:30:00.000Z" });
  });

  it("o conflito mostra as duas horas", () => {
    expect(textoDoConflito([{ type: "APPOINTMENT", start: "2026-12-15T18:00:00Z", client_name: "Ana" }], MANAUS)).toBe(
      "Já há Ana às 14:00 (horário da loja) · 15:00 no seu celular."
    );
  });
});
