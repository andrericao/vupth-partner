import { router } from "expo-router";
import { TelaDaBonificacao } from "@components/TelaDaBonificacao";

// tela-de-bonificacao (DEC-472): dentro de Relatorios, como o Saldo.
export default function BonificacaoScreen() {
  return <TelaDaBonificacao onVoltar={() => router.navigate("/(professional)/my-day" as any)} />;
}
