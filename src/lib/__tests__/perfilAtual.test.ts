import { TROCA, esperandoPorVoce, mensagemComPerfil, perfilDaRota, temOsDoisPerfis } from "@lib/perfilAtual";

const OS_DOIS = ["OWNER", "PROFESSIONAL"];

describe("perfilAtual (troca-de-perfil, DEC-437)", () => {
  it("so quem e dono E profissional tem o que trocar", () => {
    expect(temOsDoisPerfis(OS_DOIS)).toBe(true);
    expect(temOsDoisPerfis(["OWNER"])).toBe(false);
    expect(temOsDoisPerfis(["PROFESSIONAL", "CLIENT"])).toBe(false);
    expect(temOsDoisPerfis(undefined)).toBe(false);
    expect(temOsDoisPerfis(null)).toBe(false);
  });

  it("a troca leva sempre ao OUTRO perfil", () => {
    expect(perfilDaRota(TROCA.dono.rota)).toBe("profissional");
    expect(perfilDaRota(TROCA.profissional.rota)).toBe("dono");
  });

  it("rota que nao e de um dos dois nao tem perfil", () => {
    expect(perfilDaRota("/")).toBeNull();
    expect(perfilDaRota(null)).toBeNull();
  });

  it("o aviso diz em qual perfil abre, so para quem tem os dois", () => {
    const rota = "/(professional)/cut-requests";
    expect(mensagemComPerfil("Ana pediu um corte.", rota, OS_DOIS)).toBe(
      "Ana pediu um corte.\n\nAbre no seu perfil de profissional."
    );
    expect(mensagemComPerfil("", "/(owner)/affiliations?establishmentId=1", OS_DOIS)).toBe("Abre no seu perfil de proprietário.");
    expect(mensagemComPerfil("Ana pediu um corte.", rota, ["PROFESSIONAL"])).toBe("Ana pediu um corte.");
    expect(mensagemComPerfil("Posse aceita.", "/", OS_DOIS)).toBe("Posse aceita.");
  });

  it("quantos esperam por voce: nada enquanto nao se sabe", () => {
    expect(esperandoPorVoce(undefined)).toBeNull();
    expect(esperandoPorVoce(0)).toBe("Ninguém esperando por você");
    expect(esperandoPorVoce(1)).toBe("1 cliente esperando por você");
    expect(esperandoPorVoce(3)).toBe("3 clientes esperando por você");
  });
});
