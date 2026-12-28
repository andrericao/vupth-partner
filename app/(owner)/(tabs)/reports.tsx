import { useState, useCallback } from "react";
import { nomeDaEspecialidade } from "@lib/especialidade";
import { View, Text, Pressable, ScrollView, RefreshControl } from "react-native";
import { SkeletonList } from "@components/Skeleton";
import { router } from "expo-router";
import { ScreenHeader } from "@components/ScreenHeader";
import { useQueuePolling } from "@hooks/useQueuePolling";
import { useEstablishmentStore } from "@store/establishment.store";
import { useHojeDaLoja } from "@hooks/useHojeDaLoja";
import { useRelatorioDoPeriodo, type Periodo } from "@hooks/useRelatorioDoPeriodo";
import { ExpedienteCard } from "@components/ExpedienteCard";
import { StatCard } from "@components/brand/StatCard";
import { avisoSemSplit } from "@lib/split";
import { useQueryClient } from "@tanstack/react-query";
import { RelatorioDasLojas } from "@components/RelatorioDasLojas";
import { CHAVE_DAS_LOJAS } from "@lib/relatorioDasLojas";
import { CHAVE_SALDO } from "@lib/saldo";
import { BonificacaoDoDono } from "@components/LinhaDoRelatorio";
import { NaoRealizadosCard } from "@components/NaoRealizadosCard";
import { formatarReais } from "@lib/dinheiro";
import { linhasPorProfissional } from "@lib/relatorioPorProfissional";

type Period = Periodo;

