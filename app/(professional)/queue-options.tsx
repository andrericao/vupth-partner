import { useEffect, useState } from "react";
import { View, ScrollView, Alert } from "react-native";
import { router } from "expo-router";
import { ScreenHeader } from "@components/ScreenHeader";
import { QueueOptions } from "@components/QueueOptions";
import { ModoDeFuncionamento, type Modo } from "@components/ModoDeFuncionamento";
import { ExporPosicao } from "@components/ExporPosicao";
import { useProfessionalStore } from "@store/professional.store";
import { useDiaFechado } from "@hooks/useDiaFechado";
import { useAgendaLiberada } from "@hooks/useAgendaLiberada";
import { viraTrabalhandoAoAbrirFila, fechaFilaAoSair, fechouALojaJunto } from "@lib/coerenciaFila";
import { soEuNaLoja, statusDoProfissional } from "@lib/workStatus";
import { useIntervalStore, mealName } from "@store/interval.store";
import { useConfirmarAbertura } from "@hooks/useConfirmarAbertura";
import { useProfessionalsWithQueueQuery } from "@hooks/useQueuePolling";
import { usePendingCutRequests } from "@hooks/usePendingCutRequests";
import { usePendingFitIns } from "@hooks/usePendingFitIns";
import { getApiErrorMessage } from "@lib/api";
import { agoraNaLoja } from "@lib/fusoDaLoja";
import { parseApiTime } from "@lib/time";
import { mealSignal, refeicoesDoDia } from "@lib/meals";
import { avisar } from "@lib/confirmar";
import { confirmarComArtigo } from "@lib/confirmarComArtigo";

