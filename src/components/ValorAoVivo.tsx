import { View, Text } from "react-native";
import { formatarReais } from "@lib/dinheiro";
import { voceRecebeDoPreco, type PricingResult } from "@lib/pricing";

/**
 * valor-visivel-com-teclado (Andre, 01/12): o teclado cobria a previa do preco
 * (ela fica embaixo do campo) e era preciso fechar o teclado a cada tentativa.
 * No Android a janela "pan" (app.json) sobe so ate o campo focado: o que fica
 * ACIMA dele continua visivel. Esta linha vai logo acima do campo do preco e
 * muda enquanto a pessoa digita. A previa completa segue embaixo.
 */
export function ValorAoVivo({
  pricing,
  taxasAtivas,
  testID = "valor-ao-vivo",
}: {
  pricing: PricingResult | null;
  taxasAtivas: boolean;
  testID?: string;
}) {
  if (!pricing) return null;
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      className="bg-vupth-greenTint rounded-card px-3 py-2 mt-2 flex-row flex-wrap justify-between gap-x-3"
    >
      <Text className="font-body text-sm text-vupth-onGreenTint">
        Cliente paga <Text className="font-heading">{formatarReais(pricing.clientPrice)}</Text>
      </Text>
      <Text className="font-body text-sm text-vupth-onGreenTint">
        Você recebe <Text className="font-heading">{formatarReais(voceRecebeDoPreco(pricing, taxasAtivas))}</Text>
      </Text>
    </View>
  );
}
