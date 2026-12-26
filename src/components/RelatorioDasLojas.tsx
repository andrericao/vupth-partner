import { useState } from "react";
import { View, Text, Pressable, TextInput } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "@react-navigation/native";
import { api, getApiErrorMessage } from "@lib/api";
import { StatCard } from "@components/brand/StatCard";
import { NaoRealizadosCard } from "@components/NaoRealizadosCard";
import { useHojeDaLoja } from "@hooks/useHojeDaLoja";
import { useEstablishmentStore } from "@store/establishment.store";
import { abrirSuporte } from "@lib/suporte";
import { AVISO_DO_TETO } from "@lib/tetoDeBusca";
import { SkeletonList } from "@components/Skeleton";
import {
  CHAVE_DAS_LOJAS,
  PERIODOS_DAS_LOJAS,
  caminhoDoRelatorio,
  diaMes,
  intervaloDasLojas,
  personalizadoPassaDoTeto,
  reais,
  type PeriodoDasLojas,
  type RelatorioDasLojas as DadosDasLojas,
} from "@lib/relatorioDasLojas";

// multi-loja-do-dono: o relatorio do dono com as lojas juntas e cada uma. So
// aparece com mais de uma loja. A soma das linhas por dia fecha com o total.
function Chip({ label, ativo, onPress }: { label: string; ativo: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`py-2 px-4 rounded-full shrink-0 ${ativo ? "bg-vupth-selecionado" : "bg-vupth-surface"}`}
    >
      <Text
        numberOfLines={1}
        className={`font-body text-sm text-center ${ativo ? "text-vupth-onSelecionado" : "text-vupth-textSecondary"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function RelatorioDasLojas() {
  const lojas = useEstablishmentStore((s) => s.lojas);
  const [lojaId, setLojaId] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<PeriodoDasLojas>("7dias");
  const [custom, setCustom] = useState({ de: "", ate: "" });
  const focado = useIsFocused();

  const hoje = useHojeDaLoja("dono");
  const intervalo = intervaloDasLojas(periodo, custom, hoje());
  const longoDemais = personalizadoPassaDoTeto(periodo, custom);
  const q = useQuery({
    queryKey: [...CHAVE_DAS_LOJAS, lojaId, intervalo?.dateFrom, intervalo?.dateTo],
    queryFn: async () =>
      (await api.get<DadosDasLojas>(caminhoDoRelatorio(intervalo!.dateFrom, intervalo!.dateTo, lojaId)))
        .data,
    enabled: focado && !!intervalo,
  });

  const r = q.data;
  const t = r?.total;
  const erro = q.error && !r ? getApiErrorMessage(q.error, "Não foi possível carregar o relatório.") : null;

  return (
    <View className="mt-6" testID="relatorio-das-lojas">
      <Text className="font-heading text-vupth-textSecondary mb-2">Todas as lojas</Text>

      <View className="flex-row flex-wrap gap-2">
        <Chip label="Todas" ativo={lojaId === null} onPress={() => setLojaId(null)} />
        {lojas.map((l) => (
          <Chip key={l.id} label={l.name} ativo={lojaId === l.id} onPress={() => setLojaId(l.id)} />
        ))}
      </View>

      <View className="flex-row flex-wrap gap-2 mt-3">
        {PERIODOS_DAS_LOJAS.map((p) => (
          <Chip key={p.key} label={p.label} ativo={periodo === p.key} onPress={() => setPeriodo(p.key)} />
        ))}
      </View>

      {periodo === "custom" && (
        <View className="flex-row gap-3 mt-3">
          {(["de", "ate"] as const).map((campo) => (
            <TextInput
              key={campo}
              value={custom[campo]}
              onChangeText={(v) => setCustom((c) => ({ ...c, [campo]: v }))}
              placeholder={campo === "de" ? "De dd/mm/aaaa" : "Até dd/mm/aaaa"}
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              accessibilityLabel={campo === "de" ? "Data inicial" : "Data final"}
              className="flex-1 bg-vupth-surface rounded-card px-4 py-3 font-body text-sm text-vupth-textPrimary"
            />
          ))}
        </View>
      )}
      {periodo === "custom" && !intervalo && !longoDemais && (
        <Text className="font-body text-xs text-vupth-textSecondary mt-2">
          Digite as duas datas, a inicial antes da final.
        </Text>
      )}
      {/* teto-de-busca-12-meses: sem erro; a tela nao pede e manda ao Suporte */}
      {longoDemais && (
        <Pressable
          testID="relatorio-teto-12-meses"
          accessibilityRole="link"
          onPress={() => abrirSuporte("dono")}
          className="mt-2 active:opacity-80"
        >
          <Text className="font-body text-xs text-vupth-textSecondary underline">{AVISO_DO_TETO}</Text>
        </Pressable>
      )}

      {erro && (
        <View className="bg-vupth-surface p-4 rounded-card mt-4">
          <Text className="font-body text-vupth-danger text-center">{erro}</Text>
        </View>
      )}

      {q.isLoading && (
        <View testID="relatorio-das-lojas-carregando" className="mt-4">
          <SkeletonList count={2} />
        </View>
      )}

      {t && (
        <>
          <View className="flex-row gap-4 mt-4">
            <StatCard flex={1} label="Receita" value={reais(t.gross_revenue)} hero />
            <StatCard flex={1} label="Concluídos" value={String(t.finished)} />
          </View>
          <View className="flex-row gap-4 mt-3">
            <StatCard flex={1} label="Profissionais recebem" value={reais(t.professionals_net)} />
            <StatCard flex={1} label="Não realizados" value={String(t.cancelled)} />
          </View>

          <View className="mt-3">
            <NaoRealizadosCard naoRealizados={t.not_realized} concluidosComAtraso={t.finished_late} />
          </View>

          {lojaId === null && (r?.stores.length ?? 0) > 0 && (
            <>
              <Text className="font-heading text-vupth-textSecondary mt-6 mb-2">Por loja</Text>
              <View className="gap-2">
                {r!.stores.map((l) => (
                  <View key={l.id} className="bg-vupth-surface p-4 rounded-card flex-row justify-between">
                    <View className="flex-1">
                      <Text className="font-heading text-vupth-textPrimary">{l.name}</Text>
                      <Text className="font-body text-xs text-vupth-textSecondary">
                        {l.summary.finished} concluídos · {l.summary.cancelled} não realizados
                      </Text>
                    </View>
                    <Text className="font-heading text-vupth-textPrimary">{reais(l.summary.gross_revenue)}</Text>
                  </View>
                ))}
              </View>
            </>
          )}

          {(r?.series.length ?? 0) > 0 && (
            <>
              <Text className="font-heading text-vupth-textSecondary mt-6 mb-2">Por período</Text>
              <View className="gap-2">
                {r!.series.map((p) => (
                  <View key={p.from} className="bg-vupth-surface p-3 rounded-card flex-row justify-between">
                    <Text className="font-body text-sm text-vupth-textPrimary">{diaMes(p.from)}</Text>
                    <Text className="font-body text-xs text-vupth-textSecondary">
                      {p.summary.finished} concluídos
                    </Text>
                    <Text className="font-heading text-vupth-textPrimary">{reais(p.summary.gross_revenue)}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </>
      )}
    </View>
  );
}
