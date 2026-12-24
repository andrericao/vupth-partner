import { readFileSync } from "fs";
import { join } from "path";

// troca-de-perfil (DEC-516): as telas de cada perfil dizem em qual a pessoa esta, e o rodape troca.
const ler = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

it.each([
  ["app/(owner)/(tabs)/dashboard.tsx", "dono", 1],
  ["app/(owner)/(tabs)/queues.tsx", "dono", 1],
  ["app/(owner)/(tabs)/menu.tsx", "dono", 1],
  // a Fila tem dois cabecalhos: com e sem vinculo
  ["app/(professional)/queue.tsx", "profissional", 2],
  ["app/(professional)/my-day.tsx", "profissional", 1],
  ["app/(professional)/settings.tsx", "profissional", 1],
  ["app/(professional)/cut-requests.tsx", "profissional", 1],
  ["app/(professional)/encaixe.tsx", "profissional", 1],
  ["app/(professional)/encaixes.tsx", "profissional", 1],
])("%s diz o perfil %s", (arquivo, perfil, vezes) => {
  expect(ler(arquivo).split(`<PerfilAtual perfil="${perfil}" />`)).toHaveLength(vezes + 1);
});

it.each([
  ["app/(owner)/(tabs)/_layout.tsx", "dono"],
  ["app/(professional)/_layout.tsx", "profissional"],
])("%s: o rodape troca de perfil e avisa", (arquivo, perfil) => {
  const layout = ler(arquivo);
  expect(layout).toContain(`useAbaDeTroca("${perfil}"`);
  expect(layout).toContain('<Tabs.Screen name="trocar-perfil" {...abaDeTroca} />');
  expect(layout).toContain(`<AvisoDePerfilTrocado perfil="${perfil}" />`);
});

it("os cartoes antigos de troca sairam: so o rodape troca", () => {
  expect(ler("app/(owner)/(tabs)/menu.tsx")).not.toContain("Atender como profissional");
  expect(ler("app/(professional)/settings.tsx")).not.toMatch(/>Área do dono</);
});