export default function OwnerReportsScreen() {
  const establishment = useEstablishmentStore((s) => s.establishment);
  const fetchReport = useEstablishmentStore((s) => s.fetchReport);
  const totalDeLojas = useEstablishmentStore((s) => s.lojas.length);
  const { data: queue, refetch } = useQueuePolling(establishment?.id ?? null);

  const [period, setPeriod] = useState<Period>("day");
  const [refreshing, setRefreshing] = useState(false);

  // O ultimo relatorio de cada periodo fica guardado: voltar a tela pinta o
  // numero na hora e atualiza por tras (fila do partner, 25/09).
  const establishmentId = establishment?.id ?? null;
  const hoje = useHojeDaLoja("dono");
  const {
    dados: report,
    carregando: isLoading,
    erro: errorMsg,
    recarregar: loadReport,
  } = useRelatorioDoPeriodo("dono", establishmentId, period, (de, ate) =>
    fetchReport(establishmentId!, de, ate),
    hoje()
  );

  // Puxar renova a tela toda: tambem Todas as lojas e a Bonificacao, que tem leitura propria.
  const queryClient = useQueryClient();
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      loadReport(),
      refetch(),
      queryClient.invalidateQueries({ queryKey: CHAVE_DAS_LOJAS }),
      queryClient.invalidateQueries({ queryKey: [CHAVE_SALDO] }),
    ]);
    setRefreshing(false);
  }, [loadReport, refetch, queryClient]);

  const totalInQueue = queue?.total_in_queue ?? 0;
  const availableProfs = queue?.available_professionals ?? 0;

  const porProfissional = linhasPorProfissional(queue?.professionals ?? [], report?.professionals ?? []);

  const periods: { key: Period; label: string }[] = [
    { key: "day", label: "Hoje" },
    { key: "week", label: "Semana" },
    { key: "month", label: "Mês" },
  ];

  return (
    <ScrollView
      className="w-full"
      contentContainerStyle={{ flexGrow: 1 }}
      showsVerticalScrollIndicator={false}
      testID="relatorios-do-dono"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader
          title="Relatórios"
          subtitle={establishment?.name ?? undefined}
          onBack={() => router.navigate("/(owner)/menu" as any)}
        />

        {/* multi-loja-do-dono: com mais de uma loja, o resumo das lojas vem antes. */}
        {totalDeLojas > 1 && (
          <>
            <RelatorioDasLojas />
            <View className="h-px bg-vupth-border mt-6" />
          </>
        )}

        <Text className="font-heading text-vupth-textSecondary mt-6 mb-2">Agora</Text>
        <View className="flex-row gap-4">
          {/* "Na fila" so vira heroi quando HA fila: zero e a ausencia de
              fila, não o número que importa (mesma regra do dashboard). */}
          <StatCard flex={1} label="Na fila" value={String(totalInQueue)} hero={totalInQueue > 0} />
          <StatCard flex={1} label="Profissionais disponíveis" value={String(availableProfs)} />
        </View>

        <View className="flex-row gap-2 mt-6">
          {periods.map((p) => (
            <Pressable
              key={p.key}
              onPress={() => setPeriod(p.key)}
              className={`py-2 px-4 rounded-full shrink-0 ${
                period === p.key ? "bg-vupth-selecionado" : "bg-vupth-surface"
              }`}
            >
              <Text
                numberOfLines={1}
                className={`font-body text-sm text-center ${
                  period === p.key ? "text-vupth-onSelecionado" : "text-vupth-textSecondary"
                }`}
              >
                {p.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <ExpedienteCard periodo={period} workdays={report?.workdays} fuso={queue?.time_zone} lido={!!report} />

        {errorMsg && (
          <View className="bg-vupth-surface p-4 rounded-card mt-4">
            <Text className="font-body text-vupth-danger text-center">{errorMsg}</Text>
          </View>
        )}

        {isLoading ? (
          <View className="mt-6">
            <SkeletonList count={2} />
          </View>
        ) : (
          <>
            {/* Receita e o heroi da secao do periodo — o unico numero em
                dinheiro, e o que o dono abre o relatório pra ver. Vem PRIMEIRO
                pelo mesmo motivo (mesma ordem do relatório do profissional). */}
            <View className="flex-row gap-4 mt-4">
              <StatCard
                flex={1}
                label="Receita"
                value={`${formatarReais(Number(report?.totalRevenue ?? 0))}`}
                hero
              />
              <StatCard flex={1} label="Atendimentos" value={String(report?.totalAttendances ?? 0)} />
            </View>

            <View className="flex-row gap-4 mt-3">
              <StatCard
                flex={1}
                label="Duração média"
                value={`${Math.round(report?.avgDurationMinutes ?? 0)} min`}
              />
              <View className="flex-1 bg-vupth-surface p-4 rounded-card">
                <Text className="font-display text-base text-vupth-textPrimary">
                  {report?.topProfessional ?? "—"}
                </Text>
                <Text className="font-body text-xs text-vupth-textSecondary mt-1">destaque</Text>
              </View>
            </View>

            {avisoSemSplit(report?.attendancesWithoutSplit) && (
              <View className="bg-vupth-warning p-3 rounded-card mt-3">
                <Text className="font-body text-xs text-vupth-onAccentPeach">
                  {avisoSemSplit(report?.attendancesWithoutSplit)}
                </Text>
              </View>
            )}

            <View className="mt-3">
              <NaoRealizadosCard naoRealizados={report?.notRealized} concluidosComAtraso={report?.finishedLate} />
            </View>

            <View className="h-px bg-vupth-border my-6" />

            <Text className="font-heading text-vupth-textSecondary mb-3">Por profissional</Text>

            {porProfissional.length === 0 ? (
              <Text className="font-body text-vupth-textSecondary text-center mt-4">
                Nenhum profissional vinculado
              </Text>
            ) : (
              <View className="gap-2">
                {porProfissional.map((p) => (
                    <View key={p.id} className="bg-vupth-surface p-4 rounded-card">
                      <View className="flex-row justify-between items-center">
                        <View className="flex-1">
                          <Text className="font-heading text-vupth-textPrimary">{p.name}</Text>
                          <Text className="font-body text-xs text-vupth-textSecondary">
                            {p.fila ? nomeDaEspecialidade(p.specialty) || "Sem especialidade" : "Fora da fila da loja"}
                          </Text>
                        </View>
                        <View className="items-end">
                          <Text className="font-heading text-vupth-textPrimary">
                            {formatarReais(p.revenue)}
                          </Text>
                          {/* O que o profissional recebeu, sem as Taxas Vupth
                              — a base da comissao. Rotulo a validar com o Design. */}
                          {p.netRevenue != null && (
                            <Text className="font-body text-xs text-vupth-textSecondary">
                              recebe {formatarReais(p.netRevenue)}
                            </Text>
                          )}
                        </View>
                      </View>

                      <View className="flex-row gap-4 mt-3">
                        <View className="flex-1">
                          <Text className="font-body text-xs text-vupth-textSecondary">Na fila</Text>
                          <Text className="font-heading text-vupth-textSecondary">{p.fila?.naFila ?? "—"}</Text>
                        </View>
                        <View className="flex-1">
                          <Text className="font-body text-xs text-vupth-textSecondary">Espera</Text>
                          <Text className="font-heading text-vupth-textSecondary">
                            {p.fila ? `${p.fila.esperaMin} min` : "—"}
                          </Text>
                        </View>
                        <View className="flex-1">
                          <Text className="font-body text-xs text-vupth-textSecondary">Finalizados</Text>
                          <Text className="font-heading text-vupth-textSecondary">{p.attendances}</Text>
                        </View>
                      </View>
                    </View>
                ))}
              </View>
            )}
          </>
        )}
        <BonificacaoDoDono />
      </View>
    </ScrollView>
  );
}
