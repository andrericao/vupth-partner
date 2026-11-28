import { linhaDaVersao } from "@lib/linhaDaVersao";

// Andre, 26/09: "na versao web deve aparecer sim a versao do app e a data".
// No navegador o expo-updates nao tem runtime, canal nem OTA — a linha saia
// "bundle embutido (nenhum OTA aplicado)". A web mostra a versao do app.json e
// a data/hora do build (carimbada pelo build:web).
describe("linhaDaVersao", () => {
  const ota = {
    runtimeVersion: "1.4.0",
    channel: "preview",
    updateId: "abcdef1234567890",
    createdAt: new Date(2026, 8, 26, 15, 30),
  };

  it("no aparelho: runtime, canal e o OTA com data e hora", () => {
    const l = linhaDaVersao({ plataforma: "android", versaoApp: "1.4.0", updates: ota });
    expect(l).toMatch(/^1\.4\.0 · preview · OTA abcdef12 · /);
    expect(l).toMatch(/26\/09\/2026|9\/26\/2026|2026/);
  });

  it("no aparelho sem OTA: diz que e o bundle embutido", () => {
    const l = linhaDaVersao({
      plataforma: "android",
      versaoApp: "1.4.0",
      updates: { runtimeVersion: "1.4.0", channel: "preview", updateId: null, createdAt: null },
    });
    expect(l).toBe("1.4.0 · preview · bundle embutido (nenhum OTA aplicado)");
  });

  it("na web: versao do app e a data do build", () => {
    const l = linhaDaVersao({
      plataforma: "web",
      versaoApp: "1.4.0",
      updates: { runtimeVersion: null, channel: null, updateId: null, createdAt: null },
      dataDoBuild: "2026-09-26T18:30:00Z",
    });
    expect(l).toMatch(/^1\.4\.0 · web · /);
    expect(l).toMatch(/2026/);
    expect(l).not.toMatch(/bundle embutido/);
  });

  it("na web sem a data do build (dev local): so a versao", () => {
    const l = linhaDaVersao({
      plataforma: "web",
      versaoApp: "1.4.0",
      updates: { runtimeVersion: null, channel: null, updateId: null, createdAt: null },
    });
    expect(l).toBe("1.4.0 · web");
  });

  it("com o commit carimbado: entra no fim da linha (aparelho e web)", () => {
    expect(linhaDaVersao({ plataforma: "android", updates: { ...ota, updateId: null }, commit: "dc28e95" }))
      .toBe("1.4.0 · preview · bundle embutido (nenhum OTA aplicado) · dc28e95");
    expect(
      linhaDaVersao({ plataforma: "web", versaoApp: "1.4.0", updates: {}, commit: "dc28e95" })
    ).toBe("1.4.0 · web · dc28e95");
  });
});

// data-no-formato-brasileiro (28/11): a data da linha da versao e sempre dd/mm/aaaa, em Brasilia.
describe("linhaDaVersao — data no formato brasileiro", () => {
  it("05/03 nao vira 03/05, e 25/12 aparece como 25/12/aaaa (hora de Brasilia)", () => {
    const l = linhaDaVersao({ plataforma: "web", versaoApp: "1.6.0", updates: {}, dataDoBuild: "2026-03-05T15:00:00Z" });
    expect(l).toMatch(/ · 05\/03\/2026 12:00:00$/);
    const n = linhaDaVersao({ plataforma: "web", versaoApp: "1.6.0", updates: {}, dataDoBuild: "2026-12-25T02:30:00Z" });
    // 02:30 UTC ainda e 24/12 em Brasilia: o dia segue o fuso de Brasilia, nao o UTC.
    expect(n).toMatch(/ · 24\/12\/2026 23:30:00$/);
  });
});

