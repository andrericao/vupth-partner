import { useState, useCallback, useEffect } from "react";
import { nomeDaEspecialidade } from "@lib/especialidade";
import { useVoltarAoTopo, usePilulaTopo } from "@hooks/useVoltarAoTopo";
import { PilulaVoltarAoTopo } from "@components/PilulaVoltarAoTopo";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Alert,
  RefreshControl,
  BackHandler,
} from "react-native";
import { ChevronRight, Moon, Pause } from "lucide-react-native";
import { router } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { NwButton } from "@components/nw/Button";
import { ScreenHeader } from "@components/ScreenHeader";
import { PerfilAtual } from "@components/PerfilAtual";
import { useEstablishmentStore } from "@store/establishment.store";
import { useQueuePolling } from "@hooks/useQueuePolling";
import { useOwnerCompletion } from "@hooks/useOwnerCompletion";
import { getApiErrorMessage, API_ENV } from "@lib/api";
import { serviceTypeLabel } from "@lib/serviceTypes";
import { ReadinessFaixa } from "@components/ReadinessFaixa";
import { CarrosselDeCampanhas } from "@components/CarrosselDeCampanhas";
import { AvisoLojaSemPonto } from "@components/AvisoLojaSemPonto";
import { FaixaCpfPendente } from "@components/FaixaCpfPendente";
import type { ProfessionalWithQueue } from "@lib/types";
import { avisar, confirmar } from "@lib/confirmar";
import { medir } from "@lib/medicao";
import { antesDeAbrirALoja, NINGUEM_TRABALHANDO } from "@lib/abertura";
import { MENSAGEM_FECHAR_COM_FILA } from "@lib/fecharComFila";
import { CompartilharNoTopo } from "@components/CompartilharNoTopo";
import { linkDaLoja, mensagemDeDivulgacao } from "@lib/linkPublico";
import { useTema } from "@hooks/useTema";

