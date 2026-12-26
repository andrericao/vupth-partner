import { api } from "@lib/api";
import { aceitarComRecusas } from "@lib/agendaLiberada";
import { medir, trocarIdentificador } from "@lib/medicao";
import { confirmarRecebimento, recusarRecebimento } from "@lib/pagamento";
import { decidirPeloPush } from "@lib/pushDecisao";
import { useAttendanceStore } from "@store/attendance.store";
import { useAuthStore } from "@store/auth.store";

// posthog-no-app, passo 2 (DEC-501): cada passo sai uma vez, depois de o servidor aceitar.
jest.mock("@lib/medicao", () => ({ medir: jest.fn(async () => undefined), trocarIdentificador: jest.fn(async () => undefined) }));
jest.mock("@lib/push", () => ({ acaoDoPush: jest.fn(), unregisterDevice: jest.fn(async () => undefined) }));
jest.mock("@lib/jwt", () => ({ getRolesFromToken: () => [], decodeToken: jest.fn() }));
jest.mock("@lib/limparDadosDaConta", () => ({ limparDadosDaConta: jest.fn(async () => undefined) }));
jest.mock("@lib/api", () => {
  const ok = () => jest.fn(async () => ({ data: {} }));
  return {
    api: { get: ok(), post: ok(), patch: ok(), put: ok(), delete: ok() },
    aoContaDesativada: jest.fn(),
    renovarSessao: jest.fn(),
  };
});

const conta = () => useAuthStore.getState();
const fila = () => useAttendanceStore.getState();
const aceitou = ["respondeu_solicitacao", { resposta: "aceitou" }];
const recusou = ["respondeu_solicitacao", { resposta: "recusou" }];

const CASOS: [string, () => Promise<unknown>, unknown[]][] = [
  ["finalizar", () => fila().finishAttendance("a1"), ["finalizou_atendimento", {}]],
  ["Recebi", () => confirmarRecebimento("a1", 30), ["confirmou_pagamento", {}]],
  ["aceitar a solicitação", () => fila().acceptCutRequest("c1"), aceitou],
  ["recusar a solicitação", () => fila().refuseCutRequest("c1"), recusou],
  ["aceitar recusando os outros", () => aceitarComRecusas("c1", ["c2", "c3"]), aceitou],
  ["aceitar pelo push", () => decidirPeloPush({ type: "CUT_REQUESTED", cutRequestId: "c1" }, "aceitar"), aceitou],
  ["recusar pelo push", () => decidirPeloPush({ type: "CUT_REQUESTED", cutRequestId: "c1" }, "recusar"), recusou],
  ["Recebi pelo push", () => decidirPeloPush({ type: "PAYMENT_CLAIMED", attendanceId: "a1" }, "aceitar"), ["confirmou_pagamento", {}]],
];

beforeEach(() => jest.clearAllMocks());

describe("medicao nas acoes", () => {
  it.each(CASOS)("%s: mede uma vez, sem nada alem do passo", async (_nome, agir, evento) => {
    await agir();
    expect((medir as jest.Mock).mock.calls).toEqual([evento]);
  });

  it.each(CASOS)("%s: o servidor recusou, nada e medido", async (_nome, agir) => {
    for (const verbo of ["post", "patch"] as const) (api[verbo] as jest.Mock).mockRejectedValueOnce(new Error("409"));
    await agir().catch(() => undefined);
    expect(medir).not.toHaveBeenCalled();
    (api.post as jest.Mock).mockReset().mockResolvedValue({ data: {} });
    (api.patch as jest.Mock).mockReset().mockResolvedValue({ data: {} });
  });

  it("a conta criada so conta depois de entrar, e uma vez (DEC-510)", async () => {
    const entrar = () => {
      (api.post as jest.Mock).mockResolvedValueOnce({ data: { user: { id: "u", email: "a@b.c" }, tokens: { access_token: "a", refresh_token: "r" } } });
      return conta().login("a@b.c", "senha");
    };
    await conta().register("a@b.c", "senha");
    expect(medir).not.toHaveBeenCalled();
    await entrar();
    expect((medir as jest.Mock).mock.calls).toEqual([["criou_a_conta", {}]]);
    await entrar();
    expect(medir).toHaveBeenCalledTimes(1);
  });

  it("cadastro recusado: entrar depois nao conta como conta criada", async () => {
    (api.post as jest.Mock).mockRejectedValueOnce(new Error("409"));
    await conta().register("a@b.c", "senha").catch(() => undefined);
    (api.post as jest.Mock).mockResolvedValueOnce({ data: { user: { id: "u", email: "a@b.c" }, tokens: { access_token: "a", refresh_token: "r" } } });
    await conta().login("a@b.c", "senha");
    expect(medir).not.toHaveBeenCalled();
  });

  it("recusar o pagamento nao conta como confirmado", async () => {
    await recusarRecebimento("a1");
    await decidirPeloPush({ type: "PAYMENT_CLAIMED", attendanceId: "a1" }, "recusar");
    expect(medir).not.toHaveBeenCalled();
  });

  it("sair da conta e excluir a conta trocam o codigo da medicao", async () => {
    await conta().logout();
    expect(trocarIdentificador).toHaveBeenCalledTimes(1);
    await conta().deleteAccount("senha");
    expect(trocarIdentificador).toHaveBeenCalledTimes(2);
  });

  it("senha errada ao excluir: a sessao segue, e o codigo tambem", async () => {
    (api.delete as jest.Mock).mockRejectedValueOnce(new Error("422"));
    await expect(conta().deleteAccount("errada")).rejects.toThrow("422");
    expect(trocarIdentificador).not.toHaveBeenCalled();
  });
});
