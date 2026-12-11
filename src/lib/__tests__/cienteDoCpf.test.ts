import { avisoCpfAoAbrir, cienteDoCpf, ERRO_CPF_SEM_PRAZO, ultimoDiaDoCpf } from "@lib/cienteDoCpf";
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

describe("cienteDoCpf (DEC-283: Atualizar e X)", () => {
  const gateway = async () => ({ connected: true, cpf_pending: true, cpf_deadline: "2026-12-07T03:00:00Z" });
  it("sem pendencia: abre direto, sem caixa", async () => {
    const avisoImpl = jest.fn();
    await expect(cienteDoCpf({ gateway: async () => ({ connected: true, cpf_pending: false }), avisoImpl })).resolves.toBe(true);
    expect(avisoImpl).not.toHaveBeenCalled();
  });
  it("Atualizar: abre e leva ao cadastro do CPF", async () => {
    const avisoImpl = jest.fn().mockResolvedValue("acao");
    const irParaOCpf = jest.fn();
    await expect(cienteDoCpf({ gateway, avisoImpl, irParaOCpf })).resolves.toBe(true);
    expect(avisoImpl).toHaveBeenCalledWith(expect.objectContaining({ acao: "Atualizar", tipo: "atencao", titulo: "Informe o seu CPF" }));
    expect(avisoImpl.mock.calls[0][0]).not.toHaveProperty("confirmar");
    expect(irParaOCpf).toHaveBeenCalledTimes(1);
  });
  it("X (ou Voltar): abre, sem ir ao cadastro", async () => {
    const irParaOCpf = jest.fn();
    await expect(cienteDoCpf({ gateway, avisoImpl: jest.fn().mockResolvedValue("fechar"), irParaOCpf })).resolves.toBe(true);
    expect(irParaOCpf).not.toHaveBeenCalled();
  });
  it("Atualizar sem deps de rota: empurra Dados pessoais com o campo do CPF aberto", async () => {
    const { router } = jest.requireMock("expo-router");
    router.push.mockClear?.();
    await cienteDoCpf({ gateway, avisoImpl: jest.fn().mockResolvedValue("acao") });
    expect(router.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/(professional)/settings-account", params: { aviso: "cpf", editar: "cpf" } })
    );
  });
  it("pendente sem prazo: abre direto, sem caixa, e reporta", async () => {
    const avisoImpl = jest.fn();
    const reportar = jest.fn();
    await expect(cienteDoCpf({ gateway: async () => ({ connected: true, cpf_pending: true, cpf_deadline: null }), avisoImpl, reportar })).resolves.toBe(true);
    expect(avisoImpl).not.toHaveBeenCalled();
    expect(reportar).toHaveBeenCalledTimes(1);
  });
  it("gateway falhou: nao trava a abertura", async () => {
    const avisoImpl = jest.fn();
    await expect(cienteDoCpf({ gateway: () => Promise.reject(new Error("x")), avisoImpl })).resolves.toBe(true);
    expect(avisoImpl).not.toHaveBeenCalled();
  });
  it("sem deps: le o gateway pelo cache do react-query", async () => {
    const { queryClient } = jest.requireActual("@lib/queryClient");
    const { CHAVE_GATEWAY } = jest.requireActual("@lib/gateway");
    queryClient.setQueryData(CHAVE_GATEWAY, { connected: true, cpf_pending: false });
    await expect(cienteDoCpf()).resolves.toBe(true);
    queryClient.clear();
  });
});
