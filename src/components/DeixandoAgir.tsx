import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { NwButton } from "@components/nw/Button";
import { Titulo } from "@components/Titulo";
import { useElapsedTime } from "@hooks/useElapsedTime";
import { formatServices } from "@lib/queueCard";
import { formatarReais } from "@lib/dinheiro";
import { minutosQueFaltam, textoDasRevisoes, textoDoTempo } from "@lib/deixarAgindo";
import type { AttendanceInQueue } from "@lib/types";

const ATUALIZA_A_CADA = 5_000;

/** Quem está com o produto agindo, na ordem do servidor: quem termina primeiro em cima. */
export function DeixandoAgir({
  lista,
  aoRevisar,
  aoFinalizar,
  aoCompletar,
}: {
  lista: AttendanceInQueue[];
  aoRevisar: (a: AttendanceInQueue) => void;
  aoFinalizar: (a: AttendanceInQueue) => void;
  /** O tempo chegou a zero com a tela aberta: só um lembrete. */
  aoCompletar: (a: AttendanceInQueue) => void;
}) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), ATUALIZA_A_CADA);
    return () => clearInterval(t);
  }, []);

  // Só avisa quem passou de "faltam" para "completo" aqui; quem já chegou completo não avisa.
  const faltavam = useRef(new Map<string, number>());
  useEffect(() => {
    const novo = new Map<string, number>();
    for (const a of lista) {
      const faltam = minutosQueFaltam(a.processing?.ends_at, agora);
      if (faltam == null) continue;
      novo.set(a.id, faltam);
      if (faltam <= 0 && (faltavam.current.get(a.id) ?? 0) > 0) aoCompletar(a);
    }
    faltavam.current = novo;
  }, [lista, agora, aoCompletar]);

  if (lista.length === 0) return null;
  return (
    <View className="mt-4" testID="deixando-agir">
      <Titulo nivel={2}>{`Deixando agir (${lista.length})`}</Titulo>
      <View className="mt-2 gap-2">
        {lista.map((a) => {
          const faltam = minutosQueFaltam(a.processing?.ends_at, agora);
          return (
            <View key={a.id} testID={`agindo-${a.id}`} className="bg-vupth-surface p-4 rounded-card">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="flex-1 font-heading text-vupth-textPrimary">{a.clientName}</Text>
                <Text
                  testID={`agindo-tempo-${a.id}`}
                  className={`font-mono text-sm ${
                    faltam != null && faltam <= 0 ? "text-vupth-danger" : "text-vupth-textPrimary"
                  }`}
                >
                  {textoDoTempo(faltam)}
                </Text>
              </View>
              <Text className="font-body text-xs text-vupth-textSecondary mt-1">
                {formatServices(a.services ?? [])} · {formatarReais(a.totalValue ?? 0)}
                {textoDasRevisoes(a.processing?.review_count)}
              </Text>
              <View className="flex-row gap-2.5 mt-3">
                <NwButton
                  title="Revisar"
                  testID={`agindo-revisar-${a.id}`}
                  variant="vupthOutline"
                  onPress={() => aoRevisar(a)}
                  className="flex-1 h-11"
                />
                <NwButton
                  title="Finalizar"
                  testID={`agindo-finalizar-${a.id}`}
                  variant="vupthOutline"
                  onPress={() => aoFinalizar(a)}
                  className="flex-1 h-11"
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Quem estava em atendimento quando a revisão começou: o tempo dele fica parado. */
export function PausadoNaRevisao({ atendimento, voltaSozinho }: { atendimento: AttendanceInQueue; voltaSozinho: boolean }) {
  const { formatted } = useElapsedTime(atendimento.id, null, true, null);
  return (
    <View testID="pausado-na-revisao" className="bg-vupth-surface p-4 rounded-card mb-3">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 font-heading text-vupth-textPrimary">{atendimento.clientName}</Text>
        <Text className="font-mono text-sm text-vupth-textPrimary">{formatted}</Text>
      </View>
      <Text className="font-body text-xs text-vupth-textSecondary mt-1">
        {formatServices(atendimento.services ?? [])} ·{" "}
        {voltaSozinho ? "pausado durante a revisão, volta sozinho" : "pausado"}
      </Text>
    </View>
  );
}
