import { act, renderHook } from "@testing-library/react-native";

import { useMedirAberturaDoApp } from "@hooks/useMedirAberturaDoApp";
import { abrirDias, repetirAgendaPadrao, type DiaDaAgenda } from "@lib/agendaAberta";
import { api } from "@lib/api";
import { medir } from "@lib/medicao";
import { origemDoAtendimento, perfilDaMedicao } from "@lib/passosDaMedicao";
import { useAuthStore } from "@store/auth.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";

// posthog-no-app (DEC-490 e 501): os oito passos que faltavam. Cada um sai uma vez, so depois de o
// servidor aceitar, e so com as opcoes da lista.
jest.mock("@lib/medicao", () => ({ medir: jest.fn(async () => undefined), trocarIdentificador: jest.fn(async () => undefined) }));
jest.mock("@lib/push", () => ({ acaoDoPush: jest.fn(), unregisterDevice: jest.fn(async () => undefined) }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
  aoContaDesativada: jest.fn(),
  renovarSessao: jest.fn(),
  getApiErrorMessage: (_e: unknown, padrao: string) => padrao,
}));

const rede = api as unknown as Record<"get" | "post" | "patch" | "delete", jest.Mock>;
const medidos = () => (medir as jest.Mock).mock.calls;
const prof = () => useProfessionalStore.getState();
const loja = () => useEstablishmentStore.getState();
const iniciais = [useProfessionalStore.getState(), useEstablishmentStore.getState(), useAuthStore.getState()] as const;

const eu = (mais = {}) => ({ id: "p1", name: "Ana", establishment_id: "e1", work_status: "OFF", operation_mode: "QUEUE", ...mais }) as any;
const dia = (date: string) => ({ date, opens: "09:00", closes: "18:00" }) as DiaDaAgenda;
const recusa = (code: string) => Object.assign(new Error(code), { response: { status: 409, data: { code } } });
const linha = { id: "e1", name: "Loja", open_status: "CLOSED" };

beforeEach(() => {
  jest.clearAllMocks();
  for (const verbo of Object.values(rede)) verbo.mockReset().mockResolvedValue({ data: {} });
  rede.get.mockResolvedValue({ data: eu() });
  useProfessionalStore.setState(iniciais[0], true);
  useEstablishmentStore.setState(iniciais[1], true);
  useAuthStore.setState(iniciais[2], true);
});

type Caso = [string, () => Promise<unknown>, unknown[][]];
const CASOS: Caso[] = [
  ["criar o perfil profissional", () => prof().register("Ana"), [["criou_o_perfil", { tipo: "profissional" }]]],
  ["criar a loja", () => loja().quickCreate("Loja", "BARBER"), [["criou_o_perfil", { tipo: "loja" }]]],
  [
    "o dono também atende",
    () => loja().quickCreateProfessional("Ana", "e1"),
    [["criou_o_perfil", { tipo: "profissional" }], ["entrou_na_loja", { caminho: "loja_propria" }]],
  ],
  ["vincular à própria loja", () => prof().affiliate("e1"), [["entrou_na_loja", { caminho: "loja_propria" }]]],
  ["trocar para a própria loja", () => prof().switchEstablishment("e1"), [["entrou_na_loja", { caminho: "loja_propria" }]]],
  ["liberar 1 dia", () => abrirDias([dia("2026-12-28")]), [["liberou_a_agenda", { dias: "1" }]]],
  ["liberar 3 dias", () => abrirDias(["28", "29", "30"].map((d) => dia(`2026-12-${d}`))), [["liberou_a_agenda", { dias: "2_a_7" }]]],
  ["repetir a semana por 31 dias", () => repetirAgendaPadrao("2026-12-28", "2027-01-27"), [["liberou_a_agenda", { dias: "mais_de_7" }]]],
];

