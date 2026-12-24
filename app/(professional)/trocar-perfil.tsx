import { Redirect } from "expo-router";
import { TROCA } from "@lib/perfilAtual";

// O botao "Trocar perfil" do rodape (DEC-516). O toque e interceptado no layout; esta tela so
// aparece se alguem abrir o endereco direto, e entao leva ao outro perfil.
export default function TrocarPerfil() {
  return <Redirect href={TROCA.profissional.rota as any} />;
}
