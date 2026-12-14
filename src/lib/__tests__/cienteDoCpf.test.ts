import {
  _zerarDiaNaMemoria,
  avisoCpfAoAbrir,
  avisoDoCpfDoDia,
  CHAVE_DIA_DO_AVISO,
  diaLocal,
  ERRO_CPF_SEM_PRAZO,
  ultimoDiaDoCpf,
} from "@lib/cienteDoCpf";
import { TEXTO_CPF_PENDENTE } from "@lib/gateway";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

// O dia esperado e calculado no fuso da maquina, como o app faz no do aparelho (DEC-274).
const vespera = (iso: string) => {
  const d = new Date(new Date(iso).getTime() - 1);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

describe("ultimoDiaDoCpf", () => {
  it("a 00:00 do dia da trava vira a vespera (07/12 03:00Z = 06/12 em Brasilia)", () => {
    expect(ultimoDiaDoCpf("2026-12-07T03:00:00Z")).toBe(vespera("2026-12-07T03:00:00Z"));
    if (new Date("2026-12-07T03:00:00Z").getTimezoneOffset() === 180) {
      expect(ultimoDiaDoCpf("2026-12-07T03:00:00Z")).toBe("06/12");
    }
  });
  it("sem data ou data invalida: null", () => {
    expect(ultimoDiaDoCpf(null)).toBeNull();
    expect(ultimoDiaDoCpf(undefined)).toBeNull();
    expect(ultimoDiaDoCpf("amanha")).toBeNull();
  });
});

describe("avisoCpfAoAbrir", () => {
  it("sem pendencia (ou sem gateway) nao ha aviso", () => {
    expect(avisoCpfAoAbrir(null)).toBeNull();
    expect(avisoCpfAoAbrir({ connected: true, cpf_pending: false, cpf_required: true })).toBeNull();
  });
  it("dentro do prazo: diz ate quando", () => {
    const a = avisoCpfAoAbrir({ connected: true, cpf_pending: true, cpf_required: false, cpf_deadline: "2026-12-07T03:00:00Z" });
    expect(a?.titulo).toBe("Informe o seu CPF");
    expect(a?.mensagem).toContain(`Você tem até ${vespera("2026-12-07T03:00:00Z")} para informar o seu CPF.`);
    expect(a?.mensagem).toContain("ninguém mais entra na sua fila");
  });
  it("dentro do prazo: a mensagem comeca pela data, nunca sem ela", () => {
    const a = avisoCpfAoAbrir({ connected: true, cpf_pending: true, cpf_deadline: "2026-12-07T03:00:00Z" });
    expect(a?.mensagem).toMatch(/^Você tem até \d{2}\/\d{2} para informar o seu CPF\./);
    expect(a?.mensagem).not.toContain("Informe o seu CPF em Configurações");
  });
  it.each([undefined, null, "", "amanha"])("pendente sem prazo valido (%p): sem aviso e o erro vai ao Sentry", (cpf_deadline) => {
    const reportar = jest.fn();
    expect(avisoCpfAoAbrir({ connected: true, cpf_pending: true, cpf_deadline }, reportar)).toBeNull();
    expect(reportar).toHaveBeenCalledTimes(1);
    expect(String(reportar.mock.calls[0][0].message)).toContain(ERRO_CPF_SEM_PRAZO);
  });
  it("trava valendo sem prazo: o texto da trava, sem erro", () => {
    const reportar = jest.fn();
    expect(avisoCpfAoAbrir({ connected: true, cpf_pending: true, cpf_required: true }, reportar)?.titulo).toBe("CPF pendente");
    expect(reportar).not.toHaveBeenCalled();
  });
  it("trava valendo: o texto da trava", () => {
    const a = avisoCpfAoAbrir({ connected: true, cpf_pending: true, cpf_required: true, cpf_deadline: "2026-12-07T03:00:00Z" });
    expect(a).toEqual({ titulo: "CPF pendente", mensagem: `${TEXTO_CPF_PENDENTE} Informe em Configurações.` });
  });
});

describe("avisoDoCpfDoDia (DEC-283: Atualizar e X; DEC-323: uma vez por dia)", () => {
  const gateway = async () => ({ connected: true, cpf_pending: true, cpf_deadline: "2026-12-07T03:00:00Z" });
  const hoje = () => new Date(2026, 11, 11, 9, 0);
  // armazem falso: comeca vazio a cada teste
  let guardado: Record<string, string>;
  const ler = async (k: string) => guardado[k] ?? null;
  const gravar = async (k: string, v: string) => {
    guardado[k] = v;
    return true;
  };
  beforeEach(() => {
    guardado = {};
    _zerarDiaNaMemoria();
  });
  const base = { ler, gravar, hoje };

  it("diaLocal: AAAA-MM-DD do aparelho", () => {
    expect(diaLocal(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
  it("sem pendencia: nada, e o dia nao e gasto", async () => {
    const avisoImpl = jest.fn();
    await expect(avisoDoCpfDoDia({ ...base, gateway: async () => ({ connected: true, cpf_pending: false }), avisoImpl })).resolves.toBe(false);
    expect(avisoImpl).not.toHaveBeenCalled();
    expect(guardado[CHAVE_DIA_DO_AVISO]).toBeUndefined();
  });
  it("Atualizar: leva ao cadastro do CPF e guarda o dia", async () => {
    const avisoImpl = jest.fn().mockResolvedValue("acao");
    const irParaOCpf = jest.fn();
    await expect(avisoDoCpfDoDia({ ...base, gateway, avisoImpl, irParaOCpf })).resolves.toBe(true);
    expect(avisoImpl).toHaveBeenCalledWith(expect.objectContaining({ acao: "Atualizar", tipo: "atencao", titulo: "Informe o seu CPF" }));
    expect(irParaOCpf).toHaveBeenCalledTimes(1);
    expect(guardado[CHAVE_DIA_DO_AVISO]).toBe("2026-12-11");
  });
  it("X (ou Voltar): fecha, sem ir ao cadastro", async () => {
    const irParaOCpf = jest.fn();
    await expect(avisoDoCpfDoDia({ ...base, gateway, avisoImpl: jest.fn().mockResolvedValue("fechar"), irParaOCpf })).resolves.toBe(true);
    expect(irParaOCpf).not.toHaveBeenCalled();
  });
  it("uma vez por dia: no mesmo dia nao abre de novo; no dia seguinte abre", async () => {
    const avisoImpl = jest.fn().mockResolvedValue("fechar");
    await avisoDoCpfDoDia({ ...base, gateway, avisoImpl });
    await expect(avisoDoCpfDoDia({ ...base, gateway, avisoImpl })).resolves.toBe(false);
    expect(avisoImpl).toHaveBeenCalledTimes(1);
    _zerarDiaNaMemoria();
    await expect(avisoDoCpfDoDia({ ...base, gateway, avisoImpl })).resolves.toBe(false); // o armazem lembra
    await expect(avisoDoCpfDoDia({ ...base, hoje: () => new Date(2026, 11, 12, 8, 0), gateway, avisoImpl })).resolves.toBe(true);
    expect(avisoImpl).toHaveBeenCalledTimes(2);
  });
  it("sem o armazem (build sem o nativo): a memoria segura o mesmo dia", async () => {
    const avisoImpl = jest.fn().mockResolvedValue("fechar");
    const semArmazem = { hoje, ler: async () => null, gravar: async () => false };
    await avisoDoCpfDoDia({ ...semArmazem, gateway, avisoImpl });
    await expect(avisoDoCpfDoDia({ ...semArmazem, gateway, avisoImpl })).resolves.toBe(false);
    expect(avisoImpl).toHaveBeenCalledTimes(1);
  });
  it("Atualizar sem deps de rota: empurra Dados pessoais com o campo do CPF aberto", async () => {
    const { router } = jest.requireMock("expo-router");
    router.push.mockClear?.();
    await avisoDoCpfDoDia({ ...base, gateway, avisoImpl: jest.fn().mockResolvedValue("acao") });
    expect(router.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/(professional)/settings-account", params: { aviso: "cpf", editar: "cpf" } })
    );
  });
  it("pendente sem prazo: sem caixa, e reporta", async () => {
    const avisoImpl = jest.fn();
    const reportar = jest.fn();
    await expect(avisoDoCpfDoDia({ ...base, gateway: async () => ({ connected: true, cpf_pending: true, cpf_deadline: null }), avisoImpl, reportar })).resolves.toBe(false);
    expect(avisoImpl).not.toHaveBeenCalled();
    expect(reportar).toHaveBeenCalledTimes(1);
  });
  it("gateway falhou: nada", async () => {
    const avisoImpl = jest.fn();
    await expect(avisoDoCpfDoDia({ ...base, gateway: () => Promise.reject(new Error("x")), avisoImpl })).resolves.toBe(false);
    expect(avisoImpl).not.toHaveBeenCalled();
  });
  it("sem deps: le o gateway pelo cache do react-query e o armazem opcional", async () => {
    const { queryClient } = jest.requireActual("@lib/queryClient");
    const { CHAVE_GATEWAY } = jest.requireActual("@lib/gateway");
    queryClient.setQueryData(CHAVE_GATEWAY, { connected: true, cpf_pending: false });
    await expect(avisoDoCpfDoDia()).resolves.toBe(false);
    queryClient.clear();
  });
});
