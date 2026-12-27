import { useState, useCallback, useEffect } from "react";
import { useVoltarAoTopo, usePilulaTopo } from "@hooks/useVoltarAoTopo";
import { PilulaVoltarAoTopo } from "@components/PilulaVoltarAoTopo";
import { useIsFocused } from "@react-navigation/native";
import {
  Alert,
  RefreshControl,
  View,
  Text,
  Pressable,
  ScrollView,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
} from "react-native";
import { router } from "expo-router";
import { ScreenHeader } from "@components/ScreenHeader";
import { PerfilAtual } from "@components/PerfilAtual";
import { SkeletonList } from "@components/Skeleton";
import { ExpedienteCard } from "@components/ExpedienteCard";
import { QuantoCobrarCard, MOSTRAR_QUANTO_COBRAR } from "@components/QuantoCobrarCard";
import { PendenciasDoRelatorio } from "@components/PendenciasDoRelatorio";
import { CartaoDoSaldo } from "@components/CartaoDoSaldo";
import { CHAVE_SALDO } from "@lib/saldo";
import { dataEHoraComFuso, hojeDaLoja } from "@lib/fusoDaLoja";
import { ComposicaoDosCortes } from "@components/ComposicaoDosCortes";
import { PagamentosPendentes } from "@components/PagamentosPendentes";
import { PremiosPendentes } from "@components/PremiosPendentes";
import { meusPremios, premiosPendentes, CHAVE_PREMIOS } from "@lib/premios";
import { PagamentosRecebidos } from "@components/PagamentosRecebidos";
import { meusPagamentos, CHAVE_PAGAMENTOS_RECEBIDOS } from "@lib/pagamentosRecebidos";
import {
  filtrarPendentes,
  diaCurto,
  TIPOS_DE_PENDENTE,
  PERIODOS_DE_PENDENTE,
  type TipoDePendente,
  type PeriodoDePendente,
} from "@lib/filtrosDePendentes";
import { AbasDoRelatorio, type AbaDoRelatorio } from "@components/AbasDoRelatorio";
import { DadosDaFilaCard } from "@components/DadosDaFilaCard";
import { buscarDadosDaFila } from "@lib/dadosDaFila";
import { HistoricoDeDividas } from "@components/HistoricoDeDividas";
import { buscarHistoricoDaDivida } from "@lib/dividaPorFora";
import { buscarAvisoDeTaxas, CHAVE_AVISO_DE_TAXAS } from "@lib/avisoDeTaxas";
import { LinhaDoPagamento } from "@components/LinhaDoPagamento";
import { usePagamentosPendentes } from "@hooks/usePagamentosPendentes";
import { confirmarRecebimento, formatarReais, recusarRecebimento } from "@lib/pagamento";
import { confirmar } from "@lib/confirmar";
import { perguntarValorRecebido } from "@lib/bonificacao";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { buscarGateway, CHAVE_GATEWAY } from "@lib/gateway";
import { useQueuePolling } from "@hooks/useQueuePolling";
import { useAttendanceStore } from "@store/attendance.store";
import { useProfessionalStore } from "@store/professional.store";
import { useRelatorioDoPeriodo, type Periodo } from "@hooks/useRelatorioDoPeriodo";
import type { AttendanceHistoryItem } from "@lib/types";
import { getApiErrorMessage } from "@lib/api";
import { NaoRealizadosCard } from "@components/NaoRealizadosCard";
import { SecaoRecolhivel } from "@components/SecaoRecolhivel";
import { seloDoStatus, observacaoDoAtendimento } from "@lib/statusAtendimento";
import {
  composicaoDoAtendimento,
  contaDoServidor,
  comTaxasRiscadas,
  somaDasContas,
  servicosComPrecoAntigo,
  avisoDoPrecoAntigo,
  voceRecebeDaConta,
  type Composicao,
} from "@lib/composicao";
import {
  aReceberDoPeriodo,
  clientesPagaram,
  foiRecebido,
  fraseAReceber,
  parcelasRecebidas,
  recebidoDoRelatorio,
} from "@lib/recebidoDoPeriodo";
import { useHojeDaLoja } from "@hooks/useHojeDaLoja";
import { paramsDoHistorico, rotuloDoFiltroSemStatus, pertoDoFim } from "@lib/historicoDoPeriodo";

