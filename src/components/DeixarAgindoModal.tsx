import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ModalBase } from "@components/ModalBase";
import { NwButton } from "@components/nw/Button";
import { formatServices } from "@lib/queueCard";
import { mudarTempo, PASSO_DO_TEMPO, tempoSugerido } from "@lib/deixarAgindo";
import type { AttendanceInQueue } from "@lib/types";

/** "Deixar agindo": sugere o tempo do serviço; dá para pôr mais ou menos (mockup aprovado, DEC-542). */
export function DeixarAgindoModal({
  atendimento,
  aoComecar,
  aoFechar,
}: {
  atendimento: AttendanceInQueue;
  aoComecar: (minutos: number) => void;
  aoFechar: () => void;
}) {
  const [minutos, setMinutos] = useState(() => tempoSugerido(atendimento));
  const passo = (sinal: "−" | "+", nome: string, delta: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nome}
      onPress={() => setMinutos((m) => mudarTempo(m, delta))}
      className="w-12 h-12 rounded-full items-center justify-center bg-vupth-sobrePainel active:opacity-70"
    >
      <Text className="font-heading text-xl text-vupth-textPrimary">{sinal}</Text>
    </Pressable>
  );

  return (
    <ModalBase
      visible
      aoFechar={aoFechar}
      titulo="Deixar agindo"
      testID="modal-deixar-agindo"
      rodape={
        <>
          <NwButton title="Começar" testID="deixar-agindo-comecar" onPress={() => aoComecar(minutos)} />
          <NwButton title="Cancelar" variant="vupthGhost" onPress={aoFechar} />
        </>
      }
    >
      <Text className="font-body text-sm text-vupth-textSecondary">
        {atendimento.clientName} · {formatServices(atendimento.services ?? [])}. O cronômetro só lembra você; nada é
        finalizado sozinho.
      </Text>
      <View className="flex-row items-center justify-center gap-6 py-2">
        {passo("−", "Menos 5 minutos", -PASSO_DO_TEMPO)}
        <Text testID="deixar-agindo-minutos" className="font-mono text-f22 text-vupth-textPrimary">
          {minutos} min
        </Text>
        {passo("+", "Mais 5 minutos", PASSO_DO_TEMPO)}
      </View>
    </ModalBase>
  );
}
