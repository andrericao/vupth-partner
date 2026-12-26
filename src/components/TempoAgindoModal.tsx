import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ModalBase } from "@components/ModalBase";
import { NwButton } from "@components/nw/Button";
import { formatServices } from "@lib/queueCard";
import { MAIS_DEPOIS_DA_REVISAO, minutosQueFaltam, mudarTempo, PASSO_DO_TEMPO } from "@lib/deixarAgindo";
import type { AttendanceInQueue } from "@lib/types";

/** Em quem já age, altera quanto falta (DEC-548); depois de uma revisão, quanto agir a mais. */
export function TempoAgindoModal({
  atendimento,
  aoSalvar,
  aoFechar,
}: {
  atendimento: AttendanceInQueue;
  aoSalvar: (minutos: number) => void;
  aoFechar: () => void;
}) {
  const alterando = atendimento.status === "PROCESSING";
  const [minutos, setMinutos] = useState(() =>
    alterando ? mudarTempo(minutosQueFaltam(atendimento.processing?.ends_at, Date.now()) ?? 0, 0) : MAIS_DEPOIS_DA_REVISAO
  );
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
      titulo={alterando ? "Alterar o tempo" : "Deixar agindo"}
      testID="modal-tempo-agindo"
      rodape={
        <>
          <NwButton title={alterando ? "Salvar" : "Começar"} testID="tempo-agindo-salvar" onPress={() => aoSalvar(minutos)} />
          <NwButton title="Cancelar" variant="vupthGhost" onPress={aoFechar} />
        </>
      }
    >
      <Text className="font-body text-sm text-vupth-textSecondary">
        {atendimento.clientName} · {formatServices(atendimento.services ?? [])}.{" "}
        {alterando ? "Quanto ainda falta?" : "O cronômetro só lembra você; nada é finalizado sozinho."}
      </Text>
      <View className="flex-row items-center justify-center gap-6 py-2">
        {passo("−", "Menos 5 minutos", -PASSO_DO_TEMPO)}
        <Text testID="tempo-agindo-minutos" className="font-mono text-f22 text-vupth-textPrimary">
          {minutos} min
        </Text>
        {passo("+", "Mais 5 minutos", PASSO_DO_TEMPO)}
      </View>
    </ModalBase>
  );
}
