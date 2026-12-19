import { View, Text, Pressable } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { formatarReais } from "@lib/dinheiro";
import { CHAVE_SALDO, buscarSaldo } from "@lib/saldo";

/**
 * A entrada do Saldo, no topo do Relatorios (DEC-410). Sem o saldo do servidor (carregando, erro ou
 * Backend sem a rota) o cartao nao aparece: melhor nada do que um valor errado.
 */
export function CartaoDoSaldo() {
  const { data } = useQuery({
    queryKey: [CHAVE_SALDO, "balance", "mes", null],
    queryFn: () => buscarSaldo("mes", null),
    staleTime: 60_000,
    retry: false,
  });
  if (!data) return null;
  return (
    <Pressable
      testID="cartao-do-saldo"
      onPress={() => router.navigate("/(professional)/saldo" as any)}
      accessibilityRole="button"
      accessibilityLabel={`Saldo, ${formatarReais(data.balance)}. Abrir`}
      className="flex-row items-center justify-between bg-vupth-greenTint rounded-card p-4 mt-4 active:opacity-70"
    >
      <View>
        <Text className="font-body text-sm text-vupth-onGreenTint">Saldo</Text>
        <Text className="font-display text-xl text-vupth-onGreenTint">{formatarReais(data.balance)}</Text>
      </View>
      <Text className="font-heading text-xl text-vupth-onGreenTint">›</Text>
    </Pressable>
  );
}
