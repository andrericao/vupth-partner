import { View, Text } from "react-native";
import { SecaoRecolhivel } from "@components/SecaoRecolhivel";
import { ListaDeDividas } from "@components/DividasDoRelatorio";
import { itensDaDivida, type HistoricoDaDivida } from "@lib/dividaPorFora";
import { formatarReais } from "@lib/dinheiro";
import { abrirDialogo } from "@store/dialogo.store";

/**
 * DEC-348: o historico de dividas e abatimentos fica nos periodos (dia, semana, mes), como
 * os atendimentos, com o mesmo modal da aba Dividas. Sem resposta do Backend, a secao some.
 */
export function HistoricoDeDividas({
  historico,
  abrir = abrirDialogo,
}: {
  historico: HistoricoDaDivida | null | undefined;
  abrir?: typeof abrirDialogo;
}) {
  if (!historico) return null;
  const itens = itensDaDivida(historico.items);
  const totais: [string, number][] = [
    ["Dívida no período", historico.debt_amount],
    ["Abatido", historico.abated_amount],
    ["Quitado", historico.settled_amount],
  ];
  return (
    <SecaoRecolhivel testID="historico-de-dividas" titulo="Dívidas do período">
      <View className="gap-3">
        <View className="flex-row gap-3">
          {totais.map(([rotulo, valor]) => (
            <View key={rotulo} className="flex-1">
              <Text className="font-body text-xs text-vupth-textSecondary">{rotulo}</Text>
              <Text className="font-heading text-sm text-vupth-textPrimary">{formatarReais(valor)}</Text>
            </View>
          ))}
        </View>
        {itens.length === 0 ? (
          <Text testID="historico-de-dividas-vazio" className="font-body text-sm text-vupth-textSecondary">
            Nenhuma dívida neste período.
          </Text>
        ) : (
          <ListaDeDividas itens={itens} abrir={abrir} prefixo="historico-" />
        )}
      </View>
    </SecaoRecolhivel>
  );
}
