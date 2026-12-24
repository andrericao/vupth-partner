import { View, Text } from "react-native";

import { SecaoRecolhivel } from "@components/SecaoRecolhivel";
import { formatarReais } from "@lib/dinheiro";
import { resumoDePendencias, linhaDoCorte, partesDoCorte, horaDoCorte } from "@lib/pendenciasDoRelatorio";
import type { ProfessionalReport } from "@store/professional.store";

// relatorio-com-pendencias: "Recebe, taxas e dívida", recolhido como as outras
// secoes de Relatorios. Total do periodo e, por corte, o que recebeu, as taxas
// e a divida. Sem multa nem lucro do app (DEC-94).
// PAR-6: sem as taxas ativas, o valor delas aparece riscado.
export function PendenciasDoRelatorio({
  report,
  taxasAtivas = true,
  fuso,
}: {
  report: ProfessionalReport | null | undefined;
  taxasAtivas?: boolean;
  /** O fuso da loja (DEC-519); ausente = Brasilia. */
  fuso?: string | null;
}) {
  const r = resumoDePendencias(report);
  if (!r) return null;
  const cortes = (report?.cuts ?? []).filter((c) => linhaDoCorte(c) !== "");
  // DEC-186: o `receives` ja segue a chave (Backend 1db8ba8); o app nao soma as taxas.
  const recebe = r.recebe;

  return (
    <SecaoRecolhivel testID="pendencias-secao" titulo="Recebe, taxas e dívida">
      <View testID="pendencias-totais" className="gap-1">
        {recebe !== null && <Linha rotulo="Você recebe" valor={formatarReais(recebe)} />}
        {r.taxas !== null && <Linha rotulo="Taxas" valor={formatarReais(r.taxas)} riscado={!taxasAtivas} />}
        {r.divida > 0 ? (
          <Linha rotulo="Dívida por fora" valor={formatarReais(r.divida)} testID="pendencias-divida" />
        ) : r.simulada > 0 ? (
          <Linha rotulo="Dívida (teste)" valor={formatarReais(r.simulada)} testID="pendencias-divida-teste" />
        ) : null}
        {r.abatido > 0 && (
          <Linha rotulo="Abatido da dívida" valor={formatarReais(r.abatido)} testID="pendencias-abatido" />
        )}
      </View>
      {cortes.length > 0 && (
        <View testID="pendencias-cortes" className="mt-3 gap-2">
          {cortes.map((c) => (
            <View key={c.attendance_id} testID="pendencias-corte">
              {horaDoCorte(c, fuso) !== "" && (
                <Text className="font-body text-f11 text-vupth-textSecondary">{horaDoCorte(c, fuso)}</Text>
              )}
              <Text className="font-body text-xs text-vupth-textPrimary">
                {partesDoCorte(c).map((p, i) => (
                  <Text key={p.texto} style={p.taxa && !taxasAtivas ? RISCADO : undefined}>
                    {i > 0 ? " · " : ""}
                    {p.texto}
                  </Text>
                ))}
              </Text>
            </View>
          ))}
        </View>
      )}
    </SecaoRecolhivel>
  );
}

const RISCADO = { textDecorationLine: "line-through" } as const;

function Linha({ rotulo, valor, testID, riscado = false }: { rotulo: string; valor: string; testID?: string; riscado?: boolean }) {
  return (
    <View className="flex-row justify-between">
      <Text className="font-body text-sm text-vupth-textSecondary">{rotulo}</Text>
      <Text testID={testID} className="font-mono text-sm text-vupth-textPrimary" style={riscado ? RISCADO : undefined}>
        {valor}
      </Text>
    </View>
  );
}
