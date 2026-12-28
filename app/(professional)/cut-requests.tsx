import { useState } from "react";
import { usePedidosValidos } from "@hooks/usePedidosValidos";
import { useVoltarAoTopo, usePilulaTopo } from "@hooks/useVoltarAoTopo";
import { PilulaVoltarAoTopo } from "@components/PilulaVoltarAoTopo";
import { View, Text, ScrollView, RefreshControl, Alert } from "react-native";
import { InfoDoFuso } from "@components/InfoDoFuso";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock } from "lucide-react-native";
import { ScreenHeader } from "@components/ScreenHeader";
import { PerfilAtual } from "@components/PerfilAtual";
import { NwButton } from "@components/nw/Button";
import { useProfessionalStore } from "@store/professional.store";
import { useAttendanceStore } from "@store/attendance.store";
import {
  releDepoisDeDecidir,
  cutRequestServices,
  cutRequestClientName,
  cutRequestTotal,
  quandoOClienteQuer,
  ehDeOutroDia,
  oQueAconteceAoAceitar,
  seloDoPrazo,
} from "@lib/cutRequests";
import { avisar, confirmar, escolherOpcao } from "@lib/confirmar";
import { aceitarComRecusas, buscarPreviaDoAceite, perguntarQuemEntra } from "@lib/agendaLiberada";
import { horaComFuso } from "@lib/fusoDaLoja";
import { getApiErrorMessage } from "@lib/api";
import { formatCurrency } from "@utils/summaryCalculations";
import { EstadoVazio } from "@components/EstadoVazio";
import { SkeletonList } from "@components/Skeleton";
import { AvisoDeEncaixe } from "@components/AvisoDeEncaixe";
import { useFusoDaLoja } from "@hooks/useFusoDaLoja";
import { useAbrirParaAtender } from "@hooks/useAbrirParaAtender";
import { usePendingFitIns } from "@hooks/usePendingFitIns";
import { DotNoCanto } from "@components/DotNoCanto";
import { PendingDot } from "@components/PendingDot";
import { useTema } from "@hooks/useTema";

