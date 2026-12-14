import { api } from "@lib/api";
import {
  aceitarComRecusas,
  avisoDoLembrete,
  buscarLembrete,
  buscarPreviaDoAceite,
  esconderLembreteDaSemana,
  janelaDeLiberar,
  janelaDoMes,
  perguntarQuemEntra,
  primeiraAberturaDoDia,
  quemEHora,
} from "../agendaLiberada";

jest.mock("@lib/api", () => ({ api: { get: jest.fn(), patch: jest.fn(), put: jest.fn() } }));
jest.mock("@lib/armazenamentoOpcional", () => {
  const mem: Record<string, string> = {};
  return {
    lerItem: jest.fn(async (k: string) => mem[k] ?? null),
    gravarItem: jest.fn(async (k: string, v: string) => {
      mem[k] = v;
      return true;
    }),
  };
});

const get = api.get as jest.Mock;
const patch = api.patch as jest.Mock;
const put = api.put as jest.Mock;
const hoje = new Date(2026, 11, 10, 9, 0);
const pedido = (id: string, nome: string | null, h?: number) =>
  ({ id, client_name: nome, desired_time: h === undefined ? null : new Date(2026, 11, 12, h, 0).toISOString() }) as any;

beforeEach(() => jest.clearAllMocks());

describe("janelas", () => {
  it("libera de hoje a 365 dias", () => {
    expect(janelaDeLiberar(hoje)).toEqual({ from: "2026-12-10", to: "2027-12-10" });
  });
  it("mes atual comeca hoje; mes seguinte, no dia 1", () => {
    expect(janelaDoMes({ ano: 2026, mes: 11 }, hoje)).toEqual({ from: "2026-12-10", to: "2026-12-31" });
    expect(janelaDoMes({ ano: 2027, mes: 1 }, hoje)).toEqual({ from: "2027-02-01", to: "2027-02-28" });
  });
});

describe("previa e aceite", () => {
  it("previa aceita lista ou {items}", async () => {
    get.mockResolvedValueOnce({ data: [pedido("a", "Ana")] });
    expect(await buscarPreviaDoAceite("a")).toHaveLength(1);
    expect(get).toHaveBeenCalledWith("/attendances/cut-requests/a/accept-preview");
    get.mockResolvedValueOnce({ data: { items: [pedido("a", "Ana"), pedido("b", "Bia")] } });
    expect(await buscarPreviaDoAceite("a")).toHaveLength(2);
    get.mockResolvedValueOnce({ data: null });
    expect(await buscarPreviaDoAceite("a")).toEqual([]);
  });
  it("aceite sem recusa vai sem corpo; com recusa, refuse_ids", async () => {
    await aceitarComRecusas("a", []);
    expect(patch).toHaveBeenLastCalledWith("/attendances/cut-requests/a/accept");
    await aceitarComRecusas("a", ["b"]);
    expect(patch).toHaveBeenLastCalledWith("/attendances/cut-requests/a/accept", { refuse_ids: ["b"] });
  });
  it("quemEHora: nome e hora; sem nome, Cliente; sem hora, so o nome", () => {
    expect(quemEHora(pedido("a", "Ana", 14))).toBe("Ana às 14:00");
    expect(quemEHora(pedido("a", "  ", 9))).toBe("Cliente às 09:00");
    expect(quemEHora(pedido("a", "Ana"))).toBe("Ana");
    expect(quemEHora({ client_name: "Ana", desired_time: "xx" } as any)).toBe("Ana");
  });
});

describe("perguntarQuemEntra", () => {
  const previa = [pedido("a", "Ana", 10), pedido("b", "Bia", 14), pedido("c", null, 15)];
  it("so o proprio pedido: nao pergunta", async () => {
    const escolher = jest.fn();
    expect(await perguntarQuemEntra("a", [pedido("a", "Ana")], { escolher, confirmar: jest.fn() })).toEqual([]);
    expect(escolher).not.toHaveBeenCalled();
  });
  it("voltar devolve null; aceitar todos, nenhuma recusa", async () => {
    const confirmar = jest.fn();
    expect(await perguntarQuemEntra("a", previa, { escolher: async () => null, confirmar })).toBeNull();
    const escolher = jest.fn(async () => "todos" as const);
    expect(await perguntarQuemEntra("a", previa, { escolher, confirmar })).toEqual([]);
    expect((escolher.mock.calls[0] as any)[0].mensagem).toContain("• Bia às 14:00\n• Cliente às 15:00");
    expect(confirmar).not.toHaveBeenCalled();
  });
  it("escolher: pergunta um por um e junta as recusas", async () => {
    const confirmar = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const r = await perguntarQuemEntra("a", previa, { escolher: async () => "escolher", confirmar });
    expect(r).toEqual(["b"]);
    expect(confirmar).toHaveBeenCalledTimes(2);
    expect(confirmar.mock.calls[1][0].titulo).toBe("Cliente");
  });
});

describe("lembrete", () => {
  it("le o lembrete com padroes", async () => {
    get.mockResolvedValueOnce({
      data: { pending_soon: 2, next_week_reminder: true, next_week_start: "2026-12-14", next_week_reminder_hidden: false },
    });
    expect(await buscarLembrete()).toEqual({
      pendentesEmBreve: 2,
      semanaQueVem: true,
      inicioDaSemana: "2026-12-14",
      escondido: false,
    });
    get.mockResolvedValueOnce({ data: undefined });
    expect(await buscarLembrete()).toEqual({ pendentesEmBreve: 0, semanaQueVem: false, inicioDaSemana: null, escondido: false });
  });
  it("esconder manda hidden", async () => {
    await esconderLembreteDaSemana(true);
    expect(put).toHaveBeenCalledWith("/professional/me/agenda-reminder/next-week", { hidden: true });
  });
  it("aviso: pendentes passam na frente; semana so sem esconder", () => {
    const base = { pendentesEmBreve: 0, semanaQueVem: false, inicioDaSemana: null, escondido: false };
    expect(avisoDoLembrete({ ...base, pendentesEmBreve: 1, semanaQueVem: true })?.mensagem).toContain("1 solicitação ");
    expect(avisoDoLembrete({ ...base, pendentesEmBreve: 3 })?.mensagem).toContain("3 solicitações");
    expect(avisoDoLembrete({ ...base, semanaQueVem: true, inicioDaSemana: "2026-12-14" })?.mensagem).toContain("de 14/12");
    expect(avisoDoLembrete({ ...base, semanaQueVem: true })?.mensagem).toContain("da semana para");
    expect(avisoDoLembrete({ ...base, semanaQueVem: true, escondido: true })).toBeNull();
    expect(avisoDoLembrete(base)).toBeNull();
  });
  it("primeira abertura do dia so uma vez", async () => {
    expect(await primeiraAberturaDoDia(hoje)).toBe(true);
    expect(await primeiraAberturaDoDia(hoje)).toBe(false);
    expect(await primeiraAberturaDoDia(new Date(2026, 11, 11))).toBe(true);
  });
});
