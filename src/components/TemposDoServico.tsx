import { View, Text } from "react-native";
import { NwInput } from "@components/nw/Input";
import { LinhaComInterruptor } from "@components/LinhaComInterruptor";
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

/** O tempo do serviço; com a chave ligada, um só ou aplicação + agindo (mockup-deixar-agindo). */
export function TemposDoServico({ tempos, onMudar, podeDeixarAgindo, prefixo }: Props) {
  const campo = (chave: "total" | "aplicacao" | "agindo", rotulo: string, testID: string, exemplo: string) => (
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
      <View className="mb-3">
        <LinhaComInterruptor
          rotulo="Tem tempo agindo"
          descricao="O produto age sozinho e você atende outro cliente."
          ligado={tempos.temAgindo}
          onMudar={(temAgindo) => onMudar({ ...tempos, temAgindo })}
          testID={`${prefixo}-tem-agindo`}
        />
      </View>
      {tempos.temAgindo ? (
        <View className="flex-row gap-3">
          <View className="flex-1">{campo("aplicacao", "Aplicação (min)", `${prefixo}-aplicacao`, "15")}</View>
          <View className="flex-1">{campo("agindo", "Agindo (min)", `${prefixo}-agindo`, "45")}</View>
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
    </View>
  );
}
