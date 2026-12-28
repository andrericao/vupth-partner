import { memo, useState, useCallback, useEffect, useRef, useMemo } from "react";
import { useConfirmarAbertura, type RespostaDaAbertura } from "@hooks/useConfirmarAbertura";
import { useVoltarAoTopo, usePilulaTopo } from "@hooks/useVoltarAoTopo";
import { Avatar } from "@components/Avatar";
import { PilulaVoltarAoTopo } from "@components/PilulaVoltarAoTopo";
import { EntradaSuave } from "@components/EntradaSuave";
import { LinhaQueSeMove } from "@components/LinhaQueSeMove";
import { AvisoDeEncaixe } from "@components/AvisoDeEncaixe";
import { View, Text, Pressable, ScrollView, Alert, RefreshControl, BackHandler, Modal, Platform } from "react-native";
import { router } from "expo-router";
import { ChevronRight, Info, Ellipsis, UserPlus, Users, Clock, UtensilsCrossed, Star, RotateCw } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenHeader } from "@components/ScreenHeader";
import { PerfilAtual } from "@components/PerfilAtual";
import { NwButton } from "@components/nw/Button";
import { SkeletonList } from "@components/Skeleton";
import { useQueuePolling } from "@hooks/useQueuePolling";
import { useElapsedTime, clearAttendanceStart } from "@hooks/useElapsedTime";
import { useAttendanceStore } from "@store/attendance.store";
import { useProfessionalStore } from "@store/professional.store";
import { useIntervalStore, mealName, type Interval } from "@store/interval.store";
import type { AttendanceInQueue } from "@lib/types";
import { getApiErrorMessage, API_ENV } from "@lib/api";
import { confirmar, avisar } from "@lib/confirmar";
import { confirmarComArtigo } from "@lib/confirmarComArtigo";
import { confirmarRecebimento, perguntarPagamento } from "@lib/pagamento";
import { perguntarValorRecebido } from "@lib/bonificacao";
import { mostrarAvisoDeTaxas } from "@lib/avisoDeTaxas";
import { agoraNaLoja } from "@lib/fusoDaLoja";
import { parseApiTime } from "@lib/time";
import { professionalCompletion } from "@lib/completion";
import { mensagemDoAtraso, queueMenuActions, formatServices, QUEUE_ACTION_LABEL, type QueueAction } from "@lib/queueCard";
import { ratingLabel } from "@lib/rating";
import {
  mealSignal, hhmmToMinutes, MEAL_NUDGE_WINDOW_MIN,
  refeicoesDoDia, rotuloRefeicaoIniciada, refeicaoCruzada, duracaoDoAtendimento, tituloDaRefeicao,
} from "@lib/meals";
import { queueMenuCount } from "@lib/notifications";
import { NotificationBadge } from "@components/NotificationBadge";
import { isMealNudgeDisabled, setMealNudgeDisabled, devePerguntarRefeicao } from "@lib/mealNudge";
import { ReadinessFaixa } from "@components/ReadinessFaixa";
import { BlocoBloqueio } from "@components/BlocoBloqueio";
import { Titulo } from "@components/Titulo";
import { StatusPill } from "@components/StatusPill";
import { EstadoVazio } from "@components/EstadoVazio";
import { AceitandoNovos } from "@components/AceitandoNovos";
import { CarrosselDeCampanhas } from "@components/CarrosselDeCampanhas";
import { AvisoCienciaDePreco } from "@components/AvisoCienciaDePreco";
import { AvisoDeAgenda } from "@components/AvisoDeAgenda";
import { AvisoDeSeteDias } from "@components/AvisoDeSeteDias";
import { FaixaCpfPendente } from "@components/FaixaCpfPendente";
import { useLembreteDaAgenda } from "@hooks/useLembreteDaAgenda";
import { usePendingFitIns } from "@hooks/usePendingFitIns";
import { useQuery } from "@tanstack/react-query";
import {
  buscarNoShowStatus,
  type NoShowStatus,
  dentroDaTolerancia,
  marcarNaoChegou,
  recusaDoNaoChegou,
  avisoDaTolerancia,
  faixaDaTolerancia,
  liberacaoDoAtraso,
  atrasoTravado,
  avisoDoPrimeiroDoDia,
} from "@lib/tolerancia";
import { KEY_TO_WORK, avisoDeLoja, soEuNaLoja, statusDoProfissional, type StatusKey } from "@lib/workStatus";
import { usePendingCutRequests } from "@hooks/usePendingCutRequests";
import { SolicitacoesCard } from "@components/SolicitacoesCard";
import { resumoDeSolicitacoes } from "@lib/cutRequests";
import { escolherAtendimentoAtual } from "@lib/atendimentoAtual";
import { finalizarAtendimento } from "@lib/finalizar";
import { motivoDoBloqueio, type AcaoDoAtendimento } from "@lib/motivoDoBloqueio";
import { pedirFeedbackDoApp } from "@lib/feedbackDoApp";
import { useDiaFechado } from "@hooks/useDiaFechado";
import { useAgendaLiberada } from "@hooks/useAgendaLiberada";
import { textosDaFila } from "@lib/textosDaFila";
import { fechaFilaAoSair, fechouALojaJunto, viraTrabalhandoAoAbrirFila } from "@lib/coerenciaFila";
import { ClosingPrompt } from "@components/ClosingPrompt";
import { LiveDot } from "@components/LiveDot";
import { CompartilharNoTopo } from "@components/CompartilharNoTopo";
import { linkDoProfissional, mensagemDeDivulgacao } from "@lib/linkPublico";
import * as SecureStore from "expo-secure-store";
import { useTema } from "@hooks/useTema";
import { formatarReais } from "@lib/dinheiro";
import { CodigoDeInicioModal } from "@components/CodigoDeInicioModal";
import { QrDoPixModal } from "@components/QrDoPixModal";
import type { PixDoAtendimento } from "@lib/qrDoPix";
import { medir } from "@lib/medicao";
import { origemDoAtendimento } from "@lib/passosDaMedicao";
import { iniciarAtendimento } from "@lib/codigoDeInicio";
import { CHAVE_DO_CODIGO_DE_INICIO, CHAVE_DO_DEIXAR_AGINDO, useRecurso } from "@lib/recursos";
import { AvisoPassageiro } from "@components/AvisoPassageiro";
import { Cadeiras, PausadoAoLado } from "@components/Agindo";
import { TrilhaDoAtendimento } from "@components/TrilhaDoAtendimento";
import { TempoAgindoModal } from "@components/TempoAgindoModal";
import {
  avisoDeEtapaAberta,
  chaveDoCronometro,
  noAcabamento,
  etapaAberta,
  porTempo,
  revisaoAberta,
  temTempoAgindo,
} from "@lib/deixarAgindo";

