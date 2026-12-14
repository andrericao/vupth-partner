import { Text, View } from "react-native";
import { SecaoRecolhivel } from "@components/SecaoRecolhivel";
import { resumoDaFila, type DadosDaFila } from "@lib/dadosDaFila";

function Bloco({ titulo, linhas, testID }: { titulo: string; linhas: (string | null)[]; testID: string }) {
  const visiveis = linhas.filter((l): l is string => !!l);
  if (visiveis.length === 0) return null;
  return (
    <View testID={testID} className="mb-3">
      <Text className="font-body text-sm font-semibold text-vupth-textPrimary mb-1">{titulo}</Text>
      {visiveis.map((l, i) => (
        <Text key={i} className="font-body text-sm text-vupth-textSecondary">
          {l}
        </Text>
      ))}
    </View>
  );
}

/** dados-da-fila-no-relatorio (DEC-310): saidas, queda brusca e previsao do periodo. */
export function DadosDaFilaCard({ dados }: { dados: DadosDaFila | null | undefined }) {
  const r = resumoDaFila(dados);
  if (!r) return null;
  return (
    <SecaoRecolhivel testID="dados-da-fila-secao" titulo="A fila do período">
      <Bloco titulo="Saídas da fila" testID="dados-da-fila-saidas" linhas={[r.saidas, r.esperaMedia, ...r.ultimas]} />
      <Bloco titulo="Queda brusca" testID="dados-da-fila-quedas" linhas={[r.quedas, ...r.respostas]} />
      <Bloco titulo="Previsão" testID="dados-da-fila-previsao" linhas={[r.previsao, r.erro]} />
    </SecaoRecolhivel>
  );
}
