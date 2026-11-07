import { readFileSync } from "fs";
import { join } from "path";

// lista-de-espera-acima-dos-cards (Andre, 07/11; voltou uma vez): o cabecalho da lista fica acima
// do cliente em atendimento e da fila, com ou sem atendimento.
describe("ordem da tela da Fila", () => {
  const tela = readFileSync(join(process.cwd(), "app/(professional)/queue.tsx"), "utf8");
  const cabecalho = tela.indexOf('testID="adicionar-cliente-topo"');
  const atendimento = tela.indexOf("<ServingCard\n");
  const fila = tela.indexOf("{waitingList.map(");

  it("cabecalho, depois o atendimento, depois a fila", () => {
    expect(cabecalho).toBeGreaterThan(-1);
    expect(atendimento).toBeGreaterThan(cabecalho);
    expect(fila).toBeGreaterThan(atendimento);
  });
});