// Card "ATENDENDO AGORA" (design Andre 2026-07-18, mockup
// design/queue-layout-combined.html). Fica no TOPO da tela e concentra as acoes
// do atendimento em andamento — e a resposta a "como pauso/finalizo no meio do
// atendimento", ja que o botao do rodape passou a ser so o 'Iniciar proximo'.
// Pausado: o card fica ambar, ganha o selo e troca Pausar por Retomar.
function ServingCard({
  attendance,
  onFinish,
  onPause,
  onResume,
}: {
  attendance: AttendanceInQueue;
  onFinish?: () => void;
  onPause?: () => void;
  onResume?: () => void;
}) {
  const { cores } = useTema();
  const isPaused = attendance.status === "PAUSED";
  const { formatted } = useElapsedTime(
    attendance.id,
    attendance.startTime ?? null,
    isPaused,
    // A4: o backend manda o total pausado (em minutos) e ele e o piso do
    // desconto — cobre reabrir o app no meio de uma pausa.
    attendance.pausedTimeMinutes ?? null
  );

  return (
    // Pausado fica AMBAR (estado de atencao); atendendo fica no verde-marca —
    // com `forest` por cima, que e o par de contraste da marca (onGreen, igual
    // nos dois temas). E o card mais claro da tela de proposito: e o que esta
    // acontecendo agora. No pausado o texto e branco nos dois temas.
    <View
      // vao-entre-card-atendendo-e-proximo (Andre, 08/11): com o cabecalho da lista em cima
      // (cc6ecfd), o card do proximo vem logo abaixo; mb-3 e o vao de 12 px da lista.
      className={`p-4 rounded-card mt-4 mb-3 ${isPaused ? "bg-vupth-accentPeach" : "bg-vupth-green"}`}
    >
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          {/* Pisca so ATENDENDO: pausado esta parado, e ponto piscando
              sinalizaria movimento que não esta acontecendo. */}
          {/* tema-fixo: branco sobre o pessego do cartao pausado, igual nos dois temas */}
          <LiveDot size={7} color={isPaused ? "#FFFFFF" : cores.onGreen} pulsing={!isPaused} />
          <Text
            // tema-fixo: branco no cartao pausado, igual nos dois temas
            className={`font-heading text-xs ${isPaused ? "text-white" : "text-vupth-onGreen"}`}
          >
            {isPaused ? "Pausado" : "Atendendo"}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          {/* Cronometro em DM Mono: numero que muda a cada segundo nao pode
              dancar de largura a cada digito. */}
          <Text
            // tema-fixo: idem
            className={`font-mono text-sm ${isPaused ? "text-white" : "text-vupth-onGreen"}`}
            testID="cronometro"
          >
            {formatted}
          </Text>
          {/* O sinal de que o card tem MAIS opcoes (Remover, alem dos botoes).
              Sem ele o menu existia e ninguem o achava (Andre, 24/09). */}
          {/* tema-fixo: idem */}
          <Ellipsis size={18} color={isPaused ? "#FFFFFF" : cores.onGreen} />
        </View>
      </View>

      <View className="mt-3 gap-1">
        {/* foto-do-cliente-no-card (DEC-218): o profissional reconhece quem e; sem foto, a inicial. */}
        <View className="flex-row items-center gap-3">
          <View className="rounded-full border-2 border-vupth-surface">
            <Avatar
              nome={attendance.clientName}
              uri={attendance.client_photo_url}
              tamanho={48}
              testID="foto-do-cliente-da-vez"
            />
          </View>
          <Text
            // tema-fixo: idem
            className={`flex-1 font-display text-f22 ${isPaused ? "text-white" : "text-vupth-onGreen"}`}
          >
            {attendance.clientName}
          </Text>
        </View>
        <Text
          className={`font-body text-xs font-semibold ${
            // tema-fixo: idem
            isPaused ? "text-white opacity-90" : "text-vupth-onGreen opacity-70"
          }`}
        >
          {/* `?? 0`: campo faltando NAO pode derrubar a tela. Foi assim que o
              app ficou branco no meio de um atendimento (08/09) — a rede local
              alimentou o card com o payload do `/start`, que nao trazia
              `totalValue`, e `undefined.toFixed` levou o render junto. */}
          {formatServices(attendance.services ?? [])} · {formatarReais((attendance.totalValue ?? 0))}
        </Text>
      </View>

      {/* Finalizar e a acao mais comum — vem primeiro e cheia. Pausar e a
          excecao e fica vazada. (Estava invertido: Pausar ocupava o primeiro
          lugar.) Botoes sobre card colorido ficam fora das variantes do
          NwButton, que assumem fundo neutro. */}
      <View className="flex-row gap-2.5 mt-4">
        {/* 🔴 O FINALIZAR ESTAVA INVISIVEL EM ATENDIMENTO (16/09). Sem `variant`, o
            NwButton usa o `primary`, que ja traz `bg-vupth-green`; o fundo
            forest vinha por `className` e os DOIS conviviam. O NativeWind nao
            respeita a ordem escrita — resolve pela folha de estilo, e o verde
            vencia. Resultado: botao verde, texto verde, sobre o card verde. O
            botao estava la, clicavel, e ninguem via. Pausado ele reaparecia
            porque o card vira pessego e o texto vira escuro.
            Agora a cor vem do VARIANT, sem sobrescrever fundo nenhum:
            `vupthSecondary` e o Button/Secondary do desenho — fundo forest,
            rotulo brand-green, "a ancora escura sobre fundo ja colorido". */}
        <NwButton
          title="Finalizar"
          onPress={onFinish}
          variant={isPaused ? "outlineBrand" : "vupthSecondary"}
          className="flex-1 h-11"
        />
        {isPaused ? (
          // Era branco sobre pessego (~1,6:1 de contraste — ilegivel) e com o
          // mesmo conflito de fundo do Finalizar. O vazado forest le em
          // qualquer um dos dois cards.
          <NwButton
            title="Retomar"
            onPress={onResume}
            variant="vupthOutline"
            className="flex-1 h-11"
          />
        ) : (
          <NwButton
            title="Pausar"
            onPress={onPause}
            variant="vupthOutlineNoVerde"
            className="flex-1 h-11"
          />
        )}
      </View>
    </View>
  );
}

// Linha da lista de espera. O CARD INTEIRO e clicavel e abre o menu de acoes
// (design Andre 2026-07-18) — o kebab ⋮ saiu, o que elimina o toque errado ao
// lado do botao. "Iniciar" tambem saiu do card: virou o botao FIXO do rodape,
// que sempre atende o 1o. O 1o segue em destaque com o selo "Proximo"
// (redundancia proposital). "Atrasado" e so um selo; as acoes seguem a POSICAO
// (ver src/lib/queueCard.ts).
// memo (estudo-desempenho, 3): a fila re-renderiza a cada poll/WS e o relogio; a
// linha so refaz se o atendimento, a posicao ou o destaque mudarem. Por isso o
// `onMenu` recebe o atendimento (o setMenuTarget e estavel), nao um closure novo.
const QueueRow = memo(function QueueRow({
  attendance,
  position,
  isFirst,
  onMenu,
}: {
  attendance: AttendanceInQueue;
  position: number;
  isFirst: boolean;
  onMenu: (att: AttendanceInQueue) => void;
}) {
  const { cores } = useTema();
  const isLate = attendance.status === "LATE";
  const services = formatServices(attendance.services ?? []);
  const price = `${formatarReais((attendance.totalValue ?? 0))}`;

  return (
    <Pressable
      onPress={() => onMenu(attendance)}
      accessibilityRole="button"
      accessibilityLabel={`Opções de ${attendance.clientName}`}
      className={`bg-vupth-surface pl-4 active:bg-vupth-greenTint ${
        isFirst ? "p-4 rounded-card border border-vupth-textPrimary mb-3" : "p-3 rounded-card mb-2"
      }`}
    >
      <View className="flex-row items-center gap-2">
        <View
          className={`min-w-6 min-h-6 rounded-full items-center justify-center ${
            isFirst ? "bg-vupth-selecionado" : "bg-vupth-surface"
          }`}
        >
          <Text
            className={`font-heading text-xs ${isFirst ? "text-vupth-onSelecionadoBranco" : "text-vupth-textSecondary"}`}
          >
            {position}
          </Text>
        </View>

        <Avatar
          nome={attendance.clientName}
          uri={attendance.client_photo_url}
          tamanho={isFirst ? 40 : 32}
          testID={`foto-do-cliente-${attendance.id}`}
        />

        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            <Text
              className={`font-heading text-vupth-textPrimary ${isFirst ? "text-base" : "text-sm"}`}
            >
              {attendance.clientName}
            </Text>
            {/* [marca-vupth] Era o selo do gluestack (hexes de config/theme/
                Badge.ts, escala warning/muted). O atraso na marca e o pessego
                com forest por cima; o laranja e o cinza antigos nao existem
                na paleta. */}
            {!isFirst && (
              <View
                className={`rounded-md px-1.5 py-0.5 ${
                  isLate ? "bg-vupth-warning" : "bg-vupth-surface"
                }`}
              >
                <Text
                  className={`text-xs ${isLate ? "text-vupth-onAccentPeach" : "text-vupth-textSecondary"}`}
                >
                  {isLate ? "atrasado" : "aguardando"}
                </Text>
              </View>
            )}
          </View>
          <Text
            className={`font-body text-vupth-textSecondary ${isFirst ? "text-sm" : "text-xs"}`}
          >
            {services} · {price}
          </Text>
          {isFirst && (
            <Text
              className={`font-body text-xs mt-0.5 ${
                isLate ? "text-vupth-textSecondary" : "text-vupth-textPrimary"
              }`}
            >
              {isLate ? "Atrasado" : "Próximo"}
            </Text>
          )}
        </View>

        {/* [marca-vupth] Era o caractere "›" — mesmo padrao ja trocado por
            ícone no dashboard do dono; o Pencil (PROF · 01 Fila) especifica
            chevron-right/lucide aqui também. */}
        <ChevronRight size={18} color={cores.textSecondary} />
      </View>
    </Pressable>
  );
});

