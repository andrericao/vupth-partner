import {
  chaveDoCronometro,
  emRevisao,
  etapaAberta,
  minutosQueFaltam,
  mudarTempo,
  parteQueAgiu,
  perguntaDaFinalizacao,
  porTempo,
  revisaoAberta,
  temTempoAgindo,
  tempoSugerido,
  textoDasRevisoes,
  textoDoTempo,
} from "../deixarAgindo";
import { queueMenuActions } from "../queueCard";
import { motivoDoBloqueio } from "../motivoDoBloqueio";

const FIM = "2026-12-25T15:00:00Z";
const em = (min: number) => Date.parse(FIM) - min * 60_000;
const pintura = (review_count = 0, status = "IN_PROGRESS") =>
  ({ id: "a1", status, estimatedMinutes: 60, processing: { application_minutes: 15, review_count } }) as never;
const corte = { id: "a2", status: "IN_PROGRESS", estimatedMinutes: 30 } as never;

describe("deixar agindo (DEC-539 a 556)", () => {
  it.each([
    [12, "Faltam 12 min"],
    [0.5, "Faltam 1 min"],
    [0, "Tempo completo"],
    [-0.5, "Tempo completo"],
    [-3, "Passou 3 min"],
  ])("a %d min do fim: %s", (min, texto) => {
    expect(textoDoTempo(minutosQueFaltam(FIM, em(min)))).toBe(texto);
  });

  it("sem hora de fim, ou com lixo: nada", () => {
    expect(textoDoTempo(minutosQueFaltam(null, em(1)))).toBe("");
    expect(minutosQueFaltam("lixo", em(1))).toBeNull();
  });

  it("sugere o tempo do serviço; depois de revisar, 10", () => {
    expect(tempoSugerido(pintura())).toBe(45);
    expect(tempoSugerido(pintura(1))).toBe(10);
    expect([mudarTempo(5, -5), mudarTempo(45, 5), mudarTempo(480, 5)]).toEqual([5, 50, 480]);
  });

  it("revisão: só em atendimento e já revisado uma vez; conta do zero", () => {
    expect([pintura(), pintura(1), pintura(1, "PROCESSING"), corte].map(emRevisao)).toEqual([false, true, false, false]);
    expect([temTempoAgindo(pintura()), temTempoAgindo(corte)]).toEqual([true, false]);
    expect([chaveDoCronometro(pintura()), chaveDoCronometro(pintura(2))]).toEqual(["a1", "a1.r2"]);
    expect([0, 1, 2].map(textoDasRevisoes)).toEqual(["", " · 1 revisão", " · 2 revisões"]);
  });

  it("finalização: ocupa como a revisão, conta do zero e só se pergunta depois de agir", () => {
    const a = (status: string, processing: object) =>
      ({ id: "a1", status, estimatedMinutes: 60, processing: { application_minutes: 15, finishing_minutes: 15, review_count: 0, ...processing } }) as never;
    const finalizando = a("IN_PROGRESS", { stage: "FINISHING", review_count: 1 });
    expect([finalizando, pintura(1), pintura(), null].map(etapaAberta)).toEqual(["finalização", "revisão", null, null]);
    expect(chaveDoCronometro(finalizando)).toBe("a1.f");
    expect(tempoSugerido(a("IN_PROGRESS", {}))).toBe(30);
    expect(
      [a("IN_PROGRESS", {}), a("PROCESSING", {}), a("IN_PROGRESS", { review_count: 1 }), finalizando, pintura(0, "PROCESSING")].map(perguntaDaFinalizacao)
    ).toEqual([false, true, true, false, false]);
  });

  it("o menor tempo primeiro; sem hora, por último; o anel vai de 0 a 1", () => {
    const p = (id: string, ends_at: string | null) => ({ id, status: "PROCESSING", processing: { ends_at } }) as never;
    const lista = [p("sem", null), p("b", "2026-12-25T15:20:00Z"), p("a", FIM)];
    expect(porTempo(lista).map((x: { id: string }) => x.id)).toEqual(["a", "b", "sem"]);
    const tempo = { application_minutes: 15, review_count: 0, started_at: "2026-12-25T14:00:00Z", ends_at: FIM };
    expect([em(90), em(45), em(0), em(-9)].map((t) => parteQueAgiu(tempo, t))).toEqual([0, 0.25, 1, 1]);
    expect(parteQueAgiu(null, em(1))).toBe(0);
  });

  it("em revisão o menu não pausa", () => {
    expect(queueMenuActions(false, "IN_PROGRESS", true)).toEqual(["finalizar", "remover"]);
    expect(queueMenuActions(false, "IN_PROGRESS")).toContain("pausar");
  });

  it("recusas: outra revisão aberta diz de quem; repetido diz que já está agindo", () => {
    const erro = (data: object) => ({ response: { data } });
    expect(revisaoAberta(erro({ code: "REVIEW_IN_PROGRESS", client_name: "Bia" }))).toBe("Bia");
    expect(revisaoAberta(erro({ code: "OUTRO" }))).toBeNull();
    const { titulo, mensagem, encerrado } = motivoDoBloqueio(erro({ code: "ATTENDANCE_INVALID_STATUS" }), "agir", "PROCESSING");
    expect(titulo).toBe("Não deu para deixar agindo");
    expect(mensagem).toContain("Este cliente já está agindo.");
    expect(encerrado).toBe(false);
  });
});
