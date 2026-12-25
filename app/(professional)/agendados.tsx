import { View, Text, ScrollView, RefreshControl, Pressable, Alert } from "react-native";
import { InfoDoFuso } from "@components/InfoDoFuso";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ScreenHeader } from "@components/ScreenHeader";
import { useProfessionalStore } from "@store/professional.store";
import { buscarAgendados, agruparPorDia, horaDoAgendado, etiquetaDoAgendado, DIAS_A_FRENTE } from "@lib/agendados";
import { formatarReais } from "@lib/dinheiro";
import { NwButton } from "@components/nw/Button";
import { cancelarHorario } from "@lib/marcarHorario";
import { confirmar } from "@lib/confirmar";
import { getApiErrorMessage } from "@lib/api";

// agenda-do-profissional-partner: os agendamentos dos proximos dias, por dia.
// "Minha agenda" (agenda.tsx) segue sendo onde ele monta os horarios em que atende.
export default function AgendadosScreen() {
  const id = useProfessionalStore((s) => s.professional?.id) ?? null;
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["agendados", id],
    queryFn: () => buscarAgendados(id!),
    enabled: !!id,
    staleTime: 15_000,
  });
  const dias = agruparPorDia(data ?? []);
  const queryClient = useQueryClient();

  const cancelar = async (agendadoId: string, nome: string) => {
    const sim = await confirmar({
      titulo: "Cancelar o horário",
      mensagem: `Cancelar o horário de ${nome}?`,
      confirmar: "Cancelar o horário",
      cancelar: "Voltar",
      destrutivo: true,
    });
    if (!sim) return;
    try {
      await cancelarHorario(agendadoId);
    } catch (error) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível cancelar o horário."));
    }
    queryClient.invalidateQueries({ queryKey: ["agendados", id] });
  };

  return (
    <ScrollView
      className="w-full"
      contentContainerStyle={{ flexGrow: 1 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} />}
    >
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader
          title="Agendamentos"
          subtitle={`Os clientes marcados nos próximos ${DIAS_A_FRENTE} dias.`}
          onBack={() => router.navigate("/(professional)/settings" as any)}
        />
        <NwButton title="Marcar horário" onPress={() => router.push("/(professional)/marcar-horario" as any)} />
        {dias.length === 0 && data !== undefined && (
          <Text testID="agendados-vazio" className="font-body text-vupth-textSecondary mt-6">
            Nenhum agendamento nos próximos dias.
          </Text>
        )}
        {dias.map((d) => (
          <View key={d.dia} className="mt-5" testID="agendados-dia">
            <Text className="font-body text-f11 font-bold tracking-wider text-vupth-textSecondary">
              {d.titulo.toUpperCase()}
            </Text>
            <View className="mt-2 gap-2">
              {d.itens.map((i) => (
                <View key={i.id} testID="agendado" className="bg-vupth-surface rounded-card px-4 py-3 flex-row justify-between">
                  <View className="flex-1 pr-3">
                    <View className="flex-row items-center gap-2">
                      <Text className="font-heading text-sm text-vupth-textPrimary shrink">
                        {horaDoAgendado(i)} · {i.clientName}
                      </Text>
                      <InfoDoFuso instante={i.scheduledTime} fuso={i.time_zone} />
                    </View>
                    <Text className="font-body text-xs text-vupth-textSecondary mt-0.5">
                      {(i.services ?? []).map((s) => s.customName).filter(Boolean).join(", ")}
                    </Text>
                    {!!i.client_phone && (
                      <Text className="font-body text-xs text-vupth-textSecondary mt-0.5">{i.client_phone}</Text>
                    )}
                    {i.booked_by_professional && (
                      <Pressable
                        testID="agendado-cancelar"
                        accessibilityRole="button"
                        accessibilityLabel={`Cancelar o horário de ${i.clientName}`}
                        hitSlop={8}
                        onPress={() => cancelar(i.id, i.clientName)}
                        className="self-start mt-2"
                      >
                        <Text className="font-body text-xs text-vupth-danger">Cancelar horário</Text>
                      </Pressable>
                    )}
                    {etiquetaDoAgendado(i) && (
                      <View testID="agendado-adiantado" className="self-start mt-1 rounded-full bg-vupth-greenTint px-2 py-0.5">
                        <Text className="font-body text-xs text-vupth-onGreenTint">{etiquetaDoAgendado(i)}</Text>
                      </View>
                    )}
                  </View>
                  <Text className="font-heading text-sm text-vupth-textPrimary">{formatarReais(i.totalValue)}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
