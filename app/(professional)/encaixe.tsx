import { View, ScrollView, Text, RefreshControl } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ScreenHeader } from "@components/ScreenHeader";
import { PerfilAtual } from "@components/PerfilAtual";
import { PedidoDeEncaixeTela } from "@components/PedidoDeEncaixeTela";
import { EstadoVazio } from "@components/EstadoVazio";
import { buscarEncaixe, type PedidoDeEncaixe } from "@lib/fitIn";
import { useFusoDaLoja } from "@hooks/useFusoDaLoja";
import { useAbrirParaAtender } from "@hooks/useAbrirParaAtender";
import { CHAVE_DO_ENCAIXE, useRecurso } from "@lib/recursos";
import { releDepoisDeDecidir } from "@lib/cutRequests";
import { useProfessionalStore } from "@store/professional.store";

// encaixe-tela-do-profissional (PAR-8, DEC-190, mockup tela 2): o pedido de encaixe aberto pelo
// aviso da Fila, pela lista Encaixes ou pelo push FIT_IN_REQUESTED/FIT_IN_COUNTERED. Com a chave
// "encaixe" desligada, nada aparece.
export default function EncaixeScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const ligado = useRecurso(CHAVE_DO_ENCAIXE);
  const queryClient = useQueryClient();
  const { fuso } = useFusoDaLoja();
  const { data: pedido, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["fit-in-request", id],
    queryFn: () => buscarEncaixe(id as string),
    enabled: ligado && !!id,
  });

  const fetchMe = useProfessionalStore((s) => s.fetchMe);

  const abertura = useAbrirParaAtender();
  const respondeu = async (p: PedidoDeEncaixe) => {
    queryClient.invalidateQueries({ queryKey: ["fit-in-requests"] });
    queryClient.invalidateQueries({ queryKey: ["fit-in-request", p.id] });
    // aceito: o cliente entra na fila; a Fila rele (como no pedido de corte)
    let foiAoHorario = false;
    if (p.status === "ACCEPTED") {
      await releDepoisDeDecidir(true, {
        releStatus: fetchMe,
        statusAtual: () => useProfessionalStore.getState().professional?.work_status,
        ficarTrabalhando: async () => {
          foiAoHorario = await abertura.abrir();
        },
        invalidar: (chave) => queryClient.invalidateQueries({ queryKey: chave }),
      });
    }
    if (!foiAoHorario) router.navigate("/(professional)/encaixes" as any);
  };

  // So o 404 diz que o pedido nao existe; sem rede, nao se sabe.
  const falhou = !pedido && !!error && (error as { response?: { status?: number } }).response?.status !== 404;
  const aberto = pedido && (pedido.status === "PENDING" || (pedido.status === "COUNTERED" && pedido.lastOfferBy === "CLIENT"));

  return (
    <ScrollView className="flex-1 bg-vupth-background" contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} />}>
      {abertura.modal}
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader title="Pedido de encaixe" topo={<PerfilAtual perfil="profissional" />} onBack={() => router.navigate("/(professional)/queue" as any)} />
        {ligado && falhou ? (
          <Text testID="encaixe-nao-carregou" className="font-body text-sm text-vupth-textSecondary text-center mt-6">
            Não foi possível carregar o pedido. Puxe a tela para tentar de novo.
          </Text>
        ) : !ligado || (!isLoading && !pedido) ? (
          <EstadoVazio doodle="tempo" titulo="Pedido não encontrado" texto="Ele pode ter sido respondido ou cancelado." className="mt-4" />
        ) : pedido && !aberto ? (
          <Text testID="encaixe-ja-respondido" className="font-body text-sm text-vupth-textSecondary mt-2">
            Este pedido já foi respondido. Veja em Encaixes.
          </Text>
        ) : pedido ? (
          <PedidoDeEncaixeTela pedido={pedido} antesDeAceitar={abertura.podeAceitar} aoResponder={respondeu} fuso={fuso} />
        ) : null}
      </View>
    </ScrollView>
  );
}
