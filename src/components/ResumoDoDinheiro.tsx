import { View, Text, Pressable } from "react-native";
import { formatarReais } from "@lib/dinheiro";

/** O bloco do topo das telas Bonificação e Serviços (DEC-472, 477): Total, ja recebido e a receber. */
export function ResumoDoDinheiro({
  recebido,
  aReceber,
  total,
  prefixo,
}: {
  recebido: number;
  aReceber: number;
  /** Pronto do servidor (DEC-479); sem ele, a soma das duas linhas. */
  total?: number;
  prefixo: string;
}) {
  const linha = (rotulo: string, valor: number, testID: string) => (
    <View className="flex-row justify-between">
      <Text className="font-body text-sm text-vupth-onGreenTint">{rotulo}</Text>
      <Text testID={testID} className="font-mono text-sm text-vupth-onGreenTint">
        {formatarReais(valor)}
      </Text>
    </View>
  );
  return (
    <View className="bg-vupth-greenTint rounded-card p-4 mt-2">
      <Text className="font-body text-xs text-vupth-onGreenTint">Total</Text>
      <Text testID={`${prefixo}-total`} className="font-mono text-xxl text-vupth-onGreenTint mt-1 mb-2">
        {formatarReais(total ?? recebido + aReceber)}
      </Text>
      {linha("Já recebido", recebido, `${prefixo}-recebido`)}
      {linha("A receber", aReceber, `${prefixo}-a-receber`)}
    </View>
  );
}

/** O seletor em pilula das mesmas telas (abas e periodo). */
export function AbasDoDinheiro<A extends string>({
  abas,
  ativa,
  onMudar,
  prefixo,
}: {
  abas: readonly (readonly [A, string])[];
  ativa: A;
  onMudar: (aba: A) => void;
  prefixo: string;
}) {
  return (
    <View className="flex-row bg-vupth-surface rounded-full p-1 mt-4">
      {abas.map(([chave, rotulo]) => (
        <Pressable
          key={chave}
          testID={`${prefixo}-aba-${chave}`}
          onPress={() => onMudar(chave)}
          accessibilityRole="button"
          accessibilityState={{ selected: ativa === chave }}
          className={`flex-1 items-center py-2 rounded-full active:opacity-70 ${ativa === chave ? "bg-vupth-selecionado" : ""}`}
        >
          <Text className={`font-heading text-xs ${ativa === chave ? "text-vupth-onSelecionado" : "text-vupth-textSecondary"}`}>{rotulo}</Text>
        </Pressable>
      ))}
    </View>
  );
}
