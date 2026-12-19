import fs from "fs";
import path from "path";

// mes-com-acento (Andre, 19/12): o botao do periodo em Relatorios diz "Mês", e a 07a toca nele.
const ler = (p: string) => fs.readFileSync(path.resolve(__dirname, "../../..", p), "utf8");

it("o periodo em Relatorios e na bateria e Mês, com acento", () => {
  expect(ler("app/(professional)/my-day.tsx")).toContain('{ key: "month", label: "Mês" }');
  expect(ler(".maestro/etapas/07a_encaixe.yaml")).toContain('text: "Mês"');
  expect(ler(".maestro/etapas/07a_encaixe.yaml")).not.toContain('text: "Mes"');
});
