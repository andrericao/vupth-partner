import { readFileSync } from "fs";
import { join } from "path";

// troca-de-perfil (DEC-437): a tela que se abre na troca, e a que o aviso abre, dizem em qual perfil a pessoa esta.
const ler = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

it.each([
  ["app/(owner)/(tabs)/dashboard.tsx", '<PerfilAtual perfil="dono" />'],
  ["app/(owner)/(tabs)/queues.tsx", '<PerfilAtual perfil="dono" trocar={false} />'],
  ["app/(professional)/queue.tsx", '<PerfilAtual perfil="profissional" />'],
  ["app/(professional)/my-day.tsx", '<PerfilAtual perfil="profissional" trocar={false} />'],
  ["app/(professional)/cut-requests.tsx", '<PerfilAtual perfil="profissional" trocar={false} />'],
  ["app/(professional)/encaixe.tsx", '<PerfilAtual perfil="profissional" trocar={false} />'],
  ["app/(professional)/encaixes.tsx", '<PerfilAtual perfil="profissional" trocar={false} />'],
  ["app/(owner)/(tabs)/menu.tsx", "Você está como dono"],
  ["app/(professional)/settings.tsx", "Você está como profissional"],
])("%s diz o perfil", (arquivo, trecho) => {
  expect(ler(arquivo)).toContain(trecho);
});

it("a fila diz o perfil tambem sem vinculo", () => {
  expect(ler("app/(professional)/queue.tsx").split('<PerfilAtual perfil="profissional" />')).toHaveLength(3);
});
