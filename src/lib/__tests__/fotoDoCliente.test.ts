import { comAsFotosDoCache, fotosDoCache } from "../fotoDoCliente";
import type { EstablishmentWithProfessionals } from "../types";

const att = (id: string, foto?: string | null) =>
  ({ id, clientName: `C${id}`, client_photo_url: foto }) as never;

const loja = (atual: unknown, fila: unknown[]) =>
  ({ professionals: [{ id: "p1", current_attendance: atual, waiting_list: fila }] }) as unknown as EstablishmentWithProfessionals;

// foto-do-cliente-no-card (DEC-218/220): o WebSocket nunca leva a foto; o cache a devolve ao snapshot.
describe("fotoDoCliente", () => {
  it("guarda a foto por atendimento, com null para quem nao tem", () => {
    const m = fotosDoCache(loja(att("1", "u1"), [att("2"), att("3", "u3")]));
    expect([...m.entries()]).toEqual([["1", "u1"], ["2", null], ["3", "u3"]]);
  });

  it("o snapshot do socket recupera as fotos do cache e nao pede GET", () => {
    const anterior = loja(att("1", "u1"), [att("2", "u2")]);
    const { snapshot, precisaDoGet } = comAsFotosDoCache(loja(att("1"), [att("2")]), anterior);
    expect(precisaDoGet).toBe(false);
    expect(snapshot.professionals[0].current_attendance?.client_photo_url).toBe("u1");
    expect(snapshot.professionals[0].waiting_list[0].client_photo_url).toBe("u2");
  });

  it("atendimento novo no socket pede o GET; o que o socket trouxer nao e apagado", () => {
    const { snapshot, precisaDoGet } = comAsFotosDoCache(loja(att("9", "x"), []), loja(null, []));
    expect(precisaDoGet).toBe(true);
    expect(snapshot.professionals[0].current_attendance?.client_photo_url).toBe("x");
  });

  it("sem cache anterior nem lista nao quebra", () => {
    const { snapshot, precisaDoGet } = comAsFotosDoCache({ professionals: undefined } as never, undefined);
    expect(precisaDoGet).toBe(false);
    expect(snapshot.professionals).toEqual([]);
  });

  it("quem esta agindo e quem a revisao pausou tambem recuperam a foto", () => {
    const p = (foto?: string) => ({
      professionals: [{ id: "p1", current_attendance: null, waiting_list: [], processing_list: [att("7", foto)], paused_attendance: att("8", foto) }],
    }) as never;
    const { snapshot, precisaDoGet } = comAsFotosDoCache(p(), p("u"));
    expect(precisaDoGet).toBe(false);
    expect(snapshot.professionals[0].processing_list?.[0].client_photo_url).toBe("u");
    expect(snapshot.professionals[0].paused_attendance?.client_photo_url).toBe("u");
  });
});
