import { useEffect, useRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Anel } from "@components/Anel";
import { Titulo } from "@components/Titulo";
import { useAgora } from "@hooks/useAgora";
import { useElapsedTime } from "@hooks/useElapsedTime";
import { formatServices } from "@lib/queueCard";
import { minutosQueFaltam, parteQueAgiu, textoDoTempo } from "@lib/deixarAgindo";
import type { AttendanceInQueue } from "@lib/types";

const ANEL = 58;

function Cadeira({
  a,
  dentro,
  parte,
  aberta,
  descricao,
  testID,
  onPress,
}: {
  a: AttendanceInQueue;
  dentro: string;
  /** De 0 a 1: quanto do anel está cheio. */
  parte: number;
  aberta: boolean;
  descricao: string;
  testID: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${a.clientName}, ${descricao}`}
      accessibilityState={{ selected: aberta }}
      onPress={onPress}
      // Trocar de cliente nao e "tocar fora": sem isto, a fila recolhe o cartao que acabou de abrir.
      onTouchEnd={(e) => e.stopPropagation()}
      className="items-center gap-1 active:opacity-70"
      style={{ width: ANEL + 14 }}
    >
      <View className="items-center justify-center" style={{ width: ANEL, height: ANEL }}>
        <Anel tamanho={ANEL} traco={5} parte={parte} />
        <Text maxFontSizeMultiplier={1.2} className="font-mono text-sm text-vupth-textPrimary">
          {dentro}
        </Text>
      </View>
      <Text
        numberOfLines={1}
        className={`font-heading text-xs text-vupth-textPrimary ${aberta ? "underline" : ""}`}
      >
        {a.clientName}
      </Text>
    </Pressable>
  );
}

/** As cadeiras (DEC-553): quem está em atendimento e quem está agindo, o menor tempo primeiro. */
export function Cadeiras({
  atual,
  lista,
  aberto,
  aoVer,
  aoCompletar,
}: {
  atual: AttendanceInQueue | null;
  lista: AttendanceInQueue[];
  /** O id de quem está com o cartão aberto; null = o atendimento. */
  aberto: string | null;
  aoVer: (id: string | null) => void;
  /** O tempo chegou a zero com a tela aberta: só um lembrete. */
  aoCompletar: (a: AttendanceInQueue) => void;
}) {
  const agora = useAgora();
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
    <View className="mt-4" testID="agindo">
      <Titulo nivel={2}>{`Agindo (${lista.length})`}</Titulo>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2 mb-3">
        {atual && (
          <Cadeira
            a={atual}
            dentro="●"
            parte={1}
            aberta={aberto === null}
            descricao="em atendimento"
            testID="cadeira-atual"
            onPress={() => aoVer(null)}
          />
        )}
        {lista.map((a) => {
          const faltam = minutosQueFaltam(a.processing?.ends_at, agora);
          return (
            <Cadeira
              key={a.id}
              a={a}
              dentro={faltam == null ? "" : faltam > 0 ? `${faltam}’` : "✓"}
              parte={parteQueAgiu(a.processing, agora)}
              aberta={aberto === a.id}
              descricao={textoDoTempo(faltam)}
              testID={`cadeira-${a.id}`}
              onPress={() => aoVer(a.id)}
            />
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Quem estava em atendimento quando a revisão ou o acabamento começou: o tempo dele fica parado. */
export function PausadoAoLado({
  atendimento,
  voltaSozinho,
}: {
  atendimento: AttendanceInQueue;
  voltaSozinho: boolean;
}) {
  const { formatted } = useElapsedTime(atendimento.id, null, true, null);
  return (
    <View testID="pausado-ao-lado" className="bg-vupth-surface p-4 rounded-card mb-3">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 font-heading text-vupth-textPrimary">{atendimento.clientName}</Text>
        <Text className="font-mono text-sm text-vupth-textPrimary">{formatted}</Text>
      </View>
      <Text className="font-body text-xs text-vupth-textSecondary mt-1">
        {formatServices(atendimento.services ?? [])} ·{" "}
        {voltaSozinho ? "pausado, volta sozinho" : "pausado"}
      </Text>
    </View>
  );
}
