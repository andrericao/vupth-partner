import { useState, useCallback, useEffect } from "react";

import { View, Text, ScrollView, Pressable, RefreshControl } from "react-native";
import { SkeletonList } from "@components/Skeleton";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ScreenHeader } from "@components/ScreenHeader";
import { useAttendanceStore } from "@store/attendance.store";
import { useEstablishmentStore } from "@store/establishment.store";
import type { AttendanceHistoryItem } from "@lib/types";
import { dataEHoraComFuso } from "@lib/fusoDaLoja";
import { getApiErrorMessage } from "@lib/api";
import { seloDoStatus, observacaoDoAtendimento } from "@lib/statusAtendimento";
import { LinhaDoPagamento } from "@components/LinhaDoPagamento";
import { confirmarRecebimento, formatarReais } from "@lib/pagamento";
import { confirmar } from "@lib/confirmar";
import { useHojeDaLoja } from "@hooks/useHojeDaLoja";
import { paramsDoHistoricoDaLoja, rotuloDoFiltroSemStatus } from "@lib/historicoDoPeriodo";
import { periodRange } from "@lib/time";

function AttendanceHistoryCard({
  item,
  onRecebi,
}: {
  item: AttendanceHistoryItem;
  onRecebi: (item: AttendanceHistoryItem) => Promise<void>;
}) {
  // Rotulo e cor vem da lib compartilhada com o Meu dia — inclusive o REMOVED
  // (a loja retirou), que antes cairia cru na tela.
  const statusInfo = seloDoStatus(item.status);
  const dateStr = dataEHoraComFuso(item.scheduledTime, item.time_zone);

  return (
    <View className="bg-vupth-surface p-4 rounded-card mb-3">
      <View className="flex-row justify-between items-center">
        <View className="flex-1">
          <Text className="font-heading text-vupth-textPrimary">{item.clientName}</Text>
          <Text className="font-body text-xs text-vupth-textSecondary">
            Prof: {item.professionalName}
          </Text>
        </View>
        <View className={`px-3 py-1 rounded-md ${statusInfo.selo}`}>
          <Text className={`font-body text-xs ${statusInfo.texto}`}>{statusInfo.label}</Text>
        </View>
      </View>

      <Text className="font-body text-xs text-vupth-textSecondary mt-1">
        {dateStr}
        {item.durationInMinutes != null && ` — ${item.durationInMinutes}min`}
      </Text>

      {observacaoDoAtendimento(item) && (
        <Text testID="observacao-do-atendimento" className="font-body text-xs text-vupth-textSecondary mt-1">
          {observacaoDoAtendimento(item)}
        </Text>
      )}

      <Text className="font-body text-sm text-vupth-textSecondary mt-1">
        {item.services.map((sv) => sv.customName).join(", ")}
      </Text>

      <View className="flex-row justify-end mt-2">
        <Text className="font-heading text-vupth-textPrimary">{formatarReais(item.totalValue)}</Text>
      </View>
      {/* pagamento-pix (contrato 2a2b0ec): o dono tambem marca "Recebi". */}
      <LinhaDoPagamento status={item.payment_status} onRecebi={() => onRecebi(item)} />
    </View>
  );
}

type Filter = "ALL" | "FINISHED" | "CANCELLED" | "REMOVED";
// teto-de-busca-12-meses (Andre 13/11): a tela pedia a vida inteira da loja, sem datas e sem
// pagina. Agora pede um periodo (30 dias de saida) e 25 por vez, com "Carregar mais".
type Period = "day" | "week" | "month";
const PERIODS: Period[] = ["day", "week", "month"];