// Tela "Encaixes" (Pencil PROF · 02): mesma feature de C2 (solicitacoes de
// corte) que ja funcionava dentro de um bottom-sheet em "Opcoes da fila"
// (queue-options.tsx) — promovida a TELA CHEIA pelo desenho, na mesma linha
// da decisao de nav v2 (Andre 2026-07-23: "tela inteira e mais amigavel que
// modal"). Store/logica identicas; so o layout e novo. Acessada pela linha
// "Solicitacoes" em Opcoes da fila (so aparece com pedido pendente).
export default function CutRequestsScreen() {
  const { fuso } = useFusoDaLoja();
  const { cores } = useTema();
  // Tocar na aba JA ATIVA volta ao topo (Andre, 18/09).
  const rolagemRef = useVoltarAoTopo();
  const pilula = usePilulaTopo(rolagemRef);

  const professional = useProfessionalStore((s) => s.professional);
  const myServices = useProfessionalStore((s) => s.myServices);
  const { acceptCutRequest, refuseCutRequest, fetchCutRequests } = useAttendanceStore();
  const fetchMe = useProfessionalStore((s) => s.fetchMe);
  const updateMyStatus = useProfessionalStore((s) => s.updateMyStatus);
  const queryClient = useQueryClient();

  const establishmentId = professional?.establishment_id ?? null;
  const profId = professional?.id;

  const { data, dataUpdatedAt, refetch, isFetching, isLoading, isError } = useQuery({
    queryKey: ["cut-requests", profId],
    queryFn: () => fetchCutRequests(),
    enabled: !!profId && !!establishmentId,
    refetchInterval: 30000,
  });
  const { pending, nowMs } = usePedidosValidos(data, dataUpdatedAt);

  // aceitar-encaixe (DEC-136 a 141): os encaixes novos aparecem aqui tambem, junto dos pedidos
  // de corte (DEC-142); a resposta e na tela do pedido (PAR-8).
  const encaixes = usePendingFitIns();

  const abertura = useAbrirParaAtender();
  const [busyId, setBusyId] = useState<string | null>(null);
  const decide = async (id: string, accept: boolean) => {
    setBusyId(id);
    const pedido = pending.find((r) => r.id === id);
    // texto-do-aceite: o de outro dia vira agendamento naquele dia — nao entra
    // na fila de hoje, entao o profissional nao vira Trabalhando por ele.
    const agendado = accept && !!pedido && ehDeOutroDia(pedido, nowMs);
    try {
      if (accept && !agendado && !(await abertura.podeAceitar())) return;
      if (accept && pedido?.agenda_requested) {
        // DEC-302: aceitar libera o dia; antes, quem entra junto (e quem recusar).
        const previa = await buscarPreviaDoAceite(id);
        const recusar = await perguntarQuemEntra(id, previa, { escolher: escolherOpcao, confirmar });
        if (recusar === null) return;
        await aceitarComRecusas(id, recusar);
      } else if (accept) await acceptCutRequest(id);
      else await refuseCutRequest(id);
      if (agendado) {
        await avisar({
          titulo: "Agendado",
          mensagem: `${quandoOClienteQuer(pedido!.desired_time, nowMs, pedido!.time_zone).replace(/^Quer/, "Fica agendado para")}.`,
        });
      }
      await refetch();
      // Aceitar poe o profissional em Trabalhando e muda a fila (Andre, 25/09).
      await releDepoisDeDecidir(accept && !agendado, {
        releStatus: fetchMe,
        statusAtual: () => useProfessionalStore.getState().professional?.work_status,
        ficarTrabalhando: () => updateMyStatus("WORKING"),
        invalidar: (chave) => queryClient.invalidateQueries({ queryKey: chave }),
      });
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível decidir a solicitação."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      {abertura.modal}
      <ScrollView
          ref={rolagemRef}
          onScroll={pilula.onScroll}
          scrollEventThrottle={64}
        className="flex-1 w-full"
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} />}
      >
        <View className="flex-1 pb-12 px-4">
          <ScreenHeader
            title="Solicitações"
            topo={<PerfilAtual perfil="profissional" />}
            subtitle="Sem resposta, o pedido é negado sozinho."
            onBack={() => router.back()}
          />
  
          <View className="gap-3">
            {/* PAR-8 (mockup do encaixe): o pedido abre a tela dele, com o apoio a decisao. */}
            <AvisoDeEncaixe
              pedidos={encaixes.paraResponder}
              fuso={fuso}
              onAbrir={(id) => router.push({ pathname: "/(professional)/encaixe", params: { id } } as any)}
            />
            {/* faltas-de-teste: a lista que ainda nao veio, ou que falhou, nao e "nenhum pedido". */}
            {isLoading ? (
              <SkeletonList count={2} />
            ) : isError && !data ? (
              <Text testID="solicitacoes-erro" className="font-body text-sm text-vupth-textSecondary text-center mt-6">
                Não foi possível carregar as solicitações. Puxe a tela para tentar de novo.
              </Text>
            ) : pending.length === 0 && encaixes.paraResponder.length === 0 ? (
              <EstadoVazio
                doodle="tempo"
                titulo="Nenhum pedido de atendimento"
                texto="Quem pedir um atendimento com a fila fechada aparece aqui."
                className="mt-2"
                // figurinha-igual-no-escuro (DEC-341): a figurinha fica com as cores do claro.
                doodleSempreClaro
              />
            ) : (
              pending.map((req) => {
                const { texto: prazo, urgente: urgent } = seloDoPrazo(req.expires_at, nowMs);
                const who = cutRequestClientName(req);
                const services = cutRequestServices(req.service_item_ids, myServices);
                const total = cutRequestTotal(req.service_item_ids, myServices);
                const time = horaComFuso(req.created_at, req.time_zone);
                const busy = busyId === req.id;
  
                return (
                  <View
                    key={req.id}
                    className="bg-vupth-surface rounded-card p-4 gap-3"
                  >
                    {req.agenda_requested && (
                      <DotNoCanto testID={`encaixe-dot-${req.id}`}>
                        <PendingDot />
                      </DotNoCanto>
                    )}
                    <View className="flex-row items-start justify-between">
                      <View className="flex-1 pr-3">
                        <Text className="font-display text-base text-vupth-textPrimary">{who}</Text>
                        <Text className="font-body text-xs text-vupth-textSecondary mt-0.5">
                          {services}
                          {total > 0 ? ` · ${formatCurrency(total)}` : ""}
                        </Text>
                      </View>
                      <View
                        className={`flex-row items-center gap-1 px-2.5 min-h-6 rounded-full ${
                          urgent ? "bg-vupth-danger" : "bg-vupth-background border border-vupth-border"
                        }`}
                      >
                        <Clock size={12} color={urgent ? cores.onDanger : cores.textSecondary} />
                        <Text
                          className={`font-mono text-f11 ${urgent ? "text-vupth-onDanger" : "text-vupth-textSecondary"}`}
                        >
                          {prazo}
                        </Text>
                      </View>
                    </View>
  
                    <View className="flex-row items-center gap-2">
                      <Text testID="encaixe-quando" className="font-body text-sm text-vupth-textPrimary shrink">
                        {quandoOClienteQuer(req.desired_time, nowMs, req.time_zone)}
                      </Text>
                      <InfoDoFuso instante={req.desired_time} fuso={req.time_zone} />
                    </View>

                    {time && (
                      <Text className="font-body text-f11 text-vupth-textSecondary">
                        Pediu às {time} · {oQueAconteceAoAceitar(req, nowMs)}
                      </Text>
                    )}
  
                    <View className="flex-row gap-2">
                      <NwButton
                        title="Recusar"
                        variant="secondary"
                        className="flex-1 h-9 mt-0"
                        disabled={busy}
                        onPress={() => decide(req.id, false)}
                      />
                      <NwButton
                        title="Aceitar"
                        className="flex-1 h-9 mt-0"
                        disabled={busy}
                        onPress={() => decide(req.id, true)}
                      />
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>
      <PilulaVoltarAoTopo visivel={pilula.visivel} onPress={pilula.subir} />
    </View>
  );
}