// Tela "OPCOES DA FILA" (nav v2, 2026-07-23): o banco no header da Fila NAVEGA
// para ca (nada de modal — "mais amigavel a tela inteira"). So acoes do dia; o
// rodape (Fila/Encaixes/Relatorios/Perfil) segue visivel na aba Fila.
export default function QueueOptionsScreen() {
  const professional = useProfessionalStore((s) => s.professional);
  const updateMyStatus = useProfessionalStore((s) => s.updateMyStatus);
  const setAcceptingNew = useProfessionalStore((s) => s.setAcceptingNew);
  const setOperationMode = useProfessionalStore((s) => s.setOperationMode);
  const podeTrabalhar = useDiaFechado("queue-options");
  const agenda = useAgendaLiberada();
  const [trocandoModo, setTrocandoModo] = useState(false);
  // Fila e agenda x so agenda (D9; 8e6c00f), decidido antes de atender (Andre,
  // 26/09). Depois do 1o cliente do dia o backend responde 409 e a frase explica.
  const escolherModo = async (modo: Modo) => {
    setTrocandoModo(true);
    try {
      await setOperationMode(modo);
    } catch (error: any) {
      await avisar({
        titulo: "Funcionamento",
        mensagem: getApiErrorMessage(error, "Não foi possível mudar o funcionamento."),
      });
    } finally {
      setTrocandoModo(false);
    }
  };
  // expor-posicao (35d57c0): o cliente ve a posicao na fila; padrao, mostrar.
  const setShowPosition = useProfessionalStore((s) => s.setShowPosition);
  const [salvandoPosicao, setSalvandoPosicao] = useState(false);
  const mudarPosicao = async (expor: boolean) => {
    setSalvandoPosicao(true);
    try {
      await setShowPosition(expor);
    } catch (error: any) {
      await avisar({
        titulo: "Posição na fila",
        mensagem: getApiErrorMessage(error, "Não foi possível mudar a posição na fila."),
      });
    } finally {
      setSalvandoPosicao(false);
    }
  };
  const intervals = useIntervalStore((s) => s.intervals);
  const fetchIntervals = useIntervalStore((s) => s.fetchIntervals);
  const fetchMyServices = useProfessionalStore((s) => s.fetchMyServices);

  const establishmentId = professional?.establishment_id ?? null;
  const profId = professional?.id;
  const { data, refetch: refetchQueue } = useProfessionalsWithQueueQuery(establishmentId);

  useEffect(() => {
    if (!profId || !establishmentId) return;
    fetchIntervals(profId).catch(() => {});
    // Os NOMES dos servicos do pedido saem daqui (o response so traz ids). A
    // Fila carregava e esta tela herdava pelo store — aberta direto, o card
    // caia em "Servico nao identificado". A tela de Encaixes (destino da linha
    // "Solicitacoes" abaixo) herda o mesmo store, entao continua valendo la.
    fetchMyServices().catch(() => {});
  }, [profId, establishmentId, fetchIntervals, fetchMyServices]);

  // ---- Status (S1) ----
  const KEY_TO_WORK = { trabalhando: "WORKING", intervalo: "ON_BREAK", indisponivel: "OFF" } as const;
  const myProfessional = data?.professionals?.find((p) => p.id === profId);
  // DEC-602: loja de um so nao le "voce era o ultimo".
  const sozinho = soEuNaLoja(data?.professionals, profId);
  const hasQueue = !!myProfessional?.current_attendance || (myProfessional?.waiting_list?.length ?? 0) > 0;

  // Decisao Andre 2026-07-24: o profissional NAO abre/fecha a loja na mao — ele
  // so muda o proprio status. A loja e DERIVADA (backend S1 f2): ficar
  // "Trabalhando" sendo o primeiro a abre; "Fora" sendo o ultimo a fecha. Aqui
  // so AVISAMOS, comparando o open_status antes/depois (o resultado real do
  // derivado, sem adivinhar quem e o ultimo).
  const abertura = useConfirmarAbertura();
  const selectStatus = async (next: keyof typeof KEY_TO_WORK) => {
    if (next === "trabalhando" && !(await podeTrabalhar())) return;
    const wasOpen = data?.open_status === "OPEN";
    const abrindo = next === "trabalhando" && statusDoProfissional(professional) === "indisponivel";
    const resposta = abrindo ? await abertura.perguntar(wasOpen, data?.time_zone) : "seguir";
    if (resposta === "parar") return;
    try {
      await updateMyStatus(KEY_TO_WORK[next]);
      // "Fora" com fila aberta nao existe (regra do Andre, 09/09) — mesma
      // decisao da tela da Fila, aplicada aqui para nao haver duas versoes.
      if (fechaFilaAoSair(next, acceptingNew)) {
        await setAcceptingNew(false);
        await avisar({
          titulo: "Fila fechada junto",
          mensagem:
            "Sem quem atenda, a fila para de aceitar. Quem espera continua.",
        });
      }
      const fresh = await refetchQueue();
      const nowOpen = fresh.data?.open_status === "OPEN";
      if (!wasOpen && nowOpen && next === "trabalhando" && resposta === "seguir" && !sozinho) {
        Alert.alert(
          "Loja aberta",
          "Você abriu a fila. A loja já aparece para os clientes."
        );
      } else if (wasOpen && !nowOpen && !sozinho) {
        Alert.alert(
          "Loja fechada",
          "Você era o último em atividade — a loja foi fechada para os clientes."
        );
      }
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível mudar o status."));
    }
  };

  const statusControl = {
    current: statusDoProfissional(professional),
    onSelect: selectStatus,
  };

  // ---- Fechar / reabrir fila (S1 fatia 3) ----
  // accepting_new ausente => tratamos como aceitando (fila aberta).
  const acceptingNew = professional?.accepting_new ?? true;
  // DEC-344: sem `work_status` o profissional esta "Fora" (nao "Trabalhando").
  const statusKey = statusDoProfissional(professional) ?? "indisponivel";
  const runToggleQueue = async (value: boolean) => {
    const antes = data?.open_status;
    if (viraTrabalhandoAoAbrirFila(statusKey, value)) {
      if (!(await podeTrabalhar())) return;
      if ((await abertura.perguntar(antes === "OPEN", data?.time_zone)) === "parar") return;
    }
    try {
      // Mesma regra da tela da Fila, no outro lugar que mexe no mesmo
      // interruptor: abrir a fila estando "Fora" recriaria o estado que nao
      // existe. Ver src/lib/coerenciaFila.ts.
      if (viraTrabalhandoAoAbrirFila(statusKey, value)) {
        await updateMyStatus("WORKING");
        await avisar({
          titulo: "Você voltou para a fila",
          mensagem: "Abrir a fila marca você como Trabalhando.",
        });
      }
      await setAcceptingNew(value);
      const fresh = await refetchQueue();
      // Fechar a fila sendo o ultimo dispara auto-OFF => a loja fecha (derivado).
      if (!value && !sozinho && fechouALojaJunto(antes, fresh.data?.open_status)) {
        Alert.alert("Loja fechada", "Você era o último — a fila e a loja foram fechadas para os clientes.");
      }
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível atualizar a fila."));
    }
  };
  const toggleQueue = () => {
    if (acceptingNew) {
      confirmarComArtigo({
        titulo: "Fechar fila",
        mensagem:
          "Ninguém novo entra; quem está, é atendido.",
        artigo: "statusEFila",
        confirmar: "Fechar",
        // "Fechamento" e atencao (design-modais). Sem `destrutivo`: fechar a fila
        // e rotina do dia e da para reabrir, entao o primario e o verde da marca,
        // nao o vermelho de quem nao tem volta.
        tipo: "atencao",
      }).then((ok) => {
        if (ok) runToggleQueue(false);
      });
    } else {
      // Reabrir e imediato, sem confirmar (acao inofensiva). O aviso do CPF saiu daqui:
      // abre uma vez por dia, na abertura do app (DEC-323, PortaoDosTermos).
      runToggleQueue(true);
    }
  };

  // ---- Refeicoes (sinal + rotulo) ----
  // Modelo B: a suprimida hoje nao acende o dot nem vira a "proxima".
  const meals = refeicoesDoDia(intervals.filter((i) => i.type === "RECURRENT"));
  const currentMealSignal = mealSignal(meals, agoraNaLoja(data?.time_zone).minutos);
  const nextMeal = meals.find((m) => m.status === "SCHEDULED") ?? null;
  const mealLabel = nextMeal
    ? `${mealName(nextMeal.description)} ${parseApiTime(nextMeal.fixedStartTime) ?? ""}`.trim()
    : undefined;

  // ---- Encaixes: contagem vem do hook compartilhado (mesma queryKey do
  // rodape e da tela de Encaixes — cache unico, sem requisicao extra).
  const { count: pedidosDeCorte } = usePendingCutRequests();
  const { count: encaixesNovos } = usePendingFitIns();
  const pendingCutRequests = pedidosDeCorte + encaixesNovos;

  return (
    <ScrollView className="w-full" contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader
          title="Opções da fila"
          onBack={() => router.navigate("/(professional)/queue" as any)}
        />

        {abertura.modal}
        <QueueOptions
          mealSignal={currentMealSignal}
          mealLabel={mealLabel}
          hasQueue={hasQueue}
          status={statusControl}
          closeQueue={
            agenda
              ? agenda.liberada === null
                ? null
                : { acceptingNew: agenda.liberada, onToggle: agenda.alternar, soAgenda: true }
              : { acceptingNew, onToggle: toggleQueue }
          }
          pendingRequests={pendingCutRequests}
          onOpenRequests={() => router.push("/(professional)/cut-requests" as any)}
        />

        {professional?.establishment_id && (
          <View className="mt-6">
            <ModoDeFuncionamento
              atual={professional.operation_mode ?? "QUEUE"}
              onEscolher={escolherModo}
              ocupado={trocandoModo}
            />
            <View className="mt-3">
              <ExporPosicao
                expor={professional.show_position ?? true}
                onMudar={mudarPosicao}
                ocupado={salvandoPosicao}
              />
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
