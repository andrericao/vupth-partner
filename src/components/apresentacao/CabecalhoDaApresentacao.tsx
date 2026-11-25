import { Pressable, Text, View } from "react-native";

/**
 * O progresso da apresentacao: uma pilula por passo, a do passo atual mais
 * larga. Posicao, nao porcentagem — em tres passos a pessoa le "estou no
 * segundo" de relance, sem conta.
 *
 * "Pular" fica no canto, com area de toque de verdade (44 de altura). Um
 * "pular" de 10 px cinza nao e lido: quem depende dele desiste achando que nao
 * da pra sair (reatancia — a saida tem de estar a vista).
 */
export function CabecalhoDaApresentacao({
  passo,
  total,
  onPular,
  mostrarPular,
}: {
  passo: number;
  total: number;
  onPular: () => void;
  mostrarPular: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between min-h-[44px]">
      <View
        className="flex-row items-center gap-1.5"
        testID="apresentacao-progresso"
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 1, max: total, now: passo + 1 }}
        accessibilityLabel={`Passo ${passo + 1} de ${total}`}
      >
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            // A do passo atual e a unica larga e escura: o olho acha o lugar sem
            // ler nada (isolamento). As outras ficam como trilho.
            className={`h-1 rounded-full ${
              i === passo ? "w-7 bg-vupth-textPrimary" : "w-3.5 bg-vupth-border"
            }`}
          />
        ))}
      </View>

      {mostrarPular && (
        <Pressable
          onPress={onPular}
          testID="apresentacao-pular"
          accessibilityRole="button"
          accessibilityLabel="Pular a apresentação"
          // 44 de area de toque mesmo com o rotulo de 14: o alvo e o que importa,
          // nao a caixa do texto (Fitts). O `-my-3` devolve o espaco que o `py`
          // ocuparia no cabecalho.
          className="py-3 px-2 -my-3 active:opacity-60"
        >
          <Text className="font-body text-f14 text-vupth-textSecondary">Pular</Text>
        </Pressable>
      )}
    </View>
  );
}
