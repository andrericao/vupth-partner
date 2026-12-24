import { router } from "expo-router";
import { TelaDaBonificacao } from "@components/TelaDaBonificacao";

// tela-de-bonificacao (DEC-472): a do dono, com as abas dele; volta aos Relatorios do dono.
export default function BonificacaoDoDonoScreen() {
  return <TelaDaBonificacao onVoltar={() => router.navigate("/(owner)/reports" as any)} />;
}
