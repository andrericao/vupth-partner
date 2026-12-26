import { View, Text, Pressable } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { useTema } from "@hooks/useTema";
import { horaComFuso } from "@lib/fusoDaLoja";
import { formatCurrency } from "@utils/summaryCalculations";
import type { PedidoDeEncaixe } from "@lib/fitIn";

/**
 * encaixe-tela-do-profissional (PAR-8, DEC-190, mockup tela 1): o aviso do pedido na Fila, acima
 * da lista de espera, so quando ha pedido para responder. Mostra o primeiro e quantos sao; o
 * toque abre o pedido (tela 2). Sem pedido, nada.
 */
export function AvisoDeEncaixe({
  pedidos,
  onAbrir,
  fuso,
}: {
  pedidos: PedidoDeEncaixe[];
  onAbrir: (id: string) => void;
  /** O fuso da loja (DEC-519); ausente = Brasilia. */
  fuso?: string | null;
}) {
  const { cores } = useTema();
  const primeiro = pedidos[0];
  if (!primeiro) return null;
  const hora = horaComFuso(primeiro.desiredTime, fuso);
  const quem = primeiro.clientName ?? "Um cliente";
  const linha = [hora ? `${quem} quer chegar às ${hora}` : `${quem} quer um encaixe`, `+ ${formatCurrency(primeiro.currentExtra)}`].join(
    " · "
  );
  return (
    <Pressable
      testID="aviso-de-encaixe"
      onPress={() => onAbrir(primeiro.id)}
      accessibilityRole="button"
      accessibilityLabel={`Pedido de encaixe. ${linha}`}
      className="flex-row items-center gap-3 bg-vupth-accentPeach rounded-card px-4 py-3 mb-3 active:opacity-80"
    >
      <View className="flex-1">
        <Text className="font-heading text-sm text-vupth-onAccentPeach">Pedido de encaixe</Text>
        <Text testID="aviso-de-encaixe-linha" className="font-body text-xs text-vupth-onAccentPeach mt-0.5">
          {linha}
        </Text>
      </View>
      {pedidos.length > 1 ? (
        <View className="min-w-6 min-h-6 px-1.5 rounded-full bg-vupth-onAccentPeach items-center justify-center">
          <Text testID="aviso-de-encaixe-quantos" className="font-heading text-xs text-vupth-accentPeach">
            {pedidos.length}
          </Text>
        </View>
      ) : null}
      <ChevronRight size={18} color={cores.onAccentPeach} />
    </Pressable>
  );
}
