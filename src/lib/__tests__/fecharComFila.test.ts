import fs from "fs";
import path from "path";
import { getApiErrorMessage } from "@lib/api";
import { MENSAGEM_FECHAR_COM_FILA, MENSAGEM_FORA_COM_FILA } from "@lib/fecharComFila";

// mensagem-fechar-loja-com-fila (Andre, 01/12).
describe("fechar a loja com cliente na fila", () => {
  it("a frase e a pedida", () => {
    expect(MENSAGEM_FECHAR_COM_FILA).toBe("Não é possível fechar o estabelecimento com clientes na fila.");
  });

  it("o 409 do Backend vira a frase, mesmo com outra message", () => {
    const erro = { response: { status: 409, data: { code: "ESTABLISHMENT_HAS_ACTIVE_ATTENDANCES", message: "x" } } };
    expect(getApiErrorMessage(erro, "fallback")).toBe(MENSAGEM_FECHAR_COM_FILA);
  });

  it("o painel do dono mostra o aviso de atencao com o atalho para a fila", () => {
    const painel = fs.readFileSync(path.resolve(__dirname, "../../../app/(owner)/(tabs)/dashboard.tsx"), "utf8");
    const trecho = painel.slice(painel.indexOf('code === "ESTABLISHMENT_HAS_ACTIVE_ATTENDANCES"'));
    expect(trecho).toContain("mensagem: MENSAGEM_FECHAR_COM_FILA");
    expect(trecho).toContain('confirmar: "Ver a fila"');
    expect(trecho).toContain('tipo: "atencao"');
    expect(trecho).toContain('router.push("/(owner)/queues"');
  });
});

// frase-fora-com-fila (DEC-290, Andre 02/12).
describe("ficar Fora com cliente na fila", () => {
  it("a frase e a pedida", () => {
    expect(MENSAGEM_FORA_COM_FILA).toBe("Não é possível ficar indisponível com clientes na fila.");
  });

  it("o 409 do Backend vira a frase, mesmo com outra message", () => {
    const erro = { response: { status: 409, data: { code: "PROFESSIONAL_HAS_ACTIVE_ATTENDANCES", message: "x" } } };
    expect(getApiErrorMessage(erro, "fallback")).toBe(MENSAGEM_FORA_COM_FILA);
  });
});
