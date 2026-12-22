import { Pressable, Text } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { buscarPolitica, temAvisoDePreco, tituloDoAviso, CHAVE_POLITICA } from "@lib/cienciaDePreco";

// aviso-de-preco-7-dias (DEC-414): faixa na Fila para quem tem algum preco que vai mudar. Some
// depois do "Entendi", ou quando nao ha mais nada a mudar. So avisa: nada bloqueia.
export function AvisoCienciaDePreco() {
  const { data } = useQuery({
    queryKey: CHAVE_POLITICA,
    queryFn: buscarPolitica,
    staleTime: 60_000,
    retry: false,
  });
  if (!data || !temAvisoDePreco(data)) return null;
  const titulo = tituloDoAviso(data);
  return (
    <Pressable
      onPress={() => router.push("/(professional)/ciencia-de-preco" as any)}
      accessibilityRole="button"
      accessibilityLabel={titulo}
      testID="aviso-ciencia-de-preco"
      className="mt-3 bg-vupth-greenTint rounded-card px-4 py-3 active:opacity-80"
    >
      <Text className="font-heading text-sm text-vupth-textPrimary">{titulo}</Text>
      <Text className="font-body text-xs text-vupth-textSecondary mt-0.5">
        Você recebe o mesmo valor · toque para ver
      </Text>
    </Pressable>
  );
}
