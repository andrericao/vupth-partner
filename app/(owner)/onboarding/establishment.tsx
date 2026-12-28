import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import {
  View,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { ScreenHeader } from "@components/ScreenHeader";
import { NwInput } from "@components/nw/Input";
import { NOME_MAX } from "@lib/limitesDeTexto";
import { SelectService } from "@components/SelectService";
import { NwButton } from "@components/nw/Button";
import { useEstablishmentStore } from "@store/establishment.store";
import { useAuthStore } from "@store/auth.store";
import { getApiErrorMessage } from "@lib/api";
import { useProfessionalStore } from "@store/professional.store";
import { avisouSairAntes, podeCriarLoja } from "@lib/sairAntesDeCriar";
import { voltaDoCadastroDaLoja } from "@lib/lojaPropria";
import { SaidasSemLoja } from "@components/SaidasSemLoja";

export default function EstablishmentScreen() {
  // from=professional: o profissional abrindo a propria loja pelo Perfil (S23).
  const { from } = useLocalSearchParams<{ from?: string }>();
  // Quem ja e profissional ja disse o nome: o campo vem preenchido.
  const nomeDoProfissional = useProfessionalStore((s) => s.professional?.name);
  const [ownerName, setOwnerName] = useState(nomeDoProfissional ?? "");
  const [name, setName] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [isInvalid, setIsInvalid] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const quickCreate = useEstablishmentStore((s) => s.quickCreate);
  const refreshToken = useAuthStore((s) => s.refreshToken);

  const irParaVinculo = () => router.push("/(professional)/settings-vinculo" as any);

  const handleSubmit = async () => {
    if (!ownerName.trim() || !name.trim() || !serviceType) {
      setIsInvalid(true);
      return;
    }

    setIsInvalid(false);
    setIsLoading(true);

    try {
      // DEC-513: quem atende em loja de outra pessoa sai dela primeiro.
      if (!(await podeCriarLoja(irParaVinculo))) return;
      await quickCreate(name.trim(), serviceType);
      // A loja ja existe: falha daqui em diante nao pode virar "nao foi possivel criar" (ele criaria outra).
      await SecureStore.setItemAsync("vupth_owner_name", ownerName.trim()).catch(() => undefined);
      await refreshToken().catch(() => undefined);

      const establishment = useEstablishmentStore.getState().establishment;
      router.replace({
        pathname: "/(owner)/onboarding/also-professional",
        params: {
          establishmentId: establishment?.id ?? "",
          ownerName: ownerName.trim(),
        },
      } as any);
    } catch (error: any) {
      if (await avisouSairAntes(error, irParaVinculo)) return;
      const code = error?.response?.data?.code;
      if (code === "VALIDATION_ERROR") {
        const msg = Object.values(error.response.data.fieldErrors ?? {}).join("\n");
        Alert.alert("Erro de validação", msg || "Confira os dados da loja.");
      } else {
        Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível criar o estabelecimento. Tente novamente."));
      }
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
            title="Dados da loja"
            subtitle="É assim que os clientes vão te encontrar."
            onBack={() => router.navigate(voltaDoCadastroDaLoja(from) as any)}
          />

          <View className="flex-1 w-full">

            <NwInput
              label="Seu nome"
              placeholder="Ex: João Silva"
              value={ownerName}
              onChangeText={setOwnerName}
              maxLength={NOME_MAX}
              error={isInvalid && !ownerName.trim() ? "Nome obrigatório" : ""}
            />

            <NwInput
              label="Nome da Loja"
              placeholder="Rei do Corte LTDA"
              value={name}
              onChangeText={setName}
              maxLength={NOME_MAX}
              error={isInvalid && !name.trim() ? "Nome obrigatório" : ""}
            />

            <SelectService
              value={serviceType}
              onValueChange={setServiceType}
              error={isInvalid && !serviceType ? "Escolha o tipo de loja" : ""}
            />

            <NwButton
              title="Criar estabelecimento"
              onPress={handleSubmit}
              isLoading={isLoading}
            />

            {/* sem-loja-tela-de-saida (DEC-173): quem esta sem loja (nao veio do Perfil de quem ja atende)
                tambem pode entrar em outra loja, ver os dados pessoais (Excluir conta) ou sair. */}
            {from !== "professional" && <SaidasSemLoja />}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