// "MEU DIA" (2026-07-22) — unifica as antigas telas Relatorios + Atendimentos,
// como no mockup do menu ("atendidos, faturado, historico" num item so).
// - O seletor de PERIODO (Hoje/Semana/Mes) governa o RESUMO (GET
//   /professional/me/reports?dateFrom&dateTo).
// - O HISTORICO segue o MESMO periodo (desde 25/09: o GET /attendances aceita
//   dateFrom/dateTo, e sem datas ele trazia a vida inteira a cada foco) e tem
//   os proprios filtros de STATUS.
type Period = Periodo;
type Filter = "ALL" | "FINISHED" | "CANCELLED" | "REMOVED";


function humanizeService(value: string | null): string {
  if (!value) return "—";
  return value
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Uma linha da composicao: rotulo a esquerda, valor a direita. */
function LinhaDaConta({
  rotulo,
  valor,
  forte = false,
  riscada = false,
  testID,
}: {
  rotulo: string;
  valor: number;
  forte?: boolean;
  riscada?: boolean;
  testID?: string;
}) {
  return (
    <View testID={riscada ? "conta-taxa-riscada" : undefined} className="flex-row justify-between mt-1">
      <Text className={`font-body text-xs ${forte ? "text-vupth-textPrimary font-semibold" : "text-vupth-textSecondary"}`}>
        {rotulo}
      </Text>
      <Text
        testID={testID}
        className={`font-body text-xs ${forte ? "text-vupth-textPrimary font-semibold" : "text-vupth-textSecondary"}`}
        style={riscada ? { textDecorationLine: "line-through" } : undefined}
      >
        {formatarReais(valor)}
      </Text>
    </View>
  );
}

/**
 * relatorio-todas-as-linhas (DEC-55): todas as parcelas, e a soma fecha no
 * "Cliente pagou". Serve ao atendimento e ao total do periodo.
 */
function ContaDoAtendimento({
  conta,
  taxasAtivas,
  testID = "composicao-do-atendimento",
}: {
  conta: Composicao;
  taxasAtivas: boolean;
  testID?: string;
}) {
  return (
    <View testID={testID} className="mt-3 pt-2 border-t border-vupth-border">
      <LinhaDaConta rotulo="Você recebe" valor={voceRecebeDaConta(conta, taxasAtivas)} forte testID="conta-voce-recebe" />
      <LinhaDaConta rotulo="Empresa de pagamento" valor={conta.empresaDePagamento} riscada={!taxasAtivas} testID="conta-empresa-de-pagamento" />
      <LinhaDaConta rotulo="App Vupth (2%)" valor={conta.app} riscada={!taxasAtivas} testID="conta-app" />
      <LinhaDaConta rotulo="Arredondamento" valor={conta.arredondamento} riscada={!taxasAtivas} testID="conta-arredondamento" />
      <LinhaDaConta rotulo="Outros ajustes" valor={conta.outros} testID="conta-outros" />
      <LinhaDaConta rotulo="Cliente pagou" valor={conta.clientePagou} forte testID="conta-cliente-pagou" />
      {conta.estimados.length > 0 && (
        <Text className="font-body text-xs text-vupth-textSecondary mt-1">
          {`Estimado: ${conta.estimados.join(", ")} com preço antigo ou apagado.`}
        </Text>
      )}
    </View>
  );
}

function AttendanceHistoryCard({
  item,
  conta,
  taxasAtivas,
}: {
  item: AttendanceHistoryItem;
  conta: Composicao;
  taxasAtivas: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  // Rotulo e cor vem da lib compartilhada com Atendimentos do dono —
  // inclusive o REMOVED (a loja retirou), que antes cairia cru na tela.
  const statusInfo = seloDoStatus(item.status);
  const dateStr = dataEHoraComFuso(item.scheduledTime, item.time_zone);

  return (
    <Pressable
      onPress={() => setAberto((a) => !a)}
      accessibilityRole="button"
      accessibilityState={{ expanded: aberto }}
      accessibilityLabel={`Atendimento de ${item.clientName}: ver a conta`}
      testID="historico-atendimento"
      className="bg-vupth-surface p-4 rounded-card mb-3 active:opacity-80"
    >
      <View className="flex-row items-center justify-between">
        <Text className="font-heading text-vupth-textPrimary">{item.clientName}</Text>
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
        {item.services.map((s) => s.customName).join(", ")}
      </Text>

      <View className="flex-row items-center justify-between mt-2">
        <Text className="font-body text-xs text-vupth-textSecondary">{aberto ? "Esconder a conta" : "Ver a conta"}</Text>
        <Text className="font-heading text-vupth-textPrimary">{formatarReais(item.totalValue)}</Text>
      </View>
      <LinhaDoPagamento status={item.payment_status} />
      {aberto && <ContaDoAtendimento conta={conta} taxasAtivas={taxasAtivas} />}
    </Pressable>
  );
}

/** Chip de escolha (periodo e filtro). Escolhido: forest com texto verde. */
function Chip({ label, ativo, onPress, testID }: { label: string; ativo: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      className={`py-2 px-4 rounded-full active:opacity-70 ${ativo ? "bg-vupth-selecionado" : "bg-vupth-surface"}`}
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

/** Card de numero do resumo. `destaque` = o card-heroi (receita). */
function Numero({
  rotulo,
  valor,
  tamanho = "text-xxl",
  destaque = false,
  testID,
}: {
  rotulo: string;
  valor: string | number;
  tamanho?: string;
  destaque?: boolean;
  testID?: string;
}) {
  return (
    <View testID={testID} className={`flex-1 p-4 rounded-card ${destaque ? "bg-vupth-green" : "bg-vupth-surface"}`}>
      <Text className={`font-body text-sm ${destaque ? "text-vupth-onGreen" : "text-vupth-textSecondary"}`}>
        {rotulo}
      </Text>
      <Text className={`font-heading ${tamanho} ${destaque ? "text-vupth-onGreen" : "text-vupth-textPrimary"}`}>{valor}</Text>
    </View>
  );
}

/** O que nao carregou, com o caminho para tentar de novo. */
function AvisoDeFalha({ texto, onTentar }: { texto: string; onTentar: () => void }) {
  return (
    <View className="bg-vupth-warning p-4 rounded-card mt-2">
      <Text className="font-body text-vupth-onAccentPeach text-center">{texto}</Text>
      <Pressable onPress={onTentar} accessibilityRole="button" className="mt-2 active:opacity-70">
        <Text className="font-body text-sm text-vupth-onAccentPeach text-center">Tentar novamente</Text>
      </Pressable>
    </View>
  );
}

export default function MyDayScreen() {
  // Tocar na aba JA ATIVA volta ao topo (Andre, 18/09).
  const rolagemRef = useVoltarAoTopo();
  const pilula = usePilulaTopo(rolagemRef);

  const professional = useProfessionalStore((s) => s.professional);
  const queryClient = useQueryClient();
  const { data } = useQueuePolling(professional?.establishment_id ?? null);
  // fuso-da-loja (DEC-519): Hoje, Semana e Mês contam do dia da loja.
  const hoje = useHojeDaLoja("profissional");
  const { itens: pagamentos, aguardando, lido: pagamentosLidos, erro: erroDosPagamentos } = usePagamentosPendentes(!!professional?.id);
  // dividas-e-pendentes-no-relatorio: as abas do topo; a divida com o app fica no Balanco (DEC-410).
  const [aba, setAba] = useState<AbaDoRelatorio>("historico");
  // PAR-6: na duvida, vale como desligado (Recursos do app): as taxas aparecem riscadas.
  const { data: avisoDeTaxas } = useQuery({ queryKey: CHAVE_AVISO_DE_TAXAS, queryFn: buscarAvisoDeTaxas });
  const taxasAtivas = avisoDeTaxas?.taxasAtivas ?? false;
  const { data: gateway } = useQuery({ queryKey: CHAVE_GATEWAY, queryFn: buscarGateway, staleTime: 60_000, retry: false });
  // premio-em-pendentes (Andre, 05/11): os premios de indicacao ainda nao recebidos.
  const { data: premios } = useQuery({ queryKey: CHAVE_PREMIOS, queryFn: meusPremios, staleTime: 60_000, retry: false });
  const premiosAbertos = premiosPendentes(premios ?? []);
  // pago-no-relatorio (Andre, 06/11): o que o VUPTH ja pagou, no Historico.
  const { data: pagamentosRecebidos } = useQuery({
    queryKey: CHAVE_PAGAMENTOS_RECEBIDOS,
    queryFn: meusPagamentos,
    staleTime: 60_000,
    retry: false,
  });
  // Pendentes com filtros (opcao a do Andre): por tipo e por periodo do corte.
  const [tipoPend, setTipoPend] = useState<TipoDePendente>("TODOS");
  const [periodoPend, setPeriodoPend] = useState<PeriodoDePendente>("TUDO");
  const pendFiltrados = filtrarPendentes({ pagamentos, premios: premiosAbertos }, tipoPend, periodoPend, hoje(), data?.time_zone);
  const isFocused = useIsFocused();
  const fetchMyReport = useProfessionalStore((s) => s.fetchMyReport);
  // explicar-o-relatorio (PAR-18): a divisao de cada atendimento vem do servico cadastrado.
  const myServices = useProfessionalStore((s) => s.myServices);
  const fetchMyServices = useProfessionalStore((s) => s.fetchMyServices);
  useEffect(() => {
    if (myServices.length === 0) fetchMyServices().catch(() => {});
    // so na montagem: a lista vazia de quem nao tem servico nao refaz o GET em laco
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const history = useAttendanceStore((s) => s.history);
  const fetchHistoryPage = useAttendanceStore((s) => s.fetchHistoryPage);

  const [period, setPeriod] = useState<Period>("day");
  // "Ver o dia" do premio: o Historico de um dia escolhido (null = os periodos de sempre).
  const [diaEscolhido, setDiaEscolhido] = useState<Date | null>(null);
  const diaDoPeriodo = diaEscolhido ?? hoje();
  // O resumo de cada periodo fica guardado: voltar a aba pinta o numero na
  // hora e atualiza por tras (fila do partner, 25/09).
  const {
    dados: report,
    carregando: reportLoading,
    erro: reportError,
    recarregar: loadReport,
  } = useRelatorioDoPeriodo("profissional", professional?.id, period, fetchMyReport, diaDoPeriodo);
  // dados-da-fila-no-relatorio (DEC-310): rota separada, mesmo periodo.
  const { dados: dadosDaFila } = useRelatorioDoPeriodo("fila", professional?.id, period, buscarDadosDaFila, diaDoPeriodo);
  // historico-de-dividas (DEC-348): as dividas e abatimentos do mesmo periodo.
  const { dados: historicoDaDivida } = useRelatorioDoPeriodo("dividas", professional?.id, period, buscarHistoricoDaDivida, diaDoPeriodo);

  const [filter, setFilter] = useState<Filter>("ALL");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // historico-paginado (cefac04): 20 por vez; a proxima ao chegar perto do fim.
  const [pagina, setPagina] = useState(0);
  const [temMais, setTemMais] = useState(false);
  const [carregandoMais, setCarregandoMais] = useState(false);

  // relatorio-todas-as-linhas (DEC-55): os totais do topo somam as linhas do
  // historico. So quando o historico do periodo esta inteiro e inclui os
  // finalizados; senao, o resumo do backend.
  // valor-mostrado-e-o-da-rota (DEC-479): a conta pronta do servidor vem antes; sem ela, a do app.
  const contaDoItem = (h: (typeof history)[number]) => {
    const doApp = composicaoDoAtendimento(h, myServices);
    const doServidor = contaDoServidor(report?.cuts?.find((c) => c.attendance_id === h.id)?.parcels);
    return comTaxasRiscadas(doServidor, doApp, taxasAtivas) ?? doApp;
  };
  const contaDoPeriodo = comTaxasRiscadas(
    contaDoServidor(parcelasRecebidas(report)),
    historyLoaded && !temMais && (filter === "ALL" || filter === "FINISHED")
      ? somaDasContas(
          history
            .filter((h) => h.status === "FINISHED" && foiRecebido(report, h.id))
            .map(contaDoItem)
        )
      : null,
    taxasAtivas
  );
  const aReceber = aReceberDoPeriodo(report);
  const precoAntigo =
    contaDoPeriodo?.estimados ??
    (report?.attendancesWithoutSplit ? servicosComPrecoAntigo(myServices) : []);

  const myProfessional = data?.professionals?.find((p) => p.id === professional?.id);
  // Fila ainda nao lida nao e fila vazia.
  const queueCount = data ? (myProfessional?.queue_count ?? 0) : "—";
  const espera = data ? `${myProfessional?.estimated_wait_minutes ?? 0} min` : "—";

  // eslint-disable-next-line react-hooks/preserve-manual-memoization
  const loadHistory = useCallback(async () => {
    if (!professional?.id) return;
    setHistoryLoading(true);
    setHistoryError(null);
    let velha = false;
    try {
      const r = await fetchHistoryPage(
        paramsDoHistorico(professional.id, filter, period, diaEscolhido ?? hoje()),
        0
      );
      velha = !!r.velha;
      if (velha) return;
      setPagina(0);
      setTemMais(r.hasNext);
      setHistoryLoaded(true);
    } catch (error: any) {
      setHistoryError(getApiErrorMessage(error, "Não foi possível carregar os atendimentos."));
    } finally {
      if (!velha) setHistoryLoading(false);
    }
  }, [professional?.id, filter, period, diaEscolhido, fetchHistoryPage, hoje]);

  // eslint-disable-next-line react-hooks/preserve-manual-memoization
  const carregarMais = useCallback(async () => {
    if (!professional?.id || !temMais || carregandoMais || historyLoading) return;
    setCarregandoMais(true);
    try {
      const proxima = pagina + 1;
      const { hasNext, velha } = await fetchHistoryPage(
        paramsDoHistorico(professional.id, filter, period, diaEscolhido ?? hoje()),
        proxima
      );
      if (velha) return;
      setPagina(proxima);
      setTemMais(hasNext);
    } catch {
      // Fica a lista que ja veio; rolar de novo tenta outra vez.
    } finally {
      setCarregandoMais(false);
    }
  }, [professional?.id, temMais, carregandoMais, historyLoading, pagina, filter, period, diaEscolhido, fetchHistoryPage, hoje]);

  // O pagamento muda o que foi recebido: relatorio, saldo e historico releem junto (DEC-531).
  const relerPagamentos = async () => {
    void queryClient.invalidateQueries({ queryKey: ["relatorio"] });
    void queryClient.invalidateQueries({ queryKey: [CHAVE_SALDO] });
    void loadHistory();
    await queryClient.invalidateQueries({ queryKey: ["pending-payments"] });
  };
  const recebi = async (attendanceId: string, jaConfirmou = false) => {
    const p = pagamentos.find((x) => x.attendance_id === attendanceId);
    const ok =
      jaConfirmou ||
      (await confirmar({
        titulo: "Recebeu o pagamento?",
        mensagem: `Confirme que ${p?.client_name ?? "o cliente"} pagou ${formatarReais(p?.amount ?? 0)}.`,
        confirmar: "Recebi",
      }));
    if (!ok) return;
    const valorRecebido = await perguntarValorRecebido(attendanceId);
    try {
      await confirmarRecebimento(attendanceId, valorRecebido);
      await relerPagamentos();
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível confirmar o pagamento."));
    }
  };
  const recusar = async (attendanceId: string) => {
    try {
      await recusarRecebimento(attendanceId);
      await relerPagamentos();
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível recusar o pagamento."));
    }
  };
  const aoRolar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    pilula.onScroll(e);
    if (pertoDoFim(e.nativeEvent)) carregarMais();
  };

  // RECARREGA AO FOCAR (feedback de device 2026-08-11): "iniciei o atendimento,
  // na Fila aparecia 'atendendo agora' e aqui continuava AGENDADO". A causa e
  // que estas duas telas sao ABAS — o React Navigation nao remonta ao voltar,
  // entao o fetch on-mount rodava uma vez so e a lista envelhecia calada (o
  // "depois de um tempo atualizou" era outra remontagem). Com `isFocused` na
  // dependencia, voltar p/ Relatorios busca de novo.
  useEffect(() => {
    if (!isFocused) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadHistory();
  }, [loadHistory, isFocused]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      loadReport(),
      loadHistory(),
      queryClient.invalidateQueries({ queryKey: [CHAVE_SALDO] }),
      queryClient.invalidateQueries({ queryKey: ["pending-payments"] }),
    ]);
    setRefreshing(false);
  }, [loadReport, loadHistory, queryClient]);

  const periods: { key: Period; label: string }[] = [
    { key: "day", label: "Hoje" },
    { key: "week", label: "Semana" },
    { key: "month", label: "Mês" },
  ];

  const filters: { key: Filter; label: string }[] = [
    { key: "ALL", label: diaEscolhido ? (diaCurto(diaEscolhido.toISOString()) ?? "Dia") : rotuloDoFiltroSemStatus(period) },
    { key: "FINISHED", label: "Finalizados" },
    { key: "CANCELLED", label: "Cancelados" },
    // A loja retirou (backend, 18/09) — separado de quem desistiu.
    { key: "REMOVED", label: "Retirados" },
  ];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={rolagemRef}
        onScroll={aoRolar}
        scrollEventThrottle={64}
        className="w-full"
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View className="flex-1 pb-12 px-4">
          {/* [marca-vupth] Titulo do Pencil (PROF · 03) e "Seu dia" — bate com o
              conceito interno da tela ("MEU DIA", que uniu Relatórios +
              Atendimentos); "Relatórios" ficou só no rotulo da aba, mais curto
              pra caber no rodape. */}
          <ScreenHeader
            title="Seu dia"
            topo={<PerfilAtual perfil="profissional" />}
            onBack={() => router.navigate("/(professional)/queue" as any)}
          />

          <CartaoDoSaldo />

          <AbasDoRelatorio
            aba={aba}
            onMudar={setAba}
            pendentes={pagamentos.length + premiosAbertos.length}
            precisaConferir={aguardando > 0}
          />

          {aba === "pendentes" && (
            <>
              <View testID="pendentes-filtros" className="mt-4 gap-2">
                <View className="flex-row flex-wrap gap-2">
                  {TIPOS_DE_PENDENTE.map((t) => (
                    <Chip
                      key={t.key}
                      testID={`pendentes-tipo-${t.key}`}
                      label={t.rotulo}
                      ativo={tipoPend === t.key}
                      onPress={() => setTipoPend(t.key)}
                    />
                  ))}
                </View>
                <View className="flex-row flex-wrap gap-2">
                  {PERIODOS_DE_PENDENTE.map((t) => (
                    <Chip
                      key={t.key}
                      testID={`pendentes-periodo-${t.key}`}
                      label={t.rotulo}
                      ativo={periodoPend === t.key}
                      onPress={() => setPeriodoPend(t.key)}
                    />
                  ))}
                </View>
              </View>
              <PagamentosPendentes itens={pendFiltrados.pagamentos} onRecebi={recebi} onRecusar={recusar} gateway={gateway} />
              {erroDosPagamentos && (
                <AvisoDeFalha
                  texto={erroDosPagamentos}
                  onTentar={() => void queryClient.invalidateQueries({ queryKey: ["pending-payments"] })}
                />
              )}
              {pagamentosLidos && pendFiltrados.pagamentos.length === 0 && pendFiltrados.premios.length === 0 && (
                <Text testID="pendentes-vazio" className="font-body text-sm text-vupth-textSecondary mt-4">
                  {tipoPend === "TODOS" && periodoPend === "TUDO" ? "Nenhum pagamento pendente." : "Nada pendente neste filtro."}
                </Text>
              )}
              <PremiosPendentes
                itens={pendFiltrados.premios}
                onVerDia={(iso) => {
                  setDiaEscolhido(hojeDaLoja(data?.time_zone, new Date(iso)));
                  setPeriod("day");
                  setAba("historico");
                }}
              />
            </>
          )}

          {aba === "historico" && (
            <>
            <PagamentosRecebidos itens={pagamentosRecebidos ?? []} />
            <View className="flex-row flex-wrap gap-2 mt-4">
              {periods.map((p) => (
                <Chip
                  key={p.key}
                  label={p.label}
                  ativo={!diaEscolhido && period === p.key}
                  onPress={() => {
                    setDiaEscolhido(null);
                    setPeriod(p.key);
                  }}
                />
              ))}
              {diaEscolhido ? (
                <Chip
                  testID="historico-dia-escolhido"
                  label={`Dia ${diaCurto(diaEscolhido.toISOString()) ?? ""}`}
                  ativo
                  onPress={() => setDiaEscolhido(null)}
                />
              ) : null}
            </View>

            <ExpedienteCard periodo={period} workdays={report?.workdays} fuso={data?.time_zone} lido={!!report} />
            {/* ocultar-quanto-cobrar-relatorios (Andre, 24/10): so esconder; o codigo fica. */}
            {MOSTRAR_QUANTO_COBRAR && <QuantoCobrarCard />}

            <View className="h-px bg-vupth-border my-6" />

            {period === "day" && !diaEscolhido && (
              <View className="flex-row gap-3 mb-4">
                <Numero rotulo="Na fila agora" valor={queueCount} />
                <Numero rotulo="Espera estimada" valor={espera} />
              </View>
            )}

            {reportLoading ? (
              <View className="mt-2">
                <SkeletonList count={2} />
              </View>
            ) : reportError ? (
              // Sem o relatorio, zero nao e resposta: diz que nao carregou.
              <AvisoDeFalha texto={reportError} onTentar={() => void loadReport()} />
            ) : (
              <View className="gap-3">
                {/* [marca-vupth] Receita e o card-heroi (brandGreen, primeira
                    posição) — o Pencil (PROF · 03) da esse tratamento pro
                    faturado, o único número em dinheiro da tela. */}
                {/* Relatorio SEM os 6% (bloqueava a publicacao): o heroi e o que
                    o profissional recebeu. Backend antigo sem `netRevenue` cai no
                    total, como antes. Rotulos a validar com o Design. */}
                <View className="flex-row gap-3">
                  <Numero
                    testID={aReceber?.nadaRecebido ? "relatorio-a-receber" : "relatorio-voce-recebeu"}
                    rotulo={
                      aReceber?.nadaRecebido
                        ? "A receber"
                        : contaDoPeriodo || report?.netRevenue != null
                          ? "Você recebeu"
                          : "Receita"
                    }
                    valor={formatarReais(
                      aReceber?.nadaRecebido
                        ? aReceber.valor
                        : contaDoPeriodo
                          ? voceRecebeDaConta(contaDoPeriodo, taxasAtivas)
                          : recebidoDoRelatorio(report)
                    )}
                    destaque
                  />
                  <Numero rotulo="Atendimentos" valor={report?.totalAttendances ?? 0} />
                </View>
                {aReceber && !aReceber.nadaRecebido && (
                  <Text testID="relatorio-a-receber" className="font-body text-sm text-vupth-textSecondary">
                    {fraseAReceber(formatarReais(aReceber.valor), aReceber.quantos)}
                  </Text>
                )}

                <View className="flex-row gap-3">
                  <Numero
                    rotulo="Duração média"
                    valor={`${Math.round(report?.avgDurationMinutes ?? 0)} min`}
                    tamanho="text-xl"
                  />
                  <Numero
                    rotulo="Serviço mais feito"
                    valor={humanizeService(report?.topService ?? null)}
                    tamanho="text-md"
                  />
                </View>

                {aReceber?.nadaRecebido ? null : contaDoPeriodo ? (
                  <SecaoRecolhivel testID="conta-do-periodo-secao" titulo="A conta do período">
                    <ContaDoAtendimento conta={contaDoPeriodo} taxasAtivas={taxasAtivas} testID="conta-do-periodo" />
                  </SecaoRecolhivel>
                ) : (
                  report?.netRevenue != null && (
                    <Text className="font-body text-xs text-vupth-textSecondary">
                      {`Clientes pagaram ${formatarReais(clientesPagaram(report))}. A conta linha a linha está no fim do histórico.`}
                    </Text>
                  )
                )}
                <PendenciasDoRelatorio report={report} taxasAtivas={taxasAtivas} fuso={data?.time_zone} />
                <ComposicaoDosCortes report={report} fuso={data?.time_zone} />
                <NaoRealizadosCard naoRealizados={report?.notRealized} concluidosComAtraso={report?.finishedLate} />
                <DadosDaFilaCard dados={dadosDaFila} />
                <HistoricoDeDividas historico={historicoDaDivida} />
                {avisoDoPrecoAntigo(precoAntigo) && (
                  <View className="bg-vupth-warning p-3 rounded-card">
                    <Text className="font-body text-xs text-vupth-onAccentPeach">{avisoDoPrecoAntigo(precoAntigo)}</Text>
                  </View>
                )}

                <Text className="font-body text-xs text-vupth-textSecondary text-center mt-2">
                  {diaEscolhido
                    ? `Dia ${diaCurto(diaEscolhido.toISOString())}`
                    : period === "day"
                      ? "Hoje"
                      : period === "week"
                        ? "Últimos 7 dias"
                        : "Últimos 30 dias"}{" "}
                  •
                  atendimentos finalizados
                </Text>
              </View>
            )}

            <View className="h-px bg-vupth-border my-6" />

            <Text className="font-heading text-xl text-vupth-textPrimary mb-3">Histórico</Text>

            <View className="flex-row flex-wrap gap-2 mb-4">
              {filters.map((f) => (
                <Chip key={f.key} label={f.label} ativo={filter === f.key} onPress={() => setFilter(f.key)} />
              ))}
            </View>

            {historyLoading && (
              <View className="mt-2">
                <SkeletonList count={3} />
              </View>
            )}

            {historyError && <AvisoDeFalha texto={historyError} onTentar={() => void loadHistory()} />}

            {!historyLoading && historyLoaded && !historyError && history.length === 0 && (
              <Text className="font-body text-vupth-textSecondary text-center mt-6">
                {diaEscolhido
                  ? `Nenhum atendimento em ${diaCurto(diaEscolhido.toISOString())}`
                  : period === "day"
                  ? "Nenhum atendimento hoje"
                  : period === "week"
                    ? "Nenhum atendimento nos últimos 7 dias"
                    : "Nenhum atendimento nos últimos 30 dias"}
              </Text>
            )}

            {!historyLoading && historyLoaded && !historyError && history.length > 0 && (
              <View>
                {history.map((item) => (
                  <AttendanceHistoryCard
                    key={item.id}
                    item={item}
                    conta={contaDoItem(item)}
                    taxasAtivas={taxasAtivas}
                  />
                ))}
                {carregandoMais && (
                  <View testID="historico-carregando-mais" className="mt-2">
                    <SkeletonList count={2} />
                  </View>
                )}
              </View>
            )}
            </>
          )}
        </View>
      </ScrollView>
      <PilulaVoltarAoTopo visivel={pilula.visivel} onPress={pilula.subir} />
    </View>
  );
}
