import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react-native";
import { buscarGateway, CHAVE_GATEWAY, cpfPendente, TEXTO_CPF_PENDENTE } from "@lib/gateway";
import { ROTA_CONTA_INCOMPLETA } from "@lib/contaIncompleta";
import { useTema } from "@hooks/useTema";

/**
 * faixa-cpf-pendente (DEC-273, BAK 94ba79d6): "Sua loja nao aparece para os clientes: informe o
 * seu CPF". Toque leva ao perfil, no campo do CPF (o CPF vai no PATCH do perfil, como hoje).
 * E bloqueio: o par pessego (accentPeach + onAccentPeach) do tokens.json, como o da loja sem ponto.
 */
export function FaixaCpfPendente({ hiddenReason }: { hiddenReason?: string | null }) {
  const { cores } = useTema();
  const { data } = useQuery({ queryKey: CHAVE_GATEWAY, queryFn: buscarGateway, staleTime: 60_000, retry: false });
  if (!cpfPendente(data, hiddenReason)) return null;
  return (
    <Pressable
      testID="faixa-cpf-pendente"
      accessibilityRole="button"
      accessibilityLabel={TEXTO_CPF_PENDENTE}
      onPress={() => router.push({ pathname: ROTA_CONTA_INCOMPLETA, params: { aviso: "cpf" } } as any)}
      className="mt-3 bg-vupth-accentPeach rounded-card px-4 py-3 active:opacity-80"
    >
      <View className="flex-row items-center gap-2">
        <Text className="font-heading text-sm text-vupth-onAccentPeach flex-1">{TEXTO_CPF_PENDENTE}</Text>
        <ArrowRight size={16} color={cores.onAccentPeach} />
      </View>
    </Pressable>
  );
}
