import { router } from "expo-router";
import { TelaDeServicos } from "@components/TelaDeServicos";

// saldo-com-servicos-e-bonificacao (DEC-477): dentro de Relatorios, como o Saldo.
export default function ServicosRecebidosScreen() {
  return <TelaDeServicos onVoltar={() => router.navigate("/(professional)/my-day" as any)} />;
}
