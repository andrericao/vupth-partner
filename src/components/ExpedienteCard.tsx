import { View, Text } from "react-native";
import type { Periodo } from "@hooks/useRelatorioDoPeriodo";
import { InfoDoFuso } from "@components/InfoDoFuso";
import { resumoDoExpediente, type DiaDeExpediente } from "@lib/expediente";

// Expediente nos relatorios do dono e do profissional (S4/S5; contrato do
// Backend de 03/10). Hoje mostra a faixa HH:MM–HH:MM; Semana/Mes, o total
// trabalhado. Sem dado (backend antigo ou dia antes do deploy): estado vazio.
// Migrado p/ NativeWind (v2).
export function ExpedienteCard({
  periodo,
  workdays,
  fuso,
  lido = true,
}: {
  periodo: Periodo;
  workdays?: DiaDeExpediente[] | null;
  /** O fuso da loja (DEC-519); ausente = Brasilia. */
  fuso?: string | null;
  /** false = o relatorio ainda nao chegou (ou falhou): nao da para dizer que nao houve expediente. */
  lido?: boolean;
}) {
  const resumo = resumoDoExpediente(workdays, periodo, fuso);
  return (
    <View className="mt-4 bg-vupth-surface p-4 rounded-card">
      <View className="flex-row items-center gap-2 mb-1">
        <Text className="font-body text-xs text-vupth-textSecondary">Expediente</Text>
        {resumo && periodo === "day" ? <InfoDoFuso fuso={fuso} /> : null}
      </View>
      {resumo ? (
        <View className="flex-row items-baseline gap-2">
          <Text className="font-heading text-xl text-vupth-textPrimary shrink">{resumo.valor}</Text>
          {resumo.detalhe && (
            <Text className="font-body text-xs text-vupth-textSecondary">{resumo.detalhe}</Text>
          )}
        </View>
      ) : !lido ? (
        <Text className="font-body text-sm text-vupth-textSecondary">—</Text>
      ) : (
        // Sem dado e estado VAZIO, nao erro (DESIGN.md §4; validacao de 17/10):
        // "--:-- – --:--" parecia um horario que falhou ao carregar. Texto calmo,
        // sem botao — nao ha nada que a pessoa possa fazer para ter expediente.
        <Text className="font-body text-sm text-vupth-textSecondary">Sem expediente no período</Text>
      )}
    </View>
  );
}
