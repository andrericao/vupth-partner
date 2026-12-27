import { useCallback } from "react";
import { ScrollView } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { router } from "expo-router";
import { HorarioDeHoje } from "@components/HorarioDeHoje";
import { avisoDoDiaDefinido } from "@lib/abertura";
import { buscarHojeDaLoja, definirHojeDaLoja, type PedidoDeHoje } from "@lib/abrirHoje";
import { getApiErrorMessage } from "@lib/api";
import { avisar } from "@lib/confirmar";
import { useEstablishmentStore } from "@store/establishment.store";

// dono-define-o-dia (DEC-487): o dono dá o horário de um dia fechado, sem refeições (são de cada
// profissional). Não põe ninguém para trabalhar: a loja abre quando o primeiro começa.
export default function HorarioDeHojeDaLojaScreen() {
  // Aba escondida nao desmonta: sem isto a segunda visita abriria com os campos da primeira.
  const focado = useIsFocused();
  const loja = useEstablishmentStore((s) => s.establishment?.id ?? null);
  const fetchMine = useEstablishmentStore((s) => s.fetchMine);
  const voltar = () => router.navigate("/(owner)/dashboard" as any);
  const buscar = useCallback(() => (loja ? buscarHojeDaLoja(loja) : Promise.reject(new Error("sem loja"))), [loja]);

  const definir = async ({ horario }: PedidoDeHoje) => {
    if (!loja) return;
    let aberta: boolean;
    try {
      aberta = await definirHojeDaLoja(loja, horario);
    } catch (error) {
      throw new Error(getApiErrorMessage(error, "Não foi possível definir o horário de hoje."));
    }
    await fetchMine().catch(() => {});
    voltar();
    await avisar(avisoDoDiaDefinido(aberta));
  };

  return (
    <ScrollView
      className="w-full"
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {focado && <HorarioDeHoje daLoja buscar={buscar} onVoltar={voltar} onAbrir={definir} />}
    </ScrollView>
  );
}
