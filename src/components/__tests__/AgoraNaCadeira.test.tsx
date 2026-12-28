import { screen } from "@testing-library/react-native";
import { AgoraNaCadeira } from "../AgoraNaCadeira";
import { renderWithProvider } from "../../test-utils/renderWithProvider";

const att = (id: string, clientName: string, servico: string, resto = {}) => ({
  id, clientName, services: [{ customName: servico }], status: "IN_PROGRESS", ...resto,
});
const montar = (parte: object) =>
  renderWithProvider(<AgoraNaCadeira profissional={{ id: "p1", current_attendance: null, waiting_list: [], ...parte } as never} />);

// Filas do dono, como no mockup do deixar agindo (DEC-548 e 555).
describe("AgoraNaCadeira", () => {
  it("ninguém: diz isso nos dois lugares", () => {
    montar({});
    expect(screen.getByText("Ninguém")).toBeTruthy();
    expect(screen.getByText("Agindo (0)")).toBeTruthy();
    expect(screen.getByText("Ninguém agora.")).toBeTruthy();
  });

  it("revisão com outro pausado, e quem está agindo com o tempo", () => {
    montar({
      current_attendance: att("a1", "Bia", "Pintura", { processing: { application_minutes: 15, review_count: 1 } }),
      paused_attendance: att("a2", "Caio", "Corte", { status: "PAUSED" }),
      processing_list: [
        att("a3", "Dora", "Luzes", {
          status: "PROCESSING",
          processing: { application_minutes: 20, review_count: 0, ends_at: new Date(Date.now() + 7 * 60_000 - 1000).toISOString() },
        }),
      ],
    });
    expect(screen.getByText(/Bia Pintura · revisando/)).toBeTruthy();
    expect(screen.getByText(/Caio Corte · pausado/)).toBeTruthy();
    expect(screen.getByText("Agindo (1)")).toBeTruthy();
    expect(screen.getByText("Faltam 7 min")).toBeTruthy();
    expect(screen.queryByText("Finalizar")).toBeNull();
  });

  it("no acabamento", () => {
    montar({
      current_attendance: att("a1", "Bia", "Pintura", { processing: { application_minutes: 15, review_count: 1, stage: "FINISHING" } }),
    });
    expect(screen.getByText(/Bia Pintura · no acabamento/)).toBeTruthy();
  });

  it("pausado à mão, sem revisão", () => {
    montar({ current_attendance: att("a2", "Caio", "Corte", { status: "PAUSED" }) });
    expect(screen.getByText(/Caio Corte · pausado/)).toBeTruthy();
  });
});