export default function ProfessionalQueueScreen() {
  const { cores, veu } = useTema();
  // Tocar na aba JA ATIVA volta ao topo (Andre, 18/09).
  const rolagemRef = useVoltarAoTopo();
  const pilula = usePilulaTopo(rolagemRef);

  const insets = useSafeAreaInsets();
  const professional = useProfessionalStore((s) => s.professional);
  const updateMyStatus = useProfessionalStore((s) => s.updateMyStatus);
  const setAcceptingNew = useProfessionalStore((s) => s.setAcceptingNew);
  const establishmentId = professional?.establishment_id;

  const { data, isLoading, refetch } = useQueuePolling(establishmentId ?? null);
  const {
    startAttendance, finishAttendance, pauseAttendance, resumeAttendance,
    markLate, noShow: marcarFalta, removeFromQueue, promoteAttendance, atendimentoIniciado, esquecerAtendimento,
    processAttendance, reviewAttendance, changeProcessingTime, startFinishing,
  } = useAttendanceStore();

  const intervals = useIntervalStore((s) => s.intervals);
  const fetchIntervals = useIntervalStore((s) => s.fetchIntervals);
  const startInterval = useIntervalStore((s) => s.startInterval);
  const finishInterval = useIntervalStore((s) => s.finishInterval);
  const skipInterval = useIntervalStore((s) => s.skipInterval);
  // Modelo B: a refeicao suprimida hoje (passou do inicio maximo) some do dia.
  const meals = refeicoesDoDia(intervals.filter((i) => i.type === "RECURRENT"));

  const myServices = useProfessionalStore((s) => s.myServices);
  const fetchMyServices = useProfessionalStore((s) => s.fetchMyServices);

  // Anti-nag: refeicoes ja avisadas nesta sessao (não repetir o popup).
  const nudgedRef = useRef<Set<string>>(new Set());

  const [refreshing, setRefreshing] = useState(false);
  // Cliente cujo menu ⋮ esta aberto (action sheet), ou null.
  const [menuTarget, setMenuTarget] = useState<AttendanceInQueue | null>(null);
  // codigo-de-inicio (DEC-303): o modal do codigo resolve a promessa do Iniciar. Com a
  // obrigatoriedade desligada (DEC-375), o Iniciar comeca direto, sem modal.
  const codigoLigado = useRecurso(CHAVE_DO_CODIGO_DE_INICIO);
  // deixar-agindo (DEC-539 a 556). A chave liga o botao; quem ja esta agindo aparece sempre.
  const agindoLigado = useRecurso(CHAVE_DO_DEIXAR_AGINDO);
  const [paraAlterarTempo, setParaAlterarTempo] = useState<AttendanceInQueue | null>(null);
  // A cadeira aberta: null mostra o atendimento; quem saiu dos que agem fecha sozinho.
  const [cadeira, setCadeira] = useState<string | null>(null);
  // O cartao da trilha abre por padrao e recolhe pela seta ou ao tocar fora dele (DEC-567).
  // Guarda de quem e o cartao recolhido: o de outro cliente vem aberto.
  const [recolhidoDe, setRecolhidoDe] = useState<string | null>(null);
  const verCadeira = useCallback((id: string | null) => {
    setCadeira(id);
    setRecolhidoDe(null);
  }, []);
  // So toque conta: rolar a fila nao recolhe.
  const toqueEm = useRef(0);
  const [aviso, setAviso] = useState<{ id: number; texto: string } | null>(null);
  const avisarRapido = useCallback((texto: string) => setAviso((a) => ({ id: (a?.id ?? 0) + 1, texto })), []);
  const apagarAviso = useCallback(() => setAviso(null), []);
  const lembrarDoTempo = useCallback(
    (a: AttendanceInQueue) => avisarRapido(`O tempo de ${a.clientName} completou. É só um lembrete.`),
    [avisarRapido]
  );
  // Quem ja estava pausado a mao quando a revisao (ou o acabamento) comecou: esse nao volta sozinho.
  const [pausadoAMao, setPausadoAMao] = useState<string | null>(null);
  const [qrDoPix, setQrDoPix] = useState<{ pix: PixDoAtendimento; resolver: (recebeu: boolean) => void } | null>(null);
  // Logo apos o Iniciar o card usa a resposta do /start, que nao traz has_app: a tela lembra.
  const iniciadosSemApp = useRef(new Set<string>());
  const mostrarQrDoPix = (pix: PixDoAtendimento) =>
    new Promise<boolean>((resolver) => setQrDoPix({ pix, resolver }));
  const [pedidoDeCodigo, setPedidoDeCodigo] = useState<{
    att: AttendanceInQueue;
    resolver: (iniciou: boolean) => void;
  } | null>(null);
  const pedirCodigoEIniciar = (att: AttendanceInQueue) =>
    new Promise<boolean>((resolver) => setPedidoDeCodigo({ att, resolver }));
  // DEC-185: atendimento -> available_at do 409 LATE_TOO_EARLY (primeiro agendado do dia).
  const [atrasoLiberaEm, setAtrasoLiberaEm] = useState<Record<string, string>>({});

  useEffect(() => {
    const handler = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => handler.remove();
  }, []);

  useEffect(() => {
    if (!establishmentId) {
      useProfessionalStore.getState().fetchMe().catch(() => {});
    }
  }, [establishmentId]);

  // Servicos do profissional — p/ o checklist de prontidao (2 completes).
  useEffect(() => {
    if (establishmentId) fetchMyServices().catch(() => {});
  }, [establishmentId, fetchMyServices]);

  // Carrega as refeicoes do dia ao montar (e quando o profissional muda).
  const profId = professional?.id;
  useEffect(() => {
    if (profId && establishmentId) fetchIntervals(profId).catch(() => {});
  }, [profId, establishmentId, fetchIntervals]);

  const handleStartMeal = useCallback(
    async (m: Interval) => {
      if (!profId) return;
      try {
        await startInterval(profId, m.intervalId);
      } catch (error: any) {
        Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível iniciar a refeição."));
      }
    },
    [profId, startInterval]
  );

  // "Nao ver mais": desliga o popup de vez. O aviso continua no menu (dot +
  // contagem). Reversivel em Configuracoes > Refeicoes.
  const disableMealNudge = useCallback(async () => {
    try {
      await setMealNudgeDisabled(true);
    } catch {
      // preferencia e best-effort; nao vale interromper o atendimento por isso
    }
  }, []);

  // "Nao almocar" do dia: pula a refeicao e derruba do ETA dos clientes (#17/#41).
  const handleSkipMeal = useCallback(
    async (m: Interval) => {
      if (!profId) return;
      try {
        await skipInterval(profId, m.intervalId);
      } catch (error: any) {
        Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível pular a refeição."));
      }
    },
    [profId, skipInterval]
  );

  // Nudge do almoco/janta: so avisa DENTRO de uma janela curta apos o horario
  // previsto (nao o dia inteiro) e no maximo UMA vez por refeicao/dia
  // (persistido em SecureStore — antes reaparecia a cada abertura do app).
  // E so para quem esta trabalhando numa loja aberta (Andre, 25/09) — ver
  // devePerguntarRefeicao.
  const perguntaRefeicao = devePerguntarRefeicao(professional?.work_status, data);
  useEffect(() => {
    if (!profId || !perguntaRefeicao) return;
    let cancelled = false;

    (async () => {
      // "Nao ver mais": o profissional desligou o popup — o aviso segue no
      // menu (dot + contagem), sem intromissao na tela.
      if (await isMealNudgeDisabled()) return;

      const { minutos: nowMin, dia: today } = agoraNaLoja(data?.time_zone);

      const due = meals.find((m) => {
        if (m.status !== "SCHEDULED") return false;
        const t = parseApiTime(m.fixedStartTime);
        if (!t) return false;
        const tMin = hhmmToMinutes(t);
        return (
          nowMin >= tMin &&
          nowMin <= tMin + MEAL_NUDGE_WINDOW_MIN &&
          !nudgedRef.current.has(m.intervalId)
        );
      });
      if (!due) return;

      nudgedRef.current.add(due.intervalId);
      const key = `meal_nudge_${due.intervalId}`;
      const last = await SecureStore.getItemAsync(key);
      if (cancelled || last === today) return; // ja avisou hoje
      await SecureStore.setItemAsync(key, today);

      const count = data?.professionals?.find((p) => p.id === profId)?.queue_count ?? 0;
      // ⚠️ ESTE E O UNICO Alert.alert COM BOTOES QUE SOBROU, e de proposito:
      // sao QUATRO opcoes, e o `window.confirm` da web so faz duas. O nativo
      // fica intacto; na web degradamos para a pergunta principal.
      //
      // O que se perde na web: "Nao ver mais" e "Pular hoje". Nenhuma das duas
      // some do app — a primeira e reversivel em Configuracoes > Refeicoes, e a
      // refeicao segue no menu com dot e contagem. Quando existir o modal da
      // marca (pergunta aberta no PR #27 do design), as quatro voltam a caber.
      if (Platform.OS === "web") {
        const iniciar = await confirmar({
          titulo: tituloDaRefeicao(due.description),
          mensagem:
            count > 0
              ? `${count} na fila. Iniciar adia o próximo em ~${due.durationMinutes}min.`
              : `${due.durationMinutes} min. A fila espera.`,
          confirmar: "Iniciar",
          cancelar: "Agora não",
        });
        if (iniciar) handleStartMeal(due);
        return;
      }

      Alert.alert(
        tituloDaRefeicao(due.description),
        count > 0
          ? `${count} na fila. Iniciar adia o próximo em ~${due.durationMinutes}min.`
          : `${due.durationMinutes} min. A fila espera.`,
        [
          { text: "Agora não", style: "cancel" },
          // "Nao ver mais" desliga o popup DE VEZ (Andre 2026-07-20: "sem
          // intromissao na tela"). Depois disso o aviso fica so no menu — dot +
          // contagem. Reversivel em Configuracoes > Refeicoes.
          { text: "Não ver mais", onPress: () => disableMealNudge() },
          { text: "Pular hoje", style: "destructive", onPress: () => handleSkipMeal(due) },
          { text: "Iniciar", onPress: () => handleStartMeal(due) },
        ]
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [meals, profId, data, perguntaRefeicao, handleStartMeal, handleSkipMeal, disableMealNudge]);

  const myProfessional = data?.professionals?.find((p) => p.id === professional?.id);
  // DEC-602: loja de um so nao le "voce era o ultimo" nem "o primeiro a comecar".
  const sozinho = soEuNaLoja(data?.professionals, professional?.id);
  // O snapshot manda; a memoria local do `start` preenche o silencio dele.
  // Sem esta segunda fonte, um `current_attendance` vazio durante o IN_PROGRESS
  // apagava o card inteiro — e com ele o Finalizar. Ver escolherAtendimentoAtual.
  const agindo = useMemo(() => porTempo(myProfessional?.processing_list ?? []), [myProfessional?.processing_list]);
  const naCadeira = agindo.find((a) => a.id === cadeira) ?? null;
  const pausadoPelaRevisao = myProfessional?.paused_attendance ?? null;
  // A copia local nao vale para quem o servidor diz estar agindo ou pausado ao lado.
  const copiaLocal = [...agindo, pausadoPelaRevisao].some((a) => a?.id === atendimentoIniciado?.id)
    ? null
    : atendimentoIniciado;
  const currentAttendance = escolherAtendimentoAtual(
    myProfessional?.current_attendance,
    copiaLocal,
    myProfessional?.waiting_list
  );
  // Servico com tempo agindo mostra a trilha; com a chave desligada, so quem ja estava no meio dela.
  const atualNaTrilha =
    currentAttendance && temTempoAgindo(currentAttendance) && (agindoLigado || etapaAberta(currentAttendance))
      ? currentAttendance
      : null;
  const idNaTrilha = (naCadeira ?? atualNaTrilha)?.id ?? null;
  const trilhaRecolhida = idNaTrilha !== null && recolhidoDe === idNaTrilha;
  const recolherTrilha = (recolher: boolean) => setRecolhidoDe(recolher ? idNaTrilha : null);
  // Fora da espera quem ja esta sendo atendido: se o backend deixar o atendimento
  // em curso dentro da lista (ver escolherAtendimentoAtual), ele apareceria duas
  // vezes — no card verde e como proximo da fila.
  const waitingList = (myProfessional?.waiting_list ?? []).filter(
    (a) => a.id !== currentAttendance?.id
  );
  const menuIsFirst = !!menuTarget && waitingList[0]?.id === menuTarget.id;

  // DS3 (c) — a fila aceita gente nova? Ausente => aceitando.
  const aceitandoNovos = professional?.accepting_new ?? true;
  const podeTrabalhar = useDiaFechado("queue");
  const agenda = useAgendaLiberada();
  const textos = textosDaFila(!!agenda, waitingList.length);
  // DEC-344: sem `work_status` o profissional esta "Fora" (nao "Trabalhando").
  const statusAtual: StatusKey = statusDoProfissional(professional) ?? "indisponivel";
  const abertura = useConfirmarAbertura();
  const aplicarAceitando = async (valor: boolean) => {
    // Abrir a fila estando "Fora" tambem o poe para trabalhar: a mesma pergunta (DEC-582), e antes dela a
    // do dia fechado (DEC-473).
    if (viraTrabalhandoAoAbrirFila(statusAtual, valor)) {
      if (!(await podeTrabalhar())) return;
      if ((await abertura.perguntar(data?.open_status === "OPEN", data?.time_zone)) === "parar") return;
    }
    const antes = data?.open_status;
    try {
      // A porta de tras da mesma regra: abrir a fila estando "Fora" recriaria o
      // estado proibido. Abrir a fila implica estar em cena.
      if (viraTrabalhandoAoAbrirFila(statusAtual, valor)) {
        await updateMyStatus("WORKING");
        await avisar({
          titulo: "Você voltou para a fila",
          mensagem: "Abrir a fila marca você como Trabalhando.",
        });
      }
      await setAcceptingNew(valor);
      const fresh = await refetch();
      // Fechar a fila sendo o ultimo dispara auto-OFF no backend => a loja
      // fecha (derivada). So da pra saber DEPOIS, comparando.
      if (!valor && !sozinho && fechouALojaJunto(antes, fresh.data?.open_status)) {
        Alert.alert(
          "Loja fechada",
          "Você era o último — a fila e a loja foram fechadas para os clientes."
        );
      }
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível atualizar a fila."));
    }
  };
  const alternarAceitando = async () => {
    // Reabrir e inofensivo e vai direto. Fechar confirma: quem ja esta na fila
    // continua, mas ninguem novo entra — e pode fechar a loja junto.
    // (Confirmacao assimetrica: e a decisao da design no DS3, 31/08.)
    if (!aceitandoNovos) {
      // O aviso do CPF saiu daqui: abre uma vez por dia, na abertura do app (DEC-323).
      aplicarAceitando(true);
      return;
    }
    // ⚠️ `confirmar()` e nao `Alert.alert` com botoes: o react-native-web nao
    // implementa o Alert, entao na web a caixa nunca aparecia, o callback nunca
    // rodava e a chave voltava sozinha — foi o "esse botao nao funciona" da
    // issue #25. Fechar a fila e justamente o lado que pede confirmacao, entao
    // na web SO o lado destrutivo estava morto: reabrir funcionava.
    const ok = await confirmarComArtigo({
      titulo: "Fechar fila",
      mensagem:
        "Ninguém novo entra; quem está, é atendido.",
      artigo: "statusEFila",
      confirmar: "Fechar",
      // Fechar a fila e rotina do dia e da pra reabrir (a nota do NwButton): e um
      // aviso de ATENCAO, nao uma acao destrutiva. O primario fica verde, como ja
      // esta no "Fechar fila" das Opcoes da fila.
      tipo: "atencao",
    });
    if (ok) aplicarAceitando(false);
  };

  // ⚠️ Isto e regra de PRODUTO resolvida no cliente. O certo e o backend
  // derivar "atendendo => trabalhando", porque o app nao e o unico caminho ate
  // um atendimento. Registrado pro Andre; ate la fica aqui.
  const garantirTrabalhando = async (resposta: RespostaDaAbertura) => {
    if (professional?.work_status === "WORKING") return;
    const abertaAntes = data?.open_status === "OPEN";
    try {
      await updateMyStatus("WORKING");
      const fresh = await refetch();
      const aviso = resposta !== "seguir" ? null : avisoDeLoja("trabalhando", abertaAntes, fresh.data?.open_status === "OPEN", sozinho);
      if (aviso) Alert.alert(aviso.titulo, aviso.texto);
    } catch {
      // O atendimento ja comecou; o status se resolve no proximo toque da
      // pilula, que agora esta visivel.
    }
  };

  // Troca de status pela pilula do cabecalho. Mesma regra da tela de Opcoes —
  // o AVISO de loja aberta/fechada mora em `avisoDeLoja`, compartilhado, pra
  // nao existirem duas versoes da mesma decisao.
  const selectStatus = async (next: StatusKey) => {
    if (next === "trabalhando" && !(await podeTrabalhar())) return;
    const abertaAntes = data?.open_status === "OPEN";
    const abrindo = next === "trabalhando" && statusAtual === "indisponivel";
    const resposta = abrindo ? await abertura.perguntar(abertaAntes, data?.time_zone) : "seguir";
    if (resposta === "parar") return;
    try {
      await updateMyStatus(KEY_TO_WORK[next]);
      // "Fora" com a fila aberta nao existe: e promessa falsa para o cliente,
      // que le fila aberta como "pode entrar" (regra do Andre, 09/09). Ver
      // src/lib/coerenciaFila.ts. Intervalo NAO fecha — quem faz intervalo volta.
      if (fechaFilaAoSair(next, aceitandoNovos)) {
        await setAcceptingNew(false);
        await avisar({
          titulo: "Fila fechada junto",
          mensagem:
            "Sem quem atenda, a fila para de aceitar. Quem espera continua.",
        });
      }
      const fresh = await refetch();
      // Quem acabou de confirmar a abertura ja leu: nada de "Loja aberta" em seguida.
      const aviso = resposta === "confirmou" || resposta === "calado" ? null : avisoDeLoja(next, abertaAntes, fresh.data?.open_status === "OPEN", sozinho);
      if (aviso) Alert.alert(aviso.titulo, aviso.texto);
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível mudar o status."));
    }
  };

  // Vinculado (chegou aqui), mas o backend nao o devolve na fila — na pratica
  // significa "sem servico cadastrado". Invisivel para o cliente.
  const semServico = !isLoading && !!data && !myProfessional;

  // Checklist de prontidao (2 completes). Ver src/lib/completion.ts.
  const completion = professionalCompletion({
    isAffiliated: !!establishmentId,
    hasService: myServices.length > 0,
    hasNickname: !!professional?.nickname,
    hasSpecialty: !!professional?.specialty,
  });

  // Notificacoes do menu de Opcoes da fila: refeicao na janela + solicitacoes de
  // corte pendentes (contagem em `queueMenuCount`). A pendencia de CADASTRO saiu
  // daqui em 2026-08-05 — ela ja acende o dot da aba Configuracoes, que e onde o
  // profissional resolve; contar aqui so faria o badge apontar p/ lugar nenhum.
  // "proxima" acende 30min ANTES do horario (pedido do Andre 2026-07-20): o
  // profissional ve com antecedencia, toca e decide iniciar ou nao.
  const currentMealSignal = mealSignal(meals, agoraNaLoja(data?.time_zone).minutos);

  // Refeicao EM ANDAMENTO fica na tela (Encerrar a um toque); o resto vai p/ o
  // menu, que mostra o horario da proxima no proprio rotulo.
  const activeMeal = meals.find((m) => m.status === "ACTIVE") ?? null;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    if (profId) await fetchIntervals(profId).catch(() => {});
    setRefreshing(false);
  }, [refetch, profId, fetchIntervals]);

  const handleAction = async (action: () => Promise<any>) => {
    try {
      await action();
      await refetch();
      // Iniciar um atendimento encerra a refeicao ativa no backend — refletir.
      if (profId) await fetchIntervals(profId).catch(() => {});
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Erro ao executar ação."));
    }
  };

  // atendimento-travado (Andre, 20/12): o servidor recusou? Diz o motivo e o codigo; se o atendimento ja
  // acabou (em outro aparelho, por exemplo), o card sai da tela em vez de ficar preso.
  const agirNoAtendimento = async (acao: AcaoDoAtendimento, id: string, fn: () => Promise<any>) => {
    try {
      await fn();
    } catch (error: any) {
      const nova = await refetch();
      const eu = nova.isError ? undefined : nova.data?.professionals?.find((p) => p.id === professional?.id);
      const emCurso = escolherAtendimentoAtual(eu?.current_attendance, null, eu?.waiting_list);
      const { titulo, mensagem, encerrado } = motivoDoBloqueio(
        error,
        acao,
        eu
          ? ([emCurso, eu.paused_attendance, ...(eu.processing_list ?? [])].find((a) => a?.id === id)?.status ?? null)
          : undefined
      );
      if (encerrado) {
        esquecerAtendimento(id);
        clearAttendanceStart(id);
      }
      Alert.alert(titulo, mensagem);
      return false;
    }
    return true;
  };

  // finalizar-e-depois-receber (Andre, 22/10): todo Finalizar passa por aqui. O
  // corte e finalizado NA HORA, sem corpo; so depois vem "Recebeu o pagamento?".
  // Recebi -> o payment/confirm (PAID).
  // Ainda nao -> o pagamento fica pendente e ele marca depois em Relatorios.
  // A pergunta so aparece quando ha o que receber (ja pago ou sem pagamento: nada).
  const finalizarComPagamento = async (attendanceId: string) => {
    await finishAttendance(attendanceId);
    await receberPagamento(attendanceId);
    // PAR-6: o modal unico vem depois do corte concluido; o Backend diz se mostra.
    await mostrarAvisoDeTaxas();
  };

  const receberPagamento = async (attendanceId: string) => {
    // quem acabou de agir numa cadeira tambem se recebe daqui
    const atendido = [currentAttendance, ...agindo].find((a) => a?.id === attendanceId) ?? null;
    const semApp = atendido?.has_app === false || iniciadosSemApp.current.has(attendanceId);
    const recebido = await perguntarPagamento(attendanceId, {
      cliente: atendido?.clientName ?? null,
      ...(semApp ? { mostrarQr: mostrarQrDoPix } : {}),
    });
    if (recebido === undefined) return;
    if (recebido) {
      const valorRecebido = await perguntarValorRecebido(attendanceId);
      try {
        await confirmarRecebimento(attendanceId, valorRecebido);
      } catch (error: any) {
        Alert.alert(
          "Atendimento finalizado",
          getApiErrorMessage(error, "O atendimento foi finalizado, mas não deu para registrar o recebimento. Marque em Relatórios.")
        );
        return;
      }
    }
  };

  // Inicia o atendimento escolhido. Se houver um atendimento EM ANDAMENTO, ele e
  // finalizado antes (o profissional optou por pular pro proximo — ou por atender
  // alguem fora de ordem). `advance` = o escolhido nao e o 1o da fila.
  const startClient = async (att: AttendanceInQueue, advance: boolean) => {
    if (att.has_app === false) iniciadosSemApp.current.add(att.id);
    const runningName = currentAttendance?.clientName;
    const doStart = async () => {
      // Dia fechado (DEC-473): primeiro ele define o horario de hoje e abre; depois inicia.
      if (!(await podeTrabalhar())) return;
      // Comecar estando "Fora" abre a loja: a mesma pergunta, antes de mexer em qualquer atendimento (DEC-587).
      const resposta =
        statusAtual === "indisponivel" ? await abertura.perguntar(data?.open_status === "OPEN", data?.time_zone) : "seguir";
      if (resposta === "parar") return;
      await handleAction(async () => {
        if (currentAttendance) {
          const atual = currentAttendance.id;
          if (!(await agirNoAtendimento("finalizar", atual, () => finalizarComPagamento(atual)))) return;
          clearAttendanceStart(atual);
        }
        const iniciou = await iniciarAtendimento({
          att,
          ligado: codigoLigado,
          iniciar: () => startAttendance(att.id),
          pedirCodigo: () => pedirCodigoEIniciar(att),
        });
        if (!iniciou) return;
        void medir("iniciou_atendimento", { origem: origemDoAtendimento(att) });
        // Comecar a atender E dizer que voce esta trabalhando (decisao da
        // Alexia, 2026-08-26). Antes o `work_status` so mudava pela mao: dava
        // pra estar com um cliente na cadeira e o status em "Fora" — e a loja,
        // que DERIVA do status, seguia apagada pros clientes enquanto havia
        // gente sendo atendida.
        //
        // Silencioso de proposito, menos quando muda a loja: quem tocou em
        // "Iniciar" pediu pra atender, nao pra ver um aviso de status. Falhar
        // aqui nao derruba o atendimento, que ja comecou.
        await garantirTrabalhando(resposta);
      });
    };

    // Inicio direto (sem confirmacao) so quando e o 1o da fila E ninguem esta em
    // atendimento. Nos demais casos confirma (vai finalizar o atual e/ou furar a fila).
    if (!runningName && !advance) {
      // Modelo B (spec 28/06): fila continua e este atendimento cruzaria o
      // horario da refeicao -> adiantar (refeicao agora) ou adiar (depois dele).
      // Sem cruzamento a refeicao encaixa sozinha; fora da janela o backend suprime.
      const nowMin = agoraNaLoja(data?.time_zone).minutos;
      const duracao = duracaoDoAtendimento(att);
      const cruzada = refeicaoCruzada(meals, nowMin, duracao);
      if (cruzada) {
        const nome = mealName(cruzada.description);
        const adiantar = await confirmar({
          titulo: `${nome} às ${parseApiTime(cruzada.fixedStartTime)}`,
          mensagem: `${att.clientName} (~${duracao} min) passa da hora.`,
          confirmar: `Adiantar ${nome.toLowerCase()}`,
          cancelar: `Adiar ${nome.toLowerCase()}`,
        });
        if (adiantar) handleStartMeal(cruzada);
        else doStart();
        return;
      }
      doStart();
      return;
    }
    const msg = runningName
      ? `Isso finaliza o atendimento de ${runningName} e ${advance ? `atende ${att.clientName} na frente da fila` : `inicia ${att.clientName}`}. Continuar?`
      : `${att.clientName} será atendido agora, na frente da fila.`;
    const ok = await confirmar({
      titulo: advance ? "Adiantar cliente" : "Iniciar atendimento",
      mensagem: msg,
      confirmar: advance ? "Adiantar" : "Iniciar",
    });
    if (ok) doStart();
  };

  // "Nao chegou": o cliente da vez cai uma posicao e vira ATRASADO (repetivel,
  // sem teto). O proximo passa a ser o 1o.
  const confirmLate = async (att: AttendanceInQueue, status?: NoShowStatus | null) => {
    const ok = await confirmarComArtigo({
      titulo: `${att.clientName} não chegou`,
      mensagem: mensagemDoAtraso(waitingList.length > 1, status?.attendance_id === att.id ? status : null),
      artigo: "atraso",
    });
    if (!ok) return;
    try {
      await marcarNaoChegou(att.id, { noShow: marcarFalta, late: markLate });
      await refetch();
    } catch (error: any) {
      // DEC-185: o primeiro agendado do dia so vira atrasado depois de horario + 10.
      const liberaEm = liberacaoDoAtraso(error);
      if (liberaEm) {
        setAtrasoLiberaEm((m) => ({ ...m, [att.id]: liberaEm }));
        Alert.alert("Tolerância", avisoDoPrimeiroDoDia(liberaEm));
        return;
      }
      const recusa = recusaDoNaoChegou(error);
      if (recusa) {
        Alert.alert(recusa.titulo, recusa.mensagem);
        void refetch();
        return;
      }
      Alert.alert("Erro", getApiErrorMessage(error, "Erro ao executar ação."));
    }
  };

  // "Remover": acao do profissional (status REMOVIDO). Sem pre-requisito — pode
  // remover a qualquer momento, inclusive no 1o atraso.
  const confirmRemove = async (att: AttendanceInQueue) => {
    const ok = await confirmar({
      titulo: "Remover da fila",
      mensagem: `Remover ${att.clientName}?`,
      confirmar: "Remover",
      destrutivo: true,
    });
    if (ok) handleAction(() => removeFromQueue(att.id));
  };

  // "Promover ao topo" (S4): reordena ao 1o lugar SEM iniciar — os demais descem
  // e o cliente vira o proximo. Diferente de "Adiantar", que inicia na hora.
  const confirmPromote = async (att: AttendanceInQueue) => {
    const ok = await confirmar({
      titulo: "Promover ao topo",
      mensagem: `${att.clientName} sobe para o 1º lugar, sem iniciar o atendimento.`,
      confirmar: "Promover",
    });
    if (ok) handleAction(() => promoteAttendance(att.id));
  };

  // Abrir/fechar o ESTABELECIMENTO pelo menu ☰ (pedido Andre 2026-07-18). O
  // backend aceita profissional afiliado no PATCH /open-status; o gate de fechar
  // com fila ativa (409 ESTABLISHMENT_HAS_ACTIVE_ATTENDANCES) e tratado pelo
  // handleAction, que traduz a mensagem.
  // aceitar-encaixe: os encaixes novos somam no badge do menu ⋯ (DEC-142).
  const { count: encaixesNovos, paraResponder: encaixesParaResponder } = usePendingFitIns();
  // agenda-liberada-e-solicitacao (DEC-302): na primeira abertura do dia, os pedidos que
  // vencem em ate 3 dias ou o lembrete da semana que vem (substitui a caixa da vespera).
  useLembreteDaAgenda(!!professional?.id);
  // C2: contagem de encaixes pendentes pelo hook compartilhado — a MESMA
  // queryKey do rodape e da tela de Encaixes, entao e um cache so. O WS
  // pessoal (eventos CUT_*, assinado no useQueueSocket) invalida; o refetch
  // de 30s e o fallback p/ socket caido.
  const {
    count: pendingCutRequests,
    pending: pedidosPendentes,
    nowMs: agoraDosPedidos,
  } = usePendingCutRequests();
  // O resumo mora aqui e nao no card: card que calcula nao da pra testar sem
  // montar tela. O relogio vem do hook — `Date.now()` no render e impuro
  // (react-hooks/purity), e o "expira em N" tem que medir contra o mesmo
  // instante que filtrou os expirados. Ver resumoDeSolicitacoes.
  const resumoSolicitacoes = resumoDeSolicitacoes(pedidosPendentes, agoraDosPedidos);

  // menu-da-fila-nao-chegou-tolerancia: so o 1o da vez tem tolerancia; o Backend diz quanto
  // falta. Reconsulta enquanto o menu esta aberto.
  const { data: noShow } = useQuery({
    queryKey: ["no-show-status", menuTarget?.id],
    queryFn: () => buscarNoShowStatus(menuTarget!.id),
    enabled: !!menuTarget && menuIsFirst && menuTarget.status !== "IN_PROGRESS" && menuTarget.status !== "PAUSED",
    refetchInterval: 15_000,
    retry: false,
  });
  const naTolerancia = dentroDaTolerancia(noShow);
  // Sozinho na fila e dentro da tolerancia: "Nao chegou" desativado. Com outros: segue
  // valendo, e a faixa mostra quanto falta.
  // DEC-185: o 409 LATE_TOO_EARLY do primeiro agendado do dia trava o "Nao chegou"
  // dele ate o available_at (o relogio do menu e o do refetch de 15 s).
  const liberaDoAlvo = menuTarget ? atrasoLiberaEm[menuTarget.id] : undefined;
  const primeiroDoDiaTravado = atrasoTravado(liberaDoAlvo, agoraDosPedidos);
  const naoChegouDesativado = (naTolerancia && waitingList.length <= 1) || primeiroDoDiaTravado;
  const faixaDeTolerancia = naTolerancia && waitingList.length > 1 ? faixaDaTolerancia(noShow) : null;

  // Depois de deixar agindo ou finalizar, o servidor devolve quem ela pausou.
  const avisarQuemVoltou = async (antes: AttendanceInQueue | null) => {
    if (!antes) return;
    const fila = await refetch();
    const atual = fila.data?.professionals?.find((p) => p.id === professional?.id)?.current_attendance;
    if (atual?.id === antes.id && atual.status === "IN_PROGRESS") avisarRapido(`De volta com ${antes.clientName}.`);
  };

  const alterarTempo = (att: AttendanceInQueue, minutos: number) => {
    setParaAlterarTempo(null);
    return handleAction(() => agirNoAtendimento("alterar-tempo", att.id, () => changeProcessingTime(att.id, minutos)));
  };

  // Comeca direto, com o tempo do cadastro do servico, tambem na segunda demao (DEC-565 e 567).
  const iniciarAgindo = (att: AttendanceInQueue) => {
    setCadeira(null);
    const pausado = pausadoPelaRevisao;
    // O servidor so aceita em andamento: pausado retoma antes, como no Finalizar.
    return handleAction(async () => {
      const foi = await agirNoAtendimento("agir", att.id, () =>
        finalizarAtendimento(att.id, att.status === "PAUSED", {
          retomar: resumeAttendance,
          finalizar: (id) => processAttendance(id),
        })
      );
      if (!foi) return;
      clearAttendanceStart(chaveDoCronometro(att));
      await avisarQuemVoltou(pausado);
    });
  };

  /** Traz de volta ao atendimento, para revisar (segunda demao) ou para o acabamento. */
  const trazerDeVolta = (att: AttendanceInQueue, para: "revisar" | "comecar-acabamento") => {
    const outro = currentAttendance?.id === att.id ? null : currentAttendance;
    const aberta = etapaAberta(outro);
    if (outro && aberta) {
      avisarRapido(avisoDeEtapaAberta(outro.clientName, aberta));
      return;
    }
    void handleAction(async () => {
      let ocupadoCom: string | null = null;
      const foi = await agirNoAtendimento(para, att.id, async () => {
        try {
          await (para === "revisar" ? reviewAttendance : startFinishing)(att.id);
        } catch (error) {
          // Outra revisao aberta em outro aparelho: o servidor diz de quem e.
          ocupadoCom = revisaoAberta(error);
          if (!ocupadoCom) throw error;
        }
      });
      if (!foi) return;
      if (ocupadoCom) {
        avisarRapido(avisoDeEtapaAberta(ocupadoCom));
        return;
      }
      setCadeira(null);
      if (!outro) return;
      setPausadoAMao(outro.status === "PAUSED" ? outro.id : null);
      rolagemRef.current?.scrollTo({ y: 0, animated: true });
      if (outro.status === "IN_PROGRESS") avisarRapido(`O tempo de ${outro.clientName} parou.`);
    });
  };

  const runMenuAction = (action: QueueAction, att: AttendanceInQueue) => {
    if (action === "iniciar") startClient(att, false);
    else if (action === "adiantar") startClient(att, true);
    else if (action === "promover") confirmPromote(att);
    else if (action === "nao-chegou") confirmLate(att, noShow);
    else if (action === "remover") confirmRemove(att);
    // As tres de quem JA esta na cadeira. Elas nao existiam: o menu era por
    // posicao, e quem esta sendo atendido nao tem posicao na espera.
    else if (action === "finalizar")
      handleAction(async () => {
        const finalizou = await agirNoAtendimento("finalizar", att.id, () =>
          finalizarAtendimento(att.id, att.status === "PAUSED", {
            retomar: resumeAttendance,
            finalizar: finalizarComPagamento,
          })
        );
        if (!finalizou) return;
        clearAttendanceStart(att.id);
        clearAttendanceStart(chaveDoCronometro(att));
        if (etapaAberta(att)) await avisarQuemVoltou(pausadoPelaRevisao);
        void pedirFeedbackDoApp("profissional");
      });
    else if (action === "pausar") handleAction(() => agirNoAtendimento("pausar", att.id, () => pauseAttendance(att.id)));
    else if (action === "retomar") handleAction(() => agirNoAtendimento("retomar", att.id, () => resumeAttendance(att.id)));
  };

  // Com alguem agindo ou pausado ao lado, o titulo da lista desce para junto de quem espera
  // (mockup do deixar agindo); sem isso, fica em cima, como o Andre pediu em 07/11.
  const abaixoDeQuemAge = agindo.length > 0 || !!pausadoPelaRevisao;
  // Com a fonte ampliada, titulo e botao nao cabem lado a lado: o botao desce (flex-wrap).
  const cabecalhoDaLista = !isLoading && myProfessional && (
    <View className="mt-6 mb-2">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Titulo nivel={2}>
          {textos.titulo}
        </Titulo>
        <NwButton
          testID="adicionar-cliente-topo"
          title="Adicionar cliente"
          variant="vupthGhost"
          onPress={() => router.push("/(professional)/add-guest" as any)}
          icon={<UserPlus size={16} color={cores.textPrimary} />}
        />
      </View>
      {agenda?.liberada !== null && (
        <AceitandoNovos
          aceitando={agenda?.liberada ?? aceitandoNovos}
          soAgenda={!!agenda}
          onToggle={agenda ? agenda.alternar : alternarAceitando}
        />
      )}
    </View>
  );

  const handleFinishMeal = async (m: Interval) => {
    if (!profId) return;
    try {
      await finishInterval(profId, m.intervalId);
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível encerrar a refeição."));
    }
  };

  if (!establishmentId) {
    return (
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader
          title="Fila"
          marca
          topo={<PerfilAtual perfil="profissional" />}
        />
        <View className="mt-4">
          <BlocoBloqueio
            titulo="Você ainda não tem fila"
            texto="Vincule-se a uma loja. O dono confirma e você entra na fila."
            acao="Buscar estabelecimento"
            rota="/(professional)/find-establishment"
          />
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1">
      {/* Auto-fechamento (BUG1): o prompt "quer fechar?" com countdown aparece
          por cima da fila quando chega o WS CLOSING_PROMPT (Modal, só visivel se
          houver graceUntil na ui.store). */}
      <ClosingPrompt />
      {abertura.modal}
      {/* flex-1 e obrigatorio aqui: como ScrollView virou FILHO (antes era a
          raiz da tela), sem ele a lista cresceria com o conteudo e empurraria a
          barra fixa do rodape para fora da tela. */}
      <View style={{ flex: 1 }}>
        <ScrollView
          ref={rolagemRef}
          onScroll={pilula.onScroll}
          scrollEventThrottle={64}
          className="flex-1 w-full"
          contentContainerStyle={{ flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
        <View
          testID="fila-conteudo"
          className="flex-1 pb-12 px-4"
          onTouchStart={(e) => {
            toqueEm.current = e.nativeEvent.pageY;
          }}
          onTouchEnd={(e) => {
            if (Math.abs(e.nativeEvent.pageY - toqueEm.current) < 10) recolherTrilha(true);
          }}
          // No navegador o mouse nao gera toque; o clique dentro do cartao ja para nele.
          {...(Platform.OS === "web" ? { onClick: () => recolherTrilha(true) } : null)}
        >
          {/* O banco de opcoes vira `action` do cabecalho — antes era um bloco
              proprio com margem propria embaixo do Header. */}
          <ScreenHeader
            title="Fila"
            marca
            topo={<PerfilAtual perfil="profissional" />}
            action={
              <View className="flex-row items-center gap-2">
              {/* DS3 — a pilula do proprio status. Ate aqui o `work_status` so
                  existia dentro da tela de Opcoes: era preciso ABRIR o menu pra
                  descobrir se voce estava trabalhando. */}
              <StatusPill
                current={statusDoProfissional(professional)}
                onSelect={selectStatus}
              />
              {/* 🔴 Na WEB nao existe puxar-para-atualizar: o gesto e de dedo, e o
                  RefreshControl do react-native-web nao responde ao mouse. Sem
                  isto, quem usa o navegador nao tinha NENHUMA forma de forcar a
                  atualizacao da fila — so recarregar a pagina inteira e perder o
                  lugar (device, 08/09). No aparelho o gesto continua sendo o
                  caminho, entao o botao nao aparece la. */}
              {Platform.OS === "web" && (
                <Pressable
                  onPress={onRefresh}
                  accessibilityRole="button"
                  accessibilityLabel="Atualizar a fila"
                  testID="atualizar-fila"
                  hitSlop={8}
                  disabled={refreshing}
                  className={refreshing ? "opacity-40" : undefined}
                >
                  <RotateCw size={20} color={cores.textPrimary} />
                </Pressable>
              )}
              {/* compartilhar-no-topo (Andre, 05/10): o link do profissional,
                  com o texto do Client. */}
              {professional && (
                <CompartilharNoTopo
                  link={linkDoProfissional(API_ENV, establishmentId, professional.id)}
                  titulo={professional.establishment_name ?? "Minha fila"}
                  mensagem={mensagemDeDivulgacao(
                    professional.establishment_name,
                    professional.nickname || professional.name
                  )}
                  rotulo="Compartilhar meu perfil"
                />
              )}
              {/* Nav v2 (2026-07-23): a reticencia NAVEGA p/ a tela de opcoes
                  (nada de modal — "mais amigavel a tela inteira"). Badge =
                  refeicao na janela + solicitacoes de corte. */}
              <Pressable
              onPress={() => router.push("/(professional)/queue-options" as any)}
              accessibilityRole="button"
              accessibilityLabel="Opções da fila"
              hitSlop={8}
              className="w-10 h-10 rounded-xl bg-vupth-surface items-center justify-center active:bg-vupth-greenTint"
            >
              {/* Era um BANCO — quebra-galho do Andre, nunca escolha de arte, e
                  marcado como provisorio na doc desde sempre. Banco nao diz
                  "opcoes": nada no desenho sugeria status, refeicoes ou fechar
                  fila, que e o que mora atras deste botao. Vira reticencia, que
                  e o que o proprio time chamava de "mais opcoes". */}
              <Ellipsis size={22} color={cores.textPrimary} />
              {/* Badge COM CONTAGEM (Andre 2026-08-05). So conta o que tem dot
                  DENTRO do menu — a pendência de cadastro ficou de fora porque o
                  dot dela mora na aba Configurações (levar ao lugar certo). */}
              <View style={{ position: "absolute", top: -5, right: -5 }}>
                <NotificationBadge
                  testID="menu-dot"
                  count={queueMenuCount({
                    pendingRequests: pendingCutRequests + encaixesNovos,
                    mealPending: currentMealSignal != null,
                  })}
                />
              </View>
            </Pressable>
              </View>
            }
          />
  
          <AvisoCienciaDePreco />
          <AvisoDeAgenda />
          <FaixaCpfPendente />
          <AvisoDeSeteDias />
          <CarrosselDeCampanhas />

          {myProfessional && ratingLabel(myProfessional.rating_average, myProfessional.rating_count) && (
            <View className="flex-row items-center gap-1.5 mt-1">
              <Star size={13} color={cores.textSecondary} fill={cores.textSecondary} />
              <Text className="font-body text-sm text-vupth-textSecondary">
                {ratingLabel(myProfessional.rating_average, myProfessional.rating_count)} · sua avaliação
              </Text>
            </View>
          )}
  
          {/* O pedido de encaixe estava so num ponto de 12px no menu ☰ — e o
              profissional nao olha o menu, olha a FILA. Fica depois do
              aviso da fila, ANTES do cabecalho da lista de espera,
              porque tem relogio proprio: 5 minutos, e some sozinho. */}
          {resumoSolicitacoes && (
            <SolicitacoesCard
              resumo={resumoSolicitacoes}
              onPress={() => router.push("/(professional)/cut-requests" as any)}
            />
          )}
  
          {/* BLOQUEIO vem primeiro: vinculado, mas o backend nao o lista na
              fila por nao ter servico. Era o ULTIMO bloco do arquivo, abaixo de
              tudo — sendo que quando ele aparece nao ha mais nada na tela. */}
          {semServico && (
            <View className="mt-4">
              <BlocoBloqueio
                titulo="Você ainda não aparece para os clientes"
                texto="Cadastre um serviço para aparecer na fila."
                acao="Adicionar serviço"
                rota="/(professional)/my-services?from=queue"
              />
            </View>
          )}
  
          {/* A faixa de prontidao NAO acumula com o bloqueio. Nesta tela ela so
              pode estar cobrando um passo — "1+ servico" —, ja que "vinculado"
              e pre-requisito para chegar aqui. Ou seja: quando o bloqueio acima
              aparece, os dois cartoes dizem A MESMA COISA, e o de cima diz de
              forma mais vaga ("falta 1 passo") do que o de baixo, que nomeia o
              passo e leva direto a ele. */}
          {!semServico && (
            <ReadinessFaixa
              completion={completion}
              targetRoute="/(professional)/settings"
              goalNoun="atender clientes"
            />
          )}
  
          {/* Metricas COMPACTAS (design 2026-07-18): os 2 cards verdes viraram
              chips — liberam tela para a fila e para o botao fixo do rodape. */}
          {myProfessional && (
            <View className="flex-row gap-2 mt-4 items-center">
              <View className="flex-row items-center gap-1 bg-vupth-greenTint rounded-full px-3 py-1.5">
                <Users size={13} color={cores.onGreenTint} />
                <Text className="font-heading text-xs text-vupth-onGreenTint">
                  {myProfessional.queue_count} na fila
                </Text>
              </View>
              <View className="flex-row items-center gap-1 bg-vupth-greenTint rounded-full px-3 py-1.5">
                <Clock size={13} color={cores.onGreenTint} />
                <Text className="font-heading text-xs text-vupth-onGreenTint">
                  {myProfessional.estimated_wait_minutes} min
                </Text>
              </View>
            </View>
          )}
  
          {isLoading && !data && (
            <View className="mt-6">
              <SkeletonList count={3} />
            </View>
          )}
  
          {/* fila-cabecalho-corrigido (Andre, 22/10, corrige o 6d6a20a): o titulo
              "Lista de Espera" a esquerda e "Adicionar cliente" (com icone) na
              mesma linha, a direita; a chave "Aceitando novos" logo abaixo do
              titulo. A linha vale tambem com a fila vazia. */}
          {!abaixoDeQuemAge && cabecalhoDaLista}

          {/* lista-de-espera-acima-dos-cards (Andre, 07/11): o cabecalho da lista fica em cima, com ou sem
              atendimento; o cliente em atendimento e a fila vem abaixo dele. */}
          <Cadeiras
            atual={currentAttendance}
            lista={agindo}
            aberto={naCadeira?.id ?? null}
            aoVer={verCadeira}
            aoCompletar={lembrarDoTempo}
          />
          {naCadeira && (
            <TrilhaDoAtendimento
              key={naCadeira.id}
              a={naCadeira}
              recolhido={trilhaRecolhida}
              aoRecolher={recolherTrilha}
              aoIniciar={() => trazerDeVolta(naCadeira, "comecar-acabamento")}
              aoFinalizar={() => runMenuAction("finalizar", naCadeira)}
              aoPausar={() => trazerDeVolta(naCadeira, "revisar")}
              aoAlterarTempo={() => setParaAlterarTempo(naCadeira)}
              aoMenu={() => setMenuTarget(naCadeira)}
            />
          )}
          {agindo.length > 0 && !naCadeira && !currentAttendance && (
            <Text className="font-body text-sm text-vupth-textSecondary mb-3">
              Ninguém em atendimento. Toque em um cliente para ver.
            </Text>
          )}

          {atualNaTrilha && !naCadeira && (
            <TrilhaDoAtendimento
              key={atualNaTrilha.id}
              a={atualNaTrilha}
              recolhido={trilhaRecolhida}
              aoRecolher={recolherTrilha}
              aoIniciar={agindoLigado ? () => void iniciarAgindo(atualNaTrilha) : undefined}
              aoFinalizar={() => runMenuAction("finalizar", atualNaTrilha)}
              aoPausar={
                etapaAberta(atualNaTrilha)
                  ? undefined
                  : () => runMenuAction(atualNaTrilha.status === "PAUSED" ? "retomar" : "pausar", atualNaTrilha)
              }
              aoMenu={() => setMenuTarget(atualNaTrilha)}
            />
          )}

          {/* O card inteiro abre o menu, alem dos botoes: quem tentou finalizar
              pelo MENU (e nao pelos botoes) tem que achar as acoes onde procurou —
              foi ali que o Andre procurou por quatro rodadas. */}
          {currentAttendance && !atualNaTrilha && !naCadeira && (
            <Pressable
              // Toque simples TAMBEM abre (Andre, 24/09): so segurar ninguem
              // descobria — "nem eu sabia". Os botoes de dentro (Pausar,
              // Finalizar) continuam agindo sozinhos: o toque vai ao mais fundo.
              onPress={() => setMenuTarget(currentAttendance)}
              onLongPress={() => setMenuTarget(currentAttendance)}
              accessibilityRole="button"
              accessibilityLabel={`Opções de ${currentAttendance.clientName}`}
              accessibilityHint="Abre Finalizar, Pausar e Remover"
            >
            <ServingCard
              attendance={currentAttendance}
              // Os botoes e o menu fazem o mesmo. Pausado nao finaliza (S36): retoma e finaliza.
              onFinish={() => runMenuAction("finalizar", currentAttendance)}
              onPause={() => runMenuAction("pausar", currentAttendance)}
              onResume={() => runMenuAction("retomar", currentAttendance)}
            />
            </Pressable>
          )}

          {pausadoPelaRevisao && (
            <PausadoAoLado
              atendimento={pausadoPelaRevisao}
              voltaSozinho={pausadoAMao !== pausadoPelaRevisao.id}
            />
          )}

          {/* encaixe-tela-do-profissional (PAR-8, mockup tela 1): o aviso do pedido, acima da lista
              de espera, so com pedido para responder (e a chave "encaixe" ligada). */}
          <AvisoDeEncaixe
            pedidos={encaixesParaResponder}
            fuso={data?.time_zone}
            onAbrir={(id) => router.push({ pathname: "/(professional)/encaixe", params: { id } } as any)}
          />

          {abaixoDeQuemAge && cabecalhoDaLista}
          {waitingList.length > 0 && (
            <View>
              {waitingList.map((att, idx) => (
                // O cartão que chega entra com fade e deslize; quem já estava
                // montado não reanima a cada atualização da fila (a chave é o id).
                // O atraso escalona só a primeira tela de cartões.
                <EntradaSuave key={att.id} atraso={Math.min(idx, 5) * 50}>
                  <LinhaQueSeMove>
                    <QueueRow
                      attendance={att}
                      position={idx + 1}
                      isFirst={idx === 0}
                      onMenu={setMenuTarget}
                    />
                  </LinhaQueSeMove>
                </EntradaSuave>
              ))}
            </View>
          )}
  
          {/* Refeicoes sairam da tela (foram p/ o menu, design 2026-07-20). Fica
              só a faixa da refeição EM ANDAMENTO, porque "Encerrar" precisa estar
              a um toque — o resto (iniciar/adiar/pular/editar) e no menu. */}
          {activeMeal && (
            <View className="flex-row items-center gap-2 mt-6 bg-vupth-accentPeach p-3 rounded-card">
              <UtensilsCrossed size={17} color={cores.onAccentPeach} />
              <View className="flex-1">
                <Text className="font-heading text-sm text-vupth-onAccentPeach">
                  {mealName(activeMeal.description)} em andamento
                </Text>
                <Text className="font-body text-xs text-vupth-textSecondary">
                  {[rotuloRefeicaoIniciada(activeMeal), `${activeMeal.durationMinutes}min previstos`]
                    .filter(Boolean)
                    .join(" • ")}
                </Text>
              </View>
              {/* Faixa pessego = fundo ja colorido: e o caso do Button/Secondary
                  do desenho. Antes o fundo vinha por className e brigava com o
                  verde do `primary` — o mesmo conflito que escondia o Finalizar. */}
              <NwButton
                title="Encerrar"
                onPress={() => handleFinishMeal(activeMeal)}
                variant="vupthSecondary"
                className="h-9 px-4"
              />
            </View>
          )}
  
          {!isLoading && myProfessional && !currentAttendance && agindo.length === 0 && waitingList.length === 0 && (
            /* VAZIO nao e BLOQUEIO: aqui esta tudo certo, so nao ha ninguem
                ainda — e nao ha o que o profissional possa fazer a respeito.
                Entao vem em `surface`, sem acento e sem acao, ao contrario do
                BlocoBloqueio. O `flex-1 items-center justify-center` de antes
                nao centralizava nada (o pai e o conteudo de um ScrollView), so
                empurrava o texto pro meio da largura. */
            <EstadoVazio
              doodle="fila"
              titulo={textos.vazio}
              texto="Novos clientes aparecerão aqui automaticamente."
              className="mt-6"
            />
          )}
  
        </View>
        </ScrollView>
        <PilulaVoltarAoTopo visivel={pilula.visivel} onPress={pilula.subir} />
      </View>

      {/* Botao FIXO do rodape (design 2026-07-18): o unico "start", e sempre
          atende o 1o da fila. Com atendimento em andamento ele vira uma DICA —
          finalize antes de iniciar o próximo (não atende dois ao mesmo tempo). */}
      {waitingList.length > 0 && (
        <View
          className="px-4 pt-3"
          style={{ paddingBottom: 12, backgroundColor: cores.background }}
        >
          {currentAttendance ? (
            <View
              className="bg-vupth-surface rounded-full py-3.5 flex-row items-center justify-center gap-1.5"
            >
              {/* Icone info (Pencil PROF · 01 Fila) — a dica antes era so
                  texto; o desenho marca com um icone de informacao. */}
              <Info size={15} color={cores.textSecondary} />
              {/* DS4 (opcao A, 31/08): o texto QUEBRA em vez de vazar. Com a
                  fonte do sistema ampliada ele nao cabe numa linha, e a pilula
                  tem altura fixa — o icone saia da caixa e a frase era cortada.
                  `flex-shrink` deixa o texto ceder largura ao icone; sem ele o
                  Text nao encolhe e empurra o icone pra fora. */}
              <Text className="font-body text-sm text-vupth-textSecondary flex-shrink text-center">
                {!agindoLigado || !temTempoAgindo(currentAttendance) || noAcabamento(currentAttendance)
                  ? "Finalize para iniciar o próximo"
                  : etapaAberta(currentAttendance)
                    ? "Deixe agindo ou finalize para iniciar o próximo"
                    : "Deixe agindo para iniciar o próximo"}
              </Text>
            </View>
          ) : (
            // Rotulo fixo (Andre 2026-08-05): o nome saiu do rodape. Ele ja
            // aparece no card com o selo "Proximo", logo acima do botao.
            <NwButton
              title="Iniciar próximo"
              onPress={() => startClient(waitingList[0], false)}
            />
          )}
        </View>
      )}

      {/* Menu do card (action sheet). Acoes por posicao — ver queueMenuActions. */}
      <Modal
        visible={!!menuTarget}
        transparent
        animationType="slide"
        onRequestClose={() => setMenuTarget(null)}
      >
        <View className="flex-1 justify-end">
          <Pressable
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: veu }}
            onPress={() => setMenuTarget(null)}
            accessibilityLabel="Fechar menu"
          />
          {/* paddingBottom = barra de gestos do aparelho + folga. Sem o inset,
              a ULTIMA opcao ficava embaixo do rodape do celular (device 08-11). */}
          <View
            className="bg-vupth-painel rounded-t-2xl p-4 gap-1"
            style={{ paddingBottom: insets.bottom + 24 }}
          >
            {menuTarget && (
              <>
                <Text className="font-heading text-vupth-textSecondary mb-1">
                  {menuTarget.clientName}
                </Text>
                {queueMenuActions(menuIsFirst, menuTarget.status, !!etapaAberta(menuTarget)).map((action) => {
                  const desativado = action === "nao-chegou" && naoChegouDesativado;
                  return (
                    <Pressable
                      key={action}
                      testID={`menu-acao-${action}`}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: desativado }}
                      onPress={() => {
                        if (desativado) {
                          Alert.alert(
                            "Tolerância",
                            primeiroDoDiaTravado ? avisoDoPrimeiroDoDia(liberaDoAlvo) : avisoDaTolerancia(noShow)
                          );
                          return;
                        }
                        const t = menuTarget;
                        setMenuTarget(null);
                        if (t) runMenuAction(action, t);
                      }}
                      className={`py-3 ${desativado ? "opacity-40" : ""}`}
                    >
                      <Text
                        className={`font-body text-base ${
                          action === "remover" ? "text-vupth-danger" : "text-vupth-textPrimary"
                        }`}
                      >
                        {QUEUE_ACTION_LABEL[action]}
                      </Text>
                    </Pressable>
                  );
                })}
                {/* Mesmo tamanho dos itens do menu (Andre, 24/10). */}
                {faixaDeTolerancia && (
                  <Text testID="faixa-de-tolerancia" className="font-body text-base text-vupth-textSecondary py-3">
                    {faixaDeTolerancia}
                  </Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setMenuTarget(null)}
                  className="py-3"
                >
                  <Text className="font-body text-base text-vupth-textSecondary">Cancelar</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>

      {paraAlterarTempo && (
        <TempoAgindoModal
          atendimento={paraAlterarTempo}
          aoSalvar={(minutos) => void alterarTempo(paraAlterarTempo, minutos)}
          aoFechar={() => setParaAlterarTempo(null)}
        />
      )}
      <AvisoPassageiro aviso={aviso} aoSumir={apagarAviso} />
      {qrDoPix && (
        <QrDoPixModal
          pix={qrDoPix.pix}
          aoTerminar={(recebeu) => {
            const { resolver } = qrDoPix;
            setQrDoPix(null);
            resolver(recebeu);
          }}
        />
      )}

      {pedidoDeCodigo && (
        <CodigoDeInicioModal
          cliente={pedidoDeCodigo.att.clientName}
          iniciar={async (corpo) => {
            await startAttendance(pedidoDeCodigo.att.id, corpo);
          }}
          aoTerminar={(iniciou) => {
            const { resolver } = pedidoDeCodigo;
            setPedidoDeCodigo(null);
            resolver(iniciou);
          }}
        />
      )}
    </View>
  );
}
