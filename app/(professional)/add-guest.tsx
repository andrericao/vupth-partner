import { useState, useEffect } from "react";
import { View, Text, ScrollView, Alert, KeyboardAvoidingView, Platform } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ScreenHeader } from "@components/ScreenHeader";
import { NwInput } from "@components/nw/Input";
import { NwButton } from "@components/nw/Button";
import { SeletorDeServicos } from "@components/SeletorDeServicos";
import { useProfessionalStore } from "@store/professional.store";
import { useAttendanceStore } from "@store/attendance.store";
import { getApiErrorMessage } from "@lib/api";
import { avisar } from "@lib/confirmar";

export default function AddGuestScreen() {
  const professional = useProfessionalStore((s) => s.professional);
  const myServices = useProfessionalStore((s) => s.myServices);
  const fetchMyServices = useProfessionalStore((s) => s.fetchMyServices);
  const addGuestAttendance = useAttendanceStore((s) => s.addGuestAttendance);
  const queryClient = useQueryClient();

  const [clientName, setClientName] = useState("");
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [isInvalid, setIsInvalid] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    fetchMyServices();
    // carga on-mount unica; fetchMyServices e estavel (Zustand).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleService = (serviceId: string) => {
    setSelectedServices((prev) =>
      prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId]
    );
  };

  // A tela mora numa aba escondida e nao desmonta: sem limpar, o proximo cliente
  // abria com o nome e os servicos do anterior (rodada 2026-12-26_222032, etapa 26).
  const sair = () => {
    setClientName("");
    setSelectedServices([]);
    setIsInvalid(false);
    router.back();
  };

  const handleSubmit = async () => {
    if (!clientName.trim() || selectedServices.length === 0) {
      setIsInvalid(true);
      return;
    }

    if (!professional?.id || !professional.establishment_id) {
      Alert.alert("Erro", "Profissional não vinculado a um estabelecimento.");
      return;
    }

    setIsInvalid(false);
    setIsLoading(true);

    try {
      await addGuestAttendance({
        professionalId: professional.id,
        establishmentId: professional.establishment_id,
        serviceItemIds: selectedServices,
        clientName: clientName.trim(),
      });
      // A Fila so ouvia o WS (e o refetch de 60s): com o socket atrasado, o
      // avulso nao aparecia ao voltar (bateria 09.11). Recarrega na hora.
      queryClient.invalidateQueries({
        queryKey: ["professionals-with-queue", professional.establishment_id],
      });
      // O cliente JA entrou na fila. Sem a caixa na web a tela nao fechava, e
      // o profissional adicionava de novo — cliente duplicado na fila.
      await avisar({
        titulo: "Adicionado",
        mensagem: `${clientName.trim()} entrou na fila.`,
      });
      sair();
    } catch (error: any) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível adicionar o cliente."));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1 }}
    >
    <ScrollView
      className="w-full"
      contentContainerStyle={{ flexGrow: 1 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader
          title="Adicionar cliente"
          onBack={() => router.navigate("/(professional)/queue" as any)}
        />
        <Text className="font-body text-vupth-textSecondary mt-1">
          Cliente sem cadastro no app
        </Text>

        <View className="mt-6">
          <NwInput
            label="Nome do cliente"
            placeholder="Ex: Maria"
            value={clientName}
            onChangeText={setClientName}
            error={isInvalid && !clientName.trim() ? "Nome obrigatório" : ""}
            testID="guest-name"
          />

          <SeletorDeServicos servicos={myServices} escolhidos={selectedServices} onAlternar={toggleService} />

          {isInvalid && (
            <Text className="font-body text-sm text-vupth-danger mb-2">
              Informe o nome e selecione ao menos 1 serviço.
            </Text>
          )}

          <NwButton
            title="Adicionar na Fila"
            onPress={handleSubmit}
            isLoading={isLoading}
          />

          <NwButton
            title="Cancelar"
            onPress={sair}
            variant="secondary"
            className="mt-2"
          />
        </View>
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}