export default function OwnerDashboardScreen() {
  const { cores } = useTema();
  // Tocar na aba JA ATIVA volta ao topo (Andre, 18/09).
  const rolagemRef = useVoltarAoTopo();
  const pilula = usePilulaTopo(rolagemRef);

  const establishment = useEstablishmentStore((s) => s.establishment);
  const updateOpenStatus = useEstablishmentStore((s) => s.updateOpenStatus);
  const fetchMine = useEstablishmentStore((s) => s.fetchMine);
  const [isToggling, setIsToggling] = useState(false);
  const isFocused = useIsFocused();

  // Completude (faixa de prontidao). Fonte unica compartilhada com o checklist
  // (Dados do Estabelecimento) e o dot (menu). Ver useOwnerCompletion.
  const { completion } = useOwnerCompletion();

  useEffect(() => {
    // SEMPRE re-sincroniza com o servidor (QA 2026-07-22): o restore do
    // SecureStore pode estar VELHO — id morto apos reset do staging, endereco/
    // horario desatualizados. Antes so buscava se a store estivesse vazia, e
    // como o boot restaura, ela NUNCA estava — o app vivia do snapshot morto
    // (era a causa do "endereco/profissional pendentes" fantasmas). Offline:
    // o catch mantem o persistido como fallback.
    fetchMine().catch(() => {});
    // carga on-mount unica; fetchMine e estavel (Zustand).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isFocused) return;
    const handler = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => handler.remove();
  }, [isFocused]);

  // loja-sem-coordenada: o PENDING do endereco vira LOCATED/UNRESOLVED em segundos.
  const relerLoja = useCallback(() => {
    fetchMine().catch(() => {});
  }, [fetchMine]);

  const status = establishment?.open_status ?? "CLOSED";
  const isOpen = status === "OPEN";
  const establishmentId = establishment?.id;

  const { data: queueData, refetch } = useQueuePolling(establishmentId ?? null);
  // A loja abre sozinha quando um profissional comeca, e fecha quando o ultimo sai: a fila ao vivo traz
  // o status novo, e o selo daqui vem da loja guardada. Mudou la, rele a loja.
  const statusNaFila = queueData?.open_status;
  useEffect(() => {
    if (statusNaFila && statusNaFila !== status) relerLoja();
    // So quando a fila muda: logo depois de abrir por aqui, quem esta velha e ela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusNaFila]);
  const totalInQueue = queueData?.total_in_queue ?? 0;
  const professionals: ProfessionalWithQueue[] = queueData?.professionals ?? [];
  // Ha cliente em atendimento ou na fila? Nesse caso o fechamento TOTAL fica
  // bloqueado (o caminho e "Fechar Temporariamente" p/ nao receber novos e
  // terminar a fila). Previne o clique; o backend ainda barra por 409.
  const hasActiveWork =
    totalInQueue > 0 || professionals.some((p) => !!p.current_attendance);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    relerLoja();
    await refetch();
    setRefreshing(false);
  }, [refetch, relerLoja]);

  const STATUS_BADGE: Record<string, { label: string; action: "success" | "error" | "warning" }> = {
    OPEN: { label: "ABERTO", action: "success" },
    CLOSED: { label: "FECHADO", action: "error" },
    // "FECHADO TEMPORARIAMENTE" tinha 23 caracteres e espremia o nome da loja
    // em tres linhas. "PAUSADO" diz a mesma coisa e casa com a acao que leva a
    // esse estado ("Pausar entrada").
    TEMPORARILY_CLOSED: { label: "PAUSADO", action: "warning" },
  };
  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.CLOSED;

  const setStatus = async (newStatus: string) => {
    if (!establishment || newStatus === status) return;

    // dono-define-o-dia (DEC-487): num dia fechado, o dono da o horario de hoje antes.
    // O aviso do CPF saiu daqui: abre uma vez por dia, na abertura do app (DEC-323).
    if (newStatus === "OPEN") {
      setIsToggling(true);
      const passo = await antesDeAbrirALoja(establishment.id).finally(() => setIsToggling(false));
      if (passo === "definir") router.push("/(owner)/horario-de-hoje" as any);
      if (passo !== "seguir") {
        void medir("tentou_abrir_a_loja", { resultado: "dia_fechado" });
        return;
      }
    }

    // A validacao de "estabelecimento pronto" (>=1 profissional com >=1 servico)
    // e feita no backend (422 ESTABLISHMENT_NOT_READY). Tentamos abrir e tratamos o erro.
    setIsToggling(true);
    try {
      await updateOpenStatus(establishment.id, newStatus);
    } catch (error: any) {
      const code = error?.response?.data?.code;
      if (code === "ESTABLISHMENT_NOT_READY") {
        confirmar({
          titulo: "Estabelecimento sem profissional pronto",
          mensagem: getApiErrorMessage(error, "Para abrir, é necessário ter pelo menos um profissional com serviço cadastrado."),
          confirmar: "Adicionar profissional",
        }).then((ok) => {
          if (ok)
            router.push({
              pathname: "/(owner)/add-professional",
              params: { establishmentId: establishment.id },
            } as any);
        });
      } else if (code === "ESTABLISHMENT_NOBODY_WORKING") {
        void avisar(NINGUEM_TRABALHANDO);
      } else if (code === "ESTABLISHMENT_HOURS_REQUIRED") {
        confirmar({
          titulo: "Defina o horário de funcionamento",
          mensagem: getApiErrorMessage(error, "Defina o horário de funcionamento do estabelecimento antes de abrir."),
          confirmar: "Definir horário",
        }).then((ok) => {
          if (ok) router.push("/(owner)/establishment-hours" as any);
        });
      } else if (code === "ESTABLISHMENT_HAS_ACTIVE_ATTENDANCES") {
        // mensagem-fechar-loja-com-fila (01/12): aviso de atencao, a frase pedida e
        // o atalho para a fila (onde se conclui ou remove o cliente).
        confirmar({
          titulo: "Ainda há clientes na fila",
          mensagem: MENSAGEM_FECHAR_COM_FILA,
          confirmar: "Ver a fila",
          cancelar: "Agora não",
          tipo: "atencao",
        }).then((ok) => {
          if (ok) router.push("/(owner)/queues" as any);
        });
      } else {
        Alert.alert(
          "Erro",
          getApiErrorMessage(error, "Não foi possível atualizar o status. Tente novamente.")
        );
      }
    } finally {
      setIsToggling(false);
    }
  };

  if (!establishment) {
    return (
      <View className="flex-1 pb-6 px-4">
        <ScreenHeader title="Meu estabelecimento" />
        <View className="flex-1 items-center justify-center">
          <Text className="font-body text-vupth-textSecondary">
            Nenhum estabelecimento encontrado.
          </Text>
          <NwButton
            title="Criar estabelecimento"
            onPress={() => router.push("/(owner)/onboarding/establishment" as any)}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={rolagemRef}
          onScroll={pilula.onScroll}
          scrollEventThrottle={64}
        className="w-full bg-vupth-background"
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View className="flex-1 pb-6 px-4 bg-vupth-background">
          {/* O nome da loja E o titulo desta tela, e o status a acao do canto —
              entao viram title/subtitle/action do cabecalho, em vez de um bloco
              proprio com margem propria embaixo de um Header vazio. */}
          <ScreenHeader
            title={establishment.name}
            topo={<PerfilAtual perfil="dono" />}
            subtitle={serviceTypeLabel(establishment.service_type)}
            action={
              <View className="flex-row items-center gap-2">
              {/* Pausado fica AMBAR: e um estado que pede acao ("reabrir"), e no
                 cinza da borda sobre fundo claro a pilula sumia. */}
              <View
                className={`rounded-full px-3 py-1.5 ${
                  isOpen
                    ? "bg-vupth-green"
                    : status === "TEMPORARILY_CLOSED"
                      ? "bg-vupth-warning"
                      : "bg-vupth-trilho"
                }`}
              >
                <Text
                  className={`font-display text-f11 ${
                    isOpen
                      ? "text-vupth-onGreen"
                      : status === "TEMPORARILY_CLOSED"
                        ? "text-vupth-onAccentPeach"
                        : "text-vupth-textSecondary"
                  }`}
                >
                  {badge.label}
                </Text>
              </View>
              {/* compartilhar-no-topo (Andre, 05/10): o link da loja. */}
              <CompartilharNoTopo
                link={linkDaLoja(API_ENV, establishment.id)}
                titulo={establishment.name ?? "Minha loja"}
                mensagem={mensagemDeDivulgacao(establishment.name)}
                rotulo="Compartilhar a loja"
              />
              </View>
            }
          />
  
          <ReadinessFaixa
            completion={completion}
            targetRoute={`/(owner)/establishment-data?establishmentId=${establishmentId ?? ""}`}
            goalNoun="aparecer aos clientes"
          />

          <CarrosselDeCampanhas de="owner" />

          <FaixaCpfPendente hiddenReason={establishment.hidden_reason} />

          <AvisoLojaSemPonto endereco={establishment.address} onReler={relerLoja} />
  
          {/* Os dois numeros que o dono abre o app pra ver. A fila e o CAMINHO
              pras filas, no lugar do botão ambar "Ver Filas" que competia com
              tudo.
  
              [marca-vupth] O verde-marca e ACENTO, não cor de "clicavel". Com a
              fila VAZIA não há destaque a dar (zero e a ausencia de fila, não o
              número que importa), entao o card fica neutro e o verde sobra pra
              única ação da tela. */}
          <View className="flex-row gap-4 mt-5">
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/(owner)/queues",
                  params: { establishmentId: establishment.id },
                } as any)
              }
              className={`flex-1 p-4 rounded-card ${
                totalInQueue > 0 ? "bg-vupth-green" : "bg-vupth-surface"
              }`}
            >
              <View className="flex-row justify-between items-start">
                <Text className={`font-display text-f32 ${totalInQueue > 0 ? "text-vupth-onGreen" : "text-vupth-textPrimary"}`}>
                  {totalInQueue}
                </Text>
                <ChevronRight size={18} color={totalInQueue > 0 ? cores.onGreen : cores.textPrimary} />
              </View>
              <Text
                className={`font-body text-xs mt-1 ${
                  totalInQueue > 0 ? "text-vupth-onGreen" : "text-vupth-textSecondary"
                }`}
              >
                na fila agora
              </Text>
            </Pressable>
  
            <View className="flex-1 bg-vupth-surface p-4 rounded-card">
              <Text className="font-display text-f32 text-vupth-textPrimary">
                {queueData?.available_professionals ?? 0}
              </Text>
              <Text className="font-body text-xs text-vupth-textSecondary mt-1">
                profissionais ativos
              </Text>
            </View>
          </View>
  
          {/* Abrir e a unica acao de PESO aqui: e o que destrava o dia. Encerrar
              e pausar viraram texto discreto — não sao erros nem perigo, sao o
              fim normal do expediente (e "fechar" em vermelho fazia parecer que
              o dono estava fechando o NEGOCIO). */}
          {!isOpen ? (
            <View className="mt-5">
              <NwButton
                title={status === "TEMPORARILY_CLOSED" ? "Reabrir agora" : "Abrir estabelecimento"}
                onPress={() => setStatus("OPEN")}
                isLoading={isToggling}
              />
            </View>
          ) : (
            <View className="mt-5 flex-row justify-between items-center">
              <Pressable
                onPress={() => {
                  if (hasActiveWork) {
                    Alert.alert(
                      "Ainda tem gente na fila",
                      "Use 'Pausar entrada' para não receber novos clientes e terminar quem já está esperando."
                    );
                    return;
                  }
                  setStatus("CLOSED");
                }}
                disabled={isToggling}
              >
                <View className="flex-row items-center gap-1">
                  <Moon size={15} color={cores.textSecondary} />
                  <Text className="font-body text-sm text-vupth-textSecondary">Encerrar o dia</Text>
                </View>
              </Pressable>
  
              <Pressable onPress={() => setStatus("TEMPORARILY_CLOSED")} disabled={isToggling}>
                <View className="flex-row items-center gap-1">
                  <Pause size={15} color={cores.textSecondary} />
                  <Text className="font-body text-sm text-vupth-textSecondary">Pausar entrada</Text>
                </View>
              </Pressable>
            </View>
          )}
  
          <View className="h-px bg-vupth-border my-6" />
  
          <View className="flex-row justify-between items-center mb-3">
            <Text className="font-heading text-lg text-vupth-textPrimary">Profissionais</Text>
            {queueData && (
              <Text className="font-body text-sm text-vupth-textSecondary">
                {professionals.length} cadastrado{professionals.length !== 1 ? "s" : ""}
              </Text>
            )}
          </View>
  
          {/* Sem a fila lida (carregando ou sem rede), nao se diz que nao ha ninguem. */}
          {!queueData ? null : professionals.length === 0 ? (
            // O botao vai em OUTLINE: e acao terciaria dentro de um placeholder,
            // nao pode ter o mesmo peso do "Reabrir agora" logo acima — eram duas
            // pilulas verde-marca identicas na mesma tela.
            <View className="bg-vupth-surface px-4 pt-4 pb-6 rounded-card items-center">
              <Text className="font-body text-vupth-textSecondary text-center">
                Nenhum profissional vinculado
              </Text>
              <NwButton
                title="Adicionar profissional"
                variant="vupthOutline"
                onPress={() =>
                  router.push({
                    pathname: "/(owner)/add-professional",
                    params: { establishmentId: establishment.id },
                  } as any)
                }
                className="mt-3 h-12 px-6"
              />
            </View>
          ) : (
            <View className="gap-2">
              {professionals.map((prof) => (
                <Pressable
                  key={prof.id}
                  onPress={() =>
                    router.push({
                      pathname: "/(owner)/professional-queue",
                      params: {
                        professionalId: prof.id,
                        establishmentId: establishment.id,
                        professionalName: prof.name,
                      },
                    } as any)
                  }
                  className="bg-vupth-surface py-4 px-4 rounded-card"
                >
                  <View className="flex-row justify-between items-center">
                    <View className="flex-1">
                      <Text className="font-heading text-vupth-textPrimary">{prof.name}</Text>
                      <Text className="font-body text-xs text-vupth-textSecondary">
                        {nomeDaEspecialidade(prof.specialty) || "Sem especialidade"}
                      </Text>
                    </View>
                    <View className="items-end">
                      <View
                        className={`px-3 py-1 rounded-md ${
                          prof.queue_count > 0 ? "bg-vupth-greenTint" : "bg-vupth-background"
                        }`}
                      >
                        <Text
                          className={`font-body text-xs ${
                            prof.queue_count > 0 ? "text-vupth-onGreenTint" : "text-vupth-textSecondary"
                          }`}
                        >
                          {prof.queue_count} na fila
                        </Text>
                      </View>
                      <Text
                        className={`font-body text-xs mt-1 ${
                          prof.is_available ? "text-vupth-textPrimary" : "text-vupth-textSecondary"
                        }`}
                      >
                        {prof.is_available ? "Disponível" : "Indisponível"}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
      <PilulaVoltarAoTopo visivel={pilula.visivel} onPress={pilula.subir} />
    </View>
  );
}
