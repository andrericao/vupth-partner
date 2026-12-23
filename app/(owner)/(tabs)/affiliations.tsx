import { useState, useCallback, useRef } from "react";
import { View, Text, ScrollView, Alert, RefreshControl } from "react-native";
import { SkeletonList } from "@components/Skeleton";
import { useLocalSearchParams, useFocusEffect, router } from "expo-router";
import { ScreenHeader } from "@components/ScreenHeader";
import { NwButton } from "@components/nw/Button";
import { api, getApiErrorMessage } from "@lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { chaveDosVinculos } from "@hooks/useSolicitacoesDeVinculo";
import { historicoDeVinculos, diaDoVinculo } from "@lib/vinculos";

type Affiliation = {
  id: string;
  professionalId: string;
  professionalName: string;
  establishmentId: string;
  establishmentName: string;
  type: "REQUEST" | "INVITATION";
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED";
  createdAt: string;
  /** Quando foi aceito/recusado/cancelado (BAK 7e3e21b); nulo no PENDING. */
  resolvedAt?: string | null;
};

export default function OwnerAffiliationsScreen() {
  const { establishmentId } = useLocalSearchParams<{ establishmentId: string }>();
  // solicitacoes-da-outra-loja: a lista guarda de qual loja ela e. Trocou de loja, a da outra some na
  // hora (os botoes dela tambem). `lista` nula = nao carregou, que nao e o mesmo que nao ter pedido.
  const [carga, setCarga] = useState<{ loja: string; lista: Affiliation[] | null } | null>(null);
  const lojaNaTela = useRef<string | undefined>(undefined);
  const daLoja = carga && carga.loja === establishmentId ? carga : null;
  const affiliations = daLoja?.lista ?? [];
  const isLoading = !daLoja;
  const falhou = daLoja?.lista === null;
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const fetchAffiliations = useCallback(async () => {
    if (!establishmentId) return;
    try {
      // ?status=ALL (historico-de-vinculo, BAK 7e3e21b): sem ele a API so
      // manda os PENDING e o historico nunca aparece.
      const { data } = await api.get(
        `/establishment/${establishmentId}/affiliations`,
        { params: { status: "ALL" } }
      );
      // O badge do Menu le a mesma lista, guardada por loja.
      queryClient.setQueryData(chaveDosVinculos(establishmentId), data);
      // A resposta atrasada da loja anterior nao troca a lista desta.
      if (lojaNaTela.current === establishmentId) setCarga({ loja: establishmentId, lista: data });
    } catch (error: any) {
      if (lojaNaTela.current !== establishmentId) return;
      // Falhou ao reler: fica o que ja estava na tela.
      setCarga((c) => (c?.loja === establishmentId && c.lista ? c : { loja: establishmentId, lista: null }));
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível carregar as solicitações."));
    }
  }, [establishmentId, queryClient]);

  // A tela e uma aba escondida: fica montada depois da primeira visita. Rele a
  // cada vez que ganha o foco — senao um pedido novo nao aparece ao voltar.
  useFocusEffect(
    useCallback(() => {
      lojaNaTela.current = establishmentId;
      fetchAffiliations();
    }, [fetchAffiliations, establishmentId])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchAffiliations();
    setRefreshing(false);
  }, [fetchAffiliations]);

  const handleAccept = async (affiliation: Affiliation) => {
    setActionLoading(affiliation.id);
    try {
      await api.patch(`/affiliations/${affiliation.id}/accept`);
      Alert.alert("Aceito", `${affiliation.professionalName} foi vinculado ao estabelecimento.`);
      await fetchAffiliations();
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Erro ao aceitar."));
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (affiliation: Affiliation) => {
    setActionLoading(affiliation.id);
    try {
      await api.patch(`/affiliations/${affiliation.id}/reject`);
      await fetchAffiliations();
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Erro ao rejeitar."));
    } finally {
      setActionLoading(null);
    }
  };

  const pending = affiliations.filter((a) => a.status === "PENDING");
  const resolved = historicoDeVinculos(affiliations);

  return (
    <ScrollView
      className="w-full"
      contentContainerStyle={{ flexGrow: 1 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader
          title="Solicitações"
          subtitle="Profissionais que pediram para se vincular ao seu estabelecimento."
          onBack={() => router.navigate("/(owner)/menu" as any)}
        />

        {isLoading && (
          <View className="mt-6">
            <SkeletonList count={3} />
          </View>
        )}

        {falhou && (
          <Text className="font-body text-sm text-vupth-textSecondary text-center mt-12">
            Não foi possível carregar as solicitações. Puxe a tela para tentar de novo.
          </Text>
        )}

        {!isLoading && !falhou && pending.length === 0 && resolved.length === 0 && (
          <View className="items-center mt-12">
            <Text className="font-body text-vupth-textSecondary text-center">
              Nenhuma solicitação recebida ainda.
            </Text>
            <Text className="font-body text-sm text-vupth-textSecondary text-center mt-2">
              Profissionais podem buscar seu estabelecimento pelo nome e solicitar vinculação.
            </Text>
          </View>
        )}

        {pending.length > 0 && (
          <View className="mb-4">
            <Text className="font-heading text-vupth-textSecondary mb-2">
              Pendentes ({pending.length})
            </Text>
            {pending.map((aff) => (
              /* A borda âmbar é o que separa o pendente do histórico: pede ação. */
              <View
                key={aff.id}
                className="bg-vupth-surface p-4 rounded-md border border-vupth-warning mb-2"
              >
                <Text className="font-heading text-vupth-textPrimary">{aff.professionalName}</Text>
                <Text className="font-body text-xs text-vupth-textSecondary mt-1">
                  {aff.type === "REQUEST" ? "Solicitou vinculação" : "Convite enviado"}
                </Text>
                <View className="flex-row gap-2 mt-3">
                  <NwButton
                    title="Aceitar"
                    onPress={() => handleAccept(aff)}
                    isLoading={actionLoading === aff.id}
                    className="flex-1 h-9 mt-0"
                  />
                  <NwButton
                    title="Rejeitar"
                    onPress={() => handleReject(aff)}
                    isLoading={actionLoading === aff.id}
                    variant="danger"
                    className="flex-1 h-9 mt-0"
                  />
                </View>
              </View>
            ))}
          </View>
        )}

        {resolved.length > 0 && (
          <View>
            <Text className="font-heading text-vupth-textSecondary mb-2">Histórico</Text>
            {resolved.map((aff) => (
              <View
                key={aff.id}
                className="flex-row items-center justify-between py-3 px-4 bg-vupth-surface rounded-card mb-2"
              >
                <View className="flex-1">
                  <Text className="font-body text-vupth-textPrimary">{aff.professionalName}</Text>
                  {!!diaDoVinculo(aff.resolvedAt) && (
                    <Text className="font-body text-xs text-vupth-textSecondary">
                      em {diaDoVinculo(aff.resolvedAt)}
                    </Text>
                  )}
                </View>
                <View
                  className={`px-3 py-1 rounded-md ${
                    aff.status === "ACCEPTED" ? "bg-vupth-greenTint" : "bg-vupth-dangerTint"
                  }`}
                >
                  <Text
                    className={`font-body text-xs ${
                      aff.status === "ACCEPTED" ? "text-vupth-onGreenTint" : "text-vupth-danger"
                    }`}
                  >
                    {aff.status === "ACCEPTED"
                      ? "Aceito"
                      : aff.status === "REJECTED"
                        ? "Rejeitado"
                        : "Cancelado"}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}
