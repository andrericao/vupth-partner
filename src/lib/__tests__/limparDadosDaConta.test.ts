import * as SecureStore from "expo-secure-store";
import { QueryObserver } from "@tanstack/react-query";
import { queryClient } from "@lib/queryClient";
import { limparDadosDaConta } from "@lib/limparDadosDaConta";
import { limparUltimaFila } from "@lib/ultimaFila";
import { useAttendanceStore } from "@store/attendance.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { useIntervalStore } from "@store/interval.store";
import { useProfessionalStore } from "@store/professional.store";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@lib/ultimaFila", () => ({ limparUltimaFila: jest.fn().mockResolvedValue(undefined) }));

describe("conferir-dados-ao-sair: nada da conta fica no aparelho", () => {
  beforeEach(() => jest.clearAllMocks());
  afterAll(() => queryClient.clear());

  it("o cache das respostas da API some (saldo, foto, pagamentos)", async () => {
    queryClient.setQueryData(["saldo-do-profissional", "balance", "mes", null], { balance: 113.81 });
    queryClient.setQueryData(["minha-foto"], "http://r2/a.jpg");
    queryClient.setQueryData(["pending-payments"], { awaiting_count: 1 });
    await limparDadosDaConta();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it("a resposta que chega depois de sair nao volta para o cache", async () => {
    let responder: (v: string) => void = () => {};
    const obs = new QueryObserver(queryClient, {
      queryKey: ["minha-foto"],
      queryFn: () => new Promise<string>((r) => { responder = r; }),
    });
    const parar = obs.subscribe(() => {});
    await limparDadosDaConta();
    responder("http://r2/da-outra-conta.jpg");
    await new Promise((r) => setTimeout(r, 0));
    expect(queryClient.getQueryData(["minha-foto"])).toBeUndefined();
    parar();
  });

  it("as stores voltam ao inicio: loja, lojas, profissional, atendimento e refeicoes", async () => {
    useEstablishmentStore.setState({ establishment: { id: "l1" } as any, lojas: [{ id: "l1" }] as any });
    useProfessionalStore.setState({ professional: { id: "p1" } as any, myServices: [{ id: "s1" }] as any });
    useAttendanceStore.setState({ atendimentoIniciado: { id: "a1" } as any, history: [{ id: "a0" }] as any });
    useIntervalStore.setState({ intervals: [{ intervalId: "i1" }] as any });
    await limparDadosDaConta();
    expect(useEstablishmentStore.getState()).toMatchObject({ establishment: null, lojas: [] });
    expect(useProfessionalStore.getState()).toMatchObject({ professional: null, myServices: [] });
    expect(useAttendanceStore.getState()).toMatchObject({ atendimentoIniciado: null, history: [], professionals: [] });
    expect(useIntervalStore.getState().intervals).toEqual([]);
  });

  it("apaga o que estava gravado; as preferencias do aparelho ficam", async () => {
    await limparDadosDaConta();
    const apagadas = (SecureStore.deleteItemAsync as jest.Mock).mock.calls.map(([k]) => k).sort();
    expect(apagadas).toEqual(["custos_calculo", "vupth_establishment", "vupth_owner_name", "vupth_professional"]);
    expect(limparUltimaFila).toHaveBeenCalled();
  });

  it("falha do armazenamento nao impede de sair", async () => {
    (SecureStore.deleteItemAsync as jest.Mock).mockImplementation(async (k: string) => {
      if (k === "custos_calculo" || k === "vupth_owner_name") throw new Error("x");
    });
    await expect(limparDadosDaConta()).resolves.toBeUndefined();
  });
});