export default function OwnerAttendancesScreen() {
  const establishment = useEstablishmentStore((s) => s.establishment);
  const history = useAttendanceStore((s) => s.history);
  const fetchHistoryPage = useAttendanceStore((s) => s.fetchHistoryPage);

  const fetchReport = useEstablishmentStore((s) => s.fetchReport);

  const hoje = useHojeDaLoja("dono");

  const [filter, setFilter] = useState<Filter>("ALL");
  const [period, setPeriod] = useState<Period>("month");
  const [pagina, setPagina] = useState(0);
  const [temMais, setTemMais] = useState(false);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  // eslint-disable-next-line react-hooks/preserve-manual-memoization
  const loadHistory = useCallback(async () => {
    if (!establishment?.id) return;
    setIsLoading(true);
    setErrorMsg(null);
    let velha = false;
    try {
      const r = await fetchHistoryPage(paramsDoHistoricoDaLoja(establishment.id, filter, period, hoje()), 0);
      velha = !!r.velha;
      if (velha) return;
      setPagina(0);
      setTemMais(r.hasNext);
      setLoaded(true);
    } catch (error: any) {
      const msg = getApiErrorMessage(error, "Não foi possível carregar os atendimentos.");
      setErrorMsg(msg);
    } finally {
      if (!velha) setIsLoading(false);
    }
  }, [establishment?.id, filter, period, fetchHistoryPage, hoje]);

  const carregarMais = async () => {
    if (!establishment?.id || !temMais || carregandoMais) return;
    setCarregandoMais(true);
    try {
      const proxima = pagina + 1;
      const { hasNext, velha } = await fetchHistoryPage(
        paramsDoHistoricoDaLoja(establishment.id, filter, period, hoje()),
        proxima
      );
      if (velha) return;
      setPagina(proxima);
      setTemMais(hasNext);
    } catch {
      // Fica a lista que ja veio; tocar de novo tenta outra vez.
    } finally {
      setCarregandoMais(false);
    }
  };

  useEffect(() => {
    // loadHistory faz fetch on-mount/filtro e sinaliza isLoading — padrao
    // intencional de carregamento (nao e cascata de render).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadHistory();
  }, [loadHistory]);

  const recebi = async (item: AttendanceHistoryItem) => {
    const ok = await confirmar({
      titulo: "Recebeu o pagamento?",
      mensagem: `Confirme que ${item.clientName} pagou ${formatarReais(item.totalValue)}.`,
      confirmar: "Recebi",
    });
    if (!ok) return;
    try {
      await confirmarRecebimento(item.id);
      await loadHistory();
    } catch (error: any) {
      setErrorMsg(getApiErrorMessage(error, "Não foi possível confirmar o pagamento."));
    }
  };

  // total-so-do-que-carregou (DEC-479, DEC-488): a receita do periodo vem do servidor, com os mesmos
  // finalizados da lista, e nao depende de quantas paginas a tela carregou.
  const { data: relatorio, refetch: relerRelatorio } = useQuery({
    queryKey: ["receita-dos-atendimentos", establishment?.id, period],
    queryFn: () => {
      const { dateFrom, dateTo } = periodRange(period, hoje());
      return fetchReport(establishment!.id, dateFrom, dateTo);
    },
    enabled: !!establishment?.id,
    retry: false,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadHistory(), relerRelatorio()]);
    setRefreshing(false);
  }, [loadHistory, relerRelatorio]);

  const filters: { key: Filter; label: string }[] = [
    { key: "ALL", label: "Todos" },
    { key: "FINISHED", label: "Finalizados" },
    { key: "CANCELLED", label: "Cancelados" },
    // A loja retirou (backend, 18/09) — separado de quem desistiu.
    { key: "REMOVED", label: "Retirados" },
  ];

  const contaFinalizados = filter === "ALL" || filter === "FINISHED";
  const somaDaLista = history
    .filter((a) => a.status === "FINISHED")
    .reduce((sum, a) => sum + a.totalValue, 0);
  // Sem a resposta do servidor, a soma da lista; ela so fecha com todas as paginas carregadas.
  const total = (contaFinalizados ? relatorio?.totalRevenue : 0) ?? (temMais ? null : somaDaLista);

  return (
    <ScrollView
      className="w-full"
      contentContainerStyle={{ flexGrow: 1 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader
          title="Atendimentos"
          subtitle={establishment?.name ?? undefined}
          onBack={() => router.navigate("/(owner)/menu" as any)}
        />

        <View className="flex-row gap-2 mt-4">
          {PERIODS.map((p) => (
            <Pressable
              key={p}
              testID={`atendimentos-periodo-${p}`}
              accessibilityRole="button"
              onPress={() => setPeriod(p)}
              className={`py-2 px-4 rounded-full shrink-0 ${
                period === p ? "bg-vupth-selecionado" : "bg-vupth-surface"
              }`}
            >
              <Text
                numberOfLines={1}
                className={`font-body text-sm text-center ${
                  period === p ? "text-vupth-onSelecionado" : "text-vupth-textSecondary"
                }`}
              >
                {rotuloDoFiltroSemStatus(p)}
              </Text>
            </Pressable>
          ))}
        </View>

        <View className="flex-row gap-2 mt-3 mb-4">
          {filters.map((f) => (
            <Pressable
              key={f.key}
              onPress={() => setFilter(f.key)}
              className={`py-2 px-4 rounded-full shrink-0 ${
                filter === f.key ? "bg-vupth-selecionado" : "bg-vupth-surface"
              }`}
            >
              <Text
                numberOfLines={1}
                className={`font-body text-sm text-center ${
                  filter === f.key ? "text-vupth-onSelecionado" : "text-vupth-textSecondary"
                }`}
              >
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {isLoading && (
          <View className="mt-6">
            <SkeletonList count={3} />
          </View>
        )}

        {errorMsg && (
          <View className="bg-vupth-surface p-4 rounded-card mt-4">
            <Text className="font-body text-vupth-danger text-center">{errorMsg}</Text>
            <Pressable onPress={loadHistory} className="mt-2">
              <Text className="font-body text-sm text-vupth-textPrimary text-center">
                Tentar novamente
              </Text>
            </Pressable>
          </View>
        )}

        {loaded && !errorMsg && history.length > 0 && (
          <View className="bg-vupth-greenTint p-3 rounded-card mb-4">
            <View className="flex-row justify-between items-center">
              <Text testID="atendimentos-contagem" className="font-body text-sm text-vupth-onGreenTint">
                {history.length} atendimento{history.length !== 1 ? "s" : ""}
                {temMais ? " carregados" : ""}
              </Text>
              {total != null ? (
                <Text testID="atendimentos-total" className="font-heading text-vupth-onGreenTint">
                  {formatarReais(total)}
                </Text>
              ) : null}
            </View>
          </View>
        )}

        {loaded && !errorMsg && history.length === 0 && (
          <Text className="font-body text-vupth-textSecondary text-center mt-12">
            Nenhum atendimento encontrado
          </Text>
        )}

        {loaded && !errorMsg && history.length > 0 && (
          <View>
            <View className="h-px bg-vupth-border mb-4" />
            {history.map((item) => (
              <AttendanceHistoryCard key={item.id} item={item} onRecebi={recebi} />
            ))}
            {temMais ? (
              <Pressable
                testID="atendimentos-carregar-mais"
                accessibilityRole="button"
                disabled={carregandoMais}
                onPress={carregarMais}
                className="bg-vupth-surface rounded-card py-3 mt-1 active:opacity-80"
              >
                <Text className="font-body text-sm text-vupth-textPrimary text-center">
                  {carregandoMais ? "Carregando…" : "Carregar mais"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </View>
    </ScrollView>
  );
}
