import { View, ScrollView, RefreshControl } from "react-native";
import { router } from "expo-router";
import { ScreenHeader } from "@components/ScreenHeader";
import { PerfilAtual } from "@components/PerfilAtual";
import { ListaDeEncaixes } from "@components/ListaDeEncaixes";
import { useFusoDaLoja } from "@hooks/useFusoDaLoja";
import { usePendingFitIns } from "@hooks/usePendingFitIns";

// encaixe-tela-do-profissional (PAR-8, DEC-190, mockup tela 4): Perfil → Encaixes. Com a chave
// "encaixe" desligada, a lista fica vazia (e o item nem aparece no Perfil).
export default function EncaixesScreen() {
  const { fuso } = useFusoDaLoja();
  const { todos, refetch, isFetching } = usePendingFitIns();
  return (
    <ScrollView
      className="flex-1 bg-vupth-background"
      contentContainerStyle={{ flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} />}
    >
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader title="Encaixes" onBack={() => router.navigate("/(professional)/settings" as any)} />
        <PerfilAtual perfil="profissional" trocar={false} />
        <ListaDeEncaixes
          pedidos={todos}
          fuso={fuso}
          onAbrir={(id) => router.push({ pathname: "/(professional)/encaixe", params: { id } } as any)}
        />
      </View>
    </ScrollView>
  );
}
