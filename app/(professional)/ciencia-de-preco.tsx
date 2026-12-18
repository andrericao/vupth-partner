import { useCallback } from "react";
import { View, ScrollView } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ScreenHeader } from "@components/ScreenHeader";
import { MudancaDePrecos } from "@components/MudancaDePrecos";
import { CHAVE_POLITICA } from "@lib/cienciaDePreco";

// aviso-de-preco-7-dias (DEC-414): abre pela faixa da Fila e pelo push PRICE_POLICY.
export default function CienciaDePrecoScreen() {
  const qc = useQueryClient();
  // Voltou de Meus servicos: o servico que ele mudou sai da lista na hora.
  useFocusEffect(
    useCallback(() => {
      void qc.invalidateQueries({ queryKey: CHAVE_POLITICA });
    }, [qc])
  );
  const paraAFila = () => router.navigate("/(professional)/queue" as any);

  return (
    <ScrollView className="w-full" contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader title="Mudança de preços" onBack={paraAFila} />
        <MudancaDePrecos
          onRevisar={() => router.navigate("/(professional)/my-services?from=precos" as any)}
          onEntendi={paraAFila}
        />
      </View>
    </ScrollView>
  );
}