describe("medicao dos passos", () => {
  it.each(CASOS)("%s: mede uma vez, sem nada além do passo", async (_nome, agir, eventos) => {
    await agir();
    expect(medidos()).toEqual(eventos);
  });

  it.each(CASOS)("%s: o servidor recusou, nada é medido", async (_nome, agir) => {
    rede.post.mockRejectedValue(recusa("X"));
    await agir().catch(() => undefined);
    expect(medir).not.toHaveBeenCalled();
  });

  it("a segunda loja não conta como perfil novo", async () => {
    useEstablishmentStore.setState({ establishment: linha as any, lojas: [linha as any] });
    await loja().quickCreate("Outra", "BARBER");
    expect(medir).not.toHaveBeenCalled();
  });

  it("o primeiro serviço se distingue dos outros", async () => {
    useProfessionalStore.setState({ professional: eu() });
    const adicionar = () => prof().addMyServiceItem("CUT" as any, "Corte", {} as any);
    await adicionar();
    useProfessionalStore.setState({ myServices: [{ id: "s1" }] as any });
    await adicionar();
    expect(medidos()).toEqual([["cadastrou_servico", { primeiro: "sim" }], ["cadastrou_servico", { primeiro: "nao" }]]);
  });

  describe("entrou na loja", () => {
    const semLoja = eu({ establishment_id: null });

    it("o pedido aceito aparece na releitura, e só na primeira", async () => {
      useProfessionalStore.setState({ professional: semLoja });
      await prof().fetchMe();
      await prof().fetchMe();
      expect(medidos()).toEqual([["entrou_na_loja", { caminho: "pedido" }]]);
    });

    it("o convite aceito conta como convite, mesmo se a primeira releitura falhar", async () => {
      useProfessionalStore.setState({ professional: semLoja });
      rede.get.mockRejectedValueOnce(new Error("rede"));
      await prof().acceptAffiliation("a1");
      expect(medir).not.toHaveBeenCalled();
      await prof().fetchMe();
      expect(medidos()).toEqual([["entrou_na_loja", { caminho: "convite" }]]);
    });

    it("entrar na conta com a loja já vinculada não conta", async () => {
      await prof().fetchMe();
      expect(medir).not.toHaveBeenCalled();
    });
  });

  describe("começou a trabalhar", () => {
    it.each([
      ["Fora, com fila", eu(), "WORKING", [["comecou_a_trabalhar", { modo: "fila", dia_fechado: "nao" }]]],
      ["Fora, só agenda", eu({ operation_mode: "AGENDA_ONLY" }), "WORKING", [["comecou_a_trabalhar", { modo: "so_agenda", dia_fechado: "nao" }]]],
      ["voltou do intervalo", eu({ work_status: "ON_BREAK" }), "WORKING", []],
      ["foi para Fora", eu({ work_status: "WORKING" }), "OFF", []],
    ])("%s", async (_nome, professional, status, eventos) => {
      useProfessionalStore.setState({ professional });
      await prof().updateMyStatus(status as any);
      expect(medidos()).toEqual(eventos);
    });

    it("no dia fechado, e nada se o servidor recusar", async () => {
      useProfessionalStore.setState({ professional: eu() });
      await prof().abrirHoje({} as any);
      expect(medidos()).toEqual([["comecou_a_trabalhar", { modo: "fila", dia_fechado: "sim" }]]);
      (medir as jest.Mock).mockClear();
      useProfessionalStore.setState({ professional: eu() });
      rede.patch.mockRejectedValue(recusa("X"));
      await prof().updateMyStatus("WORKING").catch(() => undefined);
      expect(medir).not.toHaveBeenCalled();
    });
  });

  describe("tentou abrir a loja", () => {
    const abrir = (status = "OPEN") => loja().updateOpenStatus("e1", status).catch(() => undefined);

    it.each([
      ["ESTABLISHMENT_NOBODY_WORKING", "ninguem_trabalhando"],
      ["ESTABLISHMENT_NOT_READY", "falta_servico"],
      ["ESTABLISHMENT_HOURS_REQUIRED", "falta_horario"],
      ["OUTRO_CODIGO", "outro"],
    ])("%s", async (code, resultado) => {
      rede.patch.mockRejectedValue(recusa(code));
      await abrir();
      expect(medidos()).toEqual([["tentou_abrir_a_loja", { resultado }]]);
    });

    it("abriu", async () => {
      await abrir();
      expect(medidos()).toEqual([["tentou_abrir_a_loja", { resultado: "abriu" }]]);
    });

    it("fechar, reabrir depois da pausa e ficar sem rede não contam", async () => {
      await abrir("CLOSED");
      useEstablishmentStore.setState({ establishment: { ...linha, open_status: "TEMPORARILY_CLOSED" } as any });
      await abrir();
      useEstablishmentStore.setState({ establishment: linha as any });
      rede.patch.mockRejectedValue(new Error("Network Error"));
      await abrir();
      expect(medir).not.toHaveBeenCalled();
    });
  });

  it("a origem do atendimento", () => {
    expect(origemDoAtendimento({ targetTime: "2026-12-28T13:00:00Z", has_app: false })).toBe("agendado");
    expect(origemDoAtendimento({ targetTime: null, has_app: false })).toBe("sem_app");
    expect(origemDoAtendimento({ has_app: true })).toBe("app");
    expect(origemDoAtendimento({})).toBe("app");
  });

  it("o perfil de quem abriu", () => {
    expect(perfilDaMedicao(["ROLE_OWNER", "ROLE_PROFESSIONAL"])).toBe("os_dois");
    expect(perfilDaMedicao(["OWNER"])).toBe("dono");
    expect(perfilDaMedicao(["ROLE_PROFESSIONAL"])).toBe("profissional");
    expect(perfilDaMedicao(["ROLE_CLIENT"])).toBe("nenhum");
  });

  it("abriu o app: só depois de entrar, e uma vez por abertura", async () => {
    renderHook(() => useMedirAberturaDoApp());
    expect(medir).not.toHaveBeenCalled();
    const user = { id: "u", email: "a@b.c", roles: ["ROLE_OWNER"] };
    await act(async () => useAuthStore.setState({ isAuthenticated: true, user }));
    await act(async () => useAuthStore.setState({ user: { ...user, roles: ["ROLE_OWNER", "ROLE_PROFESSIONAL"] } }));
    await act(async () => useAuthStore.setState({ isAuthenticated: false, user: null }));
    await act(async () => useAuthStore.setState({ isAuthenticated: true, user }));
    expect(medidos()).toEqual([["abriu_o_app", { perfil: "dono" }]]);
  });
});
