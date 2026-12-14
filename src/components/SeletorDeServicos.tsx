import { View, Text, Pressable } from "react-native";
import { formatarReais } from "@lib/dinheiro";

// Os servicos do profissional para marcar (cliente na fila ou horario marcado).
type Servico = { id: string; customName: string; estimatedMinutes: number; price: number };
type Props = { servicos: Servico[]; escolhidos: string[]; onAlternar: (id: string) => void };

export function SeletorDeServicos({ servicos, escolhidos, onAlternar }: Props) {
  const total = servicos.filter((s) => escolhidos.includes(s.id)).reduce((soma, s) => soma + s.price, 0);
  return (
    <>
      <Text className="font-body text-vupth-textSecondary mt-2 mb-2">
        Serviços ({escolhidos.length} selecionado{escolhidos.length !== 1 ? "s" : ""})
      </Text>

      {servicos.length === 0 && (
        <Text className="font-body text-sm text-vupth-textSecondary">
          Nenhum serviço cadastrado. Adicione serviços primeiro.
        </Text>
      )}

      <View className="gap-1 mb-4">
        {servicos.map((svc) => {
          const isSelected = escolhidos.includes(svc.id);
          return (
            <Pressable
              key={svc.id}
              onPress={() => onAlternar(svc.id)}
              accessibilityRole="button"
              accessibilityLabel={svc.customName}
              accessibilityState={{ selected: isSelected }}
              className={`py-3 px-4 rounded-md border ${
                isSelected ? "bg-vupth-selecionado border-vupth-selecionado" : "bg-vupth-surface border-vupth-border"
              }`}
            >
              <View className="flex-row justify-between items-center">
                <View className="flex-1">
                  <Text
                    className={`font-body text-sm ${isSelected ? "text-vupth-onSelecionadoBranco" : "text-vupth-textSecondary"}`}
                  >
                    {svc.customName}
                  </Text>
                  <Text
                    className={`font-body text-xs ${isSelected ? "text-vupth-greenTint" : "text-vupth-textSecondary"}`}
                  >
                    {svc.estimatedMinutes}min
                  </Text>
                </View>
                <Text
                  className={`font-heading ${isSelected ? "text-vupth-onSelecionadoBranco" : "text-vupth-textPrimary"}`}
                >
                  {formatarReais(svc.price)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {escolhidos.length > 0 && (
        <View className="bg-vupth-greenTint p-3 rounded-md border border-vupth-onGreenTint flex-row justify-between items-center mb-4">
          <Text className="font-body text-vupth-onGreenTint">Total:</Text>
          <Text className="font-heading text-lg text-vupth-onGreenTint">
            {formatarReais(total)}
          </Text>
        </View>
      )}
    </>
  );
}
