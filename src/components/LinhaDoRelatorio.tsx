import { View, Text, Pressable } from "react-native";
import { router } from "expo-router";
import { formatarReais } from "@lib/dinheiro";
import { useBonificacao } from "@hooks/useBonificacao";
import { recebidoNoPeriodo } from "@lib/minhaBonificacao";
import { useReceitaStore } from "@store/receita.store";

/** DEC-477: a linha discreta de Relatorios (Serviços, Bonificação): o ja recebido, e o toque abre o detalhe. */
export function LinhaDoRelatorio({ rotulo, valor, rota, testID }: { rotulo: string; valor?: number; rota: string; testID: string }) {
  const texto = valor === undefined ? "—" : formatarReais(valor);
  return (
    <Pressable
      testID={testID}
      onPress={() => router.navigate(rota as any)}
      accessibilityRole="button"
      accessibilityLabel={`${rotulo}, ${texto}. Abrir`}
      className="flex-row items-center justify-between px-1 py-3 border-b border-vupth-border active:opacity-70"
    >
      <Text className="font-body text-sm text-vupth-textPrimary">{rotulo}</Text>
      <View className="flex-row items-center gap-2">
        <Text testID={`${testID}-valor`} className="font-mono text-sm text-vupth-textPrimary">
          {texto}
        </Text>
        <Text className="font-body text-sm text-vupth-textPrimary">›</Text>
      </View>
    </Pressable>
  );
}

/** O dono nao tem Saldo: so a linha da Bonificacao, no fim de Relatorios. Sem os dados, nao aparece. */
export function BonificacaoDoDono() {
  const { data } = useBonificacao();
  const periodo = useReceitaStore((s) => s.periodo);
  if (!data) return null;
  return (
    <View className="mt-3">
      <LinhaDoRelatorio rotulo="Bonificação" valor={recebidoNoPeriodo(data, periodo)} rota="/(owner)/bonificacao" testID="linha-bonificacao" />
    </View>
  );
}
