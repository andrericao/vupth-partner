import fs from "fs";
import path from "path";

// telefone-de-contato (Andre, 05/10; mockup v2 aprovado): o profissional
// preenche e edita o numero em Dados cadastrais. So para quem tem perfil
// profissional — o dono sem esse perfil nao ve o campo.
const RAIZ = path.resolve(__dirname, "../../..");
const tela = fs.readFileSync(path.join(RAIZ, "app/(professional)/settings-account.tsx"), "utf8");

describe("telefone de contato em Dados cadastrais", () => {
  it("o campo existe, opcional, com mascara e teclado de telefone", () => {
    expect(tela).toContain('label="Telefone de contato (opcional)"');
    expect(tela).toContain("maskPhone(");
    expect(tela).toContain('keyboardType="phone-pad"');
    expect(tela).toContain('testID="telefone-de-contato"');
  });

  it("salva pelo setContactPhone depois de validar", () => {
    expect(tela).toContain("erroDoTelefoneDeContato(phone)");
    expect(tela).toContain("setContactPhone(phone)");
  });

  it("fica dentro do bloco do perfil profissional", () => {
    const inicio = tela.indexOf("{temPerfilProfissional && (");
    const fim = tela.indexOf("</>", inicio);
    const campo = tela.indexOf('label="Telefone de contato (opcional)"');
    expect(inicio).toBeGreaterThan(-1);
    expect(campo).toBeGreaterThan(inicio);
    expect(campo).toBeLessThan(fim);
  });
});

// instagram-do-profissional (DEC-405, contrato BAK-14): opcional, ao lado do telefone.
describe("instagram do profissional em Dados cadastrais", () => {
  it("o campo vem logo depois do telefone, opcional, e salva pelo setInstagram", () => {
    const telefone = tela.indexOf('label="Telefone de contato (opcional)"');
    const campo = tela.indexOf('label="Instagram (opcional)"');
    const cpf = tela.indexOf('label="CPF (opcional)"');
    expect(campo).toBeGreaterThan(telefone);
    expect(campo).toBeLessThan(cpf);
    expect(tela).toContain('testID="instagram-do-profissional"');
    expect(tela).toContain("setInstagram(instagram)");
  });
});
