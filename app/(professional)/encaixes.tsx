import { View, ScrollView, RefreshControl, Text } from "react-native";
import { router } from "expo-router";
import { ScreenHeader } from "@components/ScreenHeader";
import { PerfilAtual } from "@components/PerfilAtual";
import { ListaDeEncaixes } from "@components/ListaDeEncaixes";
import { SkeletonList } from "@components/Skeleton";
import { useFusoDaLoja } from "@hooks/useFusoDaLoja";
import { usePendingFitIns } from "@hooks/usePendingFitIns";

// encaixe-tela-do-profissional (PAR-8, DEC-190, mockup tela 4): Perfil → Encaixes. Com a chave
// "encaixe" desligada, a lista fica vazia (e o item nem aparece no Perfil).
export default function EncaixesScreen() {
  const { fuso } = useFusoDaLoja();
  const { todos, refetch, isFetching, falhou, carregando } = usePendingFitIns();
  return (
    <ScrollView
      className="flex-1 bg-vupth-background"
      contentContainerStyle={{ flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} />}
    >
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader title="Encaixes" topo={<PerfilAtual perfil="profissional" />} onBack={() => router.navigate("/(professional)/settings" as any)} />
        {carregando ? (
          <SkeletonList count={2} />
        ) : falhou ? (
          <Text testID="encaixes-erro" className="font-body text-sm text-vupth-textSecondary text-center mt-6">
            Não foi possível carregar os encaixes. Puxe a tela para tentar de novo.
          </Text>
        ) : (
          <ListaDeEncaixes
            pedidos={todos}
            fuso={fuso}
            onAbrir={(id) => router.push({ pathname: "/(professional)/encaixe", params: { id } } as any)}
          />
        )}
      </View>
    </ScrollView>
  );
}
