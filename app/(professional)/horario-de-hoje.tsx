import { ScrollView, Alert } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { router, useLocalSearchParams } from "expo-router";
import { HorarioDeHoje } from "@components/HorarioDeHoje";
import { aberturaEscondida } from "@hooks/useConfirmarAbertura";
import { useProfessionalsWithQueueQuery } from "@hooks/useQueuePolling";
import { corpoDeHoje, type PedidoDeHoje } from "@lib/abrirHoje";
import { getApiErrorMessage } from "@lib/api";
import { avisoDeLoja, soEuNaLoja } from "@lib/workStatus";
import { useProfessionalStore } from "@store/professional.store";

// "Abrir hoje" num dia fechado leva a esta tela (DEC-476); a abertura e uma chamada só.
export default function HorarioDeHojeScreen() {
  // Aba escondida nao desmonta: sem isto a segunda visita abriria com os campos da primeira.
  const focado = useIsFocused();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const loja = useProfessionalStore((s) => s.professional?.establishment_id ?? null);
  const meuId = useProfessionalStore((s) => s.professional?.id);
  const abrirHoje = useProfessionalStore((s) => s.abrirHoje);
  const { data, refetch } = useProfessionalsWithQueueQuery(loja);
  const voltar = () =>
    router.navigate((from === "queue-options" ? "/(professional)/queue-options" : "/(professional)/queue") as any);

  const abrir = async (pedido: PedidoDeHoje) => {
    const abertaAntes = data?.open_status === "OPEN";
    try {
      await abrirHoje(corpoDeHoje(pedido));
    } catch (error) {
      throw new Error(getApiErrorMessage(error, "Não foi possível abrir hoje."));
    }
    const nova = await refetch();
    voltar();
    // "Nao ver mais" (DEC-584) e loja de um so (DEC-602) calam este aviso, como na Fila.
    const aviso = (await aberturaEscondida())
      ? null
      : avisoDeLoja("trabalhando", abertaAntes, nova.data?.open_status === "OPEN", soEuNaLoja(data?.professionals, meuId));
    if (aviso) Alert.alert(aviso.titulo, aviso.texto);
  };

  return (
    <ScrollView
      className="w-full"
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {focado && <HorarioDeHoje onVoltar={voltar} onAbrir={abrir} />}
    </ScrollView>
  );
}
