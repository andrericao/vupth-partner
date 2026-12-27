import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, Alert, KeyboardAvoidingView, Platform } from "react-native";
import { InfoDoFuso } from "@components/InfoDoFuso";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ScreenHeader } from "@components/ScreenHeader";
import { NwInput } from "@components/nw/Input";
import { NwButton } from "@components/nw/Button";
import { SeletorDeServicos } from "@components/SeletorDeServicos";
import { useFusoDaLoja } from "@hooks/useFusoDaLoja";
import { useProfessionalStore } from "@store/professional.store";
import { getApiErrorMessage } from "@lib/api";
import { avisar, confirmar } from "@lib/confirmar";
import { maskPhone } from "@lib/masks";
import { horaComFuso } from "@lib/fusoDaLoja";
import { maskTime } from "@lib/time";
import {
  maskDiaMes,
  montarHorario,
  marcarHorario,
  buscarClientesConhecidos,
  sugestoes,
  conflitosDoErro,
  textoDoConflito,
  type Marcacao,
  TOLERANCIAS,
  TOLERANCIA_PADRAO,
} from "@lib/marcarHorario";

// agenda-pelo-profissional (DEC-299): marcar um horario para um cliente, com ou
// sem app. O horario e garantido; conflito avisa e o profissional decide.
export default function MarcarHorarioScreen() {
  const myServices = useProfessionalStore((s) => s.myServices);
  const fetchMyServices = useProfessionalStore((s) => s.fetchMyServices);
  const queryClient = useQueryClient();
  const { fuso, pronto, outraHora } = useFusoDaLoja();
  const { data: conhecidos } = useQuery({ queryKey: ["clientes-conhecidos"], queryFn: buscarClientesConhecidos });

  const [nome, setNome] = useState("");
  const [clientId, setClientId] = useState<string | null>(null);
  const [telefone, setTelefone] = useState("");
  const [servicos, setServicos] = useState<string[]>([]);
  const [dia, setDia] = useState("");
  const [hora, setHora] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [tolerancia, setTolerancia] = useState<number>(TOLERANCIA_PADRAO);

  useEffect(() => {
    fetchMyServices();
    // carga on-mount unica; fetchMyServices e estavel (Zustand).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const alternar = (id: string) =>
    setServicos((atual) => (atual.includes(id) ? atual.filter((s) => s !== id) : [...atual, id]));

  const limpar = () => {
    setNome("");
    setClientId(null);
    setTelefone("");
    setServicos([]);
    setHora("");
  };

  /** Envia; no conflito, pergunta e reenvia. false = o profissional desistiu. */
  const enviar = async (marcacao: Marcacao): Promise<boolean> => {
    try {
      await marcarHorario(marcacao);
      return true;
    } catch (error) {
      const conflitos = conflitosDoErro(error);
      if (!conflitos || marcacao.confirmarConflito) throw error;
      const sim = await confirmar({
        titulo: "Conflito na agenda",
        mensagem: textoDoConflito(conflitos, fuso),
        confirmar: "Marcar assim mesmo",
        cancelar: "Voltar",
      });
      return sim ? enviar({ ...marcacao, confirmarConflito: true }) : false;
    }
  };

  const salvar = async (outro: boolean) => {
    if (!nome.trim() || servicos.length === 0) {
      setErro("Informe o nome e selecione ao menos 1 serviço.");
      return;
    }
    if (!pronto) {
      setErro("Ainda lendo os dados da loja. Tente de novo em instantes.");
      return;
    }
    const quando = montarHorario(dia, hora, new Date(), fuso);
    if ("erro" in quando) {
      setErro(quando.erro);
      return;
    }
    setErro("");
    setSalvando(true);
    try {
      const marcou = await enviar({ clientId, nome, telefone, serviceItemIds: servicos, desiredTime: quando.iso, toleranciaMin: tolerancia });
      if (!marcou) return;
      queryClient.invalidateQueries({ queryKey: ["agendados"] });
      queryClient.invalidateQueries({ queryKey: ["clientes-conhecidos"] });
      await avisar({ titulo: "Horário marcado", mensagem: `${nome.trim()}, ${dia} às ${horaComFuso(quando.iso, fuso)}.` });
      // A tela nao desmonta (aba escondida): sem limpar, a proxima marcacao abria com a anterior.
      limpar();
      if (outro) return;
      setDia("");
      setTolerancia(TOLERANCIA_PADRAO);
      router.navigate("/(professional)/agendados" as any);
    } catch (error) {
      Alert.alert("Erro", getApiErrorMessage(error, "Não foi possível marcar o horário."));
    } finally {
      setSalvando(false);
    }
  };

  const nomes = clientId ? [] : sugestoes(conhecidos ?? [], nome);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView
        className="w-full"
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-1 pb-12 px-4">
          <ScreenHeader title="Marcar horário" onBack={() => router.navigate("/(professional)/agendados" as any)} />

          <View className="mt-6">
            <NwInput
              label="Nome do cliente"
              placeholder="Ex: Maria"
              value={nome}
              onChangeText={(t) => {
                setNome(t);
                setClientId(null);
              }}
              testID="marcar-nome"
            />
            {nomes.length > 0 && (
              <View className="flex-row flex-wrap gap-2 mb-3">
                {nomes.map((c) => (
                  <Pressable
                    key={c.clientId ?? c.nome}
                    testID="marcar-sugestao"
                    accessibilityRole="button"
                    onPress={() => {
                      setNome(c.nome);
                      setClientId(c.clientId);
                      setTelefone(c.telefone ?? "");
                    }}
                    className="rounded-full border border-vupth-border bg-vupth-surface px-3 py-2"
                  >
                    <Text className="font-body text-xs text-vupth-textPrimary">
                      {c.nome}
                      {c.clientId ? " · tem o app" : ""}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {!clientId && (
              <NwInput
                label="Telefone (opcional)"
                placeholder="(11) 91234-5678"
                keyboardType="phone-pad"
                value={telefone}
                onChangeText={(t) => setTelefone(maskPhone(t))}
                testID="marcar-telefone"
              />
            )}
            <NwInput
              label="Dia (DD/MM)"
              placeholder="DD/MM"
              keyboardType="number-pad"
              value={dia}
              onChangeText={(t) => setDia(maskDiaMes(t))}
              testID="marcar-dia"
            />
            <View className="flex-row items-center justify-end">
              <InfoDoFuso fuso={fuso} />
            </View>
            <NwInput
              label={outraHora ? "Hora da loja (HH:MM)" : "Hora (HH:MM)"}
              placeholder="HH:MM"
              keyboardType="number-pad"
              value={hora}
              onChangeText={(t) => setHora(maskTime(t))}
              testID="marcar-hora"
            />

            {/* DEC-313: quem e da fila so passa na frente se o agendado ainda comecar ate hora + tolerancia. */}
            <Text className="font-body text-vupth-textSecondary mb-1">Tolerância de atraso</Text>
            <View className="flex-row flex-wrap gap-2 mb-1">
              {TOLERANCIAS.map((t) => (
                <Pressable
                  key={t}
                  testID={`marcar-tolerancia-${t}`}
                  onPress={() => setTolerancia(t)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: tolerancia === t }}
                  className={`py-2 px-4 rounded-full active:opacity-70 ${tolerancia === t ? "bg-vupth-selecionado" : "bg-vupth-surface"}`}
                >
                  <Text
                    className={`font-body text-sm ${tolerancia === t ? "text-vupth-onSelecionado" : "text-vupth-textSecondary"}`}
                  >
                    {t === 0 ? "Sem tolerância" : `${t} min`}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text className="font-body text-xs text-vupth-textSecondary mb-4">
              Até quanto tempo depois da hora a fila espera este cliente.
            </Text>

            <SeletorDeServicos servicos={myServices} escolhidos={servicos} onAlternar={alternar} />

            {!!erro && (
              <Text testID="marcar-erro" className="font-body text-sm text-vupth-danger mb-2">
                {erro}
              </Text>
            )}

            <NwButton title="Marcar" onPress={() => salvar(false)} isLoading={salvando} />
            <NwButton
              title="Salvar e adicionar outro"
              onPress={() => salvar(true)}
              variant="secondary"
              className="mt-2"
              isLoading={salvando}
            />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
