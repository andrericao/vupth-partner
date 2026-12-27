import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { NwInput } from "@components/nw/Input";
import { NwButton } from "@components/nw/Button";
import { ModalBase } from "@components/ModalBase";
import { useTema } from "@hooks/useTema";
import { mascaraMinutos } from "@lib/tempoDoServico";
import { faltaNosTempos, resumoDosTempos, type Tempos } from "@lib/tempoAgindo";

type Props = {
  tempos: Tempos;
  onMudar: (tempos: Tempos) => void;
  /** Chave `deixar_agindo` do Painel. Desligada: só o tempo do serviço, como sempre foi. */
  podeDeixarAgindo: boolean;
  /** "service" no cadastro, "edit-service" na edição. */
  prefixo: string;
};

const PERGUNTA = "Precisa de tempo para ação?";

/** O tempo do serviço; com a chave ligada, um só ou aplicação + agindo + acabamento (DEC-555 e 556). */
export function TemposDoServico({ tempos, onMudar, podeDeixarAgindo, prefixo }: Props) {
  const { interruptor } = useTema();
  const [explicando, setExplicando] = useState(false);
  const campo = (chave: "total" | "aplicacao" | "agindo" | "acabamento", rotulo: string, testID: string, exemplo: string) => (
    <NwInput
      label={rotulo}
      placeholder={exemplo}
      value={tempos[chave]}
      onChangeText={(t) => onMudar({ ...tempos, [chave]: mascaraMinutos(t) })}
      keyboardType="number-pad"
      testID={testID}
    />
  );
  const total = campo("total", "Tempo do serviço (min)", `${prefixo}-minutes`, "30");
  if (!podeDeixarAgindo) return total;

  const falta = faltaNosTempos(tempos);
  const resumo = resumoDosTempos(tempos);
  return (
    <View className="mb-3">
      <View className="flex-row items-center mb-3">
        <Text className="font-body text-sm font-semibold text-vupth-textPrimary flex-shrink">{PERGUNTA}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="O que é tempo para ação"
          testID={`${prefixo}-info-do-tempo`}
          onPress={() => setExplicando(true)}
          className="min-w-12 min-h-12 items-center justify-center active:opacity-70"
        >
          <View className="min-w-6 min-h-6 rounded-full border border-vupth-textPrimary items-center justify-center">
            <Text className="font-heading text-xs text-vupth-textPrimary">i</Text>
          </View>
        </Pressable>
        <View className="flex-1 items-end">
          <Switch
            accessibilityRole="switch"
            accessibilityLabel={PERGUNTA}
            testID={`${prefixo}-tem-agindo`}
            value={tempos.temAgindo}
            onValueChange={(temAgindo) => onMudar({ ...tempos, temAgindo })}
            {...interruptor}
          />
        </View>
      </View>
      {tempos.temAgindo ? (
        <View className="flex-row gap-3">
          <View className="flex-1">{campo("aplicacao", "Aplicação", `${prefixo}-aplicacao`, "15")}</View>
          <View className="flex-1">{campo("agindo", "Agindo", `${prefixo}-agindo`, "30")}</View>
          <View className="flex-1">{campo("acabamento", "Acabamento", `${prefixo}-acabamento`, "15")}</View>
        </View>
      ) : (
        total
      )}
      {!!resumo && (
        <Text testID={`${prefixo}-resumo-do-tempo`} className="font-body text-xs text-vupth-textSecondary">
          {resumo}
        </Text>
      )}
      {!!falta && (
        <Text accessibilityRole="alert" className="font-body text-xs text-vupth-danger">
          {falta}
        </Text>
      )}
      <ModalBase
        visible={explicando}
        aoFechar={() => setExplicando(false)}
        titulo="Tempo para ação"
        testID="modal-tempo-para-acao"
        rodape={<NwButton title="Entendi" onPress={() => setExplicando(false)} />}
      >
        <Text className="font-body text-sm text-vupth-textSecondary">
          Tempo para ação é o período em que o produto age sozinho no cliente. Enquanto ele age, você pode atender
          outro cliente. Exemplos: pintura, relaxamento, luzes.
        </Text>
      </ModalBase>
    </View>
  );
}
